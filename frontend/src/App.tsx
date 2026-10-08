import { BrowserRouter as Router, Routes, Route, useNavigate } from 'react-router-dom'
import { useEffect } from 'react'
import axios from 'axios'
import './i18n/index' // Inizializza i18n per tutte le lingue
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

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://api.sail.local'

// Variabili per gestire la coda delle richieste durante il refresh
let isRefreshing = false
interface FailedRequestQueueItem {
  resolve: (token: string) => void
  reject: (err: unknown) => void
}
let failedQueue: FailedRequestQueueItem[] = []

const processQueue = (error: unknown, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error)
    } else if (token) {
      prom.resolve(token)
    }
  })
  failedQueue = []
}

// Hook per l'intercettore Axios con refresh automatico del token
const useAuthInterceptor = () => {
  const navigate = useNavigate()

  useEffect(() => {
    // 1. Inietta automaticamente il token in tutte le richieste in uscita
    const reqInterceptor = axios.interceptors.request.use(
      (config) => {
        const token = localStorage.getItem('access_token') || localStorage.getItem('token')
        if (token && config.headers) {
          config.headers.Authorization = `Bearer ${token}`
        }
        return config
      },
      (error) => Promise.reject(error)
    )

    // 2. Gestisce gli errori 401 provando il refresh del token prima del logout
    const resInterceptor = axios.interceptors.response.use(
      (response) => response,
      async (error) => {
        const originalRequest = error.config as (typeof error.config & { _retry?: boolean }) | undefined

        // Se non è un errore 401 o non c'è config, lascia proseguire l'errore
        if (!error.response || error.response.status !== 401 || !originalRequest) {
          return Promise.reject(error)
        }

        const requestUrl = originalRequest.url || ''
        // Escludi gli endpoint di autenticazione per non entrare in loop infinito
        if (
          requestUrl.includes('/auth/login') ||
          requestUrl.includes('/auth/refresh') ||
          requestUrl.includes('/auth/register')
        ) {
          return Promise.reject(error)
        }

        // Se la richiesta è già un tentativo di retry fallito, cancella la sessione e disconnetti
        if (originalRequest._retry) {
          localStorage.removeItem('access_token')
          localStorage.removeItem('refresh_token')
          localStorage.removeItem('token_type')
          localStorage.removeItem('user_role')
          localStorage.removeItem('token')
          localStorage.removeItem('user')

          if (!window.location.pathname.includes('/login')) {
            navigate('/login')
          }
          return Promise.reject(error)
        }

        const refreshToken = localStorage.getItem('refresh_token')
        if (!refreshToken) {
          localStorage.removeItem('access_token')
          localStorage.removeItem('token_type')
          localStorage.removeItem('user_role')
          localStorage.removeItem('token')
          localStorage.removeItem('user')

          if (!window.location.pathname.includes('/login')) {
            navigate('/login')
          }
          return Promise.reject(error)
        }

        // Se un'altra richiesta sta già eseguendo il refresh, metti in coda questa
        if (isRefreshing) {
          return new Promise<string>((resolve, reject) => {
            failedQueue.push({ resolve, reject })
          })
            .then((newToken) => {
              if (originalRequest.headers) {
                originalRequest.headers.Authorization = `Bearer ${newToken}`
              }
              return axios(originalRequest)
            })
            .catch((err) => Promise.reject(err))
        }

        originalRequest._retry = true
        isRefreshing = true

        try {
          // Richiesta di rinnovo del token al backend
          const refreshResponse = await axios.post(`${API_BASE_URL}/auth/refresh`, {
            refresh_token: refreshToken,
          })

          const { access_token, refresh_token: newRefreshToken } = refreshResponse.data

          localStorage.setItem('access_token', access_token)
          if (newRefreshToken) {
            localStorage.setItem('refresh_token', newRefreshToken)
          }

          if (axios.defaults.headers.common) {
            axios.defaults.headers.common['Authorization'] = `Bearer ${access_token}`
          }
          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${access_token}`
          }

          processQueue(null, access_token)
          return axios(originalRequest)
        } catch (refreshErr) {
          processQueue(refreshErr, null)
          localStorage.removeItem('access_token')
          localStorage.removeItem('refresh_token')
          localStorage.removeItem('token_type')
          localStorage.removeItem('user_role')
          localStorage.removeItem('token')
          localStorage.removeItem('user')

          if (!window.location.pathname.includes('/login')) {
            navigate('/login')
          }
          return Promise.reject(refreshErr)
        } finally {
          isRefreshing = false
        }
      }
    )

    return () => {
      axios.interceptors.request.eject(reqInterceptor)
      axios.interceptors.response.eject(resInterceptor)
    }
  }, [navigate])
}

// Segnaposto temporaneo per la pagina profilo
const ProfilePlaceholder = () => (
  <div className="min-h-screen bg-slate-900 text-white p-8">
    <h1 className="text-2xl font-bold text-cyan-400 mb-2">Profilo Utente & Tessera FIV</h1>
    <p className="text-sm text-slate-400">Pagina profilo in fase di sviluppo.</p>
  </div>
)

// Componente interno che sfrutta il Router per la navigazione dell'intercettore
function AppContent() {
  useAuthInterceptor()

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

      {/* Rotta Bacheca Proteste */}
      <Route path="/regattas/:regattaId/protests" element={<ProtestsPage />} />

      <Route path="/clubs" element={<ClubsPage />} />

      {/* Rotta Profilo Utente */}
      <Route path="/profile" element={<ProfilePlaceholder />} />
    </Routes>
  )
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