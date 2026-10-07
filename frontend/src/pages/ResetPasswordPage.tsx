import React, { useState } from 'react'
import { useSearchParams, useNavigate, Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import axios from 'axios'
import backgroundImg from '../images/background.png'
// Base URL dell'API, configurabile tramite variabile d'ambiente
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://api.sail.local'

const isValidPassword = (password: string): boolean => {
  const regex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`])[A-Za-z\d!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]{8,}$/
  return regex.test(password)
}

function ResetPasswordPage() {
  const { t } = useTranslation()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const navigate = useNavigate()

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!token) {
      setStatusMsg({
        type: 'error',
        text: t('resetPasswordPage.tokenNotPresentInUrlOrInvalid', 'Token non valido o assente nell\'URL. Richiedi un nuovo link.')
      })
      return
    }

    if (!isValidPassword(newPassword)) {
      setStatusMsg({
        type: 'error',
        text: t('resetPasswordPage.passwordComplexity', 'La password deve contenere almeno 8 caratteri, una lettera maiuscola, una minuscola, un numero e un carattere speciale (es. !@#$%).')
      })
      return
    }

    if (newPassword !== confirmPassword) {
      setStatusMsg({
        type: 'error',
        text: t('resetPasswordPage.passwordsDoNotMatch', 'Le password non coincidono.')
      })
      return
    }

    setLoading(true)
    setStatusMsg(null)

    try {
      const res = await axios.post(`${API_BASE_URL}/auth/reset-password`, {
        token,
        new_password: newPassword,
      })

      setStatusMsg({
        type: 'success',
        text: res.data?.message || t('resetPasswordPage.passwordUpdatedSuccessfully', 'Password aggiornata con successo! Reindirizzamento al login in corso...')
      })

      setTimeout(() => {
        navigate('/login')
      }, 2500)
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err.response?.data?.detail || t('resetPasswordPage.errorUpdatingPassword', 'An error occurred while updating the password. The link may have expired.')
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div
        className="fixed inset-0 bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: `url(${backgroundImg})` }}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-blue-900/92 via-blue-800/88 to-cyan-700/85"></div>
      </div>

      <div className="relative z-10 w-full max-w-md">
        <div className="bg-white/10 backdrop-blur-md rounded-2xl shadow-xl border border-white/20 p-8 text-white">
          <div className="text-center mb-6">
            <h1 className="text-2xl font-bold text-white">
              {t('resetPasswordPage.title', 'Reimposta Password')}
            </h1>
            <p className="text-xs text-blue-200 mt-1">
              {t('resetPasswordPage.subtitle', 'Inserisci la tua nuova chiave di accesso.')}
            </p>
          </div>

          {statusMsg && (
            <div
              className={`mb-5 p-3 rounded-xl text-xs font-semibold ${
                statusMsg.type === 'error'
                  ? 'bg-rose-500/20 text-rose-200 border border-rose-400/40'
                  : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          {!token ? (
            <div className="text-center py-4">
              <p className="text-sm text-amber-200 mb-4">
                {t('resetPasswordPage.noTokenProvided', 'Nessun token di sicurezza trovato. Usa il link ricevuto via email.')}
              </p>
              <Link
                to="/login"
                className="inline-block px-5 py-2.5 rounded-xl bg-cyan-500 text-blue-950 font-bold text-xs hover:bg-cyan-400 transition-colors"
              >
                {t('resetPasswordPage.returnToLogin', 'Torna al Login')}
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs uppercase tracking-wider text-blue-100 mb-1">
                  {t('resetPasswordPage.newPassword', 'Nuova Password')}
                </label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  disabled={loading}
                  className="w-full px-4 py-2.5 bg-white/10 border border-white/20 rounded-lg text-white placeholder-blue-300 focus:ring-2 focus:ring-cyan-400 focus:border-transparent outline-none transition-all disabled:opacity-50"
                />
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider text-blue-100 mb-1">
                  {t('resetPasswordPage.confirmNewPassword', 'Conferma Nuova Password')}
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  disabled={loading}
                  className="w-full px-4 py-2.5 bg-white/10 border border-white/20 rounded-lg text-white placeholder-blue-300 focus:ring-2 focus:ring-cyan-400 focus:border-transparent outline-none transition-all disabled:opacity-50"
                />
              </div>

              <button
                type="submit"
                disabled={loading || !newPassword}
                className="w-full bg-gradient-to-r from-cyan-400 to-blue-400 text-blue-900 py-3 rounded-lg font-bold hover:from-cyan-300 hover:to-blue-300 transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed mt-2"
              >
                {loading 
                  ? t('resetPasswordPage.saving', 'Salvataggio in corso...') 
                  : t('resetPasswordPage.confirmNewPasswordBtn', 'Conferma Nuova Password')
                }
              </button>

              <div className="text-center pt-2">
                <Link to="/login" className="text-xs text-cyan-200 hover:text-white transition-colors">
                  {t('resetPasswordPage.backToLogin', '← Torna al Login')}
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}

export default ResetPasswordPage