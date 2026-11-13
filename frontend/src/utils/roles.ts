/** Ruoli che possono usare l'Assistente giuria (lo stesso elenco è applicato dal backend). */
export const JURY_ASSISTANT_ROLES = ['race_official', 'jury', 'admin'];

/** Solo per mostrare/nascondere menu e pagina: il controllo vero lo fa il backend. */
export const canUseJuryAssistant = (): boolean =>
  JURY_ASSISTANT_ROLES.includes((localStorage.getItem('user_role') || '').toLowerCase().trim());
