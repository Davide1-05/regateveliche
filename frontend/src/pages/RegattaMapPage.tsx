import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import axios from 'axios';
import { useTranslation } from 'react-i18next';

// Types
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
  mark_type: 'round_up' | 'round_down' | 'gate_left' | 'gate_right' | 'finish';
  latitude: number;
  longitude: number;
  is_robotic: boolean;
  device_id?: string | null;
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

interface RegattaMapConfig {
  centerLat: number;
  centerLon: number;
  zoom: number;
  courseMarks: Mark[];
}

// Boat color palette for map markers
const BOAT_COLORS = [
  '#ef4444', // red-500
  '#3b82f6', // blue-500
  '#10b981', // emerald-500
  '#f59e0b', // amber-500
  '#8b5cf6', // violet-500
];

function getBoatColor(index: number): string {
  return BOAT_COLORS[index % BOAT_COLORS.length];
}

// Custom boat marker icon
function createBoatIcon(color: string, heading: number): L.Icon<any> {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="36" viewBox="0 0 24 36">
      <g transform="rotate(${heading}, 12, 18)">
        <path d="M12 2 L20 32 Q12 36 4 32 Z" fill="${color}" stroke="white" stroke-width="2"/>
        <circle cx="12" cy="18" r="3" fill="white" opacity="0.5"/>
      </g>
    </svg>`;

  return L.divIcon({
    html: `<div style="background-image: url('data:image/svg+xml;base64,${btoa(svg)}'); width: 24px; height: 36px; background-size: contain; background-repeat: no-repeat;"></div>`,
    iconSize: [24, 36],
    iconAnchor: [12, 18],
    className: '',
  });
}

// Course mark marker icon
function createMarkIcon(type: string): L.Icon<any> {
  const colors: Record<string, string> = {
    round_up: '#ef4444',
    round_down: '#3b82f6',
    gate_left: '#10b981',
    gate_right: '#f59e0b',
    finish: '#8b5cf6',
  };

  const color = colors[type] || '#6b7280';
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20">
      <circle cx="10" cy="10" r="8" fill="${color}" stroke="white" stroke-width="2"/>
    </svg>`;

  return L.divIcon({
    html: `<div style="background-image: url('data:image/svg+xml;base64,${btoa(svg)}'); width: 20px; height: 20px; background-size: contain; background-repeat: no-repeat;"></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
    className: '',
  });
}

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

// Map mark type to display letter mapping
const MARK_TYPE_LETTERS: Record<string, string> = {
  windward: 'W',
  leeward: 'L',
  gate_left: 'A',
  gate_right: 'B',
  finish: 'F',
};

// Map database mark_type to display type
const MARK_TYPE_DISPLAY: Record<string, string> = {
  round_up: 'Windward',
  round_down: 'Leeward',
  gate_left: 'Gate Left',
  gate_right: 'Gate Right',
  finish: 'Finish',
};

const RegattaMapPage: React.FC = () => {
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const boatPositionsRef = useRef<Record<string, TelemetryPoint>>({});
  const [selectedBoatId, setSelectedBoatId] = useState<string | null>(null);
  const [isLiveTracking, setIsLiveTracking] = useState(true);

  // Wind state (direction in degrees, speed in knots) - synced with simulation via windStateRef
  const [windDirection, setWindDirection] = useState(180);
  const [windSpeed, setWindSpeed] = useState(12);

  // Regatta selection state
  const [regattas, setRegattas] = useState<Regatta[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [selectedRegattaId, setSelectedRegattaId] = useState<string | null>(null);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [loading, setLoading] = useState(true);

  // Map configuration state (loaded from database)
  const [mapConfig, setMapConfig] = useState<RegattaMapConfig>({
    centerLat: 41.1350,
    centerLon: 9.5680,
    zoom: 14,
    courseMarks: [],
  });

  // Reference zoom level at which boats move at "normal" speed
  const REFERENCE_ZOOM = 14;

  // Current map zoom level (for drift scaling)
  const currentZoomRef = useRef(14);

  // Simulated boat positions (derived from database registrations)
  const [simulatedBoats] = useState([
    { id: 'b1', registrationId: 'r1', boatName: 'Siren', sailNumber: 'ITA-12345', skipperName: 'Marco Rossi', clubName: 'Yacht Club Italiano' },
    { id: 'b2', registrationId: 'r2', boatName: 'Aurora', sailNumber: 'ITA-67890', skipperName: 'Giulia Bianchi', clubName: 'Circolo Vela Napoli' },
    { id: 'b3', registrationId: 'r3', boatName: 'Tsunami', sailNumber: 'ITA-11111', skipperName: 'Luca Verdi', clubName: 'Yacht Club Italiano' },
    { id: 'b4', registrationId: 'r4', boatName: 'Bora', sailNumber: 'ITA-22222', skipperName: 'Anna Ferrari', clubName: 'Circolo Vela Genova' },
    { id: 'b5', registrationId: 'r5', boatName: 'Maestrale', sailNumber: 'ITA-33333', skipperName: 'Paolo Russo', clubName: 'Yacht Club Italiano' },
  ]);

  // Wind simulation state (direction in degrees, speed in knots) - persists across regatta changes
  const windStateRef = useRef({ direction: 180, speed: 12 });

  // Course waypoint indices for each boat (boats follow marks in sequence as a race course)
  const boatWaypointIndexRef = useRef<Record<string, number>>({});

  // Course bounds calculated from marks (for keeping boats within the regatta area)
  const courseBoundsRef = useRef<{ minLat: number; maxLat: number; minLon: number; maxLon: number; padding: number }>({
    minLat: 0, maxLat: 0, minLon: 0, maxLon: 0, padding: 0.01,
  });

  // Calculate course bounds from marks
  const calculateCourseBounds = useCallback((marksList: Mark[]) => {
    if (!marksList.length) return;
    const lats = marksList.map((m) => m.latitude);
    const lons = marksList.map((m) => m.longitude);
    const latRange = Math.max(...lats) - Math.min(...lats);
    const lonRange = Math.max(...lons) - Math.min(...lons);
    const paddingFactor = Math.max(latRange, lonRange) * 0.3; // 30% padding around course
    courseBoundsRef.current = {
      minLat: Math.min(...lats) - paddingFactor,
      maxLat: Math.max(...lats) + paddingFactor,
      minLon: Math.min(...lons) - paddingFactor,
      maxLon: Math.max(...lons) + paddingFactor,
      padding: paddingFactor,
    };
  }, []);

  const { t } = useTranslation();

  // Fetch regattas and clubs on mount
  useEffect(() => {
    fetchRegattas();
    fetchClubs();
  }, []);

  // Load marks when a regatta is selected
  useEffect(() => {
    if (selectedRegattaId) {
      loadMarks(selectedRegattaId);
      const reg = regattas.find((r) => r.id === selectedRegattaId);
      if (reg && reg.latitude != null && reg.longitude != null) {
        setMapConfig({
          centerLat: reg.latitude,
          centerLon: reg.longitude,
          zoom: 14,
          courseMarks: marks,
        });
      }
    }
  }, [selectedRegattaId]);

  // Update map when marks change
  useEffect(() => {
    if (mapRef.current && selectedRegattaId) {
      updateMapWithMarks();
    }
  }, [marks]);

  const fetchRegattas = async () => {
    try {
      setLoading(true);
      const response = await axios.get(`${API_BASE_URL}/regattas`);
      setRegattas(response.data.regattas || []);
      
      // Auto-select the first regatta if none selected and regattas exist
      if (response.data.regattas?.length > 0 && !selectedRegattaId) {
        setSelectedRegattaId(response.data.regattas[0].id);
      }
    } catch (error: any) {
      console.error('Failed to fetch regattas:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchClubs = async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/clubs`);
      setClubs(response.data.clubs || []);
    } catch (error: any) {
      console.error('Failed to fetch clubs:', error);
    }
  };

  const loadMarks = async (regattaId: string) => {
    try {
      const response = await axios.get(`${API_BASE_URL}/regattas/${regattaId}/marks`);
      const loadedMarks = response.data.marks || [];
      setMarks(loadedMarks);
      
      // Update map config with marks bounds
      if (loadedMarks.length > 0) {
        const latitudes = loadedMarks.map((m: Mark) => m.latitude);
        const longitudes = loadedMarks.map((m: Mark) => m.longitude);
        setMapConfig({
          centerLat: (Math.min(...latitudes) + Math.max(...latitudes)) / 2,
          centerLon: (Math.min(...longitudes) + Math.max(...longitudes)) / 2,
          zoom: 14,
          courseMarks: loadedMarks,
        });
        
        // Calculate course bounds for keeping boats within the regatta area
        calculateCourseBounds(loadedMarks);
      }
    } catch (error: any) {
      console.error('Failed to fetch marks:', error);
    }
  };

  const updateMapWithMarks = () => {
    if (!mapRef.current || !selectedRegattaId) return;
    
    const map = mapRef.current;
    
    // Clear existing markers
    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current.clear();

    // Add course marks to the map
    marks.forEach((mark, index) => {
      const icon = createMarkIcon(mark.mark_type);
      const marker = L.marker([mark.latitude, mark.longitude], { icon })
        .bindPopup(`<b>Mark ${mark.mark_letter}</b><br>Type: ${MARK_TYPE_DISPLAY[mark.mark_type] || mark.mark_type}`)
        .addTo(map);
      markersRef.current.set(`mark-${index}`, marker);
    });

    // Add start line (simulated from first and last marks)
    if (marks.length >= 2) {
      const startMark = marks.find((m) => m.mark_letter === 'S' || m.mark_type === 'finish');
      const finishMark = marks.find((m) => m.mark_letter === 'F' || m.mark_type === 'finish');
      
      if (startMark && finishMark) {
        L.polyline(
          [[startMark.latitude, startMark.longitude], [finishMark.latitude, finishMark.longitude]],
          { color: '#fbbf24', weight: 3, dashArray: '10, 10' }
        ).addTo(map).bindPopup('<b>Start/Finish Line</b>');
      }
    }

    // Add boat markers with click handlers to update selected boat state
    simulatedBoats.forEach((boat, index) => {
      const color = getBoatColor(index);
      const icon = createBoatIcon(color, 180);
      const marker = L.marker([mapConfig.centerLat + (index * 0.002), mapConfig.centerLon + (index * 0.002)], { icon })
        .bindPopup(`<b>${boat.boatName}</b><br>Sail: ${boat.sailNumber}<br>Skipper: ${boat.skipperName}`)
        .addTo(map);

      marker.on('click', () => {
        setSelectedBoatId(boat.id);
        map.setView([mapConfig.centerLat + (index * 0.002), mapConfig.centerLon + (index * 0.002)], Math.max(map.getZoom(), 15));
      });

      markersRef.current.set(boat.id, marker);

      // Store initial position
      boatPositionsRef.current[boat.id] = {
        id: boat.id,
        registrationId: boat.registrationId,
        boatName: boat.boatName,
        sailNumber: boat.sailNumber,
        skipperName: boat.skipperName,
        clubName: boat.clubName,
        latitude: mapConfig.centerLat + (index * 0.002),
        longitude: mapConfig.centerLon + (index * 0.002),
        heading: 180 + (index * 10),
        sog: 6.5 + index,
        cog: 175 + (index * 5),
        timestamp: new Date(),
      };
    });

    setTimeout(() => {
      if (mapRef.current) {
        mapRef.current.invalidateSize();
      }
    }, 100);
  };

  // Initialize map and markers
  useEffect(() => {
    const mapEl = document.getElementById('regatta-map');
    if (!mapEl || mapRef.current) return;

    const map = L.map(mapEl).setView([mapConfig.centerLat, mapConfig.centerLon], mapConfig.zoom);
    mapRef.current = map;

    // Track zoom changes for drift scaling
    const updateZoom = () => {
      currentZoomRef.current = map.getZoom();
    };
    updateZoom();
    map.on('zoomend', updateZoom);

    // Add sea-colored tile layer (CartoDB Dark Matter for ocean-like appearance)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
      subdomains: 'abcd',
      maxZoom: 20,
    }).addTo(map);

    // Clear existing markers
    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current.clear();

    // Add course marks to the map
    marks.forEach((mark, index) => {
      const icon = createMarkIcon(mark.mark_type);
      const marker = L.marker([mark.latitude, mark.longitude], { icon })
        .bindPopup(`<b>Mark ${mark.mark_letter}</b><br>Type: ${MARK_TYPE_DISPLAY[mark.mark_type] || mark.mark_type}`)
        .addTo(map);
      markersRef.current.set(`mark-${index}`, marker);
    });

    // Add start line (simulated from first and last marks)
    if (marks.length >= 2) {
      const startMark = marks.find((m) => m.mark_letter === 'S' || m.mark_type === 'finish');
      const finishMark = marks.find((m) => m.mark_letter === 'F' || m.mark_type === 'finish');
      
      if (startMark && finishMark) {
        L.polyline(
          [[startMark.latitude, startMark.longitude], [finishMark.latitude, finishMark.longitude]],
          { color: '#fbbf24', weight: 3, dashArray: '10, 10' }
        ).addTo(map).bindPopup('<b>Start/Finish Line</b>');
      }
    }

    // Add boat markers with click handlers to update selected boat state
    simulatedBoats.forEach((boat, index) => {
      const color = getBoatColor(index);
      const icon = createBoatIcon(color, 180);
      const marker = L.marker([mapConfig.centerLat + (index * 0.002), mapConfig.centerLon + (index * 0.002)], { icon })
        .bindPopup(`<b>${boat.boatName}</b><br>Sail: ${boat.sailNumber}<br>Skipper: ${boat.skipperName}`)
        .addTo(map);

      marker.on('click', () => {
        setSelectedBoatId(boat.id);
        map.setView([mapConfig.centerLat + (index * 0.002), mapConfig.centerLon + (index * 0.002)], Math.max(map.getZoom(), 15));
      });

      markersRef.current.set(boat.id, marker);

      // Store initial position
      boatPositionsRef.current[boat.id] = {
        id: boat.id,
        registrationId: boat.registrationId,
        boatName: boat.boatName,
        sailNumber: boat.sailNumber,
        skipperName: boat.skipperName,
        clubName: boat.clubName,
        latitude: mapConfig.centerLat + (index * 0.002),
        longitude: mapConfig.centerLon + (index * 0.002),
        heading: 180 + (index * 10),
        sog: 6.5 + index,
        cog: 175 + (index * 5),
        timestamp: new Date(),
      };
    });

    setTimeout(() => {
      if (mapRef.current) {
        mapRef.current.invalidateSize();
      }
    }, 100);

    return () => {
      map.remove();
      mapRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marks]);

  // Simulate real-time GPS tracking updates and wind changes
  useEffect(() => {
    if (!isLiveTracking) return;

    const interval = setInterval(() => {
      // Update wind direction with gradual drift (±10° per tick) - only when not manually overridden
      windStateRef.current.direction = Math.max(0, Math.min(360, windStateRef.current.direction + (Math.random() - 0.5) * 20));
      // Update wind speed with gradual changes (±2 knots per tick) - only when not manually overridden
      windStateRef.current.speed = Math.max(1, Math.min(40, windStateRef.current.speed + (Math.random() - 0.5) * 4));

      const currentWindDir = windStateRef.current.direction;
      const currentWindSpd = windStateRef.current.speed;

      // Sync simulation state with React state for display in compass rose and UI controls
      setWindDirection(currentWindDir);
      setWindSpeed(currentWindSpd);

      simulatedBoats.forEach((boat, index) => {
        const currentPos = boatPositionsRef.current[boat.id];
        if (!currentPos || !marks.length) return;

        // Get the waypoint index for this boat (cycle through marks as a race course)
        let waypointIndex = boatWaypointIndexRef.current[boat.id] ?? 0;
        
        // Current target mark (waypoint)
        const targetMark = marks[waypointIndex % marks.length];
        if (!targetMark) return;

        // Distance to target mark in degrees (approximate)
        const dLat = targetMark.latitude - currentPos.latitude;
        const dLon = targetMark.longitude - currentPos.longitude;
        const distanceToTarget = Math.sqrt(dLat * dLat + dLon * dLon);

        // Check if boat has reached the waypoint (within ~0.005 degrees ≈ 500m)
        const waypointReachedThreshold = 0.005;
        if (distanceToTarget < waypointReachedThreshold) {
          // Move to next mark in sequence (lap completion when back at first mark)
          boatWaypointIndexRef.current[boat.id] = (waypointIndex + 1) % marks.length;
          return;
        }

        // Calculate bearing to target mark
        const bearingToTarget = Math.atan2(dLon, dLat) * (180 / Math.PI);

        // Maximum allowed drift distance from the target mark (~500m in degrees)
        const maxDriftDegrees = 0.004;

        // Sailing behavior: boats sail upwind in a zigzag pattern (tacking)
        // and downwind with broader turns. The wind direction affects the course.
        const windAngleFromHeading = ((currentWindDir - bearingToTarget + 360) % 360);
        
        // Determine if boat needs to tack or gybe based on wind angle
        const isUpwindLeg = windAngleFromHeading < 90 || windAngleFromHeading > 270;
        const isDownwindLeg = windAngleFromHeading > 90 && windAngleFromHeading < 270;

        // Target heading: steer toward the mark with some sailing constraints
        let targetHeading = bearingToTarget;

        if (isUpwindLeg) {
          // Upwind sailing: boats can only sail at ~45° to wind direction (tacking angle)
          const tackingAngle = 45 + Math.random() * 10; // Slight variation in tack angle
          
          // Choose which tack to be on (port or starboard)
          const currentTack = boatWaypointIndexRef.current[`${boat.id}-tack`] ?? 0;
          const tackOffset = currentTack === 0 ? tackingAngle : -tackingAngle;
          const preferredHeading = currentWindDir + tackOffset;

          // Check if we're on the correct tack to reach the mark
          const headingDiff = Math.abs(((preferredHeading - bearingToTarget + 360) % 360));
          
          if (headingDiff > 180) {
            targetHeading = preferredHeading;
          } else {
            // Try the other tack
            targetHeading = currentWindDir - tackOffset;
          }

          // Occasionally switch tacks for realism
          if (Math.random() < 0.02) {
            boatWaypointIndexRef.current[`${boat.id}-tack`] =
              ((boatWaypointIndexRef.current[`${boat.id}-tack`] ?? 0) + 1) % 2;
          }
        } else if (isDownwindLeg) {
          // Downwind sailing: broader turns, can gybe
          targetHeading = bearingToTarget;
          
          // Add some oscillation for realistic downwind sailing
          const oscillation = Math.sin(Date.now() / 8000 + index * 2) * 15;
          targetHeading += oscillation;
        }

        // Normalize heading
        targetHeading = ((targetHeading % 360) + 360) % 360;

        // Calculate speed based on point of sail and wind conditions
        const apparentWindAngle = Math.abs(((currentWindDir - currentPos.heading + 540) % 360) - 180);
        const isReaching = (apparentWindAngle > 40 && apparentWindAngle < 140);
        
        // Speed calculation based on wind conditions and sailing point of sail
        const windSpeedFactor = Math.pow(currentWindSpd / 10, 1.5);
        let baseSpeed: number;
        
        if (isReaching) {
          // Reaching is fastest point of sail
          baseSpeed = 7 + index * 0.3;
        } else if (apparentWindAngle < 40 || apparentWindAngle > 140) {
          // Close-hauled or running - slower
          baseSpeed = 4 + index * 0.2;
        } else {
          // Beam reach - moderate speed
          baseSpeed = 5.5 + index * 0.25;
        }

        const maxSpeed = isReaching ? 13 : 9;
        const targetSpeed = Math.min(maxSpeed, baseSpeed * windSpeedFactor + (Math.random() - 0.5) * 1);

        // Calculate new position based on heading and speed
        const headingRad = (targetHeading - 90) * (Math.PI / 180);

        // Scale movement by zoom level so boats stay in roughly the same screen position relative to marks.
        // Leaflet's zoom scale is 2^zoom (each level doubles resolution). At higher zoom, the same geographic
        // distance covers more pixels, so we reduce the geographic movement proportionally.
        const zoomScale = Math.pow(2, currentZoomRef.current - REFERENCE_ZOOM);
        const speedFactor = 0.00025 * targetSpeed / zoomScale;

        let newLat = currentPos.latitude + speedFactor * Math.cos(headingRad);
        let newLon = currentPos.longitude + speedFactor * Math.sin(headingRad);

        // Add slight leeway (boat slides sideways, especially upwind)
        const leewayAngle = isUpwindLeg ? 4 : 2;
        const cogDirection = targetHeading + (Math.random() > 0.5 ? leewayAngle : -leewayAngle);

        // Clamp boat position to prevent drifting too far from the target mark area.
        // This ensures boats stay within a bounded region around their waypoint,
        // simulating realistic sailing behavior where boats don't sail arbitrarily far off course.
        const driftLat = newLat - currentPos.latitude;
        const driftLon = newLon - currentPos.longitude;
        const totalDrift = Math.sqrt(driftLat * driftLat + driftLon * driftLon);
        
        if (totalDrift > maxDriftDegrees) {
          // Normalize the drift direction and scale to max allowed distance
          const normalizedScale = maxDriftDegrees / totalDrift;
          newLat = currentPos.latitude + driftLat * normalizedScale;
          newLon = currentPos.longitude + driftLon * normalizedScale;
        }

        // Also clamp position relative to the target mark itself: boats cannot sail past their waypoint.
        // They must approach it from behind, which is realistic for sailing (boats don't overshoot marks).
        const latDiffFromTarget = newLat - targetMark.latitude;
        const lonDiffFromTarget = newLon - targetMark.longitude;
        if (latDiffFromTarget * dLat < 0 || lonDiffFromTarget * dLon < 0) {
          // Boat would overshoot the mark — clamp to the mark's position
          newLat = targetMark.latitude + latDiffFromTarget * 0.5;
          newLon = targetMark.longitude + lonDiffFromTarget * 0.5;
        }

        // Update boat state with new position and heading
        const updatedBoat: TelemetryPoint = {
          ...currentPos,
          latitude: newLat,
          longitude: newLon,
          heading: targetHeading + (Math.random() - 0.5) * 2, // Slight heading variation
          sog: targetSpeed,
          cog: cogDirection,
          timestamp: new Date(),
        };

        boatPositionsRef.current[boat.id] = updatedBoat;

        // Update map marker position and appearance
        const marker = markersRef.current.get(boat.id);
        if (marker) {
          const color = getBoatColor(index);
          const icon = createBoatIcon(color, updatedBoat.heading);
          marker.setIcon(icon);
          marker.setLatLng([updatedBoat.latitude, updatedBoat.longitude]);
          marker.setPopupContent(
            `<b>${boat.boatName}</b><br>Sail: ${boat.sailNumber}<br>Speed: ${updatedBoat.sog.toFixed(1)} kn<br>Heading: ${Math.round(updatedBoat.heading)}°`
          );
        }

        // Refresh selected boat display if this is the currently selected boat
        if (selectedBoatId === boat.id) {
          setSelectedBoatId(null);
          setTimeout(() => setSelectedBoatId(boat.id), 10);
        }
      });
    }, 2000);

    return () => clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLiveTracking, selectedBoatId]);

  const handleSelectBoat = useCallback((boatId: string) => {
    setSelectedBoatId(boatId === selectedBoatId ? null : boatId);
  }, [selectedBoatId]);

  const selectedBoatData = selectedBoatId ? boatPositionsRef.current[selectedBoatId] : null;

  // Get regatta name by ID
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

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      {/* Header */}
      <header className="bg-slate-800 border-b border-slate-700 p-4 shadow-lg">
        <div className="container mx-auto flex justify-between items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-cyan-400">{t('mapPage.title')}</h1>
            <p className="text-xs text-slate-400">{t('mapPage.realTimeGpsTracking')}</p>
          </div>
          
          {/* Regatta Selector */}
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

          {/* Regatta Name Display */}
          {selectedRegattaId && (
            <div className="text-sm text-slate-300 bg-slate-700 px-3 py-2 rounded-lg">
              🏁 {getRegattaName(selectedRegattaId)}
            </div>
          )}

          <nav className="flex gap-4 items-center">
            <button
              onClick={() => setIsLiveTracking(!isLiveTracking)}
              className={`px-3 py-1 rounded text-sm font-semibold transition-colors ${
                isLiveTracking ? 'bg-green-600 hover:bg-green-700' : 'bg-slate-600 hover:bg-slate-700'
              }`}
            >
              {isLiveTracking ? t('mapPage.liveTracking') : t('mapPage.paused')}
            </button>
            <Link to="/dashboard" className="text-sm hover:text-cyan-400 transition-colors">{t('dashboard.title')}</Link>
            <button
              onClick={() => {
                localStorage.removeItem('token');
                localStorage.removeItem('access_token');
                localStorage.removeItem('user');
                window.location.href = '/login';
              }}
              className="bg-red-600 px-3 py-1 rounded text-sm hover:bg-red-700 transition-colors font-semibold"
            >
              {t('common.logout')}
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto p-4 grid grid-cols-1 lg:grid-cols-4 gap-4" style={{ height: 'calc(100vh - 80px)' }}>
        {/* Map Container */}
        <div className="lg:col-span-3 bg-slate-800 rounded-xl border border-slate-700 shadow-xl overflow-hidden">
          <div id="regatta-map" className="w-full h-full min-h-[400px]" />
        </div>

        {/* Sidebar */}
        <div className="lg:col-span-1 flex flex-col gap-3">
          {/* Boat List */}
          <section className="bg-slate-800 rounded-xl border border-slate-700 shadow-xl overflow-hidden flex flex-col" style={{ flex: '2', minHeight: 0 }}>
            <div className="p-3 bg-slate-700/50 border-b border-slate-600">
              <h2 className="text-sm font-semibold text-cyan-400 uppercase tracking-wide">
                {t('mapPage.boats').replace('{count}', String(simulatedBoats.length))}
              </h2>
            </div>
            <div className="overflow-y-auto flex-1 p-2 space-y-1">
              {simulatedBoats.map((boat, index) => (
                <button
                  key={boat.id}
                  onClick={() => handleSelectBoat(boat.id)}
                  className={`w-full text-left p-3 rounded-lg border transition-all ${
                    selectedBoatId === boat.id
                      ? 'bg-cyan-500/20 border-cyan-400 shadow-md'
                      : 'bg-slate-700/50 border-transparent hover:bg-slate-700 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="w-4 h-4 rounded-full flex-shrink-0"
                      style={{ backgroundColor: getBoatColor(index) }}
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">{boat.boatName}</p>
                      <p className="text-xs text-slate-400 truncate">{boat.sailNumber} · {boat.clubName}</p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Selected Boat Info */}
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
                <div className="bg-slate-700/50 p-2 rounded-lg">
                  <p className="text-xs text-slate-400 uppercase tracking-wide mb-1">{t('mapPage.position')}</p>
                  <p className="font-mono text-sm text-white">{selectedBoatData.latitude.toFixed(6)}, {selectedBoatData.longitude.toFixed(6)}</p>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center h-full p-4">
                <p className="text-slate-500 text-sm text-center">{t('mapPage.selectABoaToViewDetails')}</p>
              </div>
            )}
          </section>

          {/* Wind Indicator */}
          <section className="bg-slate-800 rounded-xl border border-slate-700 shadow-xl overflow-hidden flex flex-col" style={{ flex: '2', minHeight: 0 }}>
            <div className="p-3 bg-slate-700/50 border-b border-slate-600">
              <h2 className="text-sm font-semibold text-cyan-400 uppercase tracking-wide">{t('mapPage.windIndicator')}</h2>
            </div>
            <div className="flex flex-col items-center justify-center p-3 gap-2 overflow-y-auto flex-1">
              {/* Wind Compass Rose */}
              <div className="relative w-full aspect-square max-w-[160px]">
                <svg viewBox="0 0 200 200" className="w-full h-full overflow-visible">
                  {/* Outer circle - raggio a 78 con punti cardinali all'esterno */}
                  <circle cx="100" cy="100" r="78" fill="none" stroke="#475569" strokeWidth="2" />

                  {/* Compass directions - appena fuori dal cerchio (raggio 91) */}
                  {['N', 'E', 'S', 'W'].map((dir, i) => {
                    const angles = [0, 90, 180, 270];
                    const rad = (angles[i] - 90) * (Math.PI / 180);
                    const cx = 100 + 91 * Math.cos(rad);
                    const cy = 100 + 91 * Math.sin(rad);
                    return (
                      <text
                        key={dir}
                        x={cx}
                        y={cy}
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

                  {/* Tick marks interni */}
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

                  {/* Freccia direzione vento */}
                  <g transform={`rotate(${windDirection}, 100, 100)`}>
                    <line
                      x1="100"
                      y1="100"
                      x2="100"
                      y2="36"
                      stroke="#22d3ee"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                    <polygon points="100,26 94,38 106,38" fill="#22d3ee" />
                  </g>

                  {/* Display Digitale Centrale Multifunzione (Opzione 2) */}
                  <circle cx="100" cy="100" r="18" fill="#0f172a" stroke="#0ea5e9" strokeWidth="1.5" />
                  <text
                    x="100"
                    y="97"
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#38bdf8"
                    fontSize="10"
                    fontWeight="bold"
                  >
                    {windSpeed.toFixed(1)}
                  </text>
                  <text
                    x="100"
                    y="108"
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#94a3b8"
                    fontSize="6.5"
                    fontWeight="bold"
                    letterSpacing="0.5"
                  >
                    KTS
                  </text>
                </svg>
              </div>

              {/* Wind speed readout */}
              <div className="text-center">
                <p className="text-3xl font-bold text-cyan-400">{windSpeed.toFixed(1)}</p>
                <p className="text-xs text-slate-400 uppercase tracking-wide">{t('mapPage.knots')}</p>
              </div>

              {/* Wind direction readout */}
              <div className="text-center">
                <p className="text-xl font-bold text-white">{Math.round(windDirection)}°</p>
                <p className="text-xs text-slate-400 uppercase tracking-wide">{t('mapPage.direction')}</p>
              </div>

              {/* Beaufort scale indicator */}
              <div className="w-full bg-slate-700/50 rounded-lg p-2">
                <p className="text-xs text-center text-slate-300 font-semibold">{t('mapPage.beaufortScale')}</p>
                <div className="flex items-center gap-1 mt-1">
                  {[...Array(13)].map((_, i) => (
                    <div
                      key={i}
                      className={`h-2 flex-1 rounded-sm ${
                        windSpeed >= i * 2
                          ? (windSpeed > 25 ? 'bg-red-500' : windSpeed > 15 ? 'bg-yellow-500' : 'bg-cyan-500')
                          : 'bg-slate-600'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Wind direction adjustment controls */}
              <div className="w-full bg-slate-700/50 rounded-lg p-1.5">
                <p className="text-xs text-center text-slate-300 font-semibold mb-1">{t('mapPage.windDirectionAdjust')}</p>
                <div className="flex items-center gap-1 justify-center">
                  <button
                    onClick={() => { const newDir = (windDirection - 5 + 360) % 360; setWindDirection(newDir); windStateRef.current.direction = newDir; }}
                    className="px-2 py-0.5 bg-slate-600 hover:bg-slate-500 rounded text-xs transition-colors"
                  >
                    ← {t('mapPage.windDirectionAdjust')}
                  </button>
                  <span className="text-xs text-cyan-400 font-mono w-8 text-center">{Math.round(windDirection)}°</span>
                  <button
                    onClick={() => { const newDir = (windDirection + 5) % 360; setWindDirection(newDir); windStateRef.current.direction = newDir; }}
                    className="px-2 py-0.5 bg-slate-600 hover:bg-slate-500 rounded text-xs transition-colors"
                  >
                    {t('mapPage.windDirectionAdjust')} →
                  </button>
                </div>
              </div>

              {/* Wind speed adjustment controls */}
              <div className="w-full bg-slate-700/50 rounded-lg p-1.5">
                <p className="text-xs text-center text-slate-300 font-semibold mb-1">{t('mapPage.windSpeedAdjust')}</p>
                <div className="flex items-center gap-1 justify-center">
                  <button
                    onClick={() => { const newSpd = Math.max(0, windSpeed - 1); setWindSpeed(newSpd); windStateRef.current.speed = newSpd; }}
                    className="px-2 py-0.5 bg-slate-600 hover:bg-slate-500 rounded text-xs transition-colors"
                  >
                    −
                  </button>
                  <span className="text-xs text-cyan-400 font-mono w-8 text-center">{windSpeed.toFixed(1)}</span>
                  <button
                    onClick={() => { const newSpd = Math.min(50, windSpeed + 1); setWindSpeed(newSpd); windStateRef.current.speed = newSpd; }}
                    className="px-2 py-0.5 bg-slate-600 hover:bg-slate-500 rounded text-xs transition-colors"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Reset wind button */}
              <button
                onClick={() => { setWindDirection(180); windStateRef.current.direction = 180; setWindSpeed(12); windStateRef.current.speed = 12; }}
                className="w-full px-3 py-0.5 bg-slate-600 hover:bg-slate-500 rounded text-xs transition-colors font-semibold"
              >
                {t('mapPage.resetWind')}
              </button>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};

export default RegattaMapPage;