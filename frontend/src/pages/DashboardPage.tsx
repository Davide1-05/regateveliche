import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import backgroundImg from '../images/background.png';
import LanguageSwitcher from '../components/LanguageSwitcher';
import { useDashboardStats } from '../hooks/useDashboardStats';
import UserProfileDrawer from '../components/UserProfileDrawer';
import WebappLink, { isWebappAdmin } from '../components/WebappLink';
import { logout } from '../utils/session';
import { canUseJuryAssistant } from '../utils/roles';
import { 
  BoatIcon, 
  RegattaFlagIcon, 
  CalendarIcon, 
  ClubIcon, 
  MapTrackIcon, 
  JuryScaleIcon as JuryScalesIcon, 
  TrophyIcon,
  PlusIcon,
  CameraIcon
} from '../components/common/DashboardIcons';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://api.sail.local';

function DashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { stats, isLoading, isPollingActive } = useDashboardStats(30000);

  // Stato per le regate completate e per il filtro di ricerca interno (proreste)
  const [completedRegattas, setCompletedRegattas] = useState<any[]>([]);
  const [protestSearchQuery, setProtestSearchQuery] = useState('');
  const [loadingRegattas, setLoadingRegattas] = useState(false);

  // Controllo RBAC
  const [isAdmin, setIsAdmin] = useState(false);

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

  const handleLogout = async () => {
    await logout();
    window.location.href = '/login';
  };

  const filteredCompletedRegattas = completedRegattas.filter((reg) =>
    reg.name.toLowerCase().includes(protestSearchQuery.toLowerCase())
  );

  // Azioni rapide raggruppate per fase della giornata di regata
  const quickCardClass = 'flex items-center gap-4 p-4 bg-white/5 border border-white/10 rounded-xl hover:bg-white/10 hover:border-cyan-400/30 transition-all group text-left cursor-pointer w-full';
  const quickIconClass = 'w-11 h-11 shrink-0 rounded-lg border flex items-center justify-center group-hover:scale-105 transition-transform';

  const quickPhases = [
    {
      key: 'before',
      label: t('dashboard.phaseBefore'),
      items: [
        <Link key="regattas" to="/regattas" className={quickCardClass}>
          {isAdmin ? (
            <div className={`${quickIconClass} bg-cyan-500/15 border-cyan-400/20 text-cyan-300`}>
              <PlusIcon className="w-5 h-5" />
            </div>
          ) : (
            <div className={`${quickIconClass} bg-blue-500/15 border-blue-400/20 text-blue-300`}>
              <BoatIcon className="w-5 h-5" />
            </div>
          )}
          <div>
            <p className="font-semibold text-white text-sm">{isAdmin ? t('dashboard.createRegatta') : t('dashboard.joinRegatta')}</p>
            <p className="text-xs text-blue-200/80 mt-0.5">{isAdmin ? t('dashboard.createNewEvent') : t('dashboard.joinRegattaDesc')}</p>
          </div>
        </Link>,
        <Link key="clubs" to="/clubs" className={quickCardClass}>
          <div className={`${quickIconClass} bg-purple-500/15 border-purple-400/20 text-purple-300`}>
            <ClubIcon className="w-5 h-5" />
          </div>
          <div>
            <p className="font-semibold text-white text-sm">{isAdmin ? t('dashboard.manageClub') : t('dashboard.viewClubs')}</p>
            <p className="text-xs text-blue-200/80 mt-0.5">{isAdmin ? t('dashboard.updateClubInfo') : t('dashboard.viewClubsDesc')}</p>
          </div>
        </Link>,
      ],
    },
    {
      key: 'water',
      label: t('dashboard.phaseOnWater'),
      items: [
        <Link key="map" to="/map" className={quickCardClass}>
          <div className={`${quickIconClass} bg-amber-500/15 border-amber-400/20 text-amber-300`}>
            <MapTrackIcon className="w-5 h-5" />
          </div>
          <div>
            <p className="font-semibold text-white text-sm">{t('dashboard.regattaMap')}</p>
            <p className="text-xs text-blue-200/80 mt-0.5">{t('dashboard.gpsTracking')}</p>
          </div>
        </Link>,
        isWebappAdmin() && (
          <WebappLink key="scan" className={quickCardClass}>
            <div className={`${quickIconClass} bg-emerald-500/15 border-emerald-400/20 text-emerald-300`}>
              <CameraIcon className="w-5 h-5" />
            </div>
            <div>
              <p className="font-semibold text-white text-sm">RegattaScan</p>
              <p className="text-xs text-blue-200/80 mt-0.5">{t('webapp.description', 'Riconoscimento numeri velici da foto')}</p>
            </div>
          </WebappLink>
        ),
      ],
    },
    {
      key: 'after',
      label: t('dashboard.phaseAfter'),
      items: [
        canUseJuryAssistant() && (
          <Link key="jury" to="/assistente-giuria" className={quickCardClass}>
            <div className={`${quickIconClass} bg-rose-500/15 border-rose-400/20 text-rose-300`}>
              <JuryScalesIcon className="w-5 h-5" />
            </div>
            <div>
              <p className="font-semibold text-white text-sm">{t('juryAssistant.menuLabel')}</p>
              <p className="text-xs text-blue-200/80 mt-0.5">{t('juryAssistant.cardDescription')}</p>
            </div>
          </Link>
        ),
      ],
    },
  ]
    .map((phase) => ({ ...phase, items: phase.items.filter(Boolean) }))
    .filter((phase) => phase.items.length > 0);

  return (
    <div className="min-h-screen">
      {/* Background overlay */}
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
              <WebappLink className="text-blue-100 hover:text-cyan-300 transition-colors font-medium text-sm cursor-pointer" />
              {canUseJuryAssistant() && (
                <Link to="/assistente-giuria" className="text-blue-100 hover:text-cyan-300 transition-colors font-medium text-sm">
                  {t('juryAssistant.menuLabel')}
                </Link>
              )}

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

          {/* STATS CARDS */}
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
            
            {/* Le azioni seguono la giornata di regata: prima, in acqua, dopo l'arrivo */}
            <div className={`grid gap-6 ${quickPhases.length === 3 ? 'md:grid-cols-3' : quickPhases.length === 2 ? 'md:grid-cols-2' : ''}`}>
              {quickPhases.map((phase, index) => (
                <div key={phase.key} className="flex flex-col gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 shrink-0 rounded-full border border-cyan-300/40 bg-cyan-400/10 text-cyan-200 text-xs font-semibold flex items-center justify-center">
                      {index + 1}
                    </span>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-200/90 whitespace-nowrap">
                      {phase.label}
                    </span>
                    {index < quickPhases.length - 1 && (
                      <span className="hidden md:block flex-1 h-px bg-gradient-to-r from-white/25 to-transparent" />
                    )}
                  </div>
                  {phase.items}
                </div>
              ))}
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
    </div>
  );
}

export default DashboardPage;