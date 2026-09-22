import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePluginManagement } from '../config/featureFlags';

interface PluginToggleProps {
  pluginId: string;
  className?: string;
  showLabel?: boolean;
}

/**
 * A toggle component for enabling/disabling plugins.
 *
 * Lo stato e' globale (salvato lato server, tabella feature_flags) e non
 * piu' legato al singolo browser: quando un admin lo modifica, il valore
 * cambia per tutti gli utenti della piattaforma. Per questo il controllo e'
 * interattivo solo per chi ha ruolo "admin"; agli altri utenti viene
 * mostrato in sola lettura.
 */
const PluginToggle: React.FC<PluginToggleProps> = ({
  pluginId,
  className = '',
  showLabel = true,
}) => {
  const { t } = useTranslation();
  const { enabled, toggle } = usePluginManagement(pluginId);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const userRole = (localStorage.getItem('user_role') || '').toLowerCase();
  const isAdmin = userRole === 'admin';

  const handleToggle = async () => {
    if (!isAdmin || pending) return;
    setPending(true);
    setError(null);
    try {
      await toggle();
    } catch (err) {
      console.error('Impossibile aggiornare il feature flag globale:', err);
      setError(t('plugins.updateError', 'Aggiornamento non riuscito'));
    } finally {
      setPending(false);
    }
  };

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      {showLabel && (
        <span className="text-sm text-gray-600 dark:text-gray-400">
          {t('plugins.tacticalDashboard')}
        </span>
      )}

      <button
        onClick={handleToggle}
        disabled={!isAdmin || pending}
        title={isAdmin ? undefined : t('plugins.adminOnly', 'Modificabile solo da un admin')}
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:ring-offset-2 ${
          enabled
            ? 'bg-cyan-600 hover:bg-cyan-700'
            : 'bg-gray-300 hover:bg-gray-400 dark:bg-gray-600'
        } ${!isAdmin || pending ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
        role="switch"
        aria-checked={enabled}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
            enabled ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>

      {enabled && (
        <span className="text-xs text-cyan-600 dark:text-cyan-400 font-medium">
          ON
        </span>
      )}

      {error && (
        <span className="text-xs text-red-500">{error}</span>
      )}
    </div>
  );
};

export default PluginToggle;