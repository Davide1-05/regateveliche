import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { canUseJuryAssistant } from '../utils/roles';
import './AssistenteGiuriaPage.css';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://api.sail.local';
const CASE_BOOK_PDF = '/casebook/WS-Case-Book-2025-2028.pdf';
const MIN_LENGTH = 20;
const MAX_LENGTH = 4000;
const THREAD_KEY = 'jury_assistant_thread';
const THEME_KEY = 'jury_assistant_theme';

// ---------------------------------------------------------------- tipi della risposta del servizio

interface PdfPages {
  inizio: number;
  fine: number;
}

interface CaseInfo {
  numero: number;
  regole?: string[];
  sintesi_ufficiale?: string;
  pagine_pdf?: PdfPages;
  ha_diagramma?: boolean;
  testo_integrale?: string;
}

type TextOrList = string | string[] | null | undefined;

interface AssistantAnswer {
  esito: 'caso' | 'nessun_caso';
  // proposta di esito del servizio (presente anche con "nessun_caso"; assente nei servizi vecchi)
  esito_proposto?: string;
  caso?: CaseInfo;
  spiegazione?: {
    decisione?: TextOrList;
    applicazione?: TextOrList;
    esito_proposto?: string;
    da_verificare?: TextOrList; // ancora nel JSON, ma non più mostrato
  };
  altri_casi?: { numero: number; sintesi_ufficiale?: string; pagine_pdf?: PdfPages }[];
  ricerca?: { traduzione?: string; casi_trovati?: number[]; caso_scelto?: string | number; motivazione_scelta?: string };
  tempo_s?: number;
  avviso?: string;
}

interface Turn {
  id: string;
  incident: string;
  answer?: AssistantAnswer;
  error?: string;
}

type Theme = 'light' | 'dark';

// ---------------------------------------------------------------- utilità

const readThread = (): Turn[] => {
  try {
    return JSON.parse(sessionStorage.getItem(THREAD_KEY) || '[]') as Turn[];
  } catch {
    return [];
  }
};

const saveThread = (turns: Turn[]) => {
  try {
    sessionStorage.setItem(THREAD_KEY, JSON.stringify(turns.slice(-30)));
  } catch {
    // storage non disponibile: la conversazione resta solo in memoria
  }
};

const readTheme = (): Theme => {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignora
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

// Il token va messo esplicitamente: al primo caricamento la pagina chiama l'API
// prima che l'intercettore globale di App.tsx sia registrato.
const authHeaders = () => {
  const token = localStorage.getItem('access_token') || localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const errorText = (err: unknown, fallback: string): string => {
  if (axios.isAxiosError(err)) {
    const detail = err.response?.data?.detail;
    if (typeof detail === 'string') return detail;
  }
  return fallback;
};

const pdfHref = (pages?: PdfPages) => `${CASE_BOOK_PDF}#page=${pages?.inizio ?? 1}`;

function Text({ value }: { value: TextOrList }) {
  if (Array.isArray(value)) {
    return <ul>{value.map((line, i) => <li key={i}>{line}</li>)}</ul>;
  }
  return <>{value || '—'}</>;
}

// ---------------------------------------------------------------- una risposta

function Answer({ answer }: { answer: AssistantAnswer }) {
  const { t } = useTranslation();
  const caso = answer.caso;
  const sp = answer.spiegazione;
  const hasCase = answer.esito === 'caso' && !!caso;
  // l'esito è mostrato così com'è; se manca o è vuoto (servizio vecchio) il riquadro non compare
  const outcome = (answer.esito_proposto || sp?.esito_proposto || '').trim();
  // la riga "Decisione del caso" compare solo se il testo c'è
  const decision = sp?.decisione;
  const hasDecision = Array.isArray(decision) ? decision.some((line) => line.trim()) : !!decision?.trim();

  return (
    <div className="ag-answer">
      {/* 1. caso, sintesi ufficiale, link al PDF (oppure "nessun caso") */}
      {hasCase && caso ? (
        <>
          <p className="ag-muted">
            {t('juryAssistant.caseLabel', { number: caso.numero })}
            {caso.regole?.length ? ` · ${caso.regole.join(' · ')}` : ''}
          </p>
          <p className="ag-summary">{caso.sintesi_ufficiale}</p>
          <p>
            <a href={pdfHref(caso.pagine_pdf)} target="_blank" rel="noopener noreferrer">
              {t('juryAssistant.openInCaseBook', { page: caso.pagine_pdf?.inizio ?? 1 })}
            </a>
          </p>
          {caso.ha_diagramma && <p className="ag-muted">{t('juryAssistant.hasDiagram')}</p>}
        </>
      ) : (
        <>
          <p className="ag-summary">{t('juryAssistant.noCase')}</p>
          <p className="ag-muted">{t('juryAssistant.noCaseHint')}</p>
        </>
      )}

      {/* 2. esito proposto */}
      {outcome && (
        <p className="ag-outcome">
          <strong>{t('juryAssistant.proposedOutcome')}:</strong> {outcome}
        </p>
      )}

      {/* 3. decisione del caso (titolo della spiegazione e "applicazione" non sono più mostrati) */}
      {hasCase && hasDecision && (
        <p><strong>{t('juryAssistant.caseDecision')}:</strong> <Text value={sp?.decisione} /></p>
      )}

      {caso?.testo_integrale && (
        <details>
          <summary>{t('juryAssistant.fullText')}</summary>
          <div><pre className="ag-fulltext">{caso.testo_integrale}</pre></div>
        </details>
      )}

      {answer.altri_casi && answer.altri_casi.length > 0 && (
        <details>
          <summary>{t('juryAssistant.otherCases')}</summary>
          <div>
            {answer.altri_casi.map((other) => (
              <p key={other.numero}>
                {t('juryAssistant.caseLabel', { number: other.numero })}: {other.sintesi_ufficiale}{' '}
                <a href={pdfHref(other.pagine_pdf)} target="_blank" rel="noopener noreferrer">
                  ({t('juryAssistant.openInCaseBook', { page: other.pagine_pdf?.inizio ?? 1 })})
                </a>
              </p>
            ))}
          </div>
        </details>
      )}

      {answer.ricerca && (
        <details>
          <summary>{t('juryAssistant.howItGotThere')}</summary>
          <div>
            {answer.ricerca.traduzione && (
              <p><strong>{t('juryAssistant.translation')}:</strong> {answer.ricerca.traduzione}</p>
            )}
            {answer.ricerca.casi_trovati && (
              <p><strong>{t('juryAssistant.casesFound')}:</strong> {answer.ricerca.casi_trovati.join(', ')}</p>
            )}
            {answer.ricerca.motivazione_scelta && (
              <p><strong>{t('juryAssistant.choiceReason')}:</strong> {answer.ricerca.motivazione_scelta}</p>
            )}
          </div>
        </details>
      )}

      <p className="ag-muted ag-small">
        {answer.avviso}
        {typeof answer.tempo_s === 'number' && ` · ${t('juryAssistant.responseTime', { seconds: answer.tempo_s.toFixed(1) })}`}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- pagina

function AssistenteGiuriaPage() {
  const { t } = useTranslation();
  const authorized = canUseJuryAssistant();

  const [theme, setTheme] = useState<Theme>(readTheme);
  const [online, setOnline] = useState<boolean | null>(null);
  const [offlineReason, setOfflineReason] = useState<string | null>(null);
  const [thread, setThread] = useState<Turn[]>(readThread);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);

  const threadRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // ignora
    }
  };

  const checkHealth = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API_BASE_URL}/api/assistente-giuria/salute`, { headers: authHeaders() });
      setOnline(!!data.disponibile);
      setOfflineReason(data.messaggio);
    } catch (err) {
      setOnline(false);
      setOfflineReason(errorText(err, t('juryAssistant.genericError')));
    }
  }, [t]);

  useEffect(() => {
    if (authorized) checkHealth();
  }, [authorized, checkHealth]);

  // secondi trascorsi durante l'attesa
  useEffect(() => {
    if (!pending) return;
    setSeconds(0);
    const started = Date.now();
    const id = window.setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(id);
  }, [pending]);

  // durante l'attesa resta in fondo; all'arrivo della risposta mostra l'inizio della domanda
  useEffect(() => {
    if (pending && threadRef.current) threadRef.current.scrollTop = threadRef.current.scrollHeight;
  }, [pending]);

  useEffect(() => {
    const last = thread[thread.length - 1];
    if (last) document.getElementById(`ag-${last.id}`)?.scrollIntoView({ block: 'start' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thread.length]);

  // la casella cresce con il testo
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [draft]);

  const text = draft.trim();
  const canSend = online === true && !pending && text.length >= MIN_LENGTH;

  const send = async () => {
    if (!canSend) return;
    const id = String(Date.now());
    setPending(text);
    setDraft('');

    let turn: Turn;
    try {
      const { data } = await axios.post<AssistantAnswer>(
        `${API_BASE_URL}/api/assistente-giuria/chiedi`,
        { incidente: text },
        { timeout: 330_000, headers: authHeaders() },
      );
      turn = { id, incident: text, answer: data };
    } catch (err) {
      turn = { id, incident: text, error: errorText(err, t('juryAssistant.genericError')) };
      if (axios.isAxiosError(err) && err.response && err.response.status >= 500) checkHealth();
    }

    setThread((prev) => {
      const next = [...prev, turn];
      saveThread(next);
      return next;
    });
    setPending(null);
    inputRef.current?.focus();
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    send();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  const newConsultation = () => {
    setThread([]);
    saveThread([]);
    setMenuOpen(false);
    inputRef.current?.focus();
  };

  if (!authorized) {
    return (
      <div className="ag" data-theme={theme}>
        <div className="ag-col ag-empty">
          <p>{t('juryAssistant.notAuthorized')}</p>
          <p><Link to="/dashboard">{t('juryAssistant.backToDashboard')}</Link></p>
        </div>
      </div>
    );
  }

  return (
    <div className="ag" data-theme={theme}>
      <aside className="ag-side" data-open={menuOpen}>
        <Link to="/dashboard" className="ag-back">{t('juryAssistant.backToDashboard')}</Link>

        <button type="button" className="ag-new" onClick={newConsultation}>
          + {t('juryAssistant.newConsultation')}
        </button>

        <div className="ag-list">
          {[...thread].reverse().map((turn) => (
            <button
              key={turn.id}
              type="button"
              title={turn.incident}
              onClick={() => {
                document.getElementById(`ag-${turn.id}`)?.scrollIntoView({ block: 'start' });
                setMenuOpen(false);
              }}
            >
              {turn.incident}
            </button>
          ))}
        </div>

        <div className="ag-side-foot">
          <button type="button" onClick={toggleTheme}>
            {t('juryAssistant.themeLabel')}: {theme === 'light' ? t('juryAssistant.themeLight') : t('juryAssistant.themeDark')}
          </button>
        </div>
      </aside>

      <main className="ag-main" onClick={() => menuOpen && setMenuOpen(false)}>
        <button
          type="button"
          className="ag-menu"
          aria-label={t('juryAssistant.openMenu')}
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen(true);
          }}
        >
          ☰
        </button>

        <a className="ag-book" href={CASE_BOOK_PDF} target="_blank" rel="noopener noreferrer">
          {t('juryAssistant.openPdf')} ↗
        </a>

        <div className="ag-thread" ref={threadRef}>
          <div className="ag-col">
            {thread.length === 0 && !pending && (
              <div className="ag-empty">
                <h1>{t('juryAssistant.title')}</h1>
                <p>{t('juryAssistant.description')}</p>
              </div>
            )}

            {thread.map((turn) => (
              <div key={turn.id} id={`ag-${turn.id}`} className="ag-turn">
                <div className="ag-question">{turn.incident}</div>
                {turn.answer ? <Answer answer={turn.answer} /> : <div className="ag-error">{turn.error}</div>}
              </div>
            ))}

            {pending && (
              <div className="ag-turn">
                <div className="ag-question">{pending}</div>
                <p className="ag-answer ag-muted" role="status">
                  {t('juryAssistant.searchingCase')} {seconds} s
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="ag-bottom">
          <div className="ag-col">
            {online === false && (
              <p className="ag-offline">
                {t('juryAssistant.unavailable')}{offlineReason ? `: ${offlineReason}` : ''}
                <button type="button" onClick={checkHealth}>{t('juryAssistant.retryCheck')}</button>
              </p>
            )}
            <form className="ag-form" onSubmit={onSubmit}>
              <textarea
                ref={inputRef}
                rows={1}
                value={draft}
                maxLength={MAX_LENGTH}
                disabled={!!pending || online !== true}
                placeholder={t('juryAssistant.composerPlaceholder')}
                aria-label={t('juryAssistant.inputLabel')}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onKeyDown}
              />
              <button type="submit" disabled={!canSend}>{t('juryAssistant.send')}</button>
            </form>
            <p className="ag-hint">
              {text.length > 0 && text.length < MIN_LENGTH
                ? t('juryAssistant.tooShort', { min: MIN_LENGTH })
                : t('juryAssistant.disclaimer')}
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

export default AssistenteGiuriaPage;
