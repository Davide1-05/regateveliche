/**
 * Feature Flags Configuration
 *
 * This module provides centralized control over optional features/plug-ins
 * in the application. Features can be enabled/disabled via:
 * 1. Environment variables (VITE_ prefix) - build-time fallback, used only
 *    before the server value has loaded or if the API call fails.
 * 2. Global server state (table `feature_flags`, via /api/feature-flags) -
 *    this is the source of truth shared by every user/browser. Only an
 *    admin can change it (PUT /api/feature-flags/{key}).
 *
 * A localStorage cache is kept only to avoid a flash of the wrong state
 * while the API call is in flight; it is never the source of truth.
 */

import { useState, useEffect } from 'react';

// TODO: centralizzare in un client API unico (vedi item "URL hardcoded" del recap).
//const API_BASE_URL = 'http://api.sail.local';
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://api.sail.local';

// Storage keys for feature flags in localStorage
/**
 * Storage keys for feature flags in localStorage.
 * Uses snake_case format to match the pluginId convention.
 */
const STORAGE_KEYS: Record<string, string> = {
  TACTICAL_DASHBOARD: 'feature_flag_tactical_dashboard',
  tactical_dashboard: 'feature_flag_tactical_dashboard',
};

// Build-time feature flag values from environment variables
const BUILD_TIME_FLAGS = {
  /**
   * Tactical Dashboard Plugin
   * When enabled, provides real-time WRS analysis and optimized route segments
   * Environment variable: VITE_FEATURE_TACTICAL_DASHBOARD
   */
  TACTICAL_DASHBOARD: import.meta.env.VITE_FEATURE_TACTICAL_DASHBOARD === 'true',

  /**
   * Future feature flags can be added here:
   * - WEATHER_INTEGRATION: import.meta.env.VITE_FEATURE_WEATHER === 'true'
   * - LIVE_TRACKING: import.meta.env.VITE_FEATURE_LIVE_TRACKING === 'true'
   */
} as const;

// Feature flag definitions with defaults (combines build-time + runtime)
// Note: These are primarily used for backward compatibility.
// For new code, prefer using isPluginEnabled() which includes localStorage overrides.
export const FEATURE_FLAGS = {
  TACTICAL_DASHBOARD: BUILD_TIME_FLAGS.TACTICAL_DASHBOARD,
} as const;

/**
 * @deprecated Use isPluginEnabled('tactical_dashboard') instead for runtime-aware checks
 */
export const useFeatureFlag = FEATURE_FLAGS;

// Type-safe feature flag keys
export type FeatureFlagKey = keyof typeof FEATURE_FLAGS;

/**
 * Check if a specific feature is enabled (build-time only, no runtime override)
 */
export function isFeatureEnabled(feature: FeatureFlagKey): boolean {
  return FEATURE_FLAGS[feature] ?? false;
}

/**
 * Get all feature flags as an object (useful for API responses)
 */
export function getAllFeatureFlags(): Record<string, boolean> {
  return { ...FEATURE_FLAGS };
}

// ==================== Runtime Plugin Management ====================

/**
 * Helper to get the localStorage key for a plugin ID
 * @param pluginId - The plugin identifier (e.g., 'tactical_dashboard')
 * @returns The localStorage key or null if not found
 */
function getStorageKey(pluginId: string): string | null {
  // Try direct key match first (e.g., 'tactical_dashboard')
  let storageKey = STORAGE_KEYS[pluginId];
  
  // If not found, try converting to uppercase for BUILD_TIME_FLAGS lookup
  if (!storageKey) {
    const upperKey = pluginId.toUpperCase();
    storageKey = STORAGE_KEYS[upperKey];
  }
  
  // Fallback: construct key using the standard prefix pattern
  if (!storageKey) {
    return `feature_flag_${pluginId}`;
  }
  
  return storageKey;
}

/**
 * Check if a plugin is enabled at runtime (includes localStorage override)
 * @param pluginId - The plugin identifier (e.g., 'tactical_dashboard')
 */
export function isPluginEnabled(pluginId: string): boolean {
  const storageKey = getStorageKey(pluginId);
  
  if (!storageKey) {
    return false;
  }
  
  const stored = localStorage.getItem(storageKey);
  
  if (stored === null) {
    // No override - use build-time value
    return BUILD_TIME_FLAGS[pluginId.toUpperCase() as keyof typeof BUILD_TIME_FLAGS] ?? false;
  }
  
  return stored === 'true';
}

/**
 * Enable or disable a plugin at runtime
 * @param pluginId - The plugin identifier (e.g., 'tactical_dashboard')
 * @param enabled - Whether to enable the plugin
 */
export function setPluginEnabled(pluginId: string, enabled: boolean): void {
  const storageKey = getStorageKey(pluginId);
  
  if (storageKey) {
    localStorage.setItem(storageKey, enabled ? 'true' : 'false');
  }
}

/**
 * Reset a plugin to its build-time default value
 * @param pluginId - The plugin identifier (e.g., 'tactical_dashboard')
 */
export function resetPluginToDefault(pluginId: string): void {
  const storageKey = getStorageKey(pluginId);
  
  if (storageKey) {
    localStorage.removeItem(storageKey);
  }
}

/**
 * Get all available plugins with their current status
 */
export function getAvailablePlugins(): Record<string, { name: string; enabled: boolean; defaultEnabled: boolean }> {
  return {
    tactical_dashboard: {
      name: 'Tactical Dashboard',
      // Use the actual runtime state from isPluginEnabled()
      enabled: isPluginEnabled('tactical_dashboard'),
      defaultEnabled: BUILD_TIME_FLAGS.TACTICAL_DASHBOARD,
    },
  };
}

// ==================== Global (server-side) Plugin State ====================

/**
 * Recupera dal backend lo stato dei feature flag, condiviso da tutti gli
 * utenti/browser (a differenza del vecchio meccanismo solo-localStorage).
 */
export async function fetchGlobalFeatureFlags(): Promise<Record<string, boolean>> {
  const response = await fetch(`${API_BASE_URL}/api/feature-flags`);
  if (!response.ok) {
    throw new Error(`Impossibile recuperare i feature flag (status ${response.status})`);
  }
  return response.json();
}

/**
 * Aggiorna lo stato globale (server) di un plugin. Richiede un token di un
 * utente con ruolo "admin": il backend rifiuta la richiesta (403) altrimenti.
 */
export async function updateGlobalFeatureFlag(pluginId: string, enabled: boolean): Promise<boolean> {
  const token = localStorage.getItem('access_token') || localStorage.getItem('token');
  const response = await fetch(`${API_BASE_URL}/api/feature-flags/${pluginId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ enabled }),
  });
  if (!response.ok) {
    throw new Error(`Impossibile aggiornare il feature flag (status ${response.status})`);
  }
  const data = await response.json();
  return data.enabled as boolean;
}

// ==================== React Context for Plugin State ====================

import { createContext, useContext, useCallback } from 'react';

interface PluginContextValue {
  state: Record<string, boolean>;
  loaded: boolean;
  togglePlugin: (pluginId: string) => Promise<void>;
  enablePlugin: (pluginId: string) => Promise<void>;
  disablePlugin: (pluginId: string) => Promise<void>;
}

const PluginContext = createContext<PluginContextValue | null>(null);

/**
 * Provider component that fetches the global (server-side) plugin state on
 * mount and broadcasts changes to all subscribers. The localStorage cache is
 * only used to avoid a flash of the wrong state before the server responds;
 * the server is always the source of truth.
 */
export function PluginProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Record<string, boolean>>(() => ({
    tactical_dashboard: isPluginEnabled('tactical_dashboard'),
  }));
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;

    fetchGlobalFeatureFlags()
      .then(flags => {
        if (cancelled) return;
        setState(prev => ({ ...prev, ...flags }));
        // aggiorna la cache locale cosi' il prossimo avvio parte gia' col valore corretto
        Object.entries(flags).forEach(([key, enabled]) => setPluginEnabled(key, enabled));
      })
      .catch(err => {
        // In caso di errore (backend irraggiungibile, ecc.) restiamo sul
        // valore di build-time/cache gia' impostato nello stato iniziale.
        console.error('Impossibile recuperare i feature flag dal server:', err);
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Cross-tab (storage) e same-tab (evento custom) sync della sola cache locale
  useEffect(() => {
    const handleStorageChange = () => {
      setState(prev => ({
        ...prev,
        tactical_dashboard: isPluginEnabled('tactical_dashboard'),
      }));
    };

    window.addEventListener('storage', handleStorageChange);
    document.addEventListener('plugin:tactical_dashboard:changed', handleStorageChange);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      document.removeEventListener('plugin:tactical_dashboard:changed', handleStorageChange);
    };
  }, []);

  const setPlugin = useCallback(async (pluginId: string, enabled: boolean) => {
    // Aggiorna il valore globale sul server (richiede ruolo admin lato backend).
    const confirmedValue = await updateGlobalFeatureFlag(pluginId, enabled);
    setPluginEnabled(pluginId, confirmedValue);
    setState(prev => ({ ...prev, [pluginId]: confirmedValue }));
    document.dispatchEvent(new Event(`plugin:${pluginId}:changed`));
  }, []);

  const togglePlugin = useCallback(async (pluginId: string) => {
    await setPlugin(pluginId, !(state[pluginId] ?? isPluginEnabled(pluginId)));
  }, [setPlugin, state]);

  const enablePlugin = useCallback((pluginId: string) => setPlugin(pluginId, true), [setPlugin]);
  const disablePlugin = useCallback((pluginId: string) => setPlugin(pluginId, false), [setPlugin]);

  return (
    <PluginContext.Provider value={{ state, loaded, togglePlugin, enablePlugin, disablePlugin }}>
      {children}
    </PluginContext.Provider>
  );
}

/**
 * Hook to track if a plugin is enabled with reactive updates
 * @param pluginId - The plugin identifier (e.g., 'tactical_dashboard')
 */
export function usePluginState(pluginId: string): boolean {
  const context = useContext(PluginContext);
  
  // Fallback for when used outside provider
  if (!context) {
    return isPluginEnabled(pluginId);
  }

  return context.state[pluginId] ?? false;
}

/**
 * Hook to manage a plugin's state with toggle functionality.
 * Delegates to PluginProvider's context (server-backed, admin-only writes)
 * when available; falls back to a local-only cache when used outside it.
 */
export function usePluginManagement(pluginId: string) {
  const context = useContext(PluginContext);
  const enabled = usePluginState(pluginId);

  if (context) {
    return {
      enabled,
      toggle: () => context.togglePlugin(pluginId),
      enable: () => context.enablePlugin(pluginId),
      disable: () => context.disablePlugin(pluginId),
    };
  }

  // Fallback senza provider: solo cache locale, nessuna scrittura sul server.
  const toggle = () => {
    setPluginEnabled(pluginId, !enabled);
    document.dispatchEvent(new Event(`plugin:${pluginId}:changed`));
  };
  const enable = () => {
    setPluginEnabled(pluginId, true);
    document.dispatchEvent(new Event(`plugin:${pluginId}:changed`));
  };
  const disable = () => {
    setPluginEnabled(pluginId, false);
    document.dispatchEvent(new Event(`plugin:${pluginId}:changed`));
  };

  return { enabled, toggle, enable, disable };
}

// Export default for convenience imports
export default FEATURE_FLAGS;