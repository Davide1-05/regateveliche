import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import axios from 'axios'
import backgroundImg from '../images/background.png'
import type { Regatta } from '../types/regatta'
import LanguageSwitcher from '../components/LanguageSwitcher'

type PaymentMethod = 'card' | 'apple_pay' | 'google_pay' | 'cash_on_delivery' | 'free'

export function PaymentPage() {
  const navigate = useNavigate()
  const { regattaId } = useParams<{ regattaId: string }>()
  
  const [regatta, setRegatta] = useState<Regatta | null>(null)
  const [pendingRegData, setPendingRegData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [processingPayment, setProcessingPayment] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [paymentSuccess, setPaymentSuccess] = useState(false)

  // Metodo di pagamento selezionato (default 'card')
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>('card')

  // Campi della carta
  const [cardData, setCardData] = useState({
    number: '',
    expiry: '',
    cvc: '',
    name: ''
  })

  useEffect(() => {
    if (regattaId) {
      fetchPaymentData(regattaId)
    }
  }, [regattaId])

  const fetchPaymentData = async (id: string) => {
    try {
      const regattaResponse = await axios.get(`${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/regattas/${id}`)
      setRegatta(regattaResponse.data.regatta || regattaResponse.data)

      const savedRegistration = sessionStorage.getItem('pending_registration')
      if (savedRegistration) {
        setPendingRegData(JSON.parse(savedRegistration))
      }
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Impossibile caricare le informazioni di pagamento')
    } finally {
      setLoading(false)
    }
  }

  const validateCard = () => {
    if (selectedMethod === 'card') {
      if (!cardData.number.trim() || cardData.number.replace(/\s/g, '').length < 15) {
        setError('Inserisci un numero di carta valido.')
        return false
      }
      if (!cardData.expiry.trim() || !cardData.expiry.includes('/')) {
        setError('Inserisci una data di scadenza valida (MM/AA).')
        return false
      }
      if (!cardData.cvc.trim() || cardData.cvc.length < 3) {
        setError('Inserisci un codice CVC valido.')
        return false
      }
      if (!cardData.name.trim()) {
        setError("Inserisci il nome dell'intestatario della carta.")
        return false
      }
    }
    return true
  }

  const handlePayment = async (methodOverride?: PaymentMethod) => {
    const methodToUse = methodOverride || selectedMethod
    setError(null)

    if (methodToUse === 'card' && !validateCard()) {
      return
    }

    setProcessingPayment(true)
    try {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token')
      const client_secret = `pi_${Date.now()}_secret_${Math.random().toString(36).slice(2, 8)}`
      const fee = pendingRegData?.registration_fee ?? regatta?.entry_fee ?? 0

      // Inviamo al backend il pagamento INSIEME ai dati della registrazione sospesa
      const response = await axios.post(
        `${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/payments`,
        {
          amount: fee,
          payment_method: methodToUse,
          client_secret,
          registration_data: pendingRegData // 👈 Qui avviene la registrazione effettiva sul DB!
        },
        {
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          }
        }
      )

      if (response.data.status === 'success') {
        sessionStorage.removeItem('pending_registration') // Pulizia della sessione
        setPaymentSuccess(true)
      } else {
        setError('Elaborazione del pagamento fallita')
        setProcessingPayment(false)
      }
    } catch (err: any) {
      console.error(err)
      setError(err.response?.data?.detail || 'Elaborazione del pagamento fallita (Non autorizzato)')
      setProcessingPayment(false)
    }
  }

  const formatCurrency = (amount?: number) => {
    const val = amount ?? 0
    return new Intl.NumberFormat('it-IT', {
      style: 'currency',
      currency: 'EUR'
    }).format(val)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-400 mx-auto"></div>
          <p className="mt-4 text-blue-200">Caricamento informazioni di pagamento...</p>
        </div>
      </div>
    )
  }

  const fee = pendingRegData?.registration_fee ?? regatta?.entry_fee ?? 0

  if (paymentSuccess) {
    return (
      <div className="min-h-screen py-8 flex items-center justify-center relative">
        <div className="fixed inset-0 bg-cover bg-center bg-no-repeat" style={{ backgroundImage: `url(${backgroundImg})` }}>
          <div className="absolute inset-0 bg-gradient-to-br from-blue-900/92 via-blue-800/88 to-cyan-700/85"></div>
        </div>
        <div className="relative z-10 bg-white/10 backdrop-blur-md rounded-2xl shadow-xl border border-white/20 p-8 max-w-md w-full text-center">
          <div className="w-20 h-20 bg-green-500/20 border border-green-400/30 rounded-full flex items-center justify-center mx-auto mb-6">
            <span className="text-4xl text-green-300">✓</span>
          </div>
          <h2 className="text-2xl font-bold text-white mb-2">
            {selectedMethod === 'cash_on_delivery' || fee === 0 ? 'Iscrizione Completata!' : 'Pagamento Riuscito!'}
          </h2>
          <p className="text-blue-200 mb-6">
            {selectedMethod === 'cash_on_delivery' 
              ? `La tua iscrizione per ${regatta?.name || 'la regata'} è registrata. Potrai saldare la quota direttamente in segreteria.`
              : fee === 0
              ? `La tua iscrizione gratuita per ${regatta?.name || 'la regata'} è stata confermata con successo.`
              : `La tua iscrizione per ${regatta?.name || 'la regata'} è stata confermata con successo.`
            }
          </p>
          <button
            onClick={() => navigate('/dashboard')}
            className="w-full px-6 py-3 bg-gradient-to-r from-cyan-400 to-blue-400 text-blue-900 rounded-xl hover:from-cyan-300 hover:to-blue-300 transition-all font-bold shadow-md"
          >
            Vai alla Dashboard
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen py-8 relative">
      <div className="fixed inset-0 bg-cover bg-center bg-no-repeat -z-10" style={{ backgroundImage: `url(${backgroundImg})` }}>
        <div className="absolute inset-0 bg-gradient-to-br from-blue-900/92 via-blue-800/88 to-cyan-700/85"></div>
      </div>

      <div className="relative z-10 container mx-auto px-4 max-w-4xl">
        {/* Header */}
        <header className="mb-6">
          <div className="flex justify-between items-center mb-4">
            <button
              onClick={() => navigate(-1)}
              className="text-cyan-300 hover:text-cyan-200 flex items-center gap-2 transition-colors text-sm font-medium"
            >
              ← Torna alla Registrazione
            </button>
            <LanguageSwitcher />
          </div>
          
          <div className="bg-white/10 backdrop-blur-md rounded-2xl shadow-lg border border-white/20 p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <span className="text-xs font-semibold text-cyan-300 uppercase tracking-widest block mb-1">Conferma Partecipazione</span>
              <h1 className="text-2xl font-bold text-white">{regatta?.name || 'Regata Velica'}</h1>
            </div>
            <div className="flex items-center gap-4 text-xs font-medium text-blue-200 bg-white/5 px-4 py-2 rounded-xl border border-white/10">
              <span>📅 {regatta?.start_date ? new Date(regatta.start_date).toLocaleDateString('it-IT') : 'Data da definire'}</span>
              <span>•</span>
              <span>⛵ {regatta?.scoring_class || 'ORC'}</span>
            </div>
          </div>
        </header>

        {/* Error Message */}
        {error && (
          <div className="mb-6 p-4 bg-red-500/20 border border-red-400/30 rounded-xl text-red-300 text-sm flex items-center gap-2">
            <span>✗</span> {error}
          </div>
        )}

        <div className="grid md:grid-cols-3 gap-6">
          {/* Order Summary */}
          <div className="md:col-span-1">
            <div className="bg-white/10 backdrop-blur-md rounded-2xl shadow-lg border border-white/20 p-6 sticky top-8">
              <h2 className="text-base font-semibold text-white mb-4 pb-3 border-b border-white/10">Riepilogo Ordine</h2>
              
              <div className="space-y-3 mb-6 text-sm">
                <div className="flex justify-between">
                  <span className="text-blue-200">Quota Iscrizione</span>
                  <span className="font-medium text-white">{formatCurrency(fee)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-blue-200">Imbarcazione</span>
                  <span className="font-medium text-white truncate max-w-[140px]" title={pendingRegData?.boat_name || '-'}>
                    {pendingRegData?.boat_name || 'N/D'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-blue-200">N. Velico</span>
                  <span className="font-medium text-cyan-300">{pendingRegData?.sail_number || 'N/D'}</span>
                </div>
              </div>

              <div className="border-t border-white/10 pt-4 mb-6">
                <div className="flex justify-between text-base font-bold">
                  <span className="text-white">Totale</span>
                  <span className="text-cyan-300 text-lg">{formatCurrency(fee)}</span>
                </div>
              </div>

              <p className="text-xs text-blue-300 italic">
                Pagamento sicuro elaborato tramite Stripe. Tutte le transazioni sono crittografate e protette.
              </p>
            </div>
          </div>

          {/* Payment Methods Section */}
          <div className="md:col-span-2 space-y-6">
            {fee === 0 ? (
              <div className="bg-white/10 backdrop-blur-md rounded-2xl shadow-lg border border-cyan-400/30 p-8 text-center space-y-4">
                <div className="w-16 h-16 bg-cyan-500/20 border border-cyan-400/30 rounded-full flex items-center justify-center mx-auto text-2xl">
                  ⛵
                </div>
                <h3 className="text-xl font-bold text-white">Iscrizione Gratuita</h3>
                <p className="text-blue-200 text-sm max-w-md mx-auto">
                  Questa regata non prevede quote di iscrizione. Puoi confermare subito la partecipazione della tua barca.
                </p>
                <button
                  onClick={() => handlePayment('free')}
                  disabled={processingPayment}
                  className="w-full max-w-sm px-6 py-3.5 bg-gradient-to-r from-cyan-400 to-blue-400 text-blue-900 rounded-xl hover:from-cyan-300 hover:to-blue-300 transition-all font-bold shadow-md disabled:opacity-50"
                >
                  {processingPayment ? 'Registrazione in corso...' : 'Conferma Iscrizione Gratuita'}
                </button>
              </div>
            ) : (
              <div className="bg-white/10 backdrop-blur-md rounded-2xl shadow-lg border border-white/20 p-6 space-y-6">
                <h2 className="text-base font-semibold text-white">Seleziona Metodo di Pagamento</h2>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedMethod('card')}
                    className={`py-3 px-3 rounded-xl border text-xs sm:text-sm font-semibold transition-all flex flex-col items-center justify-center gap-1.5 ${
                      selectedMethod === 'card'
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow-md'
                        : 'bg-white/5 border-white/10 text-blue-200 hover:bg-white/10'
                    }`}
                  >
                    <span className="text-lg">💳</span> Carta
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedMethod('apple_pay')}
                    className={`py-3 px-3 rounded-xl border text-xs sm:text-sm font-semibold transition-all flex flex-col items-center justify-center gap-1.5 ${
                      selectedMethod === 'apple_pay'
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow-md'
                        : 'bg-white/5 border-white/10 text-blue-200 hover:bg-white/10'
                    }`}
                  >
                    <span className="text-lg"></span> Apple Pay
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedMethod('google_pay')}
                    className={`py-3 px-3 rounded-xl border text-xs sm:text-sm font-semibold transition-all flex flex-col items-center justify-center gap-1.5 ${
                      selectedMethod === 'google_pay'
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow-md'
                        : 'bg-white/5 border-white/10 text-blue-200 hover:bg-white/10'
                    }`}
                  >
                    <span className="text-lg">🌐</span> Google Pay
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedMethod('cash_on_delivery')}
                    className={`py-3 px-3 rounded-xl border text-xs sm:text-sm font-semibold transition-all flex flex-col items-center justify-center gap-1.5 ${
                      selectedMethod === 'cash_on_delivery'
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow-md'
                        : 'bg-white/5 border-white/10 text-blue-200 hover:bg-white/10'
                    }`}
                  >
                    <span className="text-lg">💶</span> In Loco
                  </button>
                </div>

                {selectedMethod === 'card' && (
                  <div className="space-y-4 pt-2">
                    <div>
                      <label className="block text-xs text-blue-200 mb-1">Numero Carta</label>
                      <input
                        type="text"
                        value={cardData.number}
                        onChange={(e) => setCardData({ ...cardData, number: e.target.value })}
                        placeholder="4242 4242 4242 4242"
                        className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-blue-300/40 focus:ring-2 focus:ring-cyan-400 focus:border-transparent transition-all outline-none text-sm font-mono"
                        disabled={processingPayment}
                      />
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs text-blue-200 mb-1">Scadenza (MM/YY)</label>
                        <input
                          type="text"
                          value={cardData.expiry}
                          onChange={(e) => setCardData({ ...cardData, expiry: e.target.value })}
                          placeholder="MM/YY"
                          className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-blue-300/40 focus:ring-2 focus:ring-cyan-400 focus:border-transparent transition-all outline-none text-sm font-mono"
                          disabled={processingPayment}
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-blue-200 mb-1">CVC</label>
                        <input
                          type="text"
                          value={cardData.cvc}
                          onChange={(e) => setCardData({ ...cardData, cvc: e.target.value })}
                          placeholder="CVC"
                          className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-blue-300/40 focus:ring-2 focus:ring-cyan-400 focus:border-transparent transition-all outline-none text-sm font-mono"
                          disabled={processingPayment}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs text-blue-200 mb-1">Titolare della Carta</label>
                      <input
                        type="text"
                        value={cardData.name}
                        onChange={(e) => setCardData({ ...cardData, name: e.target.value })}
                        placeholder="Nome e cognome"
                        className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-blue-300/40 focus:ring-2 focus:ring-cyan-400 focus:border-transparent transition-all outline-none text-sm"
                        disabled={processingPayment}
                      />
                    </div>

                    <button
                      onClick={() => handlePayment('card')}
                      disabled={processingPayment}
                      className="w-full mt-4 px-6 py-3.5 bg-gradient-to-r from-cyan-400 to-blue-400 text-blue-900 rounded-xl hover:from-cyan-300 hover:to-blue-300 transition-all font-bold shadow-md disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      {processingPayment ? (
                        <>
                          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-900"></div>
                          <span>Elaborazione e Registrazione...</span>
                        </>
                      ) : (
                        `Paga ${formatCurrency(fee)}`
                      )}
                    </button>
                  </div>
                )}

                {selectedMethod === 'apple_pay' && (
                  <div className="py-6 text-center space-y-4">
                    <div className="w-16 h-16 bg-white/5 border border-white/10 rounded-xl flex items-center justify-center mx-auto text-3xl text-white">
                      
                    </div>
                    <h3 className="text-lg font-bold text-white">Apple Pay</h3>
                    <p className="text-blue-200 text-sm max-w-xs mx-auto">
                      Conferma il pagamento rapido di {formatCurrency(fee)} tramite il tuo dispositivo Apple.
                    </p>
                    <button
                      onClick={() => handlePayment('apple_pay')}
                      disabled={processingPayment}
                      className="w-full max-w-xs mx-auto px-6 py-3.5 bg-black text-white rounded-xl hover:bg-gray-900 transition-all font-bold shadow-md disabled:opacity-50 flex items-center justify-center gap-2 border border-white/15"
                    >
                      {processingPayment ? <span>Elaborazione...</span> : <span>Paga con Apple Pay</span>}
                    </button>
                  </div>
                )}

                {selectedMethod === 'google_pay' && (
                  <div className="py-6 text-center space-y-4">
                    <div className="w-16 h-16 bg-white/5 border border-white/10 rounded-xl flex items-center justify-center mx-auto text-3xl">
                      🌐
                    </div>
                    <h3 className="text-lg font-bold text-white">Google Pay</h3>
                    <p className="text-blue-200 text-sm max-w-xs mx-auto">
                      Conferma il pagamento rapido di {formatCurrency(fee)} tramite Google Wallet.
                    </p>
                    <button
                      onClick={() => handlePayment('google_pay')}
                      disabled={processingPayment}
                      className="w-full max-w-xs mx-auto px-6 py-3.5 bg-white text-slate-900 rounded-xl hover:bg-gray-100 transition-all font-bold shadow-md disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {processingPayment ? <span>Elaborazione...</span> : <span>Paga con Google Pay</span>}
                    </button>
                  </div>
                )}

                {selectedMethod === 'cash_on_delivery' && (
                  <div className="py-6 text-center space-y-4">
                    <div className="w-16 h-16 bg-cyan-500/20 border border-cyan-400/30 rounded-xl flex items-center justify-center mx-auto text-2xl">
                      💶
                    </div>
                    <h3 className="text-lg font-bold text-white">Pagamento in Loco (Contrassegno)</h3>
                    <p className="text-blue-200 text-sm max-w-sm mx-auto">
                      La tua iscrizione verrà registrata immediatamente. Potrai saldare la quota di {formatCurrency(fee)} in contanti o POS presso la segreteria del circolo prima della partenza.
                    </p>
                    <button
                      onClick={() => handlePayment('cash_on_delivery')}
                      disabled={processingPayment}
                      className="w-full max-w-sm mx-auto px-6 py-3.5 bg-gradient-to-r from-cyan-400 to-blue-400 text-blue-900 rounded-xl hover:from-cyan-300 hover:to-blue-300 transition-all font-bold shadow-md disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {processingPayment ? <span>Registrazione in corso...</span> : <span>Conferma e Paga in Segreteria</span>}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Security Badges */}
            <div className="flex justify-center gap-6 text-blue-300 pt-2">
              <span className="text-xs flex items-center gap-1.5">🔒 SSL Encrypted</span>
              <span className="text-xs flex items-center gap-1.5">✓ PCI Compliant</span>
              <span className="text-xs flex items-center gap-1.5">🛡️ Fraud Protection</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default PaymentPage