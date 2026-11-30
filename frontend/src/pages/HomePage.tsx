import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import backgroundImg from '../images/background.png'
import LanguageSwitcher from '../components/LanguageSwitcher'
import WebappLink, { isWebappAdmin } from '../components/WebappLink'
import { canUseJuryAssistant } from '../utils/roles'
//questa pagina è la home page dell'applicazione, che mostra un'immagine di sfondo con un overlay, una sezione hero con titolo e sottotitolo, alcune schede delle funzionalità principali e un footer. La visualizzazione della scheda "Tactical Analysis" dipende dallo stato del plugin "tactical_dashboard".
function HomePage() {
  const { t } = useTranslation();
  // I 4 riquadri sono sempre visibili. RegattaScan e Assistente giuria si aprono solo per chi ha il ruolo giusto;
  // chi non ha fatto l'accesso va al login, chi è collegato senza permesso vede il riquadro solo come presentazione.
  const isLoggedIn = Boolean(localStorage.getItem('access_token'));
  const cardClass = 'block bg-white/10 backdrop-blur-sm rounded-xl p-6 border border-white/20 hover:bg-white/15 transition-colors text-left';

  const scanContent = (
    <>
      <div className="text-cyan-300 text-4xl mb-4">📷</div>
      <h3 className="text-white font-semibold text-lg mb-2">RegattaScan</h3>
      <p className="text-blue-100">{t('webapp.description', 'Riconoscimento numeri velici da foto')}</p>
    </>
  );
  const juryContent = (
    <>
      <div className="text-cyan-300 text-4xl mb-4">⚖️</div>
      <h3 className="text-white font-semibold text-lg mb-2">{t('juryAssistant.menuLabel')}</h3>
      <p className="text-blue-100">{t('juryAssistant.cardDescription')}</p>
    </>
  );

  return (
    <div className="relative min-h-screen">
      {/* Background Image with Overlay */}
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat"
        style={{
          backgroundImage: `url(${backgroundImg})`
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-blue-900/90 via-blue-800/85 to-cyan-700/85"></div>
      </div>

      {/* Content */}
      <div className="relative z-10">
        {/* Navigation */}
        <nav className="container mx-auto px-6 py-4 flex justify-between items-center">
          <div className="text-white text-xl font-bold">{t('common.appName')}</div>
          <div className="flex gap-4 items-center">
            <Link to="/login" className="text-white hover:text-cyan-200 transition-colors">{t('common.login')}</Link>
            <Link to="/register" className="bg-white text-blue-900 px-4 py-2 rounded-lg hover:bg-cyan-50 transition-colors font-semibold">{t('home.getStarted')}</Link>
            {/* Language Switcher */}
            <LanguageSwitcher />
          </div>
        </nav>

        {/* Hero Section */}
        <main className="container mx-auto px-6 pt-20 pb-32 text-center">
          <h1 className="text-4xl md:text-6xl lg:text-7xl font-bold text-white mb-6 leading-tight">
            {t('home.welcome')}
            <br />
            <span className="text-cyan-300">{t('home.subtitle')}</span>
          </h1>
          <p className="text-lg md:text-xl text-blue-100 max-w-2xl mx-auto mb-8">
            {t('home.features')}
          </p>
          
          {/* Feature Cards */}
          <div className="grid gap-6 mt-16 text-left max-w-6xl mx-auto md:grid-cols-2 lg:grid-cols-4">
            <div className="bg-white/10 backdrop-blur-sm rounded-xl p-6 border border-white/20 hover:bg-white/15 transition-colors">
              <div className="text-cyan-300 text-4xl mb-4">⚓</div>
              <h3 className="text-white font-semibold text-lg mb-2">{t('home.regattaManagement')}</h3>
              <p className="text-blue-100">{t('dashboard.manageRegattas')}</p>
            </div>
            
            <div className="bg-white/10 backdrop-blur-sm rounded-xl p-6 border border-white/20 hover:bg-white/15 transition-colors">
              <div className="text-cyan-300 text-4xl mb-4">🌊</div>
              <h3 className="text-white font-semibold text-lg mb-2">{t('home.realTimeTracking')}</h3>
              <p className="text-blue-100">{t('dashboard.regattaMap')}</p>
            </div>

            {/* RegattaScan: si apre solo per gli admin */}
            {isWebappAdmin() ? (
              <WebappLink className={`${cardClass} cursor-pointer`}>{scanContent}</WebappLink>
            ) : isLoggedIn ? (
              <div className={cardClass}>{scanContent}</div>
            ) : (
              <Link to="/login" className={cardClass}>{scanContent}</Link>
            )}

            {/* Assistente giuria: si apre per giuria, ufficiali di regata e admin */}
            {canUseJuryAssistant() ? (
              <Link to="/assistente-giuria" className={cardClass}>{juryContent}</Link>
            ) : isLoggedIn ? (
              <div className={cardClass}>{juryContent}</div>
            ) : (
              <Link to="/login" className={cardClass}>{juryContent}</Link>
            )}
          </div>

          {/* CTA */}
          <div className="mt-16">
            <Link
              to="/register"
              className="inline-block bg-cyan-400 text-blue-900 px-8 py-4 rounded-xl font-bold text-lg hover:bg-cyan-300 transition-colors shadow-lg"
            >
              {t('home.getStarted')} →
            </Link>
          </div>
        </main>

        {/* Footer */}
        <footer className="container mx-auto px-6 py-8 text-center text-blue-200">
          <p>{t('home.copyright', { year: '2024', appName: t('common.appName') })}</p>
        </footer>
      </div>
    </div>
  )
}

export default HomePage