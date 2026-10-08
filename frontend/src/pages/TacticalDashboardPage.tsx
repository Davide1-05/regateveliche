import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
//modificghi recenti: aggiunti commenti esplicativi per chiarire il funzionamento della pagina e la configurazione dell'API, oltre a migliorare la leggibilità del codice.
// ============================================================================
// TYPES & INTERFACES
// ============================================================================

interface Regatta {
  id: string;
  name: string;
  code: string;
  status?: string;
}

interface BoatInfo {
  id: string;
  sailNumber: string;
  boatClass: string;
  skipperName: string;
  hullNumber?: string;
  crewCount: number;
  crewNames: string[];
  status: string;
}

interface CurrentWeather {
  windSpeed: number;
  windDirection: number;
  waveHeight: number;
  wavePeriod: number;
}

interface PerformanceSnapshot {
  timestamp: string;
  elapsedTime: number;
  correctedTime: number;
  weatherFactor: number;
  individualPET: number;
  referencePET: number;
  windSpeed: number;
  windDirection: number;
  boatSpeed: number;
  vmg: number;
}

interface SimulationConfig {
  durationMinutes: number;
  windVariationFactor: number;
  currentVariationFactor: number;
  seed?: number;
}

interface WeatherPreset {
  name: string;
  windSpeed: number;
  windDirection: number;
  waveHeight: number;
  wavePeriod: number;
}

interface SimulationResult {
  sailNumber: string;
  boatClass: string;
  config: SimulationConfig;
  initialWeather: CurrentWeather;
  snapshots: PerformanceSnapshot[];
  summary: Record<string, any>;
}

interface MarkInfo {
  id?: string;
  mark_letter: string;
  mark_type: string;
  latitude: number;
  longitude: number;
  is_robotic?: boolean;
}

interface ConstructedLeg {
  legIndex: number;
  fromMark: string;
  toMark: string;
  distanceNm: number;
  bearingDeg: number;
  twsKnots: number;
  twdDeg: number;
  twaDeg: number;
  legType: 'Bolina' | 'Traverso' | 'Poppa';
  targetSpeedKnots: number;
  legAllowanceSec: number;
}

// ============================================================================
// API SERVICE & AUTH HELPER
// ============================================================================

const API_BASE = import.meta.env.VITE_API_URL || 'http://api.sail.local';

const getAuthHeaders = (): Record<string, string> => {
  const token = localStorage.getItem('token') || localStorage.getItem('access_token');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
};

async function fetchRegattas(): Promise<Regatta[]> {
  const response = await fetch(`${API_BASE}/regattas`, {
    headers: getAuthHeaders(),
  });
  if (!response.ok) throw new Error('Failed to fetch regattas');
  const data = await response.json();
  return data.regattas || [];
}

async function fetchBoatsByRegatta(regattaId: string): Promise<BoatInfo[]> {
  const candidateUrls = [
    `${API_BASE}/registrations/regatta/${regattaId}`,
    `${API_BASE}/registrations/regatta/${regattaId}/entries`,
    `${API_BASE}/regattas/${regattaId}/registrations`,
    `${API_BASE}/api/tactical/boats?regatta_id=${regattaId}`,
  ];

  for (const url of candidateUrls) {
    try {
      const response = await fetch(url, { headers: getAuthHeaders() });
      if (!response.ok) continue;

      const data = await response.json();
      const rawList: any[] = Array.isArray(data)
        ? data
        : data.entries || data.registrations || data.boats || data.items || [];

      if (rawList.length > 0) {
        return rawList.map((e: any) => ({
          id: e.id || e.registration_id || e.sail_number || String(Math.random()),
          sailNumber: e.sail_number || e.sailNumber || 'N/D',
          boatClass: e.boat_class || e.boatClass || 'ORC Standard',
          skipperName: e.skipper_name || e.skipperName || 'Skipper Sconosciuto',
          hullNumber: e.hull_number || e.hullNumber || '',
          crewCount: e.crew_count || (Array.isArray(e.crew_members) ? e.crew_members.length : 1),
          crewNames: Array.isArray(e.crew_members)
            ? e.crew_members.map((c: any) => c.name || c.full_name || '')
            : [],
          status: e.status || 'confirmed',
        }));
      }
    } catch (err) {
      console.warn(`[Tactical] Tentativo fallito su ${url}:`, err);
    }
  }

  return [];
}

async function fetchWeatherPresets(): Promise<WeatherPreset[]> {
  const response = await fetch(`${API_BASE}/api/tactical/weather/preset`, {
    headers: getAuthHeaders(),
  });
  if (!response.ok) throw new Error('Failed to fetch presets');
  const data = await response.json();
  return data.presets || [];
}

async function fetchRegattaMarks(regattaId: string): Promise<MarkInfo[]> {
  try {
    const response = await fetch(`${API_BASE}/regattas/${regattaId}/marks`, {
      headers: getAuthHeaders(),
    });
    if (!response.ok) return [];
    const data = await response.json();
    return data.marks || [];
  } catch (err) {
    return [];
  }
}

// ============================================================================
// POLAR & CONSTRUCTED COURSE ENGINE
// ============================================================================

function getTheoreticalSpeed(boatClass: string, twa: number, tws: number): number {
  if (twa < 32) return 0.2;
  const classUpper = (boatClass || '').toUpperCase();
  const factor = classUpper.includes('52') ? 1.25 : classUpper.includes('33') ? 0.88 : 1.0;
  const reachBonus = twa >= 80 && twa <= 125 ? 1.15 : twa < 45 ? 0.82 : 0.95;
  const baseCurve = Math.sin((twa - 20) * (Math.PI / 160)) * (tws * 0.55);
  return Math.min(13.8, Math.max(0.5, baseCurve * reachBonus * factor));
}

function buildConstructedCourse(
  buoys: MarkInfo[],
  baseTws: number,
  baseTwd: number,
  boatClass: string
): ConstructedLeg[] {
  if (!buoys || buoys.length < 2) return [];

  const legs: ConstructedLeg[] = [];

  for (let i = 0; i < buoys.length - 1; i++) {
    const b1 = buoys[i];
    const b2 = buoys[i + 1];

    const lat1Rad = (b1.latitude * Math.PI) / 180;
    const lat2Rad = (b2.latitude * Math.PI) / 180;
    const dLat = ((b2.latitude - b1.latitude) * Math.PI) / 180;
    const dLon = ((b2.longitude - b1.longitude) * Math.PI) / 180;

    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1Rad) * Math.cos(lat2Rad) * Math.sin(dLon / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distanceKm = 6371 * c;
    const distanceNm = Math.max(0.2, Number((distanceKm / 1.852).toFixed(2)));

    const y = Math.sin(dLon) * Math.cos(lat2Rad);
    const x =
      Math.cos(lat1Rad) * Math.sin(lat2Rad) -
      Math.sin(lat1Rad) * Math.cos(lat2Rad) * Math.cos(dLon);
    const bearingDeg = Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);

    const legTws = Number(Math.max(4.0, baseTws + Math.sin(i * 1.7) * 2.5).toFixed(1));
    const legTwd = Math.round((baseTwd + Math.cos(i * 2.1) * 15 + 360) % 360);

    let twa = Math.abs(bearingDeg - legTwd) % 360;
    if (twa > 180) twa = 360 - twa;

    const legType: 'Bolina' | 'Traverso' | 'Poppa' =
      twa < 55 ? 'Bolina' : twa > 130 ? 'Poppa' : 'Traverso';

    const targetSpeedKnots = Number(getTheoreticalSpeed(boatClass, twa, legTws).toFixed(1));
    const legAllowanceSec = Math.round((distanceNm / targetSpeedKnots) * 3600);

    legs.push({
      legIndex: i + 1,
      fromMark: b1.mark_letter || `M${i + 1}`,
      toMark: b2.mark_letter || `M${i + 2}`,
      distanceNm,
      bearingDeg,
      twsKnots: legTws,
      twdDeg: legTwd,
      twaDeg: Math.round(twa),
      legType,
      targetSpeedKnots,
      legAllowanceSec,
    });
  }

  return legs;
}

// ============================================================================
// BEZIER PATH GENERATOR (CURVA MORBIDA SPLINE)
// ============================================================================

function getSmoothBezierPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? 0 : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

// ============================================================================
// ENHANCED POLAR CHART COMPONENT (MULTI-TWS, VMG TARGETS, INSPECTABLE)
// ============================================================================

interface EnhancedPolarChartProps {
  boatClass: string;
  currentTwa: number;
  currentBoatSpeed: number;
  windSpeed: number;
  activeLegName?: string;
  activeLegType?: string;
}

const EnhancedPolarChart: React.FC<EnhancedPolarChartProps> = ({
  boatClass,
  currentTwa,
  currentBoatSpeed,
  windSpeed,
  activeLegName,
  activeLegType,
}) => {
  const size = 330;
  const center = size / 2;
  const maxSpeed = 14;
  const radius = center - 35;

  const polarAngles = [0, 32, 40, 52, 60, 75, 90, 110, 120, 135, 150, 165, 180];
  const standardTwsSeries = [6, 10, 14, 20];

  // Calcolo curve per le serie fisse standard di vento
  const isochrones = useMemo(() => {
    return standardTwsSeries.map((tws) => {
      const pts = polarAngles.map((deg) => {
        const spd = getTheoreticalSpeed(boatClass, deg, tws);
        const r = (spd / maxSpeed) * radius;
        const rad = (deg - 90) * (Math.PI / 180);
        return { x: center + r * Math.cos(rad), y: center + r * Math.sin(rad) };
      });
      return { tws, path: getSmoothBezierPath(pts) };
    });
  }, [boatClass]);

  // Curva evidenziata per il vento attivo
  const activePolarPath = useMemo(() => {
    const pts = polarAngles.map((deg) => {
      const spd = getTheoreticalSpeed(boatClass, deg, windSpeed);
      const r = (spd / maxSpeed) * radius;
      const rad = (deg - 90) * (Math.PI / 180);
      return { x: center + r * Math.cos(rad), y: center + r * Math.sin(rad) };
    });
    return getSmoothBezierPath(pts);
  }, [boatClass, windSpeed]);

  // Calcolo vertici ottimali VMG per bolina e poppa
  const optimalVmg = useMemo(() => {
    let bestUpAngle = 42;
    let maxUpVmg = 0;
    let bestDownAngle = 145;
    let maxDownVmg = 0;

    for (let deg = 35; deg <= 60; deg += 1) {
      const spd = getTheoreticalSpeed(boatClass, deg, windSpeed);
      const vmg = spd * Math.cos((deg * Math.PI) / 180);
      if (vmg > maxUpVmg) {
        maxUpVmg = vmg;
        bestUpAngle = deg;
      }
    }

    for (let deg = 130; deg <= 165; deg += 1) {
      const spd = getTheoreticalSpeed(boatClass, deg, windSpeed);
      const vmg = spd * Math.abs(Math.cos((deg * Math.PI) / 180));
      if (vmg > maxDownVmg) {
        maxDownVmg = vmg;
        bestDownAngle = deg;
      }
    }

    const upSpd = getTheoreticalSpeed(boatClass, bestUpAngle, windSpeed);
    const upR = (upSpd / maxSpeed) * radius;
    const upRad = (bestUpAngle - 90) * (Math.PI / 180);

    const downSpd = getTheoreticalSpeed(boatClass, bestDownAngle, windSpeed);
    const downR = (downSpd / maxSpeed) * radius;
    const downRad = (bestDownAngle - 90) * (Math.PI / 180);

    return {
      up: {
        twa: bestUpAngle,
        spd: upSpd.toFixed(1),
        vmg: maxUpVmg.toFixed(1),
        x: center + upR * Math.cos(upRad),
        y: center + upR * Math.sin(upRad),
      },
      down: {
        twa: bestDownAngle,
        spd: downSpd.toFixed(1),
        vmg: maxDownVmg.toFixed(1),
        x: center + downR * Math.cos(downRad),
        y: center + downR * Math.sin(downRad),
      },
    };
  }, [boatClass, windSpeed]);

  // Posizione del punto reale attuale
  const clampedTwa = Math.min(180, Math.max(0, currentTwa));
  const activeRad = (clampedTwa - 90) * (Math.PI / 180);
  const activeR = Math.min(radius, (currentBoatSpeed / maxSpeed) * radius);
  const activeX = center + activeR * Math.cos(activeRad);
  const activeY = center + activeR * Math.sin(activeRad);

  const targetSpeedAtTwa = getTheoreticalSpeed(boatClass, clampedTwa, windSpeed);
  const efficiencyPct = targetSpeedAtTwa > 0 ? Math.round((currentBoatSpeed / targetSpeedAtTwa) * 100) : 100;

  return (
    <div className="bg-slate-900/90 p-4 rounded-xl border border-slate-700 flex flex-col items-center relative overflow-hidden">
      {/* Banner ispezione tratta attiva */}
      {activeLegName && (
        <div className="w-full mb-2 px-2.5 py-1 bg-cyan-950/80 border border-cyan-500/40 rounded flex justify-between items-center text-xs">
          <span className="font-semibold text-cyan-300">🎯 Tratta: {activeLegName}</span>
          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
            activeLegType === 'Bolina' ? 'bg-red-900/60 text-red-300' :
            activeLegType === 'Poppa' ? 'bg-purple-900/60 text-purple-300' : 'bg-emerald-900/60 text-emerald-300'
          }`}>
            {activeLegType}
          </span>
        </div>
      )}

      <div className="w-full flex justify-between items-center mb-1">
        <h3 className="text-sm font-semibold text-cyan-300">Diagramma Polare Multi-TWS</h3>
        <span className="text-xs text-slate-400 font-mono font-bold bg-slate-800 px-2 py-0.5 rounded border border-slate-700">
          Vento: {windSpeed.toFixed(1)} kn
        </span>
      </div>

      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="overflow-visible select-none">
        <defs>
          <radialGradient id="polarGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.0" />
          </radialGradient>
          <marker id="polarWindArrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#38bdf8" />
          </marker>
        </defs>

        {/* Cerchi concentrici di velocità */}
        {[3, 6, 9, 12].map((spd) => {
          const r = (spd / maxSpeed) * radius;
          return (
            <g key={spd}>
              <circle cx={center} cy={center} r={r} fill="none" stroke="#334155" strokeWidth="0.8" strokeDasharray="2 3" />
              <text x={center + 3} y={center - r + 9} fill="#64748b" fontSize="8" fontFamily="monospace">
                {spd}kn
              </text>
            </g>
          );
        })}

        {/* Raggi angolari di andatura */}
        {[0, 45, 90, 135, 180].map((deg) => {
          const rad = (deg - 90) * (Math.PI / 180);
          const x = center + radius * Math.cos(rad);
          const y = center + radius * Math.sin(rad);
          return (
            <g key={deg}>
              <line x1={center} y1={center} x2={x} y2={y} stroke="#1e293b" strokeWidth="1" />
              <text
                x={x + (deg === 90 ? 12 : deg === 0 ? 0 : deg === 180 ? 12 : 6)}
                y={y + (deg === 0 ? -6 : deg === 180 ? 12 : 4)}
                textAnchor="middle"
                fill="#94a3b8"
                fontSize="9"
              >
                {deg}°
              </text>
            </g>
          );
        })}

        {/* Freccia direzione vento */}
        <line x1={center} y1={10} x2={center} y2={28} stroke="#38bdf8" strokeWidth="2" markerEnd="url(#polarWindArrow)" />
        <text x={center} y={6} textAnchor="middle" fill="#38bdf8" fontSize="8" fontWeight="bold">
          VENTO
        </text>

        {/* Isocline standard (6, 10, 14, 20 kn) */}
        {isochrones.map((iso) => (
          <path
            key={iso.tws}
            d={iso.path}
            fill="none"
            stroke="#475569"
            strokeWidth="0.9"
            strokeDasharray="2 2"
            opacity="0.6"
          />
        ))}

        {/* Curva polare attiva per il vento corrente */}
        <path d={`${activePolarPath} L ${center} ${center} Z`} fill="url(#polarGlow)" />
        <path d={activePolarPath} fill="none" stroke="#06b6d4" strokeWidth="2.5" />

        {/* Marker Best Upwind VMG */}
        <circle cx={optimalVmg.up.x} cy={optimalVmg.up.y} r="4" fill="#10b981" stroke="#ffffff" strokeWidth="1.5" />
        <text x={optimalVmg.up.x + 8} y={optimalVmg.up.y - 2} fill="#10b981" fontSize="8" fontWeight="bold">
          VMG UP {optimalVmg.up.twa}°
        </text>

        {/* Marker Best Downwind VMG */}
        <circle cx={optimalVmg.down.x} cy={optimalVmg.down.y} r="4" fill="#a855f7" stroke="#ffffff" strokeWidth="1.5" />
        <text x={optimalVmg.down.x + 8} y={optimalVmg.down.y + 8} fill="#a855f7" fontSize="8" fontWeight="bold">
          VMG DN {optimalVmg.down.twa}°
        </text>

        {/* Punto Reale Barca con alone a impulsi centrato */}
        <circle cx={activeX} cy={activeY} r="5.5" fill="#f59e0b">
          <animate attributeName="r" values="5.5;14;18" dur="1.8s" repeatCount="indefinite" />
          <animate attributeName="opacity" values="0.7;0.25;0" dur="1.8s" repeatCount="indefinite" />
        </circle>
        <circle cx={activeX} cy={activeY} r="5.5" fill="#f59e0b" stroke="#ffffff" strokeWidth="2" />
      </svg>

      {/* Riquadro target VMG e telemetria */}
      <div className="grid grid-cols-4 gap-1.5 w-full mt-2 text-xs">
        <div className="bg-slate-800/80 p-1.5 rounded border border-slate-700 text-center">
          <p className="text-slate-400 text-[9px] uppercase">TWA</p>
          <p className="font-bold text-amber-400 font-mono">{clampedTwa.toFixed(0)}°</p>
        </div>
        <div className="bg-slate-800/80 p-1.5 rounded border border-slate-700 text-center">
          <p className="text-slate-400 text-[9px] uppercase">Velocità</p>
          <p className="font-bold text-cyan-400 font-mono">{currentBoatSpeed.toFixed(1)} kn</p>
        </div>
        <div className="bg-slate-800/80 p-1.5 rounded border border-slate-700 text-center">
          <p className="text-slate-400 text-[9px] uppercase">Up VMG</p>
          <p className="font-bold text-emerald-400 font-mono">{optimalVmg.up.spd} kn</p>
        </div>
        <div className="bg-slate-800/80 p-1.5 rounded border border-slate-700 text-center">
          <p className="text-slate-400 text-[9px] uppercase">Efficienza</p>
          <p className="font-bold text-emerald-400 font-mono">{efficiencyPct}%</p>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// INTERACTIVE SMOOTH CHART (SPLINE, GRADIENT AREA, CROSSHAIR & TOOLTIP)
// ============================================================================

interface InteractiveSmoothChartProps {
  data: number[];
  compareData?: number[];
  compareTitle?: string;
  compareColor?: string;
  title: string;
  unit?: string;
  color?: string;
  height?: number;
}

const InteractiveSmoothChart: React.FC<InteractiveSmoothChartProps> = ({
  data,
  compareData,
  compareTitle,
  compareColor = '#a855f7',
  title,
  unit,
  color = '#06b6d4',
  height = 230,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return <div className="h-[230px] flex items-center justify-center text-slate-500">Nessun dato registrato</div>;
  }

  const allValues = compareData ? [...data, ...compareData] : data;
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const paddingVal = (rawMax - rawMin) * 0.1 || 1;
  const min = Math.max(0, rawMin - paddingVal);
  const max = rawMax + paddingVal;
  const range = max - min || 1;

  const width = 600;
  const pad = { top: 30, right: 25, bottom: 35, left: 55 };
  const chartW = width - pad.left - pad.right;
  const chartH = height - pad.top - pad.bottom;

  // Calcolo coordinate punti
  const primaryPts = data.map((val, idx) => {
    const x = pad.left + (idx / Math.max(1, data.length - 1)) * chartW;
    const y = pad.top + chartH - ((val - min) / range) * chartH;
    return { x, y, val };
  });

  const comparePts = compareData?.map((val, idx) => {
    const x = pad.left + (idx / Math.max(1, compareData.length - 1)) * chartW;
    const y = pad.top + chartH - ((val - min) / range) * chartH;
    return { x, y, val };
  });

  const primaryPath = getSmoothBezierPath(primaryPts);
  const comparePath = comparePts ? getSmoothBezierPath(comparePts) : '';

  // Area di riempimento sottostante
  const areaPath = primaryPts.length > 1
    ? `${primaryPath} L ${primaryPts[primaryPts.length - 1].x} ${pad.top + chartH} L ${primaryPts[0].x} ${pad.top + chartH} Z`
    : '';

  const gradId = `grad_${title.replace(/[^a-zA-Z0-9]/g, '')}`;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const svgX = (mouseX / rect.width) * width;
    const ratio = Math.max(0, Math.min(1, (svgX - pad.left) / chartW));
    const targetIndex = Math.round(ratio * (data.length - 1));
    setHoverIdx(targetIndex);
  };

  const handleMouseLeave = () => setHoverIdx(null);

  const activePoint = hoverIdx !== null && primaryPts[hoverIdx] ? primaryPts[hoverIdx] : null;
  const activeComparePoint = hoverIdx !== null && comparePts && comparePts[hoverIdx] ? comparePts[hoverIdx] : null;

  return (
    <div className="bg-slate-800/60 rounded-xl p-4 border border-slate-700/80 shadow-md">
      <div className="flex justify-between items-center mb-2">
        <h3 className="text-sm font-semibold text-cyan-300 flex items-center gap-2">
          {title} {unit && <span className="text-xs text-slate-400 font-mono">({unit})</span>}
        </h3>
        {compareData && compareTitle && (
          <div className="flex items-center gap-3 text-xs">
            <span className="flex items-center gap-1 text-slate-300">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
              Reale
            </span>
            <span className="flex items-center gap-1 text-slate-300">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: compareColor }} />
              {compareTitle}
            </span>
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto select-none cursor-crosshair overflow-visible"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.35" />
            <stop offset="100%" stopColor={color} stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* Linee orizzontali di griglia con etichette asse Y */}
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = pad.top + chartH * (1 - ratio);
          const labelVal = min + range * ratio;
          return (
            <g key={ratio}>
              <line x1={pad.left} y1={y} x2={width - pad.right} y2={y} stroke="#334155" strokeWidth="0.7" strokeDasharray="3 3" />
              <text x={pad.left - 8} y={y + 3.5} textAnchor="end" fill="#64748b" fontSize="9" fontFamily="monospace">
                {labelVal.toFixed(1)}
              </text>
            </g>
          );
        })}

        {/* Campitura con gradiente */}
        {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}

        {/* Curva di confronto */}
        {comparePath && <path d={comparePath} fill="none" stroke={compareColor} strokeWidth="2" strokeDasharray="4 3" />}

        {/* Curva primaria continua */}
        <path d={primaryPath} fill="none" stroke={color} strokeWidth="2.5" />

        {/* Etichette temporali asse X */}
        {[0, 0.5, 1].map((ratio) => {
          const x = pad.left + ratio * chartW;
          const timeSec = Math.round((data.length - 1) * ratio * 30);
          const mins = Math.floor(timeSec / 60);
          return (
            <text key={ratio} x={x} y={height - 10} textAnchor="middle" fill="#64748b" fontSize="9" fontFamily="monospace">
              {mins}m
            </text>
          );
        })}

        {/* Crosshair e Tooltip reattivo all'hover */}
        {activePoint && (
          <g>
            <line
              x1={activePoint.x}
              y1={pad.top}
              x2={activePoint.x}
              y2={pad.top + chartH}
              stroke="#94a3b8"
              strokeWidth="1.2"
              strokeDasharray="2 2"
            />
            <circle cx={activePoint.x} cy={activePoint.y} r="5" fill={color} stroke="#ffffff" strokeWidth="2" />
            {activeComparePoint && (
              <circle cx={activeComparePoint.x} cy={activeComparePoint.y} r="5" fill={compareColor} stroke="#ffffff" strokeWidth="2" />
            )}

            {/* Box Tooltip fluttuante */}
            <g transform={`translate(${Math.min(width - 110, Math.max(pad.left + 10, activePoint.x - 50))}, ${pad.top - 5})`}>
              <rect x="0" y="-20" width="105" height={activeComparePoint ? 38 : 24} rx="4" fill="#0f172a" stroke="#475569" strokeWidth="1" opacity="0.95" />
              <text x="8" y="-6" fill="#f8fafc" fontSize="10" fontWeight="bold" fontFamily="monospace">
                Valore: {activePoint.val.toFixed(2)} {unit}
              </text>
              {activeComparePoint && (
                <text x="8" y="10" fill={compareColor} fontSize="10" fontWeight="bold" fontFamily="monospace">
                  {compareTitle}: {activeComparePoint.val.toFixed(2)}
                </text>
              )}
            </g>
          </g>
        )}
      </svg>
    </div>
  );
};

// ============================================================================
// MAIN PAGE COMPONENT
// ============================================================================

const TacticalDashboardPage: React.FC = () => {
  const { t } = useTranslation();

  const [regattas, setRegattas] = useState<Regatta[]>([]);
  const [selectedRegattaId, setSelectedRegattaId] = useState<string>('');
  const [loadingRegattas, setLoadingRegattas] = useState(true);

  const [boats, setBoats] = useState<BoatInfo[]>([]);
  const [selectedBoatId, setSelectedBoatId] = useState<string>('');
  const [loadingBoats, setLoadingBoats] = useState(false);

  const [regattaMarks, setRegattaMarks] = useState<MarkInfo[]>([]);
  const [selectedLegIndex, setSelectedLegIndex] = useState<number>(1);

  const [weatherPresets, setWeatherPresets] = useState<WeatherPreset[]>([]);
  const [selectedPreset, setSelectedPreset] = useState<number>(2);
  const [loadingPresets, setLoadingPresets] = useState(true);

  const [weather, setWeather] = useState<CurrentWeather>({
    windSpeed: 12,
    windDirection: 180,
    waveHeight: 1.2,
    wavePeriod: 4.5,
  });

  const [config, setConfig] = useState<SimulationConfig>({
    durationMinutes: 60,
    windVariationFactor: 0.1,
    currentVariationFactor: 0.05,
  });

  const [simulationResult, setSimulationResult] = useState<SimulationResult | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simProgress, setSimProgress] = useState(0);
  const [simulating, setSimulating] = useState(false);
  const simulationIntervalRef = useRef<number | null>(null);

  const translateWeatherPreset = (name: string): string => {
    const keyMap: Record<string, string> = {
      'Light Breeze': 'tacticalPage.weatherOptions.lightBreeze',
      'Gentle Wind': 'tacticalPage.weatherOptions.gentleWind',
      'Moderate Breeze': 'tacticalPage.weatherOptions.moderateBreeze',
      'Strong Wind': 'tacticalPage.weatherOptions.strongWind',
      'Storm Conditions': 'tacticalPage.weatherOptions.stormConditions',
    };
    const translationKey = keyMap[name];
    return translationKey ? t(translationKey, name) : name;
  };

  useEffect(() => {
    fetchRegattas()
      .then((regattaList) => {
        setRegattas(regattaList);
        if (regattaList.length > 0) {
          setSelectedRegattaId(regattaList[0].id);
        }
      })
      .catch(console.error)
      .finally(() => setLoadingRegattas(false));

    fetchWeatherPresets()
      .then((presets) => {
        setWeatherPresets(presets);
        if (presets.length > 2) setSelectedPreset(2);
      })
      .catch(console.error)
      .finally(() => setLoadingPresets(false));
  }, []);

  useEffect(() => {
    if (!selectedRegattaId) {
      setBoats([]);
      setSelectedBoatId('');
      setRegattaMarks([]);
      return;
    }

    setLoadingBoats(true);
    setBoats([]);
    setSelectedBoatId('');
    setSimulationResult(null);

    fetchBoatsByRegatta(selectedRegattaId)
      .then((loadedBoats) => {
        setBoats(loadedBoats);
        if (loadedBoats.length > 0) {
          setSelectedBoatId(loadedBoats[0].id);
        }
      })
      .catch(console.error)
      .finally(() => setLoadingBoats(false));

    fetchRegattaMarks(selectedRegattaId)
      .then((marks) => setRegattaMarks(marks))
      .catch(console.error);
  }, [selectedRegattaId]);

  useEffect(() => {
    if (weatherPresets[selectedPreset]) {
      setWeather(weatherPresets[selectedPreset]);
    }
  }, [selectedPreset, weatherPresets]);

  const selectedBoat = boats.find((b) => b.id === selectedBoatId);
  const currentRegatta = regattas.find((r) => r.id === selectedRegattaId);

  const constructedLegs = useMemo(() => {
    return buildConstructedCourse(
      regattaMarks,
      weather.windSpeed,
      weather.windDirection,
      selectedBoat?.boatClass || ''
    );
  }, [regattaMarks, weather.windSpeed, weather.windDirection, selectedBoat]);

  // Tratta attiva selezionata per l'ispezione sul diagramma polare
  const activeLeg = useMemo(() => {
    return constructedLegs.find((l) => l.legIndex === selectedLegIndex) || constructedLegs[0];
  }, [constructedLegs, selectedLegIndex]);

  const stopRealTimeSimulation = useCallback((finalResult?: SimulationResult) => {
    if (simulationIntervalRef.current) {
      clearInterval(simulationIntervalRef.current);
      simulationIntervalRef.current = null;
    }
    setSimProgress(100);
    setIsSimulating(false);
    setSimulating(false);
    if (finalResult) {
      setSimulationResult(finalResult);
    }
  }, []);

  const runFullSimulation = async () => {
    if (!selectedBoatId || simulating) return;

    setSimulating(true);
    setIsSimulating(true);
    setSimProgress(0);
    setSimulationResult(null);

    try {
      const response = await fetch(`${API_BASE}/api/tactical/simulate?boat_id=${selectedBoatId}`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ config, initial_weather: weather }),
      });

      if (!response.ok) throw new Error('Simulation failed');
      const result: SimulationResult = await response.json();

      let currentStep = 0;
      const totalSteps = result.snapshots.length || 1;

      simulationIntervalRef.current = window.setInterval(() => {
        currentStep++;
        if (currentStep >= totalSteps) {
          stopRealTimeSimulation(result);
          return;
        }
        setSimProgress((currentStep / totalSteps) * 100);
      }, 50);
    } catch (error) {
      console.error('Full simulation failed:', error);
      setIsSimulating(false);
      setSimulating(false);
    }
  };

  useEffect(() => {
    return () => {
      if (simulationIntervalRef.current) {
        clearInterval(simulationIntervalRef.current);
      }
    };
  }, []);

  const getChartData = (key: keyof PerformanceSnapshot): number[] => {
    if (!simulationResult?.snapshots) return [];
    return simulationResult.snapshots.map((s) => s[key] as number);
  };

  const formatTime = (seconds: number): string => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      {/* Header */}
      <header className="bg-slate-800 border-b border-slate-700 p-4 shadow-lg">
        <div className="container mx-auto flex justify-between items-center gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold text-cyan-400">
              {t('tacticalPage.title', 'Comando Tattico')}
            </h1>
            <p className="text-xs text-slate-400">
              {t('tacticalPage.realTimeWrsAnalysis', 'Analisi Tattica WRS & Percorso Costruito ORC')}
            </p>
          </div>

          {currentRegatta && (
            <div className="hidden sm:block text-sm text-slate-300 bg-slate-700/60 border border-slate-600 px-3 py-1.5 rounded-lg font-medium">
              🏁 {currentRegatta.name} ({currentRegatta.code})
            </div>
          )}

          <nav className="flex gap-4 items-center">
            <Link to="/map" className="text-sm hover:text-cyan-400 transition-colors">
              {t('tacticalPage.regattaMap', 'Mappa Regata')}
            </Link>
            <Link to="/dashboard" className="text-sm hover:text-cyan-400 transition-colors">
              {t('tacticalPage.mainDashboard', 'Dashboard')}
            </Link>
            <button
              onClick={() => {
                localStorage.removeItem('token');
                localStorage.removeItem('access_token');
                localStorage.removeItem('user');
                window.location.href = '/login';
              }}
              className="bg-red-600 px-3 py-1 rounded text-sm hover:bg-red-700 font-semibold cursor-pointer"
            >
              {t('common.logout', 'Esci')}
            </button>
          </nav>
        </div>
      </header>

      <main className="container mx-auto p-6">
        {/* Controlli Simulazione */}
        <section className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-xl mb-6">
          <h2 className="text-lg font-semibold mb-4 text-cyan-300">
            {t('tacticalPage.tacticalSimulationControls', 'Controlli Simulazione Tattica')}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-sm text-slate-400 mb-2">
                {t('tacticalPage.selectRegatta', '1. Seleziona Regata')}
              </label>
              {loadingRegattas ? (
                <div className="text-slate-500 animate-pulse text-sm">Caricamento regate...</div>
              ) : (
                <select
                  value={selectedRegattaId}
                  onChange={(e) => setSelectedRegattaId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-white outline-none focus:ring-2 focus:ring-cyan-400 cursor-pointer"
                >
                  <option value="">-- Scegli una regata --</option>
                  {regattas.map((reg) => (
                    <option key={reg.id} value={reg.id}>
                      {reg.name} ({reg.code})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-sm text-slate-400 mb-2">
                {t('tacticalPage.registeredBoat', '2. Barca Iscritta')}
              </label>
              {loadingBoats ? (
                <div className="text-slate-500 animate-pulse text-sm">Caricamento barche...</div>
              ) : (
                <select
                  value={selectedBoatId}
                  onChange={(e) => setSelectedBoatId(e.target.value)}
                  disabled={boats.length === 0}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-white outline-none focus:ring-2 focus:ring-cyan-400 disabled:opacity-50 cursor-pointer"
                >
                  {boats.length === 0 ? (
                    <option value="">Nessuna barca iscritta</option>
                  ) : (
                    <>
                      <option value="">-- Seleziona una barca --</option>
                      {boats.map((boat) => (
                        <option key={boat.id} value={boat.id}>
                          {boat.sailNumber} ({boat.boatClass}) - {boat.skipperName}
                        </option>
                      ))}
                    </>
                  )}
                </select>
              )}
            </div>

            <div>
              <label className="block text-sm text-slate-400 mb-2">
                {t('tacticalPage.weatherConditions', '3. Condizioni Meteo')}
              </label>
              {loadingPresets ? (
                <div className="text-slate-500 animate-pulse text-sm">Caricamento...</div>
              ) : (
                <select
                  value={selectedPreset}
                  onChange={(e) => setSelectedPreset(parseInt(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-white outline-none focus:ring-2 focus:ring-cyan-400 cursor-pointer"
                >
                  {weatherPresets.map((preset, idx) => (
                    <option key={idx} value={idx}>
                      {translateWeatherPreset(preset.name)}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-sm text-slate-400 mb-2">
                {t('tacticalPage.durationMin', '4. Durata (min)')}
              </label>
              <input
                type="number"
                value={config.durationMinutes}
                onChange={(e) => setConfig({ ...config, durationMinutes: parseInt(e.target.value) || 60 })}
                className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-white outline-none focus:ring-2 focus:ring-cyan-400"
                min="10"
                max="480"
              />
            </div>

            <div className="flex items-end">
              {!isSimulating ? (
                <button
                  onClick={runFullSimulation}
                  disabled={!selectedBoatId || simulating}
                  className="w-full bg-cyan-600 hover:bg-cyan-700 disabled:bg-slate-700 disabled:cursor-not-allowed px-4 py-2 rounded font-semibold transition-colors shadow-md text-sm cursor-pointer"
                >
                  {simulating ? 'Calcolo...' : '▶ Avvia Simulazione'}
                </button>
              ) : (
                <button
                  onClick={() => stopRealTimeSimulation()}
                  className="w-full bg-red-600 hover:bg-red-700 px-4 py-2 rounded font-semibold transition-colors shadow-md text-sm cursor-pointer"
                >
                  ⏹ Interrompi
                </button>
              )}
            </div>
          </div>

          {isSimulating && (
            <div className="mt-4">
              <div className="w-full bg-slate-900 rounded-full h-2.5 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all duration-100"
                  style={{ width: `${simProgress}%` }}
                />
              </div>
              <p className="text-xs text-slate-400 mt-1">Elaborazione step tattici... {Math.round(simProgress)}%</p>
            </div>
          )}

          <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Velocità Vento', value: `${weather.windSpeed}`, unit: 'kn' },
              { label: 'Direzione Vento', value: `${weather.windDirection}`, unit: '°' },
              { label: 'Altezza Onde', value: `${weather.waveHeight}`, unit: 'm' },
              { label: 'Periodo Onde', value: `${weather.wavePeriod}`, unit: 's' },
            ].map((item) => (
              <div key={item.label} className="bg-slate-900 p-3 rounded border border-slate-700">
                <p className="text-xs text-slate-500 uppercase">{item.label}</p>
                <p className="text-xl font-bold font-mono">
                  {item.value} <span className="text-sm text-slate-400 font-sans">{item.unit}</span>
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Dettagli Imbarcazione Selezionata */}
        {selectedBoat && (
          <section className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-xl mb-6">
            <h2 className="text-lg font-semibold mb-4 text-cyan-300">
              Imbarcazione Selezionata: {selectedBoat.sailNumber}
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <div>
                <p className="text-xs text-slate-500 uppercase">Classe</p>
                <p className="font-semibold">{selectedBoat.boatClass}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase">Skipper</p>
                <p className="font-semibold">{selectedBoat.skipperName}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase">Matricola / Scafo</p>
                <p className="font-semibold">{selectedBoat.hullNumber || 'N/D'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase">Equipaggio</p>
                <p className="font-semibold">{selectedBoat.crewCount} membri</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase">Stato</p>
                <p className="font-semibold text-emerald-400">{selectedBoat.status}</p>
              </div>
            </div>
          </section>
        )}

        {/* ================================================================= */}
        {/* SEZIONE PERCORSO COSTRUITO & POLARI VPP INTERATTIVE */}
        {/* ================================================================= */}
        {selectedBoat && (
          <section className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-xl mb-6">
            <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
              <div>
                <h2 className="text-lg font-semibold text-cyan-300">
                  Percorso Costruito & Stazza Dinamica (Constructed Course ORC)
                </h2>
                <p className="text-xs text-slate-400">
                  Calcolo dell'handicap su tratte geografiche, rilevamenti meteo e curve polari VPP. 
                  <span className="text-amber-400 font-semibold ml-1">Clicca su una riga per ispezionarne la polare.</span>
                </p>
              </div>
              <span className="text-xs bg-cyan-950 text-cyan-400 border border-cyan-800 px-3 py-1 rounded-full font-mono">
                {constructedLegs.length > 0 ? `${constructedLegs.length} Tratte Rilevate` : 'Nessuna boa registrata'}
              </span>
            </div>

            {constructedLegs.length === 0 ? (
              <div className="p-6 text-center text-slate-400 bg-slate-900/50 rounded-lg border border-slate-700 border-dashed">
                Aggiungi almeno 2 boe nella mappa di questa regata per generare le tratte del Percorso Costruito.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                {/* 1. Radar Polare Multi-TWS Interattivo */}
                <div className="lg:col-span-1">
                  <EnhancedPolarChart
                    boatClass={selectedBoat.boatClass}
                    currentTwa={activeLeg ? activeLeg.twaDeg : 45}
                    currentBoatSpeed={activeLeg ? activeLeg.targetSpeedKnots : 7.0}
                    windSpeed={activeLeg ? activeLeg.twsKnots : weather.windSpeed}
                    activeLegName={activeLeg ? `L${activeLeg.legIndex} (${activeLeg.fromMark} → ${activeLeg.toMark})` : undefined}
                    activeLegType={activeLeg?.legType}
                  />
                </div>

                {/* 2. Tabella Tratte Interattiva Cliccabile */}
                <div className="lg:col-span-2 overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-700 text-slate-400 uppercase">
                        <th className="p-2">Tratta</th>
                        <th className="p-2">Distanza</th>
                        <th className="p-2">Rotta</th>
                        <th className="p-2">Vento Tratta</th>
                        <th className="p-2">TWA</th>
                        <th className="p-2">Andatura</th>
                        <th className="p-2">Target VPP</th>
                        <th className="p-2 text-right">Tempo Target</th>
                      </tr>
                    </thead>
                    <tbody>
                      {constructedLegs.map((leg) => {
                        const isSelected = activeLeg?.legIndex === leg.legIndex;
                        return (
                          <tr
                            key={leg.legIndex}
                            onClick={() => setSelectedLegIndex(leg.legIndex)}
                            className={`border-b border-slate-700/50 transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-cyan-950/70 border-l-4 border-l-cyan-400 font-semibold'
                                : 'hover:bg-slate-700/40'
                            }`}
                          >
                            <td className="p-2 font-bold text-cyan-400">
                              L{leg.legIndex} ({leg.fromMark} → {leg.toMark})
                              {isSelected && <span className="ml-1 text-[10px] text-amber-400 font-normal">●</span>}
                            </td>
                            <td className="p-2 font-mono">{leg.distanceNm} NM</td>
                            <td className="p-2 font-mono">{leg.bearingDeg.toString().padStart(3, '0')}°</td>
                            <td className="p-2 text-slate-300 font-mono">
                              {leg.twsKnots} kn @ {leg.twdDeg}°
                            </td>
                            <td className="p-2 font-bold text-amber-400 font-mono">{leg.twaDeg}°</td>
                            <td className="p-2">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                  leg.legType === 'Bolina'
                                    ? 'bg-red-950 text-red-400 border border-red-800'
                                    : leg.legType === 'Poppa'
                                    ? 'bg-purple-950 text-purple-400 border border-purple-800'
                                    : 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                                }`}
                              >
                                {leg.legType}
                              </span>
                            </td>
                            <td className="p-2 font-semibold text-cyan-300 font-mono">{leg.targetSpeedKnots} kn</td>
                            <td className="p-2 text-right font-mono text-slate-300">
                              {Math.floor(leg.legAllowanceSec / 60)}m {leg.legAllowanceSec % 60}s
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  <div className="mt-4 flex justify-between items-center text-xs text-slate-300 bg-slate-900/80 p-3 rounded-lg border border-slate-700 flex-wrap gap-2">
                    <div>
                      Distanza Totale Percorso:{' '}
                      <strong className="text-cyan-400 font-mono">
                        {constructedLegs.reduce((a, b) => a + b.distanceNm, 0).toFixed(2)} NM
                      </strong>
                    </div>
                    <div>
                      Tempo Teorico Totale VPP:{' '}
                      <strong className="text-emerald-400 font-mono">
                        {formatTime(constructedLegs.reduce((a, b) => a + b.legAllowanceSec, 0))}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* ================================================================= */}
        {/* GRAFICI TEMPORALI CON CURVE SPLINE E TOOLTIP INTERATTIVO */}
        {/* ================================================================= */}
        {simulationResult && !isSimulating && (
          <>
            <section className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              {[
                { label: 'Fattore Meteo Medio', value: simulationResult.summary.avgWeatherFactor?.toFixed(4), color: 'text-cyan-400' },
                { label: 'Vento Minimo', value: `${simulationResult.summary.minWindSpeed} kn`, color: 'text-blue-400' },
                { label: 'Vento Massimo', value: `${simulationResult.summary.maxWindSpeed} kn`, color: 'text-orange-400' },
                { label: 'Velocità Media Barca', value: `${simulationResult.summary.avgBoatSpeed} kn`, color: 'text-emerald-400' },
              ].map((stat) => (
                <div key={stat.label} className="bg-slate-800 p-4 rounded-xl border border-slate-700">
                  <p className="text-xs text-slate-500 uppercase">{stat.label}</p>
                  <p className={`text-2xl font-bold font-mono ${stat.color}`}>{stat.value}</p>
                </div>
              ))}
            </section>

            <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
              {/* Grafico Comparativo: Velocità Barca vs VMG */}
              <InteractiveSmoothChart
                data={getChartData('boatSpeed')}
                compareData={getChartData('vmg')}
                compareTitle="VMG"
                compareColor="#a855f7"
                title="Velocità Barca vs VMG Target"
                unit="kn"
                color="#f59e0b"
                height={260}
              />

              {/* Evoluzione Vento */}
              <InteractiveSmoothChart
                data={getChartData('windSpeed')}
                title="Evoluzione Vento (TWS)"
                unit="kn"
                color="#3b82f6"
                height={260}
              />

              {/* Weather Factor */}
              <InteractiveSmoothChart
                data={getChartData('weatherFactor')}
                title="Fattore Meteo Dinamico (WRS)"
                unit=""
                color="#10b981"
                height={260}
              />

              {/* PET Analysis Comparata */}
              <InteractiveSmoothChart
                data={simulationResult.snapshots.map((s) => s.individualPET)}
                compareData={simulationResult.snapshots.map((s) => s.referencePET)}
                compareTitle="Riferimento"
                compareColor="#22d3ee"
                title="Performance Efficiency Time (PET)"
                unit="s"
                color="#ef4444"
                height={260}
              />
            </section>

            {/* Tabella Dettagliata Telemetria */}
            <section className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-xl">
              <h2 className="text-lg font-semibold mb-4 text-cyan-300">Dettaglio Snapshot di Telemetria</h2>
              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="sticky top-0 bg-slate-800">
                    <tr className="border-b border-slate-700 text-slate-400">
                      <th className="p-2">#</th>
                      <th className="p-2">Tempo</th>
                      <th className="p-2">Vento (kn)</th>
                      <th className="p-2">TWD (°)</th>
                      <th className="p-2">Fattore Meteo</th>
                      <th className="p-2">Vel. Barca (kn)</th>
                      <th className="p-2">VMG (kn)</th>
                      <th className="p-2">PET(s)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {simulationResult.snapshots.map((snapshot, idx) => (
                      <tr key={idx} className="border-b border-slate-700/50 hover:bg-slate-700/30 transition-colors font-mono">
                        <td className="p-2 text-cyan-400 font-bold">{idx}</td>
                        <td className="p-2 font-sans">{formatTime(snapshot.elapsedTime)}</td>
                        <td className="p-2">{snapshot.windSpeed.toFixed(1)}</td>
                        <td className="p-2">{snapshot.windDirection}°</td>
                        <td className="p-2">{snapshot.weatherFactor.toFixed(4)}</td>
                        <td className="p-2 text-emerald-400 font-bold">{snapshot.boatSpeed.toFixed(2)}</td>
                        <td className="p-2 text-purple-400">{snapshot.vmg.toFixed(2)}</td>
                        <td className="p-2">{snapshot.individualPET.toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {!simulationResult && !isSimulating && (
          <div className="text-center py-16 bg-slate-800/50 rounded-xl border border-slate-700 border-dashed">
            <p className="text-slate-400 text-lg">
              Seleziona una regata e una barca iscritta per calcolare i parametri tattici e la risposta meteo
            </p>
          </div>
        )}
      </main>
    </div>
  );
};

export default TacticalDashboardPage;