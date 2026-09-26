import { BrowserRouter as Router, Routes, Route, useNavigate } from 'react-router-dom'
import { useEffect } from 'react'
import axios from 'axios'
import './i18n/index'; // Inizializza i18n per tutte le lingue
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import DashboardPage from './pages/DashboardPage'
import TacticalDashboardPage from './pages/TacticalDashboardPage'
import { OfficialNoticeBoardPage } from './pages/OfficialNoticeBoardPage'
import { PaymentPage } from './pages/PaymentPage'
import RegattaRegistrationPage from './pages/RegattaRegistrationPage'
import RegattaMapPage from './pages/RegattaMapPage'
import RegattasPage from './pages/RegattasPage'
import ClubsPage from './pages/ClubsPage'
import ProtestsPage from './pages/ProtestsPage'
import { PluginProvider } from './config/featureFlags'

// Hook per l'intercettore Axios posizionato correttamente dentro il Router
const useAuthInterceptor = () => {
  const navigate = useNavigate();

  useEffect(() => {
    // 1. INIETTA AUTOMATICAMENTE IL TOKEN IN TUTTE LE RICHIESTE IN USCITA
    const reqInterceptor = axios.interceptors.request.use(
      (config) => {
        const token = localStorage.getItem('access_token') || localStorage.getItem('token');
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    // 2. GESTISCE LA SCADENZA SESSIONE / ERRORI 401 IN ENTRATA
    const resInterceptor = axios.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error.response && error.response.status === 401) {
          // Pulisce i dati di autenticazione dal localStorage
          localStorage.removeItem('access_token');
          localStorage.removeItem('token_type');
          localStorage.removeItem('user_role');
          localStorage.removeItem('token');
          localStorage.removeItem('user');

          // Reindirizza al login se non ci si trova già
          if (!window.location.pathname.includes('/login')) {
            navigate('/login');
          }
        }
        return Promise.reject(error);
      }
    );

    return () => {
      axios.interceptors.request.eject(reqInterceptor);
      axios.interceptors.response.eject(resInterceptor);
    };
  }, [navigate]);
};

// Segnaposto temporaneo per la pagina profilo
const ProfilePlaceholder = () => (
  <div className="min-h-screen bg-slate-900 text-white p-8">
    <h1 className="text-2xl font-bold text-cyan-400 mb-2">Profilo Utente & Tessera FIV</h1>
    <p className="text-sm text-slate-400">Pagina profilo in fase di sviluppo.</p>
  </div>
);

// Componente interno che sfrutta il Router per la navigazione dell'intercettore
function AppContent() {
  useAuthInterceptor();

  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/dashboard" element={<DashboardPage />} />
      
      {/* Tactical Dashboard - Supporta entrambi i percorsi */}
      <Route path="/tactical" element={<TacticalDashboardPage />} />
      <Route path="/tactical-dashboard" element={<TacticalDashboardPage />} />
    
      <Route path="/notices" element={<OfficialNoticeBoardPage />} />
      <Route path="/payment/:regattaId" element={<PaymentPage />} />

      {/* Rotte Iscrizione Regata */}
      <Route path="/regattas/:regattaId/register" element={<RegattaRegistrationPage />} />
      <Route path="/regatta-registration/:regattaId" element={<RegattaRegistrationPage />} />

      <Route path="/map" element={<RegattaMapPage />} />
      <Route path="/regattas" element={<RegattasPage />} />
      
      {/* ⚖️ Rotta Bacheca Proteste */}
      <Route path="/regattas/:regattaId/protests" element={<ProtestsPage />} />

      <Route path="/clubs" element={<ClubsPage />} />

      {/* Rotta Profilo Utente */}
      <Route path="/profile" element={<ProfilePlaceholder />} />
    </Routes>
  );
}

function App() {
  return (
    <PluginProvider>
      <Router>
        <AppContent />
      </Router>
    </PluginProvider>
  )
}

export default App