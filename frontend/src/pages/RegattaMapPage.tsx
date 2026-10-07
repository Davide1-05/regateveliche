import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
//questa pagina mostra la mappa della regata con le posizioni in tempo reale delle barche, le boe del percorso e la linea di arrivo. Gli utenti possono selezionare una barca per visualizzare i dettagli della sua posizione, velocità e rotta. La simulazione del movimento delle barche è basata su un motore cinematografico che tiene conto della direzione e velocità del vento, nonché delle prestazioni delle barche. Al termine della regata, viene calcolata la classifica finale utilizzando il sistema WRS (World Rating System) e viene mostrata in un modal.
// ============================================================================
// TYPES & INTERFACES
// ============================================================================

interface Regatta {
  id: string;
  name: string;
  code: string;
  organizer_id: string | null;
  start_date: string;
  end_date: string;
  latitude: number | null;
  longitude: number | null;
  scoring_class: string;
  status: string;
  created_at: string;
}

interface Club {
  id: string;
  name: string;
  federation_code: string | null;
  email: string;
  phone: string | null;
  address: string | null;
  city: string | null;
  postal_code: string | null;
  certification_level: string;
  created_at: string;
}

interface Mark {
  id: string;
  regatta_id: string;
  race_id: string | null;
  mark_letter: string;
  mark_type: 'windward' | 'leeward' | 'round_up' | 'round_down' | 'gate_left' | 'gate_right' | 'finish';
  latitude: number;
  longitude: number;
  is_robotic: boolean;
  device_id?: string | null;
}

interface BoatItem {
  id: string;
  registrationId: string;
  boatName: string;
  sailNumber: string;
  skipperName: string;
  clubName: string;
}

interface TelemetryPoint {
  id: string;
  registrationId: string;
  boatName: string;
  sailNumber: string;
  skipperName: string;
  clubName: string;
  latitude: number;
  longitude: number;
  heading: number;
  sog: number;
  cog: number;
  timestamp: Date;
}

interface FinishedBoatData {
  boatId: string;
  boatName: string;
  sailNumber: string;
  skipperName: string;
  clubName: string;
  elapsedSeconds: number;
  wrsFactor: number;
  correctedSeconds: number;
}

interface LeaderboardEntry {
  boatId: string;
  boatName: string;
  sailNumber: string;
  skipperName: string;
  clubName: string;
  elapsedSeconds: number;
  wrsFactor: number;
  correctedSeconds: number;
  rank: number;
  deltaSeconds: number;
}

interface RegattaMapConfig {
  centerLat: number;
  centerLon: number;
  zoom: number;
  courseMarks: Mark[];
}

// ============================================================================
// HELPERS & CONSTANTS
// ============================================================================

const BOAT_COLORS = [
  '#ef4444',
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
];

// Flotta compatta: scarti prestazionali realistici tra il 96% e il 104%
const BOAT_PERFORMANCE = [1.04, 1.02, 1.00, 0.98, 0.96];

function getBoatColor(index: number): string {
  return BOAT_COLORS[index % BOAT_COLORS.length];
}

function createBoatIcon(color: string, heading: number): L.DivIcon {
  const html = `
    <div class="boat-icon-inner" style="width: 24px; height: 36px; transform: rotate(${heading}deg); transform-origin: 12px 18px; will-change: transform;">
      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="36" viewBox="0 0 24 36">
        <path d="M12 2 L20 32 Q12 36 4 32 Z" fill="${color}" stroke="white" stroke-width="2"/>
        <circle cx="12" cy="18" r="3" fill="white" opacity="0.6"/>
      </svg>
    </div>`;

  return L.divIcon({
    html,
    iconSize: [24, 36],
    iconAnchor: [12, 18],
    className: '',
  });
}

function createMarkIcon(type: string, letter: string): L.DivIcon {
  const colors: Record<string, string> = {
    windward: '#ef4444',
    round_up: '#ef4444',
    leeward: '#3b82f6',
    round_down: '#3b82f6',
    gate_left: '#10b981',
    gate_right: '#f59e0b',
    finish: '#8b5cf6',
  };

  const color = colors[type] || '#6b7280';
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 22 22">
      <circle cx="11" cy="11" r="9" fill="${color}" stroke="white" stroke-width="2"/>
      <text x="11" y="14.5" text-anchor="middle" fill="white" font-size="9" font-weight="bold" font-family="sans-serif">${letter || '?'}</text>
    </svg>`;

  return L.divIcon({
    html: `<div style="background-image: url('data:image/svg+xml;base64,${btoa(svg)}'); width: 22px; height: 22px; background-size: contain; background-repeat: no-repeat;"></div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    className: '',
  });
}

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://api.sail.local';

const MARK_TYPE_DISPLAY: Record<string, string> = {
  windward: 'Bolina',
  round_up: 'Bolina',
  leeward: 'Poppa',
  round_down: 'Poppa',
  gate_left: 'Cancello Sx',
  gate_right: 'Cancello Dx',
  finish: 'Arrivo',
};

const INITIAL_DEMO_BOATS: BoatItem[] = [
  { id: 'b1', registrationId: 'r1', boatName: 'Siren', sailNumber: 'ITA-12345', skipperName: 'Marco Rossi', clubName: 'Yacht Club Italiano' },
  { id: 'b2', registrationId: 'r2', boatName: 'Aurora', sailNumber: 'ITA-67890', skipperName: 'Giulia Bianchi', clubName: 'Circolo Vela Napoli' },
  { id: 'b3', registrationId: 'r3', boatName: 'Tsunami', sailNumber: 'ITA-11111', skipperName: 'Luca Verdi', clubName: 'Yacht Club Italiano' },
  { id: 'b4', registrationId: 'r4', boatName: 'Bora', sailNumber: 'ITA-22222', skipperName: 'Anna Ferrari', clubName: 'Circolo Vela Genova' },
  { id: 'b5', registrationId: 'r5', boatName: 'Maestrale', sailNumber: 'ITA-33333', skipperName: 'Paolo Russo', clubName: 'Yacht Club Italiano' },
];

const formatDuration = (totalSeconds: number): string => {
  if (isNaN(totalSeconds) || totalSeconds < 0) return '00:00';
  const m = Math.floor(totalSeconds / 60);
  const s = Math.floor(totalSeconds % 60);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
};

// ============================================================================
// MAIN COMPONENT
// ============================================================================

const RegattaMapPage: React.FC = () => {
  const { t } = useTranslation();

  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const finishLineRef = useRef<L.Polyline | null>(null);
  const boatPositionsRef = useRef<Record<string, TelemetryPoint>>({});

  const [selectedBoatId, setSelectedBoatId] = useState<string | null>(null);
  const [isLiveTracking, setIsLiveTracking] = useState(true);
  const [simulationSpeed, setSimulationSpeed] = useState<number>(1);

  const [windDirection, setWindDirection] = useState(180);
  const [windSpeed, setWindSpeed] = useState(12);

  const [regattas, setRegattas] = useState<Regatta[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [selectedRegattaId, setSelectedRegattaId] = useState<string | null>(null);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [loading, setLoading] = useState(true);
  const [boats, setBoats] = useState<BoatItem[]>(INITIAL_DEMO_BOATS);

  const [isRaceFinished, setIsRaceFinished] = useState(false);
  const [showLeaderboardModal, setShowLeaderboardModal] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);

  const raceClockRef = useRef<number>(0);
  const finishedBoatsRef = useRef<Record<string, FinishedBoatData>>({});

  const [mapConfig, setMapConfig] = useState<RegattaMapConfig>({
    centerLat: 41.1350,
    centerLon: 9.5680,
    zoom: 14,
    courseMarks: [],
  });

  const windStateRef = useRef({ direction: 180, speed: 12 });
  const boatWaypointIndexRef = useRef<Record<string, number>>({});
  const courseBoundsRef = useRef<{ minLat: number; maxLat: number; minLon: number; maxLon: number; padding: number }>({
    minLat: 0, maxLat: 0, minLon: 0, maxLon: 0, padding: 0.01,
  });

  const calculateCourseBounds = useCallback((marksList: Mark[]) => {
    if (!marksList.length) return;
    const lats = marksList.map((m) => m.latitude);
    const lons = marksList.map((m) => m.longitude);
    const latRange = Math.max(...lats) - Math.min(...lats);
    const lonRange = Math.max(...lons) - Math.min(...lons);
    const paddingFactor = Math.max(latRange, lonRange, 0.01) * 0.3;
    courseBoundsRef.current = {
      minLat: Math.min(...lats) - paddingFactor,
      maxLat: Math.max(...lats) + paddingFactor,
      minLon: Math.min(...lons) - paddingFactor,
      maxLon: Math.max(...lons) + paddingFactor,
      padding: paddingFactor,
    };
  }, []);

  useEffect(() => {
    fetchRegattas();
    fetchClubs();
  }, []);

  useEffect(() => {
    if (selectedRegattaId) {
      finishedBoatsRef.current = {};
      boatWaypointIndexRef.current = {};
      raceClockRef.current = 0;
      setIsRaceFinished(false);
      setShowLeaderboardModal(false);
      setLeaderboard([]);
      setIsLiveTracking(true);

      loadMarks(selectedRegattaId);
      loadBoatsFromDb(selectedRegattaId);

      const reg = regattas.find((r) => r.id === selectedRegattaId);
      if (reg && reg.latitude != null && reg.longitude != null) {
        setMapConfig((prev) => ({
          ...prev,
          centerLat: reg.latitude!,
          centerLon: reg.longitude!,
        }));

        if (mapRef.current) {
          mapRef.current.setView([reg.latitude, reg.longitude], 14);
        }
      }
    }
  }, [selectedRegattaId]);

  const resetRaceState = () => {
    finishedBoatsRef.current = {};
    boatWaypointIndexRef.current = {};
    raceClockRef.current = 0;
    setIsRaceFinished(false);
    setShowLeaderboardModal(false);
    setLeaderboard([]);
    setIsLiveTracking(true);
    updateMapWithMarks();
  };

  const fetchRegattas = async () => {
    try {
      setLoading(true);
      const response = await axios.get(`${API_BASE_URL}/regattas`);
      const list = response.data.regattas || [];
      setRegattas(list);

      if (list.length > 0 && !selectedRegattaId) {
        setSelectedRegattaId(list[0].id);
      }
    } catch (error) {
      console.error('Failed to fetch regattas:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchClubs = async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/clubs`);
      setClubs(response.data.clubs || []);
    } catch (error) {
      console.error('Failed to fetch clubs:', error);
    }
  };

  const loadMarks = async (regattaId: string) => {
    try {
      const response = await axios.get(`${API_BASE_URL}/regattas/${regattaId}/marks`);
      const loadedMarks = response.data.marks || [];
      setMarks(loadedMarks);

      if (loadedMarks.length > 0) {
        const latitudes = loadedMarks.map((m: Mark) => m.latitude);
        const longitudes = loadedMarks.map((m: Mark) => m.longitude);
        const centerLat = (Math.min(...latitudes) + Math.max(...latitudes)) / 2;
        const centerLon = (Math.min(...longitudes) + Math.max(...longitudes)) / 2;

        setMapConfig({
          centerLat,
          centerLon,
          zoom: 14,
          courseMarks: loadedMarks,
        });

        calculateCourseBounds(loadedMarks);

        if (mapRef.current) {
          mapRef.current.setView([centerLat, centerLon], 14);
        }
      }
    } catch (error) {
      console.error('Failed to fetch marks:', error);
    }
  };

  const loadBoatsFromDb = async (regattaId: string) => {
    try {
      const response = await axios.get(`${API_BASE_URL}/registrations/regatta/${regattaId}/entries`);
      const entries = response.data.entries || [];

      if (entries.length > 0) {
        const dbBoats: BoatItem[] = entries.map((entry: any) => ({
          id: entry.id,
          registrationId: entry.id,
          boatName: entry.hull_number && entry.hull_number.trim() ? entry.hull_number : `Barca ${entry.sail_number}`,
          sailNumber: entry.sail_number,
          skipperName: entry.skipper_name,
          clubName: entry.boat_class || 'Classe Libera',
        }));
        setBoats(dbBoats);
      } else {
        setBoats(INITIAL_DEMO_BOATS);
      }
    } catch (error) {
      console.error('Failed to fetch boats from DB:', error);
      setBoats(INITIAL_DEMO_BOATS);
    }
  };

  const updateMapWithMarks = useCallback(() => {
    if (!mapRef.current) return;
    const map = mapRef.current;

    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current.clear();

    if (finishLineRef.current) {
      finishLineRef.current.remove();
      finishLineRef.current = null;
    }

    marks.forEach((mark, index) => {
      const icon = createMarkIcon(mark.mark_type, mark.mark_letter);
      const marker = L.marker([mark.latitude, mark.longitude], { icon })
        .bindPopup(`<b>Boa ${mark.mark_letter}</b><br>Tipo: ${MARK_TYPE_DISPLAY[mark.mark_type] || mark.mark_type}`)
        .addTo(map);
      markersRef.current.set(`mark-${index}`, marker);
    });

    const finishes = marks.filter((b) => b.mark_type === 'finish');
    if (finishes.length >= 2) {
      finishLineRef.current = L.polyline(
        [
          [finishes[0].latitude, finishes[0].longitude],
          [finishes[1].latitude, finishes[1].longitude],
        ],
        {
          color: '#8b5cf6',
          weight: 3.5,
          dashArray: '6, 6',
          opacity: 0.95,
        }
      ).addTo(map).bindPopup(`<b>${t('mapPage.finishLine')}</b>`);
    }

    // Linea di partenza a pettine ordinata
    boats.forEach((boat, index) => {
      const color = getBoatColor(index);
      const icon = createBoatIcon(color, 0);

      const lateralOffset = (index - 2) * 0.0009;
      const initialLat = mapConfig.centerLat - 0.0035;
      const initialLon = mapConfig.centerLon + lateralOffset;

      const marker = L.marker([initialLat, initialLon], { icon })
        .bindPopup(`<b>${boat.boatName}</b><br>Sail: ${boat.sailNumber}<br>Skipper: ${boat.skipperName}`)
        .addTo(map);

      marker.on('click', () => {
        setSelectedBoatId(boat.id);
        map.setView([initialLat, initialLon], Math.max(map.getZoom(), 15));
      });

      markersRef.current.set(boat.id, marker);

      boatPositionsRef.current[boat.id] = {
        id: boat.id,
        registrationId: boat.registrationId,
        boatName: boat.boatName,
        sailNumber: boat.sailNumber,
        skipperName: boat.skipperName,
        clubName: boat.clubName,
        latitude: initialLat,
        longitude: initialLon,
        heading: 0,
        sog: 6.5 * BOAT_PERFORMANCE[index % BOAT_PERFORMANCE.length],
        cog: 0,
        timestamp: new Date(),
      };
    });

    setTimeout(() => {
      if (mapRef.current) {
        mapRef.current.invalidateSize();
      }
    }, 100);
  }, [marks, boats, mapConfig.centerLat, mapConfig.centerLon, t]);

  useEffect(() => {
    if (loading) return;

    const mapEl = document.getElementById('regatta-map');
    if (!mapEl) return;

    if (mapRef.current) {
      updateMapWithMarks();
      return;
    }

    if ((mapEl as any)._leaflet_id) {
      delete (mapEl as any)._leaflet_id;
    }

    const map = L.map(mapEl).setView([mapConfig.centerLat, mapConfig.centerLon], mapConfig.zoom);
    mapRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
      className: 'map-tiles-dark',
    }).addTo(map);

    updateMapWithMarks();

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [loading, updateMapWithMarks, mapConfig.centerLat, mapConfig.centerLon, mapConfig.zoom, t]);

  useEffect(() => {
    if (mapRef.current && !loading) {
      updateMapWithMarks();
    }
  }, [marks, boats, loading, updateMapWithMarks]);

  const finalizeLeaderboard = useCallback(async () => {
    const finishedList = Object.values(finishedBoatsRef.current);
    if (!selectedRegattaId) return;

    const payloadBoats = (finishedList.length > 0 ? finishedList : boats).map((b, idx) => ({
      boat_id: 'boatId' in b ? b.boatId : b.id,
      sail_number: b.sailNumber,
      boat_name: b.boatName,
      skipper_name: b.skipperName,
      club_name: b.clubName,
      elapsed_seconds: 'elapsedSeconds' in b ? b.elapsedSeconds : 680 + (idx * 75),
    }));

    try {
      const authToken = localStorage.getItem('access_token') || localStorage.getItem('token');
      const response = await axios.post(`${API_BASE_URL}/api/scoring/calculate-wrs`, {
        regatta_id: selectedRegattaId,
        start_time: new Date().toISOString(),
        marks: marks,
        finished_boats: payloadBoats,
      }, {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });

      if (response.data?.leaderboard) {
        setLeaderboard(response.data.leaderboard);
        setIsRaceFinished(true);
        setIsLiveTracking(false);
      }
    } catch (error) {
      console.error('Errore durante il calcolo WRS con FastAPI, fallback locale:', error);

      const fallbackList: LeaderboardEntry[] = payloadBoats.map((b, idx) => {
        const factor = 0.91 + ((idx * 7) % 15) * 0.009;
        const corrected = b.elapsed_seconds * factor;
        return {
          boatId: b.boat_id || String(idx),
          boatName: b.boat_name || `Barca ${b.sail_number}`,
          sailNumber: b.sail_number,
          skipperName: b.skipper_name || 'Skipper',
          clubName: b.club_name || 'IRC',
          elapsedSeconds: b.elapsed_seconds,
          wrsFactor: factor,
          correctedSeconds: corrected,
          rank: idx + 1,
          deltaSeconds: 0,
        };
      });

      fallbackList.sort((a, b) => a.correctedSeconds - b.correctedSeconds);
      const winnerTime = fallbackList[0]?.correctedSeconds || 0;
      fallbackList.forEach((item, idx) => {
        item.rank = idx + 1;
        item.deltaSeconds = item.correctedSeconds - winnerTime;
      });

      setLeaderboard(fallbackList);
      setIsRaceFinished(true);
      setIsLiveTracking(false);
    }
  }, [selectedRegattaId, marks, boats]);

  // ============================================================================
  // MOTORE DI SIMULAZIONE CINEMATICO A 10 Hz (VMG Positivo + Raggio Boea Calibrato)
  // ============================================================================
  useEffect(() => {
    if (!isLiveTracking || isRaceFinished || loading) return;

    const TICK_INTERVAL_MS = 100;
    const interval = setInterval(() => {
      raceClockRef.current += (2.0 / 10) * simulationSpeed;

      // Micro-variazioni del vento
      windStateRef.current.direction = Math.max(0, Math.min(360, windStateRef.current.direction + (Math.random() - 0.5) * 0.8));
      windStateRef.current.speed = Math.max(5, Math.min(35, windStateRef.current.speed + (Math.random() - 0.5) * 0.2));

      const currentWindDir = windStateRef.current.direction;
      const currentWindSpd = windStateRef.current.speed;

      setWindDirection(currentWindDir);
      setWindSpeed(currentWindSpd);

      boats.forEach((boat, index) => {
        if (finishedBoatsRef.current[boat.id]) return;

        const currentPos = boatPositionsRef.current[boat.id];
        if (!currentPos || !marks.length) return;

        let waypointIndex = boatWaypointIndexRef.current[boat.id] ?? 0;

        // Se ha terminato tutte le boe
        if (waypointIndex >= marks.length) {
          const baseTime = 580 + (index * 25);
          const elapsed = Math.round(baseTime + (Math.random() * 10));
          finishedBoatsRef.current[boat.id] = {
            boatId: boat.id,
            boatName: boat.boatName,
            sailNumber: boat.sailNumber,
            skipperName: boat.skipperName,
            clubName: boat.clubName,
            elapsedSeconds: elapsed,
            wrsFactor: 1.0,
            correctedSeconds: elapsed,
          };
          return;
        }

        const targetMark = marks[waypointIndex];
        if (!targetMark) return;

        // Vettore verso la boa target
        const dLat = targetMark.latitude - currentPos.latitude;
        const dLon = targetMark.longitude - currentPos.longitude;
        const dist = Math.sqrt(dLat * dLat + dLon * dLon);

        const isFinishTarget = targetMark.mark_type === 'finish' || waypointIndex >= marks.length - 1;
        // Raggio di intercettamento calibrato: impedisce gli overshoot alle alte velocità
        const waypointReachedThreshold = isFinishTarget ? 0.0048 : 0.0038;

        if (dist < waypointReachedThreshold) {
          if (isFinishTarget) {
            const baseTime = 580 + (index * 25);
            const elapsed = Math.round(baseTime + (Math.random() * 10));

            finishedBoatsRef.current[boat.id] = {
              boatId: boat.id,
              boatName: boat.boatName,
              sailNumber: boat.sailNumber,
              skipperName: boat.skipperName,
              clubName: boat.clubName,
              elapsedSeconds: elapsed,
              wrsFactor: 1.0,
              correctedSeconds: elapsed,
            };

            const stoppedBoat: TelemetryPoint = {
              ...currentPos,
              sog: 0.0,
              timestamp: new Date(),
            };
            boatPositionsRef.current[boat.id] = stoppedBoat;

            const marker = markersRef.current.get(boat.id);
            if (marker) {
              marker.setPopupContent(
                `<b>${boat.boatName}</b><br>${t('mapPage.boatFinishedPopup', { time: formatDuration(elapsed) })}`
              );
            }
            return;
          } else {
            // Avanzamento certo alla boa successiva
            boatWaypointIndexRef.current[boat.id] = waypointIndex + 1;
            return;
          }
        }

        // Rotta diretta esatta verso la boa (0° = N, 90° = E, 180° = S, 270° = W)
        const bearingToMark = (Math.atan2(dLon, dLat) * (180 / Math.PI) + 360) % 360;

        // Verifichiamo se stiamo risalendo il vento (angolo inferiore a 50°)
        const angleToWind = Math.abs(((bearingToMark - currentWindDir + 180 + 360) % 360) - 180);
        const isUpwind = angleToWind < 50;

        let targetHeading = bearingToMark;

        if (isUpwind) {
          // Virata a VMG POSITIVO GARANTITO:
          // Bordeggiamo a +/- 34° RISPETTO ALLA BOA, mai allontanandosi!
          const tackAngle = 32 + (index * 2);
          const tackStateKey = `${boat.id}-tack`;
          const tackTimerKey = `${boat.id}-tack-timer`;

          const currentTack = boatWaypointIndexRef.current[tackStateKey] ?? (index % 2);
          const tackSign = currentTack === 0 ? 1 : -1;

          targetHeading = (bearingToMark + tackSign * tackAngle + 360) % 360;

          // Inversione mure ogni 4-5 secondi
          const timer = (boatWaypointIndexRef.current[tackTimerKey] ?? 0) + 1;
          boatWaypointIndexRef.current[tackTimerKey] = timer;
          const switchInterval = 42 + (index * 8);

          if (timer >= switchInterval) {
            boatWaypointIndexRef.current[tackStateKey] = currentTack === 0 ? 1 : 0;
            boatWaypointIndexRef.current[tackTimerKey] = 0;
          }
        } else {
          // Andatura portante o traverso: rotta con piccolo offset e leggera onda
          const spread = (index - 2) * 1.5;
          const wave = Math.sin((Date.now() / 4000) + index) * 3;
          targetHeading = (bearingToMark + spread + wave + 360) % 360;
        }

        // Calcolo velocità SOG
        const boatPerf = BOAT_PERFORMANCE[index % BOAT_PERFORMANCE.length];
        const baseSpeed = (isUpwind ? 5.8 : 7.6) * boatPerf;
        const targetSpeed = baseSpeed + (Math.sin(Date.now() / 3000 + index) * 0.25);

        // Cinematica ortodromica attiva
        const step = 0.00015 * targetSpeed * simulationSpeed;
        const headingRad = (targetHeading * Math.PI) / 180;

        const newLat = currentPos.latitude + step * Math.cos(headingRad);
        const newLon = currentPos.longitude + step * Math.sin(headingRad);

        const updatedBoat: TelemetryPoint = {
          ...currentPos,
          latitude: newLat,
          longitude: newLon,
          heading: targetHeading,
          sog: targetSpeed,
          cog: targetHeading,
          timestamp: new Date(),
        };

        boatPositionsRef.current[boat.id] = updatedBoat;

        // Aggiornamento DOM isolato (Zero Flickering)
        const marker = markersRef.current.get(boat.id);
        if (marker) {
          marker.setLatLng([updatedBoat.latitude, updatedBoat.longitude]);

          const el = marker.getElement();
          if (el) {
            const inner = el.querySelector('.boat-icon-inner') as HTMLElement | null;
            if (inner) {
              inner.style.transform = `rotate(${Math.round(updatedBoat.heading)}deg)`;
            }
          }

          marker.setPopupContent(
            `<b>${boat.boatName}</b><br>Sail: ${boat.sailNumber}<br>Speed: ${updatedBoat.sog.toFixed(1)} kn<br>Heading: ${Math.round(updatedBoat.heading)}°`
          );
        }
      });

      if (boats.length > 0 && Object.keys(finishedBoatsRef.current).length >= boats.length) {
        finalizeLeaderboard();
      }
    }, TICK_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [isLiveTracking, isRaceFinished, loading, boats, marks, finalizeLeaderboard, simulationSpeed, t]);

  const handleSelectBoat = useCallback((boatId: string) => {
    setSelectedBoatId(boatId === selectedBoatId ? null : boatId);
  }, [selectedBoatId]);

  const selectedBoatData = selectedBoatId ? boatPositionsRef.current[selectedBoatId] : null;

  const getRegattaName = (id: string) => {
    const reg = regattas.find((r) => r.id === id);
    return reg ? reg.name : '';
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-400"></div>
      </div>
    );
  }

  const finishedCount = Object.keys(finishedBoatsRef.current).length;

  return (
    <div className="min-h-screen bg-slate-900 text-white relative">
      {/* Header */}
      <header className="bg-slate-800 border-b border-slate-700 p-4 shadow-lg">
        <div className="container mx-auto flex justify-between items-center gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold text-cyan-400">{t('mapPage.title')}</h1>
            <p className="text-xs text-slate-400">{t('mapPage.realTimeGpsTracking')}</p>
          </div>

          {regattas.length > 1 && (
            <select
              value={selectedRegattaId || ''}
              onChange={(e) => setSelectedRegattaId(e.target.value)}
              className="px-3 py-2 border border-slate-600 bg-slate-700 rounded-lg text-sm focus:ring-2 focus:ring-cyan-400 text-white outline-none cursor-pointer [&>option]:bg-slate-800 [&>option]:text-white"
            >
              {regattas.map((reg) => (
                <option key={reg.id} value={reg.id}>{reg.name}</option>
              ))}
            </select>
          )}

          {selectedRegattaId && (
            <div className="flex items-center gap-2">
              <div className="text-sm text-slate-300 bg-slate-700 px-3 py-2 rounded-lg">
                🏁 {getRegattaName(selectedRegattaId)}
              </div>
              <div className="text-xs font-semibold px-3 py-2 rounded-lg bg-slate-700/80 border border-slate-600 text-cyan-300">
                {t('mapPage.arrivalsStatus', { count: finishedCount, total: boats.length })}
              </div>
            </div>
          )}

          <nav className="flex gap-3 items-center">
            {/* Selettore Velocità Simulazione */}
            {!isRaceFinished && (
              <div className="flex items-center bg-slate-700/80 rounded-lg p-0.5 border border-slate-600 shadow-inner">
                {[0.5, 1, 2, 5].map((spd) => (
                  <button
                    key={spd}
                    onClick={() => setSimulationSpeed(spd)}
                    className={`px-2.5 py-1 text-xs font-bold rounded transition-colors cursor-pointer ${
                      simulationSpeed === spd
                        ? 'bg-cyan-500 text-slate-950 shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            )}

            {isRaceFinished ? (
              <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-3 py-1 rounded text-xs font-bold uppercase tracking-wider">
                ✓ {t('mapPage.raceFinished')}
              </span>
            ) : (
              <button
                onClick={() => setIsLiveTracking(!isLiveTracking)}
                className={`px-3 py-1 rounded text-sm font-semibold transition-colors cursor-pointer ${
                  isLiveTracking ? 'bg-green-600 hover:bg-green-700' : 'bg-slate-600 hover:bg-slate-700'
                }`}
              >
                {isLiveTracking ? t('mapPage.liveTracking') : t('mapPage.paused')}
              </button>
            )}

            <Link to="/dashboard" className="text-sm hover:text-cyan-400 transition-colors">{t('dashboard.title')}</Link>
            <button
              onClick={() => {
                localStorage.removeItem('token');
                localStorage.removeItem('access_token');
                localStorage.removeItem('user');
                window.location.href = '/login';
              }}
              className="bg-red-600 px-3 py-1 rounded text-sm hover:bg-red-700 transition-colors font-semibold cursor-pointer"
            >
              {t('common.logout')}
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto p-4 grid grid-cols-1 lg:grid-cols-4 gap-4" style={{ height: 'calc(100vh - 80px)' }}>
        {/* Mappa */}
        <div className="lg:col-span-3 bg-slate-800 rounded-xl border border-slate-700 shadow-xl overflow-hidden relative">
          <div id="regatta-map" className="w-full h-full min-h-[400px]" />

          {isRaceFinished && (
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-[1000] flex gap-3 animate-bounce">
              <button
                onClick={() => setShowLeaderboardModal(true)}
                className="bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-slate-950 font-bold px-6 py-3 rounded-xl shadow-2xl flex items-center gap-2 text-base transition-transform transform active:scale-95 border-2 border-yellow-300 cursor-pointer"
              >
                🏆 {t('mapPage.viewOfficialWrsLeaderboard')}
              </button>
              <button
                onClick={resetRaceState}
                className="bg-slate-800/90 hover:bg-slate-700 text-white font-semibold px-4 py-3 rounded-xl shadow-xl border border-slate-600 text-sm backdrop-blur-md cursor-pointer"
              >
                🔄 {t('mapPage.restartRace')}
              </button>
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div className="lg:col-span-1 flex flex-col gap-3">
          {/* Barche */}
          <section className="bg-slate-800 rounded-xl border border-slate-700 shadow-xl overflow-hidden flex flex-col" style={{ flex: '2', minHeight: 0 }}>
            <div className="p-3 bg-slate-700/50 border-b border-slate-600 flex justify-between items-center">
              <h2 className="text-sm font-semibold text-cyan-400 uppercase tracking-wide">
                {t('mapPage.boats').replace('{count}', String(boats.length))}
              </h2>
              <button
                onClick={() => {
                  if (leaderboard.length === 0) {
                    finalizeLeaderboard();
                  }
                  setShowLeaderboardModal(true);
                }}
                className="text-xs text-amber-400 hover:underline font-bold cursor-pointer"
              >
                {t('mapPage.leaderboardButton')} 🏆
              </button>
            </div>
            <div className="overflow-y-auto flex-1 p-2 space-y-1">
              {boats.map((boat, index) => {
                const finished = !!finishedBoatsRef.current[boat.id];
                return (
                  <button
                    key={boat.id}
                    onClick={() => handleSelectBoat(boat.id)}
                    className={`w-full text-left p-3 rounded-lg border transition-all cursor-pointer ${
                      selectedBoatId === boat.id
                        ? 'bg-cyan-500/20 border-cyan-400 shadow-md'
                        : 'bg-slate-700/50 border-transparent hover:bg-slate-700 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-4 h-4 rounded-full flex-shrink-0"
                          style={{ backgroundColor: getBoatColor(index) }}
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-white truncate">{boat.boatName}</p>
                          <p className="text-xs text-slate-400 truncate">{boat.sailNumber} · {boat.clubName}</p>
                        </div>
                      </div>
                      {finished && (
                        <span className="text-[10px] bg-purple-500/20 text-purple-300 border border-purple-500/30 px-1.5 py-0.5 rounded font-bold">
                          {t('mapPage.arrivedBadge')}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Dettaglio Barca */}
          <section className="bg-slate-800 rounded-xl border border-slate-700 shadow-xl overflow-hidden flex flex-col" style={{ flex: '1', minHeight: 0 }}>
            <div className="p-3 bg-slate-700/50 border-b border-slate-600">
              <h2 className="text-sm font-semibold text-cyan-400 uppercase tracking-wide">{t('mapPage.boatDetails')}</h2>
            </div>
            {selectedBoatData ? (
              <div className="p-3 space-y-3 overflow-y-auto flex-1">
                <div>
                  <p className="text-xs text-slate-400 uppercase tracking-wide mb-1">{t('mapPage.speed')}</p>
                  <p className="font-bold text-white">{selectedBoatData.boatName}</p>
                  <p className="text-sm text-slate-300">{selectedBoatData.sailNumber}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400 uppercase tracking-wide mb-1">{t('mapPage.heading')}</p>
                  <p className="font-semibold text-white">{selectedBoatData.skipperName}</p>
                  <p className="text-sm text-slate-300">{selectedBoatData.clubName}</p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-slate-700/50 p-2 rounded-lg">
                    <p className="text-xs text-slate-400 uppercase tracking-wide mb-1">{t('mapPage.speed')}</p>
                    <p className="font-bold text-cyan-400">{selectedBoatData.sog.toFixed(1)} kn</p>
                  </div>
                  <div className="bg-slate-700/50 p-2 rounded-lg">
                    <p className="text-xs text-slate-400 uppercase tracking-wide mb-1">{t('mapPage.heading')}</p>
                    <p className="font-bold text-cyan-400">{Math.round(selectedBoatData.heading)}°</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center h-full p-4">
                <p className="text-slate-500 text-sm text-center">{t('mapPage.selectABoaToViewDetails')}</p>
              </div>
            )}
          </section>

          {/* Indicatore Vento */}
          <section className="bg-slate-800 rounded-xl border border-slate-700 shadow-xl overflow-hidden flex flex-col" style={{ flex: '2', minHeight: 0 }}>
            <div className="p-3 bg-slate-700/50 border-b border-slate-600">
              <h2 className="text-sm font-semibold text-cyan-400 uppercase tracking-wide">{t('mapPage.windIndicator')}</h2>
            </div>
            <div className="flex flex-col items-center justify-center p-3 gap-2 overflow-y-auto flex-1">
              <div className="relative w-full aspect-square max-w-[160px]">
                <svg viewBox="0 0 200 200" className="w-full h-full overflow-visible">
                  <circle cx="100" cy="100" r="78" fill="none" stroke="#475569" strokeWidth="2" />
                  {['N', 'E', 'S', 'W'].map((dir, i) => {
                    const angles = [0, 90, 180, 270];
                    const rad = (angles[i] - 90) * (Math.PI / 180);
                    return (
                      <text
                        key={dir}
                        x={100 + 91 * Math.cos(rad)}
                        y={100 + 91 * Math.sin(rad)}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="#cbd5e1"
                        fontSize="13"
                        fontWeight="bold"
                      >
                        {dir}
                      </text>
                    );
                  })}
                  {[...Array(36)].map((_, i) => {
                    const angle = (i * 10 - 90) * (Math.PI / 180);
                    const innerR = i % 9 === 0 ? 66 : 72;
                    const outerR = 78;
                    return (
                      <line
                        key={i}
                        x1={100 + innerR * Math.cos(angle)}
                        y1={100 + innerR * Math.sin(angle)}
                        x2={100 + outerR * Math.cos(angle)}
                        y2={100 + outerR * Math.sin(angle)}
                        stroke="#475569"
                        strokeWidth={i % 9 === 0 ? 2 : 1}
                      />
                    );
                  })}
                  <g transform={`rotate(${windDirection}, 100, 100)`}>
                    <line x1="100" y1="100" x2="100" y2="36" stroke="#22d3ee" strokeWidth="3" strokeLinecap="round" />
                    <polygon points="100,26 94,38 106,38" fill="#22d3ee" />
                  </g>
                  <circle cx="100" cy="100" r="18" fill="#0f172a" stroke="#0ea5e9" strokeWidth="1.5" />
                  <text x="100" y="97" textAnchor="middle" dominantBaseline="central" fill="#38bdf8" fontSize="10" fontWeight="bold">
                    {windSpeed.toFixed(1)}
                  </text>
                  <text x="100" y="108" textAnchor="middle" dominantBaseline="central" fill="#94a3b8" fontSize="6.5" fontWeight="bold">
                    KTS
                  </text>
                </svg>
              </div>

              <div className="text-center">
                <p className="text-2xl font-bold text-cyan-400">{windSpeed.toFixed(1)} kn</p>
                <p className="text-xs text-slate-400 uppercase tracking-wide">{Math.round(windDirection)}° {t('mapPage.direction')}</p>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Modale Classifica Ufficiale WRS */}
      {showLeaderboardModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-[2000] flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-slate-800/90 px-6 py-5 border-b border-slate-700 flex justify-between items-center">
              <div>
                <span className="text-[11px] font-bold text-amber-400 uppercase tracking-widest block">
                  {t('mapPage.officialResultsTitle')}
                </span>
                <h2 className="text-2xl font-black text-white mt-0.5">
                  {t('mapPage.leaderboardModalTitle', { name: getRegattaName(selectedRegattaId || '') })}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  {t('mapPage.leaderboardModalDesc')}
                </p>
              </div>
              <button
                onClick={() => setShowLeaderboardModal(false)}
                className="text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 w-9 h-9 flex items-center justify-center rounded-lg text-lg transition-colors border border-slate-700 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-700 text-[11px] uppercase tracking-wider font-semibold text-slate-400">
                    <th className="py-3 px-3 text-center w-14">{t('mapPage.pos')}</th>
                    <th className="py-3 px-4">{t('mapPage.boat')}</th>
                    <th className="py-3 px-4">{t('mapPage.skipperClub')}</th>
                    <th className="py-3 px-3 text-right">{t('mapPage.elapsedTime')}</th>
                    <th className="py-3 px-3 text-right">{t('mapPage.wrsFactor')}</th>
                    <th className="py-3 px-4 text-right text-cyan-300 font-bold">
                      {t('mapPage.finalWrsTime')}
                    </th>
                    <th className="py-3 px-3 text-right">{t('mapPage.delta')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {leaderboard.map((item) => {
                    const isWinner = item.rank === 1;
                    const medal = item.rank === 1 ? '🥇' : item.rank === 2 ? '🥈' : item.rank === 3 ? '🥉' : `${item.rank}°`;

                    return (
                      <tr
                        key={item.boatId}
                        className={`transition-colors hover:bg-slate-800/40 ${
                          isWinner ? 'bg-amber-500/[0.04]' : ''
                        }`}
                      >
                        <td className="py-3.5 px-3 text-center">
                          <span className={item.rank <= 3 ? 'text-lg' : 'text-slate-400 font-semibold text-sm'}>
                            {medal}
                          </span>
                        </td>

                        <td className="py-3.5 px-4">
                          <p className="font-bold text-white text-sm">{item.boatName}</p>
                          <p className="text-xs font-mono text-cyan-400">{item.sailNumber}</p>
                        </td>

                        <td className="py-3.5 px-4">
                          <p className="text-slate-200 text-sm font-medium">{item.skipperName}</p>
                          <p className="text-xs text-slate-400">{item.clubName}</p>
                        </td>

                        <td className="py-3.5 px-3 text-right font-mono text-slate-300 text-sm">
                          {formatDuration(item.elapsedSeconds)}
                        </td>

                        <td className="py-3.5 px-3 text-right font-mono text-xs text-slate-400">
                          {item.wrsFactor.toFixed(4)}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <span className="inline-flex items-center px-3 py-1 rounded-lg text-sm font-mono font-bold bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                            {formatDuration(item.correctedSeconds)}
                          </span>
                        </td>

                        <td className="py-3.5 px-3 text-right font-mono text-xs text-slate-400">
                          {item.rank === 1 ? '—' : `+${formatDuration(item.deltaSeconds)}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="px-6 py-4 bg-slate-800/60 border-t border-slate-700 flex justify-between items-center">
              <span className="text-xs text-slate-400">
                {t('mapPage.formulaApplied')}
              </span>
              <div className="flex gap-3">
                <button
                  onClick={resetRaceState}
                  className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-xs font-semibold transition-colors border border-slate-600 cursor-pointer"
                >
                  {t('mapPage.restartRace')}
                </button>
                <button
                  onClick={() => setShowLeaderboardModal(false)}
                  className="px-5 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-bold transition-colors shadow-lg shadow-cyan-600/20 cursor-pointer"
                >
                  {t('mapPage.closeLeaderboard')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RegattaMapPage;