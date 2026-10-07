import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import backgroundImg from '../images/background.png';
import LanguageSwitcher from '../components/LanguageSwitcher';
import PluginToggle from '../components/PluginToggle';
import { usePluginState } from '../config/featureFlags';
import { useDashboardStats } from '../hooks/useDashboardStats';
import UserProfileDrawer from '../components/UserProfileDrawer';
//questa pagina è la dashboard principale dell'applicazione, accessibile dopo il login. Mostra statistiche generali, link rapidi e una sezione dedicata alle proteste delle regate completate.
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://api.sail.local';

function DashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const tacticalDashboardEnabled = usePluginState('tactical_dashboard');
  const { stats, isLoading, isPollingActive } = useDashboardStats(30000);

  // Stato per le regate completate e per il filtro di ricerca interno
  const [completedRegattas, setCompletedRegattas] = useState<any[]>([]);
  const [protestSearchQuery, setProtestSearchQuery] = useState('');
  const [loadingRegattas, setLoadingRegattas] = useState(false);

  // Controllo RBAC identico a ClubsPage e LoginPage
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

  const handleLogout = () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('token_type');
    localStorage.removeItem('user_role');
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/login';
  };

  // Filtra le regate completate in base alla stringa digitata nella barra di ricerca del box
  const filteredCompletedRegattas = completedRegattas.filter((reg) =>
    reg.name.toLowerCase().includes(protestSearchQuery.toLowerCase())
  );
  
  return (
    <div className="min-h-screen">
      {/* Background overlay */}
      <div 
        className="fixed inset-0 bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: `url(${backgroundImg})` }}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-blue-900/92 via-blue-800/88 to-cyan-700/85"></div>
      </div>

      {/* Content */}
      <div className="relative z-10">
        <header 
          style={{ position: 'relative', zIndex: 100 }} 
          className="bg-white/15 backdrop-blur-md border-b border-white/20 shadow-lg"
        >
          <div className="container mx-auto px-6 py-4 flex justify-between items-center">
            <h1 className="text-2xl font-bold text-white">{t('dashboard.title')}</h1>
            
            <nav className="flex gap-6 items-center">
              <Link to="/regattas" className="text-blue-100 hover:text-cyan-300 transition-colors">
                {t('dashboard.regattas')}
              </Link>
              <Link to="/clubs" className="text-blue-100 hover:text-cyan-300 transition-colors">
                {t('dashboard.clubs')}
              </Link>
              <Link to="/map" className="text-blue-100 hover:text-cyan-300 transition-colors">
                {t('dashboard.regattaMap')}
              </Link>
              
              <LanguageSwitcher />
              
              {/* 🎛️ PLUGIN TOGGLE: Visibile e utilizzabile SOLO se l'utente è ADMIN */}
              {isAdmin && (
                <div className="flex items-center gap-2 pl-4 border-l border-white/20">
                  <span className="text-xs text-blue-200">{t('plugins.tacticalDashboard')}</span>
                  <PluginToggle pluginId="tactical_dashboard" showLabel={false} />
                </div>
              )}

              <div className="flex items-center gap-3 pl-4 border-l border-white/20">
                <button 
                  onClick={handleLogout}
                  className="text-red-300 hover:text-red-200 transition-colors font-semibold text-sm px-2 py-1 rounded-lg hover:bg-red-500/10"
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
            <h2 className="text-xl font-semibold text-white mb-4">{t('dashboard.welcome')}</h2>
            <p className="text-blue-100">{t('dashboard.description')}</p>
          </section>

          <div className="grid md:grid-cols-3 gap-6 mb-8">
            <div className="bg-white/10 backdrop-blur-sm rounded-xl shadow-sm border border-white/20 p-6 hover:bg-white/15 transition-colors relative overflow-hidden">
              {isLoading && (
                <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white"></div>
                </div>
              )}
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-blue-200 text-sm">{t('dashboard.activeRegattas')}</p>
                  <p className="text-3xl font-bold text-white mt-1">
                    {stats?.active_regattas ?? (isLoading ? '-' : '0')}
                  </p>
                </div>
                <span className="text-4xl">🏁</span>
              </div>
              {isPollingActive && !isLoading && (
                <div className="absolute bottom-2 right-2">
                  <span className="inline-flex h-2 w-2 rounded-full bg-green-400 animate-pulse"></span>
                </div>
              )}
            </div>

            <div className="bg-white/10 backdrop-blur-sm rounded-xl shadow-sm border border-white/20 p-6 hover:bg-white/15 transition-colors relative overflow-hidden">
              {isLoading && (
                <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white"></div>
                </div>
              )}
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-blue-200 text-sm">{t('dashboard.registeredBoats')}</p>
                  <p className="text-3xl font-bold text-white mt-1">
                    {stats?.registered_sailors ?? (isLoading ? '-' : '0')}
                  </p>
                </div>
                <span className="text-4xl">⛵</span>
              </div>
              {isPollingActive && !isLoading && (
                <div className="absolute bottom-2 right-2">
                  <span className="inline-flex h-2 w-2 rounded-full bg-green-400 animate-pulse"></span>
                </div>
              )}
            </div>

            <div className="bg-white/10 backdrop-blur-sm rounded-xl shadow-sm border border-white/20 p-6 hover:bg-white/15 transition-colors relative overflow-hidden">
              {isLoading && (
                <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white"></div>
                </div>
              )}
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-blue-200 text-sm">{t('dashboard.upcomingEvents')}</p>
                  <p className="text-3xl font-bold text-white mt-1">
                    {stats?.upcoming_events ?? (isLoading ? '-' : '0')}
                  </p>
                </div>
                <span className="text-4xl">📅</span>
              </div>
              {isPollingActive && !isLoading && (
                <div className="absolute bottom-2 right-2">
                  <span className="inline-flex h-2 w-2 rounded-full bg-green-400 animate-pulse"></span>
                </div>
              )}
            </div>
          </div>

          <section className="bg-white/10 backdrop-blur-sm rounded-xl shadow-sm border border-white/20 p-6 hover:bg-white/15 transition-colors">
            <h3 className="text-lg font-semibold text-white mb-4">{t('dashboard.quickActions')}</h3>
            
            <div className="grid md:grid-cols-2 gap-4">
              {isAdmin ? (
                <Link to="/regattas" className="flex items-center gap-3 p-4 bg-white/5 border border-white/10 rounded-lg hover:bg-white/15 transition-colors group">
                  <span className="text-2xl group-hover:scale-110 transition-transform">➕</span>
                  <div>
                    <p className="font-medium text-white">{t('dashboard.createRegatta')}</p>
                    <p className="text-sm text-blue-200">{t('dashboard.createNewEvent')}</p>
                  </div>
                </Link>
              ) : (
                <Link to="/regattas" className="flex items-center gap-3 p-4 bg-white/5 border border-white/10 rounded-lg hover:bg-white/15 transition-colors group">
                  <span className="text-2xl group-hover:scale-110 transition-transform">⛵</span>
                  <div>
                    <p className="font-medium text-white">{t('dashboard.joinRegatta')}</p>
                    <p className="text-sm text-blue-200">{t('dashboard.joinRegattaDesc')}</p>
                  </div>
                </Link>
              )}

              {isAdmin ? (
                <Link to="/clubs" className="flex items-center gap-3 p-4 bg-white/5 border border-white/10 rounded-lg hover:bg-white/15 transition-colors group">
                  <span className="text-2xl group-hover:scale-110 transition-transform">🏢</span>
                  <div>
                    <p className="font-medium text-white">{t('dashboard.manageClub')}</p>
                    <p className="text-sm text-blue-200">{t('dashboard.updateClubInfo')}</p>
                  </div>
                </Link>
              ) : (
                <Link to="/clubs" className="flex items-center gap-3 p-4 bg-white/5 border border-white/10 rounded-lg hover:bg-white/15 transition-colors group">
                  <span className="text-2xl group-hover:scale-110 transition-transform">🏛️</span>
                  <div>
                    <p className="font-medium text-white">{t('dashboard.viewClubs')}</p>
                    <p className="text-sm text-blue-200">{t('dashboard.viewClubsDesc')}</p>
                  </div>
                </Link>
              )}

              {tacticalDashboardEnabled ? (
                <Link to="/tactical-dashboard" className="flex items-center justify-between p-4 bg-cyan-500/10 border border-cyan-400/30 rounded-lg hover:bg-cyan-500/20 transition-colors group">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl group-hover:scale-110 transition-transform">📡</span>
                    <div>
                      <p className="font-medium text-white">{t('dashboard.tacticalCommand')}</p>
                      <p className="text-sm text-blue-200">{t('dashboard.realTimeWrsAnalysis')}</p>
                    </div>
                  </div>
                </Link>
              ) : (
                <div 
                  onClick={() => alert(t('plugins.disabledAlertMessage'))}
                  className="flex items-center justify-between p-4 bg-white/5 border border-white/5 rounded-lg opacity-40 cursor-not-allowed select-none"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">📡</span>
                    <div>
                      <p className="font-medium text-white">{t('dashboard.tacticalCommand')}</p>
                      <p className="text-sm text-blue-200">{t('dashboard.realTimeWrsAnalysis')}</p>
                    </div>
                  </div>
                  <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded font-bold uppercase tracking-wider">
                    {t('plugins.offStatus')}
                  </span>
                </div>
              )}

              <Link to="/map" className="flex items-center gap-3 p-4 bg-cyan-500/10 border border-cyan-400/30 rounded-lg hover:bg-cyan-500/20 transition-colors group">
                <span className="text-2xl group-hover:scale-110 transition-transform">🗺️</span>
                <div>
                  <p className="font-medium text-white">{t('dashboard.regattaMap')}</p>
                  <p className="text-sm text-blue-200">{t('dashboard.gpsTracking')}</p>
                </div>
              </Link>
            </div>
          </section>

          {/* SEZIONE: Bacheca Proteste e Regate Concluse */}
          <section className="mt-8 bg-white/10 backdrop-blur-sm rounded-xl shadow-sm border border-white/20 p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
              <div>
                <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                  <span>⚖️</span> {t('dashboard.protestsBoard')}
                </h3>
                <p className="text-sm text-blue-200 mt-0.5">
                  {t('dashboard.protestsDesc')}
                </p>
              </div>

              {/* Barra di ricerca interna al box */}
              {completedRegattas.length > 0 && (
                <div className="w-full md:w-72">
                  <input
                    type="text"
                    placeholder={t('dashboard.searchCompletedRegatta')}
                    value={protestSearchQuery}
                    onChange={(e) => setProtestSearchQuery(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white/10 border border-white/20 rounded-lg text-sm text-white placeholder-blue-300 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                  />
                </div>
              )}
            </div>

            {loadingRegattas ? (
              <div className="text-center py-6">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-cyan-400 mx-auto"></div>
              </div>
            ) : completedRegattas.length === 0 ? (
              <div className="bg-white/5 rounded-lg p-6 text-center text-slate-300 text-sm italic border border-white/5">
                {t('dashboard.noCompletedRegattas')}
              </div>
            ) : filteredCompletedRegattas.length === 0 ? (
              <div className="bg-white/5 rounded-lg p-6 text-center text-slate-300 text-sm italic border border-white/5">
                {t('dashboard.noRegattaMatchQuery', { query: protestSearchQuery })}
              </div>
            ) : (
              /* Contenitore con altezza massima e barra di scorrimento verticale (overflow-y-auto) */
              <div className="max-h-[380px] overflow-y-auto pr-2 custom-scrollbar">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredCompletedRegattas.map((reg) => (
                    <div 
                      key={reg.id}
                      className="bg-white/5 border border-white/10 rounded-xl p-5 flex flex-col justify-between hover:bg-white/10 transition-all shadow-md"
                    >
                      <div>
                        <div className="flex justify-between items-start gap-2">
                          <h4 className="font-semibold text-white text-base">{reg.name}</h4>
                          <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full uppercase font-bold tracking-wider shrink-0">
                            {t('dashboard.completedBadge')}
                          </span>
                        </div>
                        <p className="text-xs text-cyan-300 font-medium mt-2 flex items-center gap-1">
                          <span>🏆</span> {t('dashboard.scoringTypeLabel', { class: reg.scoring_class || 'ORC' })}
                        </p>
                      </div>

                      <div className="mt-5 pt-3 border-t border-white/10 flex justify-end">
                        <button
                          onClick={() => navigate(`/regattas/${reg.id}/protests`)}
                          className="px-4 py-2 bg-cyan-500 hover:bg-cyan-600 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
                        >
                          <span>⚖️</span> {t('dashboard.viewManageProtests')}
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