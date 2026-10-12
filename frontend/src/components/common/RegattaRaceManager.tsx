import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

interface Race {
  id: string;
  race_number: number;
  status: string;
}

interface Props {
  regattaId: string;
  regattaName: string;
}

export const RegattaRaceManager: React.FC<Props> = ({ regattaId, regattaName }) => {
  const [races, setRaces] = useState<Race[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const API_BASE = import.meta.env.VITE_API_URL || 'http://api.sail.local';
  const userRole = localStorage.getItem('user_role');
  const isOfficial = ['admin', 'club_manager', 'race_official', 'jury'].includes(userRole || '');

  // Mostra il pulsante solo a comitato, giudici e admin
  if (!isOfficial) return null;

  const loadRaces = async () => {
    try {
      setLoading(true);
      const res = await axios.get(`${API_BASE}/regattas/${regattaId}/races`);
      setRaces(res.data.races || []);
    } catch (err) {
      console.error('Errore caricamento prove:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenModal = () => {
    setIsOpen(true);
    loadRaces();
  };

  const handleCreateRace = async () => {
    try {
      const nextNumber = races.length + 1;
      const res = await axios.post(`${API_BASE}/api/regattas/${regattaId}/races`, {
        scheduled_start: new Date().toISOString(),
        race_number: nextNumber,
        course_type: 'windward_leeward'
      });
      navigate(`/races/${res.data.id}/arrivals`);
    } catch (err) {
      console.error('Errore creazione prova:', err);
    }
  };

  return (
    <>
      <button
        onClick={handleOpenModal}
        className="px-3 py-1.5 bg-cyan-700/60 hover:bg-cyan-600 text-cyan-200 hover:text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 border border-cyan-500/30 transition shadow-sm"
      >
        🏁 Prove & Fotofinish
      </button>

      {isOpen && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white">Gestione Traguardo Prove</h3>
                <p className="text-xs text-slate-400 truncate max-w-xs">{regattaName}</p>
              </div>
              <button 
                onClick={() => setIsOpen(false)}
                className="text-slate-400 hover:text-white text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {loading ? (
              <div className="text-center py-6 text-slate-400 text-sm">Caricamento prove...</div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {races.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-4">
                    Nessuna prova ancora registrata per questa regata.
                  </p>
                ) : (
                  races.map((race) => (
                    <div
                      key={race.id}
                      className="flex items-center justify-between p-3 rounded-lg bg-slate-800/80 border border-slate-700/60"
                    >
                      <div>
                        <span className="font-bold text-sm text-white">Prova #{race.race_number}</span>
                        <span className="text-[10px] ml-2 px-2 py-0.5 rounded bg-slate-700 text-slate-300">
                          {race.status || 'Pianificata'}
                        </span>
                      </div>
                      <button
                        onClick={() => navigate(`/races/${race.id}/arrivals`)}
                        className="px-3 py-1 bg-cyan-600 hover:bg-cyan-500 text-white rounded text-xs font-bold transition flex items-center gap-1"
                      >
                        📸 Giuria Arrivi
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            <div className="pt-2 border-t border-slate-800 flex gap-2">
              <button
                onClick={handleCreateRace}
                className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold transition"
              >
                + Avvia Nuova Prova
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs transition"
              >
                Chiudi
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};