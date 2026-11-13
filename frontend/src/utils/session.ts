import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://api.sail.local';

const SESSION_KEYS = [
  'access_token',
  'refresh_token',
  'token_type',
  'user_role',
  'token',
  'user',
  'user_avatar',
];

/** Cancella dal browser tutti i dati della sessione (token compresi). */
export function clearSession(): void {
  SESSION_KEYS.forEach((key) => localStorage.removeItem(key));
}

/**
 * Logout completo: revoca il refresh token sul server (così non può più essere
 * usato, nemmeno se copiato) e poi pulisce il browser.
 */
export async function logout(): Promise<void> {
  const refreshToken = localStorage.getItem('refresh_token');
  clearSession();
  if (refreshToken) {
    try {
      await axios.post(`${API_BASE_URL}/auth/logout`, { refresh_token: refreshToken });
    } catch {
      // anche se il server non risponde, la sessione locale è già stata chiusa
    }
  }
}
