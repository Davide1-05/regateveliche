import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import axios from 'axios'
import backgroundImg from '../images/background.png'
import type { Regatta } from '../types/regatta'
import LanguageSwitcher from '../components/LanguageSwitcher'
import { useTranslation } from 'react-i18next'
import { 
  BoatIcon, 
  CalendarIcon, 
  CreditCardIcon, 
  AppleIcon, 
  GoogleIcon, 
  CashIcon, 
  LockIcon, 
  ShieldCheckIcon, 
  CheckIcon, 
  AlertCircleIcon 
} from '../components/common/DashboardIcons'

type PaymentMethod = 'card' | 'apple_pay' | 'google_pay' | 'cash_on_delivery' | 'free'

export function PaymentPage() {
  const navigate = useNavigate()
  const { regattaId } = useParams<{ regattaId: string }>()
  const { t } = useTranslation()
  
  const [regatta, setRegatta] = useState<Regatta | null>(null)
  const [pendingRegData, setPendingRegData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [processingPayment, setProcessingPayment] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [paymentSuccess, setPaymentSuccess] = useState(false)

  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>('card')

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
      const regattaResponse = await axios.get(`${import.meta.env.VITE_API_URL || 'http://api.sail.local'}/regattas/${id}`)
      setRegatta(regattaResponse.data.regatta || regattaResponse.data)

      const savedRegistration = sessionStorage.getItem('pending_registration')
      if (savedRegistration) {
        setPendingRegData(JSON.parse(savedRegistration))
      }
    } catch (err: any) {
      setError(err.response?.data?.detail || t('paymentPage.loadingPaymentInfoError'))
    } finally {
      setLoading(false)
    }
  }

  const validateCard = () => {
    if (selectedMethod === 'card') {
      if (!cardData.number.trim() || cardData.number.replace(/\s/g, '').length < 15) {
        setError(t('paymentPage.cardNumberError'))
        return false
      }
      if (!cardData.expiry.trim() || !cardData.expiry.includes('/')) {
        setError(t('paymentPage.expiryDateError'))
        return false
      }
      if (!cardData.cvc.trim() || cardData.cvc.length < 3) {
        setError(t('paymentPage.cvcError'))
        return false
      }
      if (!cardData.name.trim()) {
        setError(t('paymentPage.cardholderNameError'))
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

      const response = await axios.post(
        `${import.meta.env.VITE_API_URL || 'http://api.sail.local'}/payments`,
        {
          amount: fee,
          payment_method: methodToUse,
          client_secret,
          registration_data: pendingRegData
        },
        {
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          }
        }
      )

      if (response.data.status === 'success') {
        sessionStorage.removeItem('pending_registration')
        setPaymentSuccess(true)
      } else {
        setError(t('paymentPage.paymentFailed'))
        setProcessingPayment(false)
      }
    } catch (err: any) {
      console.error(err)
      setError(err.response?.data?.detail || t('paymentPage.paymentFailedUnauthorized'))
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
          <p className="mt-4 text-blue-200">{t('paymentPage.loadingPaymentInfo')}</p>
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
          <div className="w-20 h-20 bg-emerald-500/20 border border-emerald-400/30 rounded-full flex items-center justify-center mx-auto mb-6 text-emerald-300">
            <CheckIcon className="w-10 h-10" />
          </div>
          <h2 className="text-2xl font-bold text-white mb-2">
            {selectedMethod === 'cash_on_delivery' || fee === 0 ? t('paymentPage.registrationComplete') : t('paymentPage.paymentSuccess')}
          </h2>
          <p className="text-blue-200 mb-6">
            {selectedMethod === 'cash_on_delivery' 
              ? t('paymentPage.cashOnDeliveryConfirmation', { name: regatta?.name || t('paymentPage.defaultRegattaName') })
              : fee === 0
              ? t('paymentPage.freeRegistrationConfirmed', { name: regatta?.name || t('paymentPage.defaultRegattaName') })
              : t('paymentPage.registrationConfirmed', { name: regatta?.name || t('paymentPage.defaultRegattaName') })
            }
          </p>
          <button
            onClick={() => navigate('/dashboard')}
            className="w-full px-6 py-3 bg-gradient-to-r from-cyan-400 to-blue-400 text-blue-900 rounded-xl hover:from-cyan-300 hover:to-blue-300 transition-all font-bold shadow-md cursor-pointer"
          >
            {t('paymentPage.goToDashboard')}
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
              className="text-cyan-300 hover:text-cyan-200 flex items-center gap-2 transition-colors text-sm font-medium cursor-pointer"
            >
              ← {t('paymentPage.backToRegistration')}
            </button>
            <LanguageSwitcher />
          </div>
          
          <div className="bg-white/10 backdrop-blur-md rounded-2xl shadow-lg border border-white/20 p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <span className="text-xs font-semibold text-cyan-300 uppercase tracking-widest block mb-1">{t('paymentPage.confirmParticipation')}</span>
              <h1 className="text-2xl font-bold text-white">{regatta?.name || t('paymentPage.defaultRegattaName')}</h1>
            </div>
            <div className="flex items-center gap-3 text-xs font-medium text-blue-200 bg-white/5 px-4 py-2 rounded-xl border border-white/10">
              <span className="flex items-center gap-1.5">
                <CalendarIcon className="w-3.5 h-3.5 text-blue-300 shrink-0" />
                <span>{regatta?.start_date ? new Date(regatta.start_date).toLocaleDateString('it-IT') : 'Data da definire'}</span>
              </span>
              <span>•</span>
              <span className="flex items-center gap-1.5">
                <BoatIcon className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                <span>{regatta?.scoring_class || 'ORC'}</span>
              </span>
            </div>
          </div>
        </header>

        {/* Error Message */}
        {error && (
          <div className="mb-6 p-4 bg-red-500/20 border border-red-400/30 rounded-xl text-red-300 text-sm flex items-center gap-2.5">
            <AlertCircleIcon className="w-4 h-4 text-red-300 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid md:grid-cols-3 gap-6">
          {/* Order Summary */}
          <div className="md:col-span-1">
            <div className="bg-white/10 backdrop-blur-md rounded-2xl shadow-lg border border-white/20 p-6 sticky top-8">
              <h2 className="text-base font-semibold text-white mb-4 pb-3 border-b border-white/10">{t('paymentPage.orderSummary')}</h2>
              
              <div className="space-y-3 mb-6 text-sm">
                <div className="flex justify-between">
                  <span className="text-blue-200">{t('paymentPage.entryFee')}</span>
                  <span className="font-medium text-white">{formatCurrency(fee)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-blue-200">{t('paymentPage.boat')}</span>
                  <span className="font-medium text-white truncate max-w-[140px]" title={pendingRegData?.boat_name || '-'}>
                    {pendingRegData?.boat_name || 'N/D'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-blue-200">{t('paymentPage.sailNumber')}</span>
                  <span className="font-medium text-cyan-300">{pendingRegData?.sail_number || 'N/D'}</span>
                </div>
              </div>

              <div className="border-t border-white/10 pt-4 mb-6">
                <div className="flex justify-between text-base font-bold">
                  <span className="text-white">{t('paymentPage.total')}</span>
                  <span className="text-cyan-300 text-lg">{formatCurrency(fee)}</span>
                </div>
              </div>

              <p className="text-xs text-blue-300 italic flex items-center gap-1.5">
                <LockIcon className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                <span>{t('paymentPage.securePaymentInfo')}</span>
              </p>
            </div>
          </div>

          {/* Payment Methods Section */}
          <div className="md:col-span-2 space-y-6">
            {fee === 0 ? (
              <div className="bg-white/10 backdrop-blur-md rounded-2xl shadow-lg border border-cyan-400/30 p-8 text-center space-y-4">
                <div className="w-16 h-16 bg-cyan-500/20 border border-cyan-400/30 rounded-full flex items-center justify-center mx-auto text-cyan-300">
                  <BoatIcon className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-bold text-white">{t('paymentPage.freeRegistrationTitle')}</h3>
                <p className="text-blue-200 text-sm max-w-md mx-auto">
                  {t('paymentPage.freeRegistrationDescription')}
                </p>
                <button
                  onClick={() => handlePayment('free')}
                  disabled={processingPayment}
                  className="w-full max-w-sm px-6 py-3.5 bg-gradient-to-r from-cyan-400 to-blue-400 text-blue-900 rounded-xl hover:from-cyan-300 hover:to-blue-300 transition-all font-bold shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {processingPayment ? t('paymentPage.processing') : t('paymentPage.confirmFreeRegistration')}
                </button>
              </div>
            ) : (
              <div className="bg-white/10 backdrop-blur-md rounded-2xl shadow-lg border border-white/20 p-6 space-y-6">
                <h2 className="text-base font-semibold text-white">{t('paymentPage.selectPaymentMethod')}</h2>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedMethod('card')}
                    className={`py-3 px-3 rounded-xl border text-xs sm:text-sm font-semibold transition-all flex flex-col items-center justify-center gap-2 cursor-pointer ${
                      selectedMethod === 'card'
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow-md'
                        : 'bg-white/5 border-white/10 text-blue-200 hover:bg-white/10'
                    }`}
                  >
                    <CreditCardIcon className="w-5 h-5 text-current" />
                    <span>{t('paymentPage.cardButtonLabel')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedMethod('apple_pay')}
                    className={`py-3 px-3 rounded-xl border text-xs sm:text-sm font-semibold transition-all flex flex-col items-center justify-center gap-2 cursor-pointer ${
                      selectedMethod === 'apple_pay'
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow-md'
                        : 'bg-white/5 border-white/10 text-blue-200 hover:bg-white/10'
                    }`}
                  >
                    <AppleIcon className="w-5 h-5 text-current" />
                    <span>Apple Pay</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedMethod('google_pay')}
                    className={`py-3 px-3 rounded-xl border text-xs sm:text-sm font-semibold transition-all flex flex-col items-center justify-center gap-2 cursor-pointer ${
                      selectedMethod === 'google_pay'
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow-md'
                        : 'bg-white/5 border-white/10 text-blue-200 hover:bg-white/10'
                    }`}
                  >
                    <GoogleIcon className="w-5 h-5 text-current" />
                    <span>Google Pay</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedMethod('cash_on_delivery')}
                    className={`py-3 px-3 rounded-xl border text-xs sm:text-sm font-semibold transition-all flex flex-col items-center justify-center gap-2 cursor-pointer ${
                      selectedMethod === 'cash_on_delivery'
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow-md'
                        : 'bg-white/5 border-white/10 text-blue-200 hover:bg-white/10'
                    }`}
                  >
                    <CashIcon className="w-5 h-5 text-current" />
                    <span>{t('paymentPage.cashOnDeliveryLabel')}</span>
                  </button>
                </div>

                {selectedMethod === 'card' && (
                  <div className="space-y-4 pt-2">
                    <div>
                      <label className="block text-xs text-blue-200 mb-1">{t('paymentPage.cardNumber')}</label>
                      <input
                        type="text"
                        value={cardData.number}
                        onChange={(e) => setCardData({ ...cardData, number: e.target.value })}
                        placeholder={t('paymentPage.cardNumberPlaceholder')}
                        className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-blue-300/40 focus:ring-2 focus:ring-cyan-400 focus:border-transparent transition-all outline-none text-sm font-mono"
                        disabled={processingPayment}
                      />
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs text-blue-200 mb-1">{t('paymentPage.expiryDate')}</label>
                        <input
                          type="text"
                          value={cardData.expiry}
                          onChange={(e) => setCardData({ ...cardData, expiry: e.target.value })}
                          placeholder={t('paymentPage.expiryDatePlaceholder')}
                          className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-blue-300/40 focus:ring-2 focus:ring-cyan-400 focus:border-transparent transition-all outline-none text-sm font-mono"
                          disabled={processingPayment}
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-blue-200 mb-1">{t('paymentPage.cvc')}</label>
                        <input
                          type="text"
                          value={cardData.cvc}
                          onChange={(e) => setCardData({ ...cardData, cvc: e.target.value })}
                          placeholder={t('paymentPage.cvcPlaceholder')}
                          className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-blue-300/40 focus:ring-2 focus:ring-cyan-400 focus:border-transparent transition-all outline-none text-sm font-mono"
                          disabled={processingPayment}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs text-blue-200 mb-1">{t('paymentPage.cardholderName')}</label>
                      <input
                        type="text"
                        value={cardData.name}
                        onChange={(e) => setCardData({ ...cardData, name: e.target.value })}
                        placeholder={t('paymentPage.cardholderNamePlaceholder')}
                        className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-blue-300/40 focus:ring-2 focus:ring-cyan-400 focus:border-transparent transition-all outline-none text-sm"
                        disabled={processingPayment}
                      />
                    </div>

                    <button
                      onClick={() => handlePayment('card')}
                      disabled={processingPayment}
                      className="w-full mt-4 px-6 py-3.5 bg-gradient-to-r from-cyan-400 to-blue-400 text-blue-900 rounded-xl hover:from-cyan-300 hover:to-blue-300 transition-all font-bold shadow-md disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {processingPayment ? (
                        <>
                          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-900"></div>
                          <span>{t('paymentPage.processingAndRegistering')}</span>
                        </>
                      ) : (
                        `${t('paymentPage.payButtonLabel')} ${formatCurrency(fee)}`
                      )}
                    </button>
                  </div>
                )}

                {selectedMethod === 'apple_pay' && (
                  <div className="py-6 text-center space-y-4">
                    <div className="w-16 h-16 bg-white/5 border border-white/10 rounded-xl flex items-center justify-center mx-auto text-white">
                      <AppleIcon className="w-8 h-8" />
                    </div>
                    <h3 className="text-lg font-bold text-white">Apple Pay</h3>
                    <p className="text-blue-200 text-sm max-w-xs mx-auto">
                      {t('paymentPage.applePayDescription', { amount: formatCurrency(fee) })}
                    </p>
                    <button
                      onClick={() => handlePayment('apple_pay')}
                      disabled={processingPayment}
                      className="w-full max-w-xs mx-auto px-6 py-3.5 bg-black text-white rounded-xl hover:bg-gray-900 transition-all font-bold shadow-md disabled:opacity-50 flex items-center justify-center gap-2 border border-white/15 cursor-pointer"
                    >
                      {processingPayment ? <span>{t('paymentPage.processing')}</span> : <span>{t('paymentPage.payWithApplePay')}</span>}
                    </button>
                  </div>
                )}

                {selectedMethod === 'google_pay' && (
                  <div className="py-6 text-center space-y-4">
                    <div className="w-16 h-16 bg-white/5 border border-white/10 rounded-xl flex items-center justify-center mx-auto text-white">
                      <GoogleIcon className="w-8 h-8" />
                    </div>
                    <h3 className="text-lg font-bold text-white">Google Pay</h3>
                    <p className="text-blue-200 text-sm max-w-xs mx-auto">
                      {t('paymentPage.googlePayDescription', { amount: formatCurrency(fee) })}
                    </p>
                    <button
                      onClick={() => handlePayment('google_pay')}
                      disabled={processingPayment}
                      className="w-full max-w-xs mx-auto px-6 py-3.5 bg-white text-slate-900 rounded-xl hover:bg-gray-100 transition-all font-bold shadow-md disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {processingPayment ? <span>{t('paymentPage.processing')}</span> : <span>{t('paymentPage.payWithGooglePay')}</span>}
                    </button>
                  </div>
                )}

                {selectedMethod === 'cash_on_delivery' && (
                  <div className="py-6 text-center space-y-4">
                    <div className="w-16 h-16 bg-cyan-500/20 border border-cyan-400/30 rounded-xl flex items-center justify-center mx-auto text-cyan-300">
                      <CashIcon className="w-8 h-8" />
                    </div>
                    <h3 className="text-lg font-bold text-white">{t('paymentPage.cashOnDeliveryTitle')}</h3>
                    <p className="text-blue-200 text-sm max-w-sm mx-auto">
                      {t('paymentPage.cashOnDeliveryDescription', { amount: formatCurrency(fee) })}
                    </p>
                    <button
                      onClick={() => handlePayment('cash_on_delivery')}
                      disabled={processingPayment}
                      className="w-full max-w-sm mx-auto px-6 py-3.5 bg-gradient-to-r from-cyan-400 to-blue-400 text-blue-900 rounded-xl hover:from-cyan-300 hover:to-blue-300 transition-all font-bold shadow-md disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {processingPayment ? <span>{t('paymentPage.processing')}</span> : <span>{t('paymentPage.confirmAndPayAtOffice')}</span>}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Security Badges */}
            <div className="flex flex-wrap justify-center gap-6 text-blue-300/80 pt-2">
              <span className="text-xs flex items-center gap-1.5">
                <LockIcon className="w-3.5 h-3.5 text-cyan-400" />
                <span>{t('paymentPage.sslEncrypted')}</span>
              </span>
              <span className="text-xs flex items-center gap-1.5">
                <ShieldCheckIcon className="w-3.5 h-3.5 text-emerald-400" />
                <span>{t('paymentPage.pciCompliant')}</span>
              </span>
              <span className="text-xs flex items-center gap-1.5">
                <ShieldCheckIcon className="w-3.5 h-3.5 text-cyan-400" />
                <span>{t('paymentPage.fraudProtection')}</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default PaymentPage