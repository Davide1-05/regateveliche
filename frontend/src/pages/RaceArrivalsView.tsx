import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { AuthImage } from '../components/common/AuthImage';
import { AnimatedDeleteButton } from '../components/common/AnimatedDeleteButton';

interface PendingBoat {
  registration_id: string;
  sail_number: string;
  skipper_name: string;
  boat_class: string;
}

interface PhotoRecord {
  id: string;
  captured_at: string;
  note: string | null;
  boats: number;
}

interface FinishEntryItem {
  id: string;
  registration_id: string;
  sail_number: string;
  skipper_name: string;
  status: string;
  finish_order: number | null;
  finish_time: string | null;
  photo_id: string | null;
}

export const RaceArrivalsView: React.FC<{ raceId: string }> = ({ raceId }) => {
  const [clockOffset, setClockOffset] = useState<number>(0);
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [pendingBoats, setPendingBoats] = useState<PendingBoat[]>([]);
  const [entries, setEntries] = useState<FinishEntryItem[]>([]);
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [filterSail, setFilterSail] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const API_BASE = import.meta.env.VITE_API_URL || 'http://api.sail.local';

  // Helper centralizzato per includere sempre il token JWT
  const getAuthHeaders = () => {
    const token = localStorage.getItem('access_token') || localStorage.getItem('token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  // 1. Sincronizzazione orologio con il server
  const syncServerTime = async () => {
    try {
      const tBefore = Date.now();
      const res = await axios.get(`${API_BASE}/api/time`);
      const tAfter = Date.now();
      const serverMs = res.data.server_time_ms;
      const estimatedClientMs = (tBefore + tAfter) / 2;
      const offset = Math.round(serverMs - estimatedClientMs);
      setClockOffset(offset);
      console.log(`[Clock Sync] Scarto orologio stimato: ${offset} ms`);
    } catch (e) {
      console.error('Errore sincronizzazione tempo:', e);
    }
  };

  // 2. Caricamento del finish-sheet con autenticazione
  const loadFinishSheet = async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/races/${raceId}/finish-sheet`, {
        headers: getAuthHeaders()
      });
      const fetchedPhotos: PhotoRecord[] = res.data.photos || [];
      setPhotos(fetchedPhotos);
      setPendingBoats(res.data.pending_registrations || []);
      setEntries(res.data.entries || []);

      setSelectedPhotoId((currentSelected) => {
        if (currentSelected && fetchedPhotos.some((p) => p.id === currentSelected)) {
          return currentSelected;
        }
        return fetchedPhotos.length > 0 ? fetchedPhotos[fetchedPhotos.length - 1].id : null;
      });
    } catch (err) {
      console.error('Errore caricamento foglio arrivi:', err);
    }
  };

  useEffect(() => {
    syncServerTime();
    loadFinishSheet();
  }, [raceId]);

  // 3. Scatto rapido del giudice con correzione offset
  const handleCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const clientTimestamp = Date.now();
    const correctedTimestamp = new Date(clientTimestamp + clockOffset).toISOString();

    setUploading(true);
    const form = new FormData();
    form.append('file', file);
    form.append('captured_at', correctedTimestamp);
    form.append('clock_offset_ms', clockOffset.toString());

    try {
      const res = await axios.post(`${API_BASE}/api/races/${raceId}/finish-photos`, form, {
        headers: {
          'Content-Type': 'multipart/form-data',
          ...getAuthHeaders()
        }
      });
      await loadFinishSheet();
      setSelectedPhotoId(res.data.id);
    } catch (err: any) {
      console.error('Errore caricamento foto arrivo:', err);
      alert(err.response?.data?.detail || 'Errore durante il salvataggio della foto.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // 4. Eliminazione Foto con conferma
  const handleDeletePhoto = async (photoId: string) => {
    if (!window.confirm('Vuoi davvero eliminare questa foto? Eventuali barche collegate manterranno il tempo ma perderanno il fotogramma.')) return;
    try {
      await axios.delete(`${API_BASE}/api/finish-photos/${photoId}`, {
        headers: getAuthHeaders()
      });
      await loadFinishSheet();
    } catch (err: any) {
      console.error('Errore eliminazione foto:', err);
      alert(err.response?.data?.detail || 'Impossibile eliminare la foto.');
    }
  };

  // 5. Assegna barca alla foto aperta
  const handleAssignBoat = async (boat: PendingBoat) => {
    try {
      await axios.post(
        `${API_BASE}/api/races/${raceId}/finish-entries`,
        {
          registration_id: boat.registration_id,
          photo_id: selectedPhotoId,
          status: 'finished'
        },
        { headers: getAuthHeaders() }
      );
      await loadFinishSheet();
    } catch (err: any) {
      console.error('Errore associazione barca:', err);
      alert(err.response?.data?.detail || 'Impossibile assegnare la barca alla foto.');
    }
  };

  // 6. Annulla Arrivo / Rimetti Barca in Mare
  const handleDeleteEntry = async (entryId: string, sailNumber?: string) => {
    const msg = sailNumber
      ? `Vuoi annullare l'arrivo della barca ${sailNumber} e rimetterla tra i concorrenti in mare?`
      : 'Vuoi annullare questo arrivo e rimettere la barca tra i concorrenti in mare?';
    if (!window.confirm(msg)) return;

    try {
      await axios.delete(`${API_BASE}/api/finish-entries/${entryId}`, {
        headers: getAuthHeaders()
      });
      await loadFinishSheet();
    } catch (err: any) {
      console.error('Errore annullamento arrivo:', err);
      alert(err.response?.data?.detail || "Impossibile annullare l'arrivo.");
    }
  };

  // 7. Assegna DNF o penalità a barche che non sono arrivate (con fallback minuscolo/maiuscolo)
  const handleStatusChange = async (registrationId: string, status: string) => {
    try {
      await axios.post(
        `${API_BASE}/api/races/${raceId}/finish-entries`,
        {
          registration_id: registrationId,
          status: status.toLowerCase()
        },
        { headers: getAuthHeaders() }
      );
      await loadFinishSheet();
    } catch (err: any) {
      // Se il backend accetta solo maiuscolo (es. 'DNF')
      if (err.response?.status === 422) {
        try {
          await axios.post(
            `${API_BASE}/api/races/${raceId}/finish-entries`,
            {
              registration_id: registrationId,
              status: status.toUpperCase()
            },
            { headers: getAuthHeaders() }
          );
          await loadFinishSheet();
          return;
        } catch (retryErr: any) {
          console.error('Errore inserimento DNF:', retryErr);
          alert(retryErr.response?.data?.detail || 'Errore durante la registrazione del DNF.');
          return;
        }
      }
      console.error('Errore inserimento penalità/DNF:', err);
      alert(err.response?.data?.detail || 'Errore durante la registrazione del DNF.');
    }
  };

  const filteredPending = pendingBoats.filter(
    (b) =>
      b.sail_number.toLowerCase().includes(filterSail.toLowerCase()) ||
      b.skipper_name.toLowerCase().includes(filterSail.toLowerCase())
  );

  const selectedPhoto = photos.find((p) => p.id === selectedPhotoId);
  const boatsLinkedToSelectedPhoto = entries.filter((e) => e.photo_id === selectedPhotoId);

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      
      {/* HEADER DELLA GIURIA: STATO E PULSANTE SCATTO */}
      <div className="bg-gradient-to-r from-slate-900/90 via-slate-900/80 to-blue-950/80 backdrop-blur-xl border border-white/15 p-5 sm:p-6 rounded-3xl shadow-2xl flex flex-wrap items-center justify-between gap-5 ring-1 ring-cyan-500/20">
        <div className="space-y-1.5">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-xl shadow-inner shadow-cyan-500/10">
              🏁
            </span>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                Linea di Arrivo (Fotofinish)
              </h1>
              <p className="text-xs text-blue-200/70 font-medium">
                Pannello Ufficiale Giuria • Cronometraggio al Millisecondo
              </p>
            </div>
          </div>

          {/* Sync Pill con impulso */}
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/5 border border-white/10 rounded-full text-xs">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span className="text-slate-300">Sincronizzazione Server:</span>
            <span className="font-mono font-bold text-cyan-300">
              {clockOffset > 0 ? `+${clockOffset}` : clockOffset} ms
            </span>
          </div>
        </div>

        {/* Tasto "SCATTA ARRIVO" Principale */}
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            id="camera-photo"
            className="hidden"
            onChange={handleCapture}
            disabled={uploading}
          />
          <label
            htmlFor="camera-photo"
            className={`px-7 py-3.5 rounded-2xl font-extrabold text-sm sm:text-base cursor-pointer text-white shadow-xl shadow-cyan-500/20 transition-all flex items-center gap-2.5 ${
              uploading
                ? 'bg-slate-800 text-slate-400 border border-white/10 cursor-not-allowed'
                : 'bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 hover:from-cyan-400 hover:to-blue-500 active:scale-95 hover:shadow-cyan-500/35 hover:scale-[1.02]'
            }`}
          >
            {uploading ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-2 border-white/30 border-t-white"></div>
                <span>Salvataggio fotogramma...</span>
              </>
            ) : (
              <>
                <span className="text-xl">📸</span>
                <span>SCATTA ARRIVO</span>
              </>
            )}
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* COLONNA SINISTRA: FOTO INGRANDITA & RULLINO SCATTI (7 Colonne) */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* Card Foto Selezionata */}
          <div className="bg-slate-900/80 backdrop-blur-xl border border-white/15 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="text-xs uppercase font-bold tracking-wider text-cyan-300">
                  Fotogramma Selezionato
                </span>
                {selectedPhoto && (
                  <span className="text-xs font-mono font-bold text-white bg-cyan-950/80 border border-cyan-500/30 px-2.5 py-0.5 rounded-full shadow-inner">
                    🕒 {new Date(selectedPhoto.captured_at).toLocaleTimeString('it-IT')}
                  </span>
                )}
              </div>

              {/* Tasto Elimina Foto con AnimatedDeleteButton */}
              {selectedPhotoId && (
                <div className="flex items-center gap-2">
                  <AnimatedDeleteButton
                    size="md"
                    onClick={() => handleDeletePhoto(selectedPhotoId)}
                    title="Elimina definitivamente questa foto"
                  />
                </div>
              )}
            </div>

            {/* Chip Barche Assegnate a Questo Scatto */}
            {boatsLinkedToSelectedPhoto.length > 0 && (
              <div className="p-3 bg-white/[0.03] border border-white/10 rounded-2xl flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-blue-200/80">Barche registrate su questo scatto:</span>
                {boatsLinkedToSelectedPhoto.map((b) => (
                  <span
                    key={b.id}
                    className="inline-flex items-center gap-2 bg-cyan-500/15 text-cyan-200 border border-cyan-400/30 px-3 py-1 rounded-xl text-xs font-mono font-bold shadow-sm"
                  >
                    <span>⛵ {b.sail_number}</span>
                    <button
                      onClick={() => handleDeleteEntry(b.id, b.sail_number)}
                      title="Scollega barca da questo scatto"
                      className="text-rose-400 hover:text-rose-200 font-extrabold cursor-pointer ml-0.5 text-sm"
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Frame Immagine */}
            {selectedPhotoId ? (
              <div className="relative rounded-2xl overflow-hidden border border-white/15 bg-black/90 min-h-[300px] max-h-[460px] flex items-center justify-center shadow-inner group">
                <AuthImage photoId={selectedPhotoId} className="max-h-[460px] w-auto max-w-full object-contain" />
              </div>
            ) : (
              <div className="h-72 flex flex-col items-center justify-center gap-3 text-slate-400 border border-dashed border-white/15 rounded-2xl bg-white/[0.02]">
                <span className="text-4xl opacity-50">📷</span>
                <span className="text-sm font-medium">Nessuno scatto selezionato</span>
                <span className="text-xs text-slate-500">Tocca "SCATTA ARRIVO" per registrare il primo passaggio.</span>
              </div>
            )}
          </div>

          {/* Rullino Scatti Traguardo */}
          <div className="bg-slate-900/80 backdrop-blur-xl border border-white/15 rounded-3xl p-5 sm:p-6 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase font-bold tracking-wider text-cyan-300">
                Rullino Prove ({photos.length} fotogrammi)
              </span>
              <span className="text-[11px] text-blue-200/60">Tocca una foto per visualizzarla</span>
            </div>

            <div className="flex gap-3 overflow-x-auto pb-3 pt-1 custom-scrollbar">
              {photos.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-4 text-center w-full">
                  Nessun fotogramma salvato finora.
                </p>
              ) : (
                photos.map((p) => {
                  const isSelected = selectedPhotoId === p.id;
                  return (
                    <div
                      key={p.id}
                      className="relative group flex-shrink-0"
                    >
                      <div
                        onClick={() => setSelectedPhotoId(p.id)}
                        className={`cursor-pointer rounded-2xl overflow-hidden p-1 transition-all duration-200 ${
                          isSelected
                            ? 'ring-2 ring-cyan-400 shadow-lg shadow-cyan-500/25 bg-cyan-950/60 scale-[1.02]'
                            : 'border border-white/10 hover:border-white/30 bg-white/5 opacity-80 hover:opacity-100'
                        }`}
                      >
                        <AuthImage photoId={p.id} className="w-28 h-20 object-cover rounded-xl" />
                        <div className="mt-1.5 px-1 flex items-center justify-between text-[10px] font-mono font-medium text-slate-300">
                          <span>{new Date(p.captured_at).toLocaleTimeString('it-IT')}</span>
                          {p.boats > 0 && (
                            <span className="bg-cyan-500/20 text-cyan-300 px-1.5 py-0.5 rounded font-bold">
                              {p.boats}⛵
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Tasto eliminazione rapida in hover sul fotogramma */}
                      <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                        <AnimatedDeleteButton
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeletePhoto(p.id);
                          }}
                          title="Elimina questo fotogramma"
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* COLONNA DESTRA: BARCHE DA ASSEGNARE & ORDINE D'ARRIVO (5 Colonne) */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* Card Barche in Mare (Pending) */}
          <div className="bg-slate-900/80 backdrop-blur-xl border border-white/15 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <span>⛵</span> Barche in Mare ({pendingBoats.length})
                </h2>
                <p className="text-[11px] text-blue-200/70 mt-0.5">
                  Tocca <b>"Arrivato"</b> per abbinare la barca alla foto aperta.
                </p>
              </div>

              {/* Ricerca per numero velico */}
              <input
                type="text"
                placeholder="Filtra velico..."
                value={filterSail}
                onChange={(e) => setFilterSail(e.target.value)}
                className="w-28 sm:w-32 px-3 py-1.5 bg-white/5 border border-white/15 rounded-xl text-xs text-white placeholder-blue-300/50 focus:outline-none focus:ring-2 focus:ring-cyan-400/40 focus:border-cyan-400 transition"
              />
            </div>

            <div className="max-h-64 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
              {filteredPending.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400 italic bg-white/[0.02] rounded-2xl border border-white/5">
                  {pendingBoats.length === 0
                    ? '🎉 Tutte le barche hanno tagliato il traguardo!'
                    : 'Nessuna barca corrisponde al filtro cercato.'}
                </div>
              ) : (
                filteredPending.map((boat) => (
                  <div
                    key={boat.registration_id}
                    className="flex items-center justify-between p-3 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-cyan-400/30 transition shadow-sm group"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-cyan-300 text-sm">
                          {boat.sail_number}
                        </span>
                        <span className="text-[10px] text-slate-400 px-1.5 py-0.5 rounded bg-white/5 border border-white/10">
                          {boat.boat_class}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 font-medium truncate max-w-[130px] sm:max-w-[160px] mt-0.5">
                        {boat.skipper_name}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleAssignBoat(boat)}
                        disabled={!selectedPhotoId}
                        className="px-3 py-1.5 text-xs font-bold bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-30 disabled:cursor-not-allowed text-white rounded-xl shadow-md shadow-cyan-500/20 transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
                      >
                        Arrivato 🏁
                      </button>
                      <button
                        onClick={() => handleStatusChange(boat.registration_id, 'dnf')}
                        className="px-2.5 py-1.5 text-xs font-semibold bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 border border-white/10 hover:border-rose-500/30 rounded-xl transition cursor-pointer"
                        title="Marca come Non Arrivato (DNF)"
                      >
                        DNF
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Card Classifica Arrivi Prova */}
          <div className="bg-slate-900/80 backdrop-blur-xl border border-white/15 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <span>🏆</span> Ordine di Arrivo ({entries.length})
              </h2>
              <span className="text-[11px] text-cyan-300 font-medium bg-cyan-950/80 border border-cyan-500/30 px-2 py-0.5 rounded-full">
                Ufficiale
              </span>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
              {entries.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 italic bg-white/[0.02] rounded-2xl border border-white/5">
                  Nessun arrivo ancora registrato per questa prova.
                </div>
              ) : (
                entries.map((e) => {
                  const isFinished = e.status?.toLowerCase() === 'finished';
                  return (
                    <div
                      key={e.id}
                      className="p-3 rounded-2xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 transition flex items-center justify-between gap-2 shadow-sm"
                    >
                      <div className="flex items-center gap-3">
                        {/* Medaglia / Badge Posizione */}
                        <span className={`w-7 h-7 rounded-xl flex items-center justify-center font-mono font-bold text-xs ${
                          e.finish_order === 1
                            ? 'bg-amber-400/20 text-amber-300 border border-amber-400/30'
                            : e.finish_order === 2
                            ? 'bg-slate-300/20 text-slate-200 border border-slate-300/30'
                            : e.finish_order === 3
                            ? 'bg-amber-600/20 text-amber-400 border border-amber-600/30'
                            : 'bg-white/5 text-slate-400 border border-white/10'
                        }`}>
                          {e.finish_order ? `${e.finish_order}°` : '-'}
                        </span>

                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-white text-sm">
                              {e.sail_number || 'N/D'}
                            </span>
                            {!isFinished && (
                              <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                                {e.status}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 truncate max-w-[120px] sm:max-w-[150px]">
                            {e.skipper_name}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-cyan-200/90 font-medium">
                          {e.finish_time
                            ? new Date(e.finish_time).toLocaleTimeString('it-IT')
                            : e.status.toUpperCase()}
                        </span>

                        {/* Tasto Annulla Arrivo */}
                        <button
                          onClick={() => handleDeleteEntry(e.id, e.sail_number)}
                          title="Annulla arrivo e rimetti la barca in mare"
                          className="px-2.5 py-1 bg-amber-500/10 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1 hover:scale-[1.02] active:scale-[0.98]"
                        >
                          <span>↩️</span>
                          <span className="hidden sm:inline">Annulla</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RaceArrivalsView;