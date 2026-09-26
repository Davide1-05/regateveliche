import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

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

// ============================================================================
// API SERVICE & AUTH HELPER
// ============================================================================

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';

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
  try {
    const response = await fetch(`${API_BASE}/registrations/regatta/${regattaId}/entries`, {
      headers: getAuthHeaders(),
    });
    if (response.ok) {
      const data = await response.json();
      const entries = data.entries || [];
      return entries.map((e: any) => ({
        id: e.id,
        sailNumber: e.sail_number,
        boatClass: e.boat_class || 'Libera',
        skipperName: e.skipper_name,
        hullNumber: e.hull_number || '',
        crewCount: e.crew_count || 0,
        crewNames: (e.crew_members || []).map((c: any) => c.name),
        status: e.status || 'confirmed',
      }));
    }
  } catch (error) {
    console.warn('Fallback a /api/tactical/boats...', error);
  }

  const fallbackRes = await fetch(`${API_BASE}/api/tactical/boats?regatta_id=${regattaId}`, {
    headers: getAuthHeaders(),
  });
  if (!fallbackRes.ok) throw new Error('Failed to fetch boats');
  const fbData = await fallbackRes.json();
  return fbData.boats || [];
}

async function fetchWeatherPresets(): Promise<WeatherPreset[]> {
  const response = await fetch(`${API_BASE}/api/tactical/weather/preset`, {
    headers: getAuthHeaders(),
  });
  if (!response.ok) throw new Error('Failed to fetch presets');
  const data = await response.json();
  return data.presets || [];
}

// ============================================================================
// CHART COMPONENTS
// ============================================================================

interface ChartProps {
  data: number[];
  labels?: string[];
  height?: number;
  color?: string;
  title: string;
  unit?: string;
}

const SimpleLineChart: React.FC<ChartProps> = ({ data, height = 200, color = '#06b6d4', title, unit }) => {
  if (!data.length) return <div className="h-[200px] flex items-center justify-center text-slate-500">No data</div>;

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;

  const width = 600;
  const padding = { top: 30, right: 20, bottom: 40, left: 50 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;

  const points = data.map((value, index) => {
    const x = padding.left + (index / (data.length - 1)) * chartWidth;
    const y = padding.top + chartHeight - ((value - min) / range) * chartHeight;
    return `${x},${y}`;
  }).join(' ');

  return (
    <div className="bg-slate-800/50 rounded-lg p-4 border border-slate-700">
      <h3 className="text-sm font-semibold text-cyan-300 mb-2">
        {title} {unit && <span className="text-xs text-slate-400">({unit})</span>}
      </h3>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padding.top + chartHeight * (1 - ratio);
          return (
            <g key={ratio}>
              <line x1={padding.left} y1={y} x2={width - padding.right} y2={y} stroke="#334155" strokeWidth="0.5" />
              <text x={padding.left - 5} y={y + 4} textAnchor="end" fill="#64748b" fontSize="9">
                {(min + range * ratio).toFixed(1)}
              </text>
            </g>
          );
        })}

        <polyline points={points} fill="none" stroke={color} strokeWidth="2" />

        {data.map((value, index) => {
          const x = padding.left + (index / (data.length - 1)) * chartWidth;
          const y = padding.top + chartHeight - ((value - min) / range) * chartHeight;
          return <circle key={index} cx={x} cy={y} r="2" fill={color} />;
        })}

        {[0, 0.5, 1].map((ratio) => {
          const x = padding.left + ratio * chartWidth;
          const timeSec = Math.round((data.length - 1) * ratio);
          const mins = Math.floor(timeSec / 60);
          return (
            <text key={ratio} x={x} y={height - 5} textAnchor="middle" fill="#64748b" fontSize="9">
              {mins}m
            </text>
          );
        })}
      </svg>
    </div>
  );
};

// ============================================================================
// MAIN COMPONENT
// ============================================================================

const TacticalDashboardPage: React.FC = () => {
  const { t } = useTranslation();

  const [regattas, setRegattas] = useState<Regatta[]>([]);
  const [selectedRegattaId, setSelectedRegattaId] = useState<string>('');
  const [loadingRegattas, setLoadingRegattas] = useState(true);

  const [boats, setBoats] = useState<BoatInfo[]>([]);
  const [selectedBoatId, setSelectedBoatId] = useState<string>('');
  const [loadingBoats, setLoadingBoats] = useState(false);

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

  // Helper per tradurre dinamicamente i preset meteo provenienti dal backend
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
  }, [selectedRegattaId]);

  useEffect(() => {
    if (weatherPresets[selectedPreset]) {
      setWeather(weatherPresets[selectedPreset]);
    }
  }, [selectedPreset, weatherPresets]);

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

  const selectedBoat = boats.find((b) => b.id === selectedBoatId);
  const currentRegatta = regattas.find((r) => r.id === selectedRegattaId);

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
            <h1 className="text-2xl font-bold text-cyan-400">{t('tacticalPage.title', 'Comando Tattico')}</h1>
            <p className="text-xs text-slate-400">{t('tacticalPage.realTimeWrsAnalysis', 'Analisi Tattica WRS in Tempo Reale')}</p>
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
        {/* Control Panel */}
        <section className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-xl mb-6">
          <h2 className="text-lg font-semibold mb-4 text-cyan-300">{t('tacticalPage.tacticalSimulationControls', 'Controlli Simulazione Tattica')}</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            {/* 1. Selezione Regata */}
            <div>
              <label className="block text-sm text-slate-400 mb-2">{t('tacticalPage.selectRegatta', '1. Seleziona Regata')}</label>
              {loadingRegattas ? (
                <div className="text-slate-500 animate-pulse text-sm">{t('tacticalPage.loadingRegattas', 'Caricamento regate...')}</div>
              ) : (
                <select
                  value={selectedRegattaId}
                  onChange={(e) => setSelectedRegattaId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-white outline-none focus:ring-2 focus:ring-cyan-400 cursor-pointer"
                >
                  <option value="">{t('tacticalPage.chooseRegatta', '-- Scegli una regata --')}</option>
                  {regattas.map((reg) => (
                    <option key={reg.id} value={reg.id}>
                      {reg.name} ({reg.code})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* 2. Selezione Imbarcazione Filtrata per la Regata */}
            <div>
              <label className="block text-sm text-slate-400 mb-2">{t('tacticalPage.registeredBoat', '2. Barca Iscritta')}</label>
              {loadingBoats ? (
                <div className="text-slate-500 animate-pulse text-sm">{t('tacticalPage.loadingBoats', 'Caricamento barche...')}</div>
              ) : (
                <select
                  value={selectedBoatId}
                  onChange={(e) => setSelectedBoatId(e.target.value)}
                  disabled={boats.length === 0}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-white outline-none focus:ring-2 focus:ring-cyan-400 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {boats.length === 0 ? (
                    <option value="">{t('tacticalPage.noBoatsRegistered', 'Nessuna barca iscritta')}</option>
                  ) : (
                    <>
                      <option value="">{t('tacticalPage.chooseBoat', '-- Seleziona una barca --')}</option>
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

            {/* 3. Condizioni Meteo */}
            <div>
              <label className="block text-sm text-slate-400 mb-2">{t('tacticalPage.weatherConditions', '3. Condizioni Meteo')}</label>
              {loadingPresets ? (
                <div className="text-slate-500 animate-pulse text-sm">{t('common.loading', 'Caricamento...')}</div>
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

            {/* 4. Durata */}
            <div>
              <label className="block text-sm text-slate-400 mb-2">{t('tacticalPage.durationMin', '4. Durata (min)')}</label>
              <input
                type="number"
                value={config.durationMinutes}
                onChange={(e) => setConfig({ ...config, durationMinutes: parseInt(e.target.value) || 60 })}
                className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-white outline-none focus:ring-2 focus:ring-cyan-400"
                min="10"
                max="480"
              />
            </div>

            {/* 5. Pulsante Avvia / Stop */}
            <div className="flex items-end">
              {!isSimulating ? (
                <button
                  onClick={runFullSimulation}
                  disabled={!selectedBoatId || simulating}
                  className="w-full bg-cyan-600 hover:bg-cyan-700 disabled:bg-slate-700 disabled:cursor-not-allowed px-4 py-2 rounded font-semibold transition-colors shadow-md text-sm cursor-pointer"
                >
                  {simulating ? t('tacticalPage.calculating', 'Calcolo...') : t('tacticalPage.startSimulation', '▶ Avvia Simulazione')}
                </button>
              ) : (
                <button
                  onClick={() => stopRealTimeSimulation()}
                  className="w-full bg-red-600 hover:bg-red-700 px-4 py-2 rounded font-semibold transition-colors shadow-md text-sm cursor-pointer"
                >
                  {t('tacticalPage.stop', '⏹ Interrompi')}
                </button>
              )}
            </div>
          </div>

          {/* Progress Bar */}
          {isSimulating && (
            <div className="mt-4">
              <div className="w-full bg-slate-900 rounded-full h-2.5 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all duration-100"
                  style={{ width: `${simProgress}%` }}
                />
              </div>
              <p className="text-xs text-slate-400 mt-1">{t('tacticalPage.processingTacticalSteps', 'Elaborazione step tattici...')} {Math.round(simProgress)}%</p>
            </div>
          )}

          {/* Current Weather Display */}
          <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: t('tacticalPage.windSpeed', 'Velocità Vento'), value: `${weather.windSpeed}`, unit: 'kn' },
              { label: t('tacticalPage.windDirection', 'Direzione Vento'), value: `${weather.windDirection}`, unit: '°' },
              { label: t('tacticalPage.waveHeight', 'Altezza Onde'), value: `${weather.waveHeight}`, unit: 'm' },
              { label: t('tacticalPage.wavePeriod', 'Periodo Onde'), value: `${weather.wavePeriod}`, unit: 's' },
            ].map((item) => (
              <div key={item.label} className="bg-slate-900 p-3 rounded border border-slate-700">
                <p className="text-xs text-slate-500 uppercase">{item.label}</p>
                <p className="text-xl font-bold">{item.value} <span className="text-sm text-slate-400">{item.unit}</span></p>
              </div>
            ))}
          </div>
        </section>

        {/* Selected Boat Info */}
        {selectedBoat && (
          <section className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-xl mb-6">
            <h2 className="text-lg font-semibold mb-4 text-cyan-300">
              {t('tacticalPage.selectedBoat', 'Imbarcazione Selezionata')}: {selectedBoat.sailNumber}
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <div>
                <p className="text-xs text-slate-500 uppercase">{t('tacticalPage.class', 'Classe')}</p>
                <p className="font-semibold">{selectedBoat.boatClass}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase">{t('crewRoles.skipper', 'Skipper')}</p>
                <p className="font-semibold">{selectedBoat.skipperName}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase">{t('tacticalPage.hullId', 'Matricola / Scafo')}</p>
                <p className="font-semibold">{selectedBoat.hullNumber || 'N/D'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase">{t('tacticalPage.crew', 'Equipaggio')}</p>
                <p className="font-semibold">{selectedBoat.crewCount} {t('tacticalPage.members', 'membri')}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase">{t('tacticalPage.status', 'Stato')}</p>
                <p className="font-semibold text-emerald-400">
                  {t(`registrationStatus.${selectedBoat.status.toLowerCase()}`, selectedBoat.status)}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Simulation Results */}
        {simulationResult && !isSimulating && (
          <>
            {/* Summary Statistics */}
            <section className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              {[
                { label: t('tacticalPage.avgWeatherFactor', 'Fattore Meteo Medio'), value: simulationResult.summary.avgWeatherFactor?.toFixed(4), color: 'text-cyan-400' },
                { label: t('tacticalPage.minWind', 'Vento Minimo'), value: `${simulationResult.summary.minWindSpeed} kn`, color: 'text-blue-400' },
                { label: t('tacticalPage.maxWind', 'Vento Massimo'), value: `${simulationResult.summary.maxWindSpeed} kn`, color: 'text-orange-400' },
                { label: t('tacticalPage.avgBoatSpeed', 'Velocità Media Barca'), value: `${simulationResult.summary.avgBoatSpeed} kn`, color: 'text-emerald-400' },
              ].map((stat) => (
                <div key={stat.label} className="bg-slate-800 p-4 rounded-xl border border-slate-700">
                  <p className="text-xs text-slate-500 uppercase">{stat.label}</p>
                  <p className={`text-2xl font-bold ${stat.color}`}>{stat.value}</p>
                </div>
              ))}
            </section>

            {/* Charts */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
              <SimpleLineChart
                data={getChartData('windSpeed')}
                title={t('tacticalPage.windSpeedEvolution', 'Evoluzione Velocità Vento')}
                unit="kn"
                color="#3b82f6"
                height={250}
              />
              <SimpleLineChart
                data={getChartData('weatherFactor')}
                title={t('tacticalPage.weatherFactorWrs', 'Weather Factor (WRS)')}
                unit=""
                color="#10b981"
                height={250}
              />
              <SimpleLineChart
                data={getChartData('boatSpeed')}
                title={t('tacticalPage.boatSpeed', 'Velocità Imbarcazione')}
                unit="kn"
                color="#f59e0b"
                height={250}
              />
              <SimpleLineChart
                data={getChartData('vmg')}
                title={t('tacticalPage.vmg', 'VMG (Velocity Made Good)')}
                unit="kn"
                color="#8b5cf6"
                height={250}
              />
            </section>

            {/* PET Analysis */}
            <section className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-xl mb-6">
              <h2 className="text-lg font-semibold mb-4 text-cyan-300">{t('tacticalPage.petAnalysis', 'Analisi PET (Performance Efficiency Time)')}</h2>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <SimpleLineChart
                  data={simulationResult.snapshots.map((s) => s.individualPET)}
                  title={t('tacticalPage.individualPet', 'PET Individuale')}
                  unit="s"
                  color="#ef4444"
                  height={300}
                />
                <SimpleLineChart
                  data={simulationResult.snapshots.map((s) => s.referencePET)}
                  title={t('tacticalPage.referencePet', 'PET di Riferimento')}
                  unit="s"
                  color="#22d3ee"
                  height={300}
                />
              </div>
            </section>

            {/* Detailed Results Table */}
            <section className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-xl">
              <h2 className="text-lg font-semibold mb-4 text-cyan-300">{t('tacticalPage.telemetrySnapshotDetail', 'Dettaglio Snapshot di Telemetria')}</h2>
              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="sticky top-0 bg-slate-800">
                    <tr className="border-b border-slate-700 text-slate-400">
                      <th className="p-2">#</th>
                      <th className="p-2">{t('tacticalPage.time', 'Tempo')}</th>
                      <th className="p-2">{t('tacticalPage.windKn', 'Vento (kn)')}</th>
                      <th className="p-2">{t('tacticalPage.dirDeg', 'Dir (°)')}</th>
                      <th className="p-2">{t('tacticalPage.wxFactor', 'Fattore Wx')}</th>
                      <th className="p-2">{t('tacticalPage.boatSpeedKn', 'Vel. Barca (kn)')}</th>
                      <th className="p-2">{t('tacticalPage.vmgKn', 'VMG (kn)')}</th>
                      <th className="p-2">{t('tacticalPage.petSec', 'PET (s)')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {simulationResult.snapshots.map((snapshot, idx) => (
                      <tr key={idx} className="border-b border-slate-700/50 hover:bg-slate-700/30 transition-colors">
                        <td className="p-2 text-cyan-400 font-bold">{idx}</td>
                        <td className="p-2">{formatTime(snapshot.elapsedTime)}</td>
                        <td className="p-2">{snapshot.windSpeed.toFixed(1)}</td>
                        <td className="p-2">{snapshot.windDirection}°</td>
                        <td className="p-2">{snapshot.weatherFactor.toFixed(4)}</td>
                        <td className="p-2 text-emerald-400">{snapshot.boatSpeed.toFixed(2)}</td>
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

        {/* Placeholder quando non c'è simulazione attiva */}
        {!simulationResult && !isSimulating && (
          <div className="text-center py-16 bg-slate-800/50 rounded-xl border border-slate-700 border-dashed">
            <p className="text-slate-400 text-lg">
              {t('tacticalPage.selectPrompt', 'Seleziona una regata e una barca iscritta per calcolare i parametri tattici e la risposta meteo')}
            </p>
            <div className="mt-4 flex justify-center gap-2 text-sm text-slate-500 flex-wrap px-4">
              <span>{t('tacticalPage.step1', '1. Seleziona la regata')}</span>
              <span>→</span>
              <span>{t('tacticalPage.step2', "2. Scegli l'imbarcazione iscritta")}</span>
              <span>→</span>
              <span>{t('tacticalPage.step3', '3. Configura meteo e durata')}</span>
              <span>→</span>
              <span>{t('tacticalPage.step4', '4. Clicca su "Avvia Simulazione"')}</span>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default TacticalDashboardPage;