import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { RaceArrivalsView } from './RaceArrivalsView';

export const RaceArrivalsPageWrapper: React.FC = () => {
  const { raceId } = useParams<{ raceId: string }>();
  const navigate = useNavigate();

  if (!raceId) {
    return (
      <div className="p-8 text-center text-slate-400">
        ID della prova mancante.
        <button 
          onClick={() => navigate(-1)} 
          className="ml-3 px-3 py-1 bg-slate-800 text-white rounded text-sm hover:bg-slate-700"
        >
          Torna indietro
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-6">
      <div className="max-w-7xl mx-auto px-4 mb-4">
        <button
          onClick={() => navigate(-1)}
          className="text-xs text-slate-400 hover:text-white flex items-center gap-1 transition"
        >
          ← Torna indietro
        </button>
      </div>
      <RaceArrivalsView raceId={raceId} />
    </div>
  );
};