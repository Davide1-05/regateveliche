import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import backgroundImg from '../images/background.png';
import LanguageSwitcher from '../components/LanguageSwitcher';
import { useDashboardStats } from '../hooks/useDashboardStats';
import UserProfileDrawer from '../components/UserProfileDrawer';
import { AnimatedDeleteButton } from '../components/common/AnimatedDeleteButton';
import { 
  BoatIcon, 
  RegattaFlagIcon, 
  CalendarIcon, 
  ClubIcon, 
  MapTrackIcon, 
  CameraIcon, 
  JuryScaleIcon as JuryScalesIcon, 
  TrophyIcon, 
  PlusIcon 
} from '../components/common/DashboardIcons';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://api.sail.local';

function DashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { stats, isLoading, isPollingActive } = useDashboardStats(30000);

  // Stato per le regate completate e per il filtro di ricerca interno (proteste)
  const [completedRegattas, setCompletedRegattas] = useState<any[]>([]);
  const [protestSearchQuery, setProtestSearchQuery] = useState('');
  const [loadingRegattas, setLoadingRegattas] = useState(false);

  // Controllo RBAC
  const [isAdmin, setIsAdmin] = useState(false);

  // Stati per il Modale Fotofinish / Giuria Arrivi
  const [showFinishModal, setShowFinishModal] = useState(false);
  const [allRegattas, setAllRegattas] = useState<any[]>([]);
  const [selectedRegattaId, setSelectedRegattaId] = useState<string>('');
  const [races, setRaces] = useState<any[]>([]);
  const [loadingRaces, setLoadingRaces] = useState(false);
  const [creatingRace, setCreatingRace] = useState(false);

  useEffect(() => {
    const userRole = localStorage.getItem('user_role') || 'sailor';
    const normalizedRole = userRole.toLowerCase().trim();
    const adminRoles = ['admin', 'club_manager', 'race_official'];

    if (adminRoles.includes(normalizedRole)) {
      setIsAdmin(true);
    } else {
      setIsAdmin(false);
    }
  }, []);

  // Recupera le regate completate dal backend per la sezione proteste
  useEffect(() => {
    const fetchCompletedRegattas = async () => {
      try {
        setLoadingRegattas(true);
        const res = await axios.get(`${API_BASE_URL}/regattas?status=completed`);
        setCompletedRegattas(res.data.regattas || []);
      } catch (err) {
        console.error("Errore nel recupero delle regate completate:", err);
      } finally {
        setLoadingRegattas(false);
      }
    };

    fetchCompletedRegattas();
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('token_type');
    localStorage.removeItem('user_role');
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/login';
  };

  // Apertura modale gestione arrivi
  const handleOpenFinishModal = async () => {
    setShowFinishModal(true);
    try {
      const res = await axios.get(`${API_BASE_URL}/regattas`);
      const list = res.data.regattas || [];
      setAllRegattas(list);
      if (list.length > 0) {
        const activeReg = list.find((r: any) => r.status === 'active' || r.status === 'open') || list[0];
        setSelectedRegattaId(activeReg.id);
        loadRacesForRegatta(activeReg.id);
      }
    } catch (err) {
      console.error("Errore nel recupero regate per gli arrivi:", err);
    }
  };

  // Carica le prove della regata selezionata
  const loadRacesForRegatta = async (regattaId: string) => {
    if (!regattaId) return;
    try {
      setLoadingRaces(true);
      const res = await axios.get(`${API_BASE_URL}/regattas/${regattaId}/races`);
      setRaces(res.data.races || []);
    } catch (err) {
      console.error("Errore caricamento prove:", err);
      setRaces([]);
    } finally {
      setLoadingRaces(false);
    }
  };

  const handleSelectRegatta = (regattaId: string) => {
    setSelectedRegattaId(regattaId);
    loadRacesForRegatta(regattaId);
  };

  // Elimina una prova
  const handleDeleteRace = async (raceId: string, raceNumber: number) => {
    if (!window.confirm(`Sei sicuro di voler eliminare la Prova #${raceNumber}? Verranno rimossi anche tutti gli arrivi e le foto registrati per questa prova.`)) {
      return;
    }

    try {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token');
      await axios.delete(`${API_BASE_URL}/api/races/${raceId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (selectedRegattaId) {
        loadRacesForRegatta(selectedRegattaId);
      }
    } catch (err) {
      console.error("Errore eliminazione prova:", err);
      alert("Impossibile eliminare la prova.");
    }
  };

  // Crea una nuova prova per la regata e naviga al fotofinish
  const handleCreateAndOpenRace = async () => {
    if (!selectedRegattaId) return;
    try {
      setCreatingRace(true);
      const maxNumber = races.length > 0 ? Math.max(...races.map((r: any) => r.race_number || 0)) : 0;
      const nextNumber = maxNumber + 1;

      const token = localStorage.getItem('access_token') || localStorage.getItem('token');
      const res = await axios.post(
        `${API_BASE_URL}/api/regattas/${selectedRegattaId}/races`,
        {
          scheduled_start: new Date().toISOString(),
          race_number: nextNumber,
          course_type: 'windward_leeward'
        },
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );
      setShowFinishModal(false);
      navigate(`/races/${res.data.id}/arrivals`);
    } catch (err) {
      console.error("Errore creazione prova:", err);
      alert("Impossibile avviare una nuova prova per questa regata.");
    } finally {
      setCreatingRace(false);
    }
  };

  const filteredCompletedRegattas = completedRegattas.filter((reg) =>
    reg.name.toLowerCase().includes(protestSearchQuery.toLowerCase())
  );

  const nextCalculatedRaceNumber = (races.length > 0 ? Math.max(...races.map((r: any) => r.race_number || 0)) : 0) + 1;

  return (
    <div className="min-h-screen">
      {/* Background overlay originale */}
      <div 
        className="fixed inset-0 bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: `url(${backgroundImg})` }}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-blue-950/95 via-blue-900/90 to-cyan-900/85"></div>
      </div>

      {/* Content */}
      <div className="relative z-10">
        <header 
          style={{ position: 'relative', zIndex: 100 }} 
          className="bg-white/10 backdrop-blur-md border-b border-white/15 shadow-xl"
        >
          <div className="container mx-auto px-6 py-4 flex justify-between items-center">
            <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
              <span className="text-cyan-300">
                <BoatIcon className="w-6 h-6" />
              </span>
              <span>{t('dashboard.title')}</span>
            </h1>
            
            <nav className="flex gap-6 items-center">
              <Link to="/regattas" className="text-blue-100 hover:text-cyan-300 transition-colors font-medium text-sm">
                {t('dashboard.regattas')}
              </Link>
              <Link to="/clubs" className="text-blue-100 hover:text-cyan-300 transition-colors font-medium text-sm">
                {t('dashboard.clubs')}
              </Link>
              <Link to="/map" className="text-blue-100 hover:text-cyan-300 transition-colors font-medium text-sm">
                {t('dashboard.regattaMap')}
              </Link>
              
              <LanguageSwitcher />
              
              <div className="flex items-center gap-3 pl-4 border-l border-white/20">
                <button 
                  onClick={handleLogout}
                  className="text-red-300 hover:text-red-200 transition-colors font-semibold text-sm px-2 py-1 rounded-lg hover:bg-red-500/10 cursor-pointer"
                >
                  {t('common.logout', 'Esci')}
                </button>
                <UserProfileDrawer onLogout={handleLogout} />
              </div>
            </nav>
          </div>
        </header>

        <main 
          style={{ position: 'relative', zIndex: 1 }} 
          className="container mx-auto px-6 py-8"
        >
          <section className="mb-8">
            <h2 className="text-2xl font-bold text-white tracking-tight">{t('dashboard.welcome')}</h2>
            <p className="text-blue-200/80 text-sm mt-1">{t('dashboard.description')}</p>
          </section>

          {/* STATS CARDS: Stile glass originale (bg-white/10) con icone SVG nitide */}
          <div className="grid md:grid-cols-3 gap-6 mb-8">
            <div className="bg-white/10 backdrop-blur-md rounded-2xl border border-white/15 p-6 hover:bg-white/[0.14] transition-all relative overflow-hidden shadow-lg group">
              {isLoading && (
                <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-cyan-400"></div>
                </div>
              )}
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-blue-200 text-xs font-medium uppercase tracking-wider">{t('dashboard.activeRegattas')}</p>
                  <p className="text-3xl font-extrabold text-white mt-2 tracking-tight">
                    {stats?.active_regattas ?? (isLoading ? '-' : '0')}
                  </p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-cyan-500/10 border border-cyan-400/20 flex items-center justify-center text-cyan-300 group-hover:scale-110 transition-transform">
                  <RegattaFlagIcon className="w-6 h-6" />
                </div>
              </div>
              {isPollingActive && !isLoading && (
                <div className="absolute bottom-3 right-3">
                  <span className="inline-flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
                </div>
              )}
            </div>

            <div className="bg-white/10 backdrop-blur-md rounded-2xl border border-white/15 p-6 hover:bg-white/[0.14] transition-all relative overflow-hidden shadow-lg group">
              {isLoading && (
                <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-cyan-400"></div>
                </div>
              )}
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-blue-200 text-xs font-medium uppercase tracking-wider">{t('dashboard.registeredBoats')}</p>
                  <p className="text-3xl font-extrabold text-white mt-2 tracking-tight">
                    {stats?.registered_sailors ?? (isLoading ? '-' : '0')}
                  </p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-blue-500/10 border border-blue-400/20 flex items-center justify-center text-blue-300 group-hover:scale-110 transition-transform">
                  <BoatIcon className="w-6 h-6" />
                </div>
              </div>
              {isPollingActive && !isLoading && (
                <div className="absolute bottom-3 right-3">
                  <span className="inline-flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
                </div>
              )}
            </div>

            <div className="bg-white/10 backdrop-blur-md rounded-2xl border border-white/15 p-6 hover:bg-white/[0.14] transition-all relative overflow-hidden shadow-lg group">
              {isLoading && (
                <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-cyan-400"></div>
                </div>
              )}
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-blue-200 text-xs font-medium uppercase tracking-wider">{t('dashboard.upcomingEvents')}</p>
                  <p className="text-3xl font-extrabold text-white mt-2 tracking-tight">
                    {stats?.upcoming_events ?? (isLoading ? '-' : '0')}
                  </p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-purple-500/10 border border-purple-400/20 flex items-center justify-center text-purple-300 group-hover:scale-110 transition-transform">
                  <CalendarIcon className="w-6 h-6" />
                </div>
              </div>
              {isPollingActive && !isLoading && (
                <div className="absolute bottom-3 right-3">
                  <span className="inline-flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
                </div>
              )}
            </div>
          </div>

          {/* QUICK ACTIONS SECTION */}
          <section className="bg-white/10 backdrop-blur-md rounded-2xl border border-white/15 p-6 shadow-xl mb-8">
            <h3 className="text-base font-semibold text-white uppercase tracking-wider text-xs mb-4 text-blue-200">
              {t('dashboard.quickActions')}
            </h3>
            
            <div className="grid md:grid-cols-2 gap-4">
              {/* Card 1: Regate */}
              {isAdmin ? (
                <Link to="/regattas" className="flex items-center gap-4 p-4 bg-white/5 border border-white/10 rounded-xl hover:bg-white/10 hover:border-cyan-400/30 transition-all group">
                  <div className="w-11 h-11 rounded-lg bg-cyan-500/15 border border-cyan-400/20 flex items-center justify-center text-cyan-300 group-hover:scale-105 transition-transform">
                    <PlusIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-semibold text-white text-sm">{t('dashboard.createRegatta')}</p>
                    <p className="text-xs text-blue-200/80 mt-0.5">{t('dashboard.createNewEvent')}</p>
                  </div>
                </Link>
              ) : (
                <Link to="/regattas" className="flex items-center gap-4 p-4 bg-white/5 border border-white/10 rounded-xl hover:bg-white/10 hover:border-cyan-400/30 transition-all group">
                  <div className="w-11 h-11 rounded-lg bg-blue-500/15 border border-blue-400/20 flex items-center justify-center text-blue-300 group-hover:scale-105 transition-transform">
                    <BoatIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-semibold text-white text-sm">{t('dashboard.joinRegatta')}</p>
                    <p className="text-xs text-blue-200/80 mt-0.5">{t('dashboard.joinRegattaDesc')}</p>
                  </div>
                </Link>
              )}

              {/* Card 2: Club */}
              {isAdmin ? (
                <Link to="/clubs" className="flex items-center gap-4 p-4 bg-white/5 border border-white/10 rounded-xl hover:bg-white/10 hover:border-cyan-400/30 transition-all group">
                  <div className="w-11 h-11 rounded-lg bg-purple-500/15 border border-purple-400/20 flex items-center justify-center text-purple-300 group-hover:scale-105 transition-transform">
                    <ClubIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-semibold text-white text-sm">{t('dashboard.manageClub')}</p>
                    <p className="text-xs text-blue-200/80 mt-0.5">{t('dashboard.updateClubInfo')}</p>
                  </div>
                </Link>
              ) : (
                <Link to="/clubs" className="flex items-center gap-4 p-4 bg-white/5 border border-white/10 rounded-xl hover:bg-white/10 hover:border-cyan-400/30 transition-all group">
                  <div className="w-11 h-11 rounded-lg bg-purple-500/15 border border-purple-400/20 flex items-center justify-center text-purple-300 group-hover:scale-105 transition-transform">
                    <ClubIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-semibold text-white text-sm">{t('dashboard.viewClubs')}</p>
                    <p className="text-xs text-blue-200/80 mt-0.5">{t('dashboard.viewClubsDesc')}</p>
                  </div>
                </Link>
              )}

              {/* Card 3: Mappa Regata */}
              <Link to="/map" className="flex items-center gap-4 p-4 bg-white/5 border border-white/10 rounded-xl hover:bg-white/10 hover:border-cyan-400/30 transition-all group">
                <div className="w-11 h-11 rounded-lg bg-amber-500/15 border border-amber-400/20 flex items-center justify-center text-amber-300 group-hover:scale-105 transition-transform">
                  <MapTrackIcon className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-semibold text-white text-sm">{t('dashboard.regattaMap')}</p>
                  <p className="text-xs text-blue-200/80 mt-0.5">{t('dashboard.gpsTracking')}</p>
                </div>
              </Link>

              {/* Card 4: Giuria Arrivi & Fotofinish */}
              {isAdmin && (
                <button
                  type="button"
                  onClick={handleOpenFinishModal}
                  className="flex items-center gap-4 p-4 bg-gradient-to-r from-cyan-500/10 to-blue-500/10 border border-cyan-400/30 rounded-xl hover:from-cyan-500/20 hover:to-blue-500/20 hover:border-cyan-400/60 transition-all group text-left cursor-pointer w-full shadow-sm"
                >
                  <div className="w-11 h-11 rounded-lg bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300 group-hover:scale-105 transition-transform">
                    <CameraIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-semibold text-cyan-300 text-sm flex items-center gap-2">
                      Giuria Arrivi & Fotofinish
                      <span className="text-[10px] bg-cyan-500/20 text-cyan-200 px-2 py-0.5 rounded-full border border-cyan-400/30 font-medium">LIVE</span>
                    </p>
                    <p className="text-xs text-blue-200/80 mt-0.5">Cronometraggio e scatto traguardo prove</p>
                  </div>
                </button>
              )}
            </div>
          </section>

          {/* SEZIONE: Bacheca Proteste e Regate Concluse */}
          <section className="bg-white/10 backdrop-blur-md rounded-2xl border border-white/15 p-6 shadow-xl">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
              <div>
                <h3 className="text-base font-semibold text-white flex items-center gap-2.5">
                  <span className="text-amber-300">
                    <JuryScalesIcon className="w-5 h-5" />
                  </span>
                  <span>{t('dashboard.protestsBoard')}</span>
                </h3>
                <p className="text-xs text-blue-200/80 mt-0.5">
                  {t('dashboard.protestsDesc')}
                </p>
              </div>

              {completedRegattas.length > 0 && (
                <div className="w-full md:w-72">
                  <input
                    type="text"
                    placeholder={t('dashboard.searchCompletedRegatta')}
                    value={protestSearchQuery}
                    onChange={(e) => setProtestSearchQuery(e.target.value)}
                    className="w-full px-3.5 py-2 bg-white/5 border border-white/15 rounded-xl text-xs text-white placeholder-blue-300/60 focus:outline-none focus:ring-2 focus:ring-cyan-400/40 focus:border-cyan-400 transition"
                  />
                </div>
              )}
            </div>

            {loadingRegattas ? (
              <div className="text-center py-8">
                <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-cyan-400 mx-auto"></div>
              </div>
            ) : completedRegattas.length === 0 ? (
              <div className="bg-white/5 rounded-xl p-8 text-center text-slate-300 text-xs italic border border-white/10">
                {t('dashboard.noCompletedRegattas')}
              </div>
            ) : filteredCompletedRegattas.length === 0 ? (
              <div className="bg-white/5 rounded-xl p-8 text-center text-slate-300 text-xs italic border border-white/10">
                {t('dashboard.noRegattaMatchQuery', { query: protestSearchQuery })}
              </div>
            ) : (
              <div className="max-h-[380px] overflow-y-auto pr-2 custom-scrollbar">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredCompletedRegattas.map((reg) => (
                    <div 
                      key={reg.id}
                      className="bg-white/5 border border-white/10 rounded-xl p-5 flex flex-col justify-between hover:bg-white/[0.08] transition-all shadow-sm"
                    >
                      <div>
                        <div className="flex justify-between items-start gap-2">
                          <h4 className="font-semibold text-white text-sm">{reg.name}</h4>
                          <span className="text-[10px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full uppercase font-bold tracking-wider shrink-0">
                            {t('dashboard.completedBadge')}
                          </span>
                        </div>
                        <p className="text-xs text-cyan-300 font-medium mt-2 flex items-center gap-1.5">
                          <TrophyIcon className="w-3.5 h-3.5 text-cyan-300" />
                          <span>{t('dashboard.scoringTypeLabel', { class: reg.scoring_class || 'ORC' })}</span>
                        </p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-white/10 flex justify-end">
                        <button
                          onClick={() => navigate(`/regattas/${reg.id}/protests`)}
                          className="px-3.5 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold rounded-lg text-xs transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
                        >
                          <JuryScalesIcon className="w-3.5 h-3.5" />
                          <span>{t('dashboard.viewManageProtests')}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </main>
      </div>

      {/* MODALE: SELEZIONE REGATA E PROVE FOTOFINISH */}
      {showFinishModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-50 p-4 transition-all">
          <div className="bg-gradient-to-b from-slate-900/95 via-slate-900/90 to-slate-950/95 backdrop-blur-2xl border border-white/15 rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl shadow-cyan-950/50 space-y-5 text-white ring-1 ring-cyan-500/20">
            
            {/* Header Modale */}
            <div className="flex justify-between items-start border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-400/30 flex items-center justify-center text-cyan-300 shadow-inner shadow-cyan-500/10">
                  <RegattaFlagIcon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white tracking-tight">
                    Linea di Arrivo (Fotofinish)
                  </h3>
                  <p className="text-xs text-blue-200/70 font-normal">
                    Seleziona la regata e gestisci la prova attiva
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setShowFinishModal(false)}
                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 text-slate-400 hover:text-white flex items-center justify-center text-sm transition-all cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Menu a tendina Regata */}
            <div>
              <label className="text-[11px] font-semibold text-cyan-300 uppercase tracking-wider block mb-1.5">
                Regata di Riferimento
              </label>
              <div className="relative">
                <select
                  value={selectedRegattaId}
                  onChange={(e) => handleSelectRegatta(e.target.value)}
                  className="w-full px-4 py-2.5 bg-white/5 hover:bg-white/10 border border-white/15 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 rounded-xl text-white text-xs sm:text-sm transition outline-none cursor-pointer [&>option]:bg-slate-900 [&>option]:text-white shadow-inner appearance-none pr-10"
                >
                  {allRegattas.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} — [{r.status.toUpperCase()}]
                    </option>
                  ))}
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3.5 text-blue-300/80">
                  <svg className="h-4 w-4 fill-current" viewBox="0 0 20 20">
                    <path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" />
                  </svg>
                </div>
              </div>
            </div>

            {/* Elenco Prove Registrate */}
            <div>
              <label className="text-[11px] font-semibold text-cyan-300 uppercase tracking-wider block mb-1.5">
                Prove Registrate
              </label>
              {loadingRaces ? (
                <div className="py-8 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-cyan-400"></div>
                  <span>Sincronizzazione prove in corso...</span>
                </div>
              ) : races.length === 0 ? (
                <div className="p-5 rounded-2xl bg-white/[0.03] border border-dashed border-white/15 text-center text-xs text-slate-400 space-y-1">
                  <p className="font-semibold text-slate-300">Nessuna prova configurata per questo evento.</p>
                  <p className="text-[11px] text-slate-500">Premi il pulsante sottostante per inizializzare la Prova #1.</p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1.5 custom-scrollbar">
                  {races.map((race) => {
                    const isCompleted = race.status?.toLowerCase() === 'completed';
                    return (
                      <div
                        key={race.id}
                        className="group flex items-center justify-between p-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.07] border border-white/10 hover:border-cyan-400/30 transition-all duration-200 shadow-sm"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="font-bold text-sm text-white group-hover:text-cyan-200 transition-colors">
                            Prova #{race.race_number}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${
                            isCompleted 
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30'
                              : 'bg-cyan-500/15 text-cyan-300 border border-cyan-400/30'
                          }`}>
                            {race.status || 'Pianificata'}
                          </span>
                        </div>

                        {/* Azioni Prova: Apri Traguardo ed Elimina Cestino Animato */}
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              setShowFinishModal(false);
                              navigate(`/races/${race.id}/arrivals`);
                            }}
                            className="px-3.5 py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-cyan-500/20 hover:shadow-cyan-500/30 hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center gap-1.5 cursor-pointer"
                          >
                            <CameraIcon className="w-3.5 h-3.5" />
                            <span>Apri Traguardo</span>
                          </button>
                          
                          <AnimatedDeleteButton
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteRace(race.id, race.race_number);
                            }}
                            title={`Elimina Prova #${race.race_number}`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Azioni Modale */}
            <div className="pt-3 border-t border-white/10 flex items-center gap-3">
              <button
                onClick={handleCreateAndOpenRace}
                disabled={creatingRace || !selectedRegattaId}
                className="flex-1 py-3 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-blue-600/25 hover:shadow-blue-600/35 hover:scale-[1.01] active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer"
              >
                {creatingRace ? (
                  <>
                    <div className="animate-spin rounded-full h-3.5 w-3.5 border-b-2 border-white"></div>
                    <span>Creazione in corso...</span>
                  </>
                ) : (
                  <>
                    <PlusIcon className="w-4 h-4" />
                    <span>Avvia Nuova Prova (Prova #{nextCalculatedRaceNumber})</span>
                  </>
                )}
              </button>
              <button
                onClick={() => setShowFinishModal(false)}
                className="px-5 py-3 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white rounded-xl text-xs font-medium border border-white/10 transition-colors cursor-pointer"
              >
                Chiudi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default DashboardPage;