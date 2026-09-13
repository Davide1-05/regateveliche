import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

// ============================================================================
// TYPES & INTERFACES
// ============================================================================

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
// API SERVICE
// ============================================================================

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';

async function fetchBoats(): Promise<BoatInfo[]> {
  const response = await fetch(`${API_BASE}/api/tactical/boats`);
  if (!response.ok) throw new Error('Failed to fetch boats');
  const data = await response.json();
  return data.boats;
}

async function runSimulation(
  boatId: string,
  config: SimulationConfig,
  weather: CurrentWeather
): Promise<SimulationResult> {
  const response = await fetch(`${API_BASE}/api/tactical/simulate?boat_id=${boatId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ config, initial_weather: weather }),
  });
  if (!response.ok) throw new Error('Simulation failed');
  return response.json();
}

async function fetchWeatherPresets(): Promise<WeatherPreset[]> {
  const response = await fetch(`${API_BASE}/api/tactical/weather/preset`);
  if (!response.ok) throw new Error('Failed to fetch presets');
  const data = await response.json();
  return data.presets;
}

// ============================================================================
// CHART COMPONENTS (SVG-based, no external dependencies)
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
      <h3 className="text-sm font-semibold text-cyan-300 mb-2">{title} {unit && <span className="text-xs text-slate-400">({unit})</span>}</h3>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
        {/* Grid lines */}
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
        
        {/* Line */}
        <polyline points={points} fill="none" stroke={color} strokeWidth="2" />
        
        {/* Data points */}
        {data.map((value, index) => {
          const x = padding.left + (index / (data.length - 1)) * chartWidth;
          const y = padding.top + chartHeight - ((value - min) / range) * chartHeight;
          return <circle key={index} cx={x} cy={y} r="2" fill={color} />;
        })}
        
        {/* X-axis labels */}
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
  
  // State management
  const [boats, setBoats] = useState<BoatInfo[]>([]);
  const [selectedBoatId, setSelectedBoatId] = useState<string>('');
  const [weatherPresets, setWeatherPresets] = useState<WeatherPreset[]>([]);
  const [selectedPreset, setSelectedPreset] = useState<number>(2); // Default: Moderate Breeze
  
  // Weather configuration
  const [weather, setWeather] = useState<CurrentWeather>({
    windSpeed: 12,
    windDirection: 180,
    waveHeight: 1.2,
    wavePeriod: 4.5,
  });
  
  // Simulation configuration
  const [config, setConfig] = useState<SimulationConfig>({
    durationMinutes: 60,
    windVariationFactor: 0.1,
    currentVariationFactor: 0.05,
  });
  
  // Simulation state
  const [simulationResult, setSimulationResult] = useState<SimulationResult | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simProgress, setSimProgress] = useState(0);
  const simulationIntervalRef = useRef<number | null>(null);
  
  // Loading states
  const [loadingBoats, setLoadingBoats] = useState(true);
  const [loadingPresets, setLoadingPresets] = useState(true);
  const [simulating, setSimulating] = useState(false);

  // Fetch boats on mount
  useEffect(() => {
    fetchBoats()
      .then(setBoats)
      .catch(console.error)
      .finally(() => setLoadingBoats(false));
    
    fetchWeatherPresets()
      .then((presets) => {
        setWeatherPresets(presets);
        if (presets.length > 2) setSelectedPreset(2);
      })
      .catch(console.error)
      .finally(() => setLoadingPresets(false));
  }, []);

  // Update weather when preset changes
  useEffect(() => {
    if (weatherPresets[selectedPreset]) {
      setWeather(weatherPresets[selectedPreset]);
    }
  }, [selectedPreset, weatherPresets]);

  // Real-time simulation progress tracking
  const startRealTimeSimulation = useCallback(async () => {
    setIsSimulating(true);
    setSimProgress(0);
    
    try {
      const response = await fetch(`${API_BASE}/api/tactical/simulate?boat_id=${selectedBoatId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config, initial_weather: weather }),
      });
      
      if (!response.ok) throw new Error('Simulation failed');
      const result = await response.json();
      
      // Simulate real-time progress through snapshots
      let currentStep = 0;
      const totalSteps = result.snapshots.length;
      
      simulationIntervalRef.current = window.setInterval(() => {
        if (currentStep >= totalSteps) {
          stopRealTimeSimulation(result);
          return;
        }
        
        setSimProgress((currentStep / totalSteps) * 100);
        currentStep++;
      }, 100); // Update every 100ms for smooth animation
      
    } catch (error) {
      console.error('Simulation error:', error);
      setIsSimulating(false);
    }
  }, [selectedBoatId, config, weather]);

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

  // Run full simulation and display results
  const runFullSimulation = async () => {
    if (!selectedBoatId) return;
    
    setSimulating(true);
    
    try {
      const result = await runSimulation(selectedBoatId, config, weather);
      
      // Start real-time visualization
      startRealTimeSimulation();
      
    } catch (error) {
      console.error('Full simulation failed:', error);
      setSimulating(false);
    }
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (simulationIntervalRef.current) {
        clearInterval(simulationIntervalRef.current);
      }
    };
  }, []);

  // Extract chart data from simulation result
  const getChartData = (key: keyof PerformanceSnapshot): number[] => {
    if (!simulationResult?.snapshots) return [];
    return simulationResult.snapshots.map(s => s[key] as number);
  };

  const selectedBoat = boats.find(b => b.id === selectedBoatId);

  // Format time in HH:MM:SS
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
        <div className="container mx-auto flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-cyan-400">{t('tacticalPage.title') || 'Tactical Dashboard'}</h1>
            <p className="text-xs text-slate-400">{t('tacticalPage.realTimeWrsAnalysis') || 'Real-time WRS Analysis'}</p>
          </div>
          <nav className="flex gap-4">
            <Link to="/dashboard" className="text-sm hover:text-cyan-400 transition-colors">{t('tacticalPage.mainDashboard') || 'Main Dashboard'}</Link>
            <button 
              onClick={() => { localStorage.removeItem('token'); localStorage.removeItem('user'); window.location.href = '/login'; }}
              className="bg-red-600 px-3 py-1 rounded text-sm hover:bg-red-700"
            >
              {t('common.logout') || 'Logout'}
            </button>
          </nav>
        </div>
      </header>

      <main className="container mx-auto p-6">
        {/* Control Panel */}
        <section className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-xl mb-6">
          <h2 className="text-lg font-semibold mb-4 text-cyan-300">Simulation Controls</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Boat Selection */}
            <div>
              <label className="block text-sm text-slate-400 mb-2">Select Boat</label>
              {loadingBoats ? (
                <div className="text-slate-500 animate-pulse">Loading...</div>
              ) : (
                <select
                  value={selectedBoatId}
                  onChange={(e) => setSelectedBoatId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-white"
                >
                  <option value="">-- Choose a boat --</option>
                  {boats.map(boat => (
                    <option key={boat.id} value={boat.id}>
                      {boat.sailNumber} ({boat.boatClass}) - {boat.skipperName}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Weather Preset */}
            <div>
              <label className="block text-sm text-slate-400 mb-2">Weather Condition</label>
              {loadingPresets ? (
                <div className="text-slate-500 animate-pulse">Loading...</div>
              ) : (
                <select
                  value={selectedPreset}
                  onChange={(e) => setSelectedPreset(parseInt(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-white"
                >
                  {weatherPresets.map((preset, idx) => (
                    <option key={idx} value={idx}>{preset.name}</option>
                  ))}
                </select>
              )}
            </div>

            {/* Duration */}
            <div>
              <label className="block text-sm text-slate-400 mb-2">Duration (minutes)</label>
              <input
                type="number"
                value={config.durationMinutes}
                onChange={(e) => setConfig({ ...config, durationMinutes: parseInt(e.target.value) || 60 })}
                className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-white"
                min="10"
                max="480"
              />
            </div>

            {/* Simulation Buttons */}
            <div className="flex items-end gap-2">
              {!isSimulating ? (
                <button
                  onClick={runFullSimulation}
                  disabled={!selectedBoatId || simulating}
                  className="flex-1 bg-cyan-600 hover:bg-cyan-700 disabled:bg-slate-700 disabled:cursor-not-allowed px-4 py-2 rounded font-semibold transition-colors"
                >
                  {simulating ? 'Running...' : '▶ Start Simulation'}
                </button>
              ) : (
                <button
                  onClick={() => stopRealTimeSimulation()}
                  className="flex-1 bg-red-600 hover:bg-red-700 px-4 py-2 rounded font-semibold transition-colors"
                >
                  ⏹ Stop
                </button>
              )}
            </div>
          </div>

          {/* Progress Bar */}
          {isSimulating && (
            <div className="mt-4">
              <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden">
                <div 
                  className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all duration-100"
                  style={{ width: `${simProgress}%` }}
                />
              </div>
              <p className="text-xs text-slate-400 mt-1">Simulating... {Math.round(simProgress)}%</p>
            </div>
          )}

          {/* Current Weather Display */}
          <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Wind Speed', value: `${weather.windSpeed}`, unit: 'kn' },
              { label: 'Wind Direction', value: `${weather.windDirection}`, unit: '°' },
              { label: 'Wave Height', value: `${weather.waveHeight}`, unit: 'm' },
              { label: 'Wave Period', value: `${weather.wavePeriod}`, unit: 's' },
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
            <h2 className="text-lg font-semibold mb-4 text-cyan-300">Selected Boat: {selectedBoat.sailNumber}</h2>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <div>
                <p className="text-xs text-slate-500 uppercase">Class</p>
                <p className="font-semibold">{selectedBoat.boatClass}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase">Skipper</p>
                <p className="font-semibold">{selectedBoat.skipperName}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase">Hull Number</p>
                <p className="font-semibold">{selectedBoat.hullNumber || 'N/A'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase">Crew Count</p>
                <p className="font-semibold">{selectedBoat.crewCount}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase">Status</p>
                <p className="font-semibold text-green-400 capitalize">{selectedBoat.status}</p>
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
                { label: 'Avg Weather Factor', value: simulationResult.summary.avgWeatherFactor?.toFixed(4), color: 'text-cyan-400' },
                { label: 'Min Wind Speed', value: `${simulationResult.summary.minWindSpeed} kn`, color: 'text-blue-400' },
                { label: 'Max Wind Speed', value: `${simulationResult.summary.maxWindSpeed} kn`, color: 'text-orange-400' },
                { label: 'Avg Boat Speed', value: `${simulationResult.summary.avgBoatSpeed} kn`, color: 'text-green-400' },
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
                title="Wind Speed Evolution"
                unit="kn"
                color="#3b82f6"
                height={250}
              />
              <SimpleLineChart
                data={getChartData('weatherFactor')}
                title="Weather Factor (WRS)"
                unit=""
                color="#10b981"
                height={250}
              />
              <SimpleLineChart
                data={getChartData('boatSpeed')}
                title="Boat Speed"
                unit="kn"
                color="#f59e0b"
                height={250}
              />
              <SimpleLineChart
                data={getChartData('vmg')}
                title="VMG (Velocity Made Good)"
                unit="kn"
                color="#8b5cf6"
                height={250}
              />
            </section>

            {/* PET Analysis */}
            <section className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-xl mb-6">
              <h2 className="text-lg font-semibold mb-4 text-cyan-300">PET (Performance Efficiency Time) Analysis</h2>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <SimpleLineChart
                  data={simulationResult.snapshots.map(s => s.individualPET)}
                  title="Individual PET"
                  unit="s"
                  color="#ef4444"
                  height={300}
                />
                <SimpleLineChart
                  data={simulationResult.snapshots.map(s => s.referencePET)}
                  title="Reference PET"
                  unit="s"
                  color="#22d3ee"
                  height={300}
                />
              </div>
            </section>

            {/* Detailed Results Table */}
            <section className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-xl">
              <h2 className="text-lg font-semibold mb-4 text-cyan-300">Detailed Simulation Data</h2>
              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="sticky top-0 bg-slate-800">
                    <tr className="border-b border-slate-700 text-slate-400">
                      <th className="p-2">#</th>
                      <th className="p-2">Time</th>
                      <th className="p-2">Wind (kn)</th>
                      <th className="p-2">Dir (°)</th>
                      <th className="p-2">Wx Factor</th>
                      <th className="p-2">Boat Speed</th>
                      <th className="p-2">VMG</th>
                      <th className="p-2">PET</th>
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
                        <td className="p-2 text-green-400">{snapshot.boatSpeed.toFixed(2)}</td>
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

        {/* No Results Placeholder */}
        {!simulationResult && !isSimulating && (
          <div className="text-center py-16 bg-slate-800/50 rounded-xl border border-slate-700 border-dashed">
            <p className="text-slate-400 text-lg">Select a boat and start the simulation to see tactical parameter evolution</p>
            <div className="mt-4 flex justify-center gap-2 text-sm text-slate-500">
              <span>1. Select a boat from dropdown</span>
              <span>→</span>
              <span>2. Configure weather conditions</span>
              <span>→</span>
              <span>3. Click "Start Simulation"</span>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default TacticalDashboardPage;