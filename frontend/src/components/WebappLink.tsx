import type { ReactNode } from 'react';
import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://api.sail.local';

/** Solo per mostrare/nascondere i link: il controllo vero lo fa il backend. */
export const isWebappAdmin = () =>
  (localStorage.getItem('user_role') || '').toLowerCase().trim() === 'admin';

interface WebappLinkProps {
  className?: string;
  children?: ReactNode;
}

/**
 * Apre la web app statica RegattaScan (servita dal backend su /webapp/).
 * Non viene renderizzato se l'utente non è admin.
 */
function WebappLink({ className, children }: WebappLinkProps) {
  if (!isWebappAdmin()) return null;

  const openWebapp = async () => {
    // La finestra va aperta subito nel click, altrimenti il browser la blocca come popup
    const win = window.open('', '_blank');
    try {
      const { data } = await axios.post(`${API_BASE_URL}/api/webapp/ticket`);
      if (win) win.location.href = `${API_BASE_URL}${data.login_url}`;
    } catch {
      win?.close();
      alert('Accesso a RegattaScan non consentito.');
    }
  };

  return (
    <button type="button" onClick={openWebapp} className={className}>
      {children ?? 'RegattaScan'}
    </button>
  );
}

export default WebappLink;
