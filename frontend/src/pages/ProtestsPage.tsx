import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { 
  BoatIcon, 
  ScaleIcon, 
  FileTextIcon, 
  ClipboardListIcon, 
  RefreshCwIcon, 
  AlertTriangleIcon 
} from '../components/common/DashboardIcons';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://api.sail.local';

interface Protest {
  id: string;
  regatta_id: string;
  protesting_boat_id?: string;
  protesting_boat_name?: string;
  protested_boat_name: string;
  rule_infringed: string;
  incident_description: string;
  incident_time?: string;
  status: 'pending' | 'scheduled' | 'hearing' | 'accepted' | 'rejected' | 'withdrawn';
  jury_decision?: string;
  filed_at: string;
}

export function ProtestsPage() {
  const { regattaId } = useParams<{ regattaId: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const [protests, setProtests] = useState<Protest[]>([]);
  const [loading, setLoading] = useState(true);
  const [regattaName, setRegattaName] = useState(t('protestsPage.defaultRegattaName', 'Regata'));
  const [isParticipant, setIsParticipant] = useState(false);
  const [userBoatInfo, setUserBoatInfo] = useState<string>('');
  const [userBoatSailNumber, setUserBoatSailNumber] = useState<string>('');
  const [regattaEntries, setRegattaEntries] = useState<any[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const userRole = localStorage.getItem('user_role') || 'sailor';
  const isAdmin = ['admin', 'club_manager', 'race_official', 'jury'].includes(userRole.toLowerCase().trim());

  const [showFileModal, setShowFileModal] = useState(false);
  const [protestedBoat, setProtestedBoat] = useState('');
  const [ruleInfringed, setRuleInfringed] = useState('');
  const [description, setDescription] = useState('');
  const [incidentTime, setIncidentTime] = useState('');

  const [selectedProtestForJury, setSelectedProtestForJury] = useState<Protest | null>(null);
  const [juryStatus, setJuryStatus] = useState<string>('accepted');
  const [juryDecisionText, setJuryDecisionText] = useState('');

  useEffect(() => {
    if (regattaId) {
      fetchRegattaDetails();
      fetchProtests();
      checkUserParticipationAndEntries();
    } else {
      setLoading(false);
    }
  }, [regattaId]);

  const fetchRegattaDetails = async () => {
    try {
      const res = await axios.get(`${API_BASE_URL}/regattas/${regattaId}`);
      if (res.data && res.data.name) {
        setRegattaName(res.data.name);
      } else if (res.data && res.data.regatta && res.data.regatta.name) {
        setRegattaName(res.data.regatta.name);
      }
    } catch (err) {
      console.error('Errore nel recupero dei dettagli regata:', err);
    }
  };

  const fetchProtests = async () => {
    try {
      setLoading(true);
      const res = await axios.get(`${API_BASE_URL}/regattas/${regattaId}/protests`);
      setProtests(res.data.protests || res.data || []);
    } catch (err) {
      console.error('Errore nel recupero delle proteste:', err);
      setProtests([]);
    } finally {
      setLoading(false);
    }
  };

  const checkUserParticipationAndEntries = async () => {
    try {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token');
      
      const entriesRes = await axios.get(`${API_BASE_URL}/registrations/regatta/${regattaId}/entries`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const entries = entriesRes.data.entries || [];
      setRegattaEntries(entries);

      if (isAdmin) {
        setIsParticipant(true);
        setUserBoatInfo(t('protestsPage.juryAdminRole', 'Ufficiale Giuria / Admin'));
        return;
      }

      const userRes = await axios.get(`${API_BASE_URL}/users/me`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const userId = userRes.data.id;
      const userEmail = userRes.data.email;

      // is_mine è calcolato dal backend (titolare o membro dell'equipaggio):
      // le email dell'equipaggio non vengono più inviate a chi non è staff
      const match = entries.find((e: any) =>
        e.is_mine ||
        e.user_id === userId ||
        e.skipper_email === userEmail || 
        e.crew_members?.some((c: any) => c.email === userEmail)
      );

      if (match) {
        setIsParticipant(true);
        setUserBoatSailNumber(match.sail_number);
        setUserBoatInfo(`Barca Associata: ${match.sail_number} (${match.skipper_name})`);
      } else {
        setIsParticipant(false);
        setUserBoatInfo(t('protestsPage.noBoatAssociated', 'Nessuna barca associata a questo skipper'));
      }
    } catch (err) {
      console.error('Errore verifica partecipazione:', err);
      setIsParticipant(false);
      setUserBoatInfo(t('protestsPage.cannotVerifyParticipation', 'Impossibile verificare la partecipazione'));
    }
  };

  const handleFileProtest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isParticipant && !isAdmin) {
      setFeedback({ type: 'error', text: t('protestsPage.skipNotParticipatedError', "Impossibile: l'utente skipper non ha mai partecipato alla regata.") });
      return;
    }

    try {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token');
      const payload = {
        protested_boat_name: protestedBoat,
        rule_infringed: ruleInfringed,
        incident_description: description,
        incident_time: incidentTime,
      };

      const res = await axios.post(`${API_BASE_URL}/regattas/${regattaId}/protests`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      });

      setShowFileModal(false);
      setProtestedBoat('');
      setRuleInfringed('');
      setDescription('');
      setIncidentTime('');
      fetchProtests();
      setFeedback({ type: 'success', text: t('protestsPage.protestFiledSuccess', { boat: res.data.boat_associated || 'Registrata' }) });
    } catch (err: any) {
      const errorMsg = err.response?.data?.detail || t('protestsPage.skipNotParticipatedError', "Impossibile: l'utente skipper non ha mai partecipato alla regata.");
      setFeedback({ type: 'error', text: errorMsg });
    }
  };

  const handleUpdateJuryDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProtestForJury) return;

    try {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token');
      const payload = {
        status: juryStatus,
        jury_decision: juryDecisionText
      };

      await axios.put(`${API_BASE_URL}/protests/${selectedProtestForJury.id}`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      });

      setSelectedProtestForJury(null);
      setJuryDecisionText('');
      fetchProtests();
      setFeedback({ type: 'success', text: t('protestsPage.juryDecisionSaved', 'Decisione della giuria registrata con successo.') });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.response?.data?.detail || t('protestsPage.updateDecisionError', 'Impossibile aggiornare la decisione.') });
    }
  };

  const getStatusBadge = (status: string) => {
    const badges: Record<string, { label: string; class: string }> = {
      pending: { label: t('protestsPage.statusPending', 'In Attesa'), class: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
      scheduled: { label: t('protestsPage.statusScheduled', 'Udienza Fissata'), class: 'bg-blue-500/20 text-blue-300 border-blue-500/30' },
      hearing: { label: t('protestsPage.statusHearing', 'In Udienza'), class: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/30' },
      accepted: { label: t('protestsPage.statusAccepted', 'Accolta'), class: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
      rejected: { label: t('protestsPage.statusRejected', 'Respinta'), class: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
      withdrawn: { label: t('protestsPage.statusWithdrawn', 'Ritirata'), class: 'bg-slate-500/20 text-slate-300 border-slate-500/30' }
    };
    const config = badges[status?.toLowerCase()] || badges.pending;
    return (
      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${config.class}`}>
        {config.label}
      </span>
    );
  };

  return (
    <div className="min-h-screen py-8 text-white relative bg-gradient-to-br from-blue-950 via-blue-900 to-cyan-950 fixed inset-0 overflow-y-auto">
      <div className="container mx-auto px-4 max-w-6xl">
        {feedback && (
          <div className={`mb-4 p-4 rounded-xl text-sm flex justify-between items-center ${feedback.type === 'success' ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-200' : 'bg-rose-500/20 border border-rose-500/40 text-rose-200'}`}>
            <span>{feedback.text}</span>
            <button onClick={() => setFeedback(null)} className="text-xs underline font-bold cursor-pointer">✕</button>
          </div>
        )}

        <header className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white/10 backdrop-blur-md p-6 rounded-2xl border border-white/20 shadow-xl">
          <div>
            <div className="flex items-center gap-2 text-cyan-300 text-xs font-bold uppercase tracking-wider mb-1">
              <ScaleIcon className="w-4 h-4" />
              <span>{t('protestsPage.headerEyebrow', 'Albo Ufficiale dei Reclami e Proteste')}</span>
            </div>
            <h1 className="text-3xl font-black text-white">{regattaName}</h1>
            <p className="text-sm text-blue-200 mt-1">
              {t('protestsPage.headerDesc', 'Visualizza lo stato dei reclami, le udienze programmate e le decisioni ufficiali della giuria.')}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {!isAdmin && (
              <button
                onClick={() => {
                  if (!isParticipant) {
                    setFeedback({ type: 'error', text: t('protestsPage.skipNotParticipatedError', "Impossibile: l'utente skipper non ha mai partecipato alla regata.") });
                    return;
                  }
                  setShowFileModal(true);
                }}
                className={`px-5 py-2.5 font-bold rounded-xl text-sm shadow-lg transition-transform active:scale-95 flex items-center gap-2 cursor-pointer ${
                  isParticipant 
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700 text-white' 
                    : 'bg-slate-700/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <FileTextIcon className="w-4 h-4" />
                <span>{isParticipant ? t('protestsPage.fileProtestBtn', 'Presenta Reclamo') : t('protestsPage.notRegisteredBtn', 'Non Iscritto (Reclamo non consentito)')}</span>
              </button>
            )}
            <button
              onClick={() => navigate('/dashboard')}
              className="px-4 py-2.5 bg-white/10 border border-white/20 hover:bg-white/20 rounded-xl text-sm font-medium transition-colors cursor-pointer"
            >
              {t('protestsPage.backToDashboard', '← Torna alla Dashboard')}
            </button>
          </div>
        </header>

        <div className="mb-6 px-4 py-3 bg-white/5 border border-white/10 rounded-xl flex justify-between items-center text-xs text-blue-200">
          <span>{t('protestsPage.activeProfile', 'Profilo attivo:')} <b className="text-cyan-300 uppercase">{userRole}</b> ({t('protestsPage.registrationStatus', 'Stato Iscrizione Regata:')} <b className={isParticipant ? 'text-emerald-400' : 'text-rose-400'}>{isParticipant ? t('protestsPage.enrolled', '✓ Iscritto') : t('protestsPage.notEnrolled', '✕ Non Iscritto')}</b>) | <b>{userBoatInfo}</b></span>
          <span>{t('protestsPage.worldSailingRules', 'Regolamento di Regata Internazionale')}</span>
        </div>

        <div className="bg-white/10 backdrop-blur-md rounded-2xl border border-white/20 shadow-2xl overflow-hidden">
          <div className="p-6 border-b border-white/10 flex justify-between items-center">
            <h2 className="text-lg font-bold text-white flex items-center gap-2.5">
              <ClipboardListIcon className="w-5 h-5 text-cyan-300" />
              <span>{t('protestsPage.protestsListTitle', 'Elenco Proteste e Richieste')}</span>
              <span className="text-sm font-normal text-slate-300">({protests.length})</span>
            </h2>
            <button 
              onClick={fetchProtests}
              className="text-xs text-cyan-300 hover:text-cyan-200 hover:underline flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCwIcon className="w-3.5 h-3.5" />
              <span>{t('protestsPage.refreshList', 'Aggiorna Lista')}</span>
            </button>
          </div>

          {loading ? (
            <div className="text-center py-16">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-cyan-400 mx-auto"></div>
              <p className="text-sm text-blue-200 mt-3">{t('protestsPage.loadingProtests', 'Caricamento bacheca proteste...')}</p>
            </div>
          ) : protests.length === 0 ? (
            <div className="text-center py-16 px-4">
              <BoatIcon className="w-12 h-12 text-slate-500 block mx-auto mb-3 stroke-[1.5]" />
              <p className="text-lg font-semibold text-white">{t('protestsPage.noProtestsTitle', 'Nessun reclamo presentato')}</p>
              <p className="text-xs text-blue-200 mt-1">{t('protestsPage.noProtestsDesc', 'Al momento non ci sono proteste registrate per questa regata.')}</p>
            </div>
          ) : (
            <div className="divide-y divide-white/10">
              {protests.map((protest) => (
                <div key={protest.id} className="p-6 hover:bg-white/5 transition-colors flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono text-xs bg-slate-800 text-cyan-300 px-2.5 py-1 rounded border border-slate-700">
                        ID: {protest.id.substring(0, 6)}
                      </span>
                      {getStatusBadge(protest.status)}
                      <span className="text-xs text-blue-300">
                        {t('protestsPage.filedOn', { date: new Date(protest.filed_at).toLocaleDateString(), time: new Date(protest.filed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) })}
                      </span>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-2 text-sm pt-1">
                      <div>
                        <span className="text-blue-300 text-xs block">{t('protestsPage.protakingBoat', "Protestante (Barca dello Skipper):")}</span>
                        <span className="font-bold text-white">{protest.protesting_boat_name || t('protestsPage.registeredBoat', 'Barca Registrata')}</span>
                      </div>
                      <div>
                        <span className="text-blue-300 text-xs block">{t('protestsPage.protestedBoatLabel', 'Protestata / Reclamata:')}</span>
                        <span className="font-bold text-rose-300">{protest.protested_boat_name || t('protestsPage.reclaimedBoatDefault', 'Barca Reclamata')}</span>
                      </div>
                    </div>

                    <div className="text-xs pt-1">
                      <span className="text-cyan-300 font-semibold">{t('protestsPage.ruleInfringedLabel', 'Regola Infranta:')} </span>
                      <span className="text-white font-mono bg-black/20 px-2 py-0.5 rounded">{protest.rule_infringed}</span>
                    </div>

                    <p className="text-xs text-blue-100 bg-black/20 p-3 rounded-lg border border-white/5 mt-2">
                      <b>{t('protestsPage.descriptionLabel', 'Descrizione:')}</b> {protest.incident_description}
                    </p>

                    {protest.jury_decision && (
                      <div className="text-xs bg-cyan-950/60 p-3 rounded-lg border border-cyan-500/30 mt-2 text-cyan-200 flex items-start gap-2">
                        <ScaleIcon className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                        <div>
                          <b className="text-cyan-300">{t('protestsPage.juryDecisionNote', 'Decisione / Nota Giuria:')}</b> {protest.jury_decision}
                        </div>
                      </div>
                    )}
                  </div>

                  {isAdmin && (
                    <div className="flex flex-col gap-2 w-full md:w-auto shrink-0 border-t md:border-t-0 pt-4 md:pt-0 border-white/10">
                      <button
                        onClick={() => {
                          setSelectedProtestForJury(protest);
                          setJuryStatus(protest.status);
                          setJuryDecisionText(protest.jury_decision || '');
                        }}
                        className="px-4 py-2 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <ScaleIcon className="w-3.5 h-3.5" />
                        <span>{t('protestsPage.manageJuryVerdict', 'Gestisci Verdetto (Giuria)')}</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* MODALE: PRESENTAZIONE RECLAMO (VELISTA) */}
      {showFileModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg p-6 shadow-2xl overflow-y-auto max-h-[90vh]">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-800">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <FileTextIcon className="w-5 h-5 text-cyan-400" />
                <span>{t('protestsPage.modalFileTitle', 'Presenta Nuovo Reclamo Formale')}</span>
              </h3>
              <button 
                onClick={() => setShowFileModal(false)}
                className="text-slate-400 hover:text-white bg-slate-800 w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleFileProtest} className="space-y-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1 font-medium">{t('protestsPage.selectProtestedBoatLabel', 'Seleziona Barca Protestata *')}</label>
                <select
                  required
                  value={protestedBoat}
                  onChange={(e) => setProtestedBoat(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none cursor-pointer"
                >
                  <option value="">{t('protestsPage.selectBoatPlaceholder', "Seleziona una barca dall'elenco...")}</option>
                  {regattaEntries
                    .filter((entry: any) => entry.sail_number !== userBoatSailNumber)
                    .map((entry: any) => (
                      <option key={entry.id} value={entry.sail_number}>
                        {entry.sail_number} — {entry.skipper_name} ({entry.boat_class})
                      </option>
                    ))}
                </select>
                {regattaEntries.filter((entry: any) => entry.sail_number !== userBoatSailNumber).length === 0 && (
                  <p className="text-xs text-amber-400 mt-1">{t('protestsPage.noOtherBoatsAvailable', "Nessun'altra barca iscritta disponibile da protestare.")}</p>
                )}
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1 font-medium">{t('protestsPage.ruleInfringedInputLabel', 'Regola di Regata Infranta (RRS) *')}</label>
                <input
                  type="text"
                  required
                  placeholder={t('protestsPage.ruleInfringedPlaceholder', 'Es. RRS 10 - Mure a dritta / Mure a sinistra')}
                  value={ruleInfringed}
                  onChange={(e) => setRuleInfringed(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1 font-medium">{t('protestsPage.incidentTimeLabel', "Orario approssimativo dell'incidente")}</label>
                <input
                  type="text"
                  placeholder={t('protestsPage.incidentTimePlaceholder', 'Es. 15:20 alla prima boa di bolina')}
                  value={incidentTime}
                  onChange={(e) => setIncidentTime(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1 font-medium">{t('protestsPage.descriptionInputLabel', 'Descrizione dettagliata dei fatti *')}</label>
                <textarea
                  required
                  rows={4}
                  placeholder={t('protestsPage.descriptionPlaceholder', 'Racconta cosa è successo in modo chiaro e sintetico...')}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none resize-none"
                />
              </div>

              <div className="bg-amber-500/10 border border-amber-500/20 p-3 rounded-lg text-xs text-amber-200 flex items-start gap-2.5">
                <AlertTriangleIcon className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>{t('protestsPage.declarationWarning', 'Presentando il reclamo dichiari che i dati forniti sono veritieri e conformi alle norme. La tua barca registrata verrà associata automaticamente.')}</span>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowFileModal(false)}
                  className="flex-1 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-sm font-medium transition-colors cursor-pointer"
                >
                  {t('protestsPage.cancel', 'Annulla')}
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-cyan-500 hover:bg-cyan-600 text-white rounded-xl text-sm font-bold transition-colors shadow-lg cursor-pointer"
                >
                  {t('protestsPage.submitProtest', 'Invia Reclamo')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODALE: GESTIONE GIURIA / VERDETTO (ADMIN) */}
      {selectedProtestForJury && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-800">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <ScaleIcon className="w-5 h-5 text-amber-400" />
                <span>{t('protestsPage.modalJuryTitle', 'Gestione Giuria & Decisione Ufficiale')}</span>
              </h3>
              <button 
                onClick={() => setSelectedProtestForJury(null)}
                className="text-slate-400 hover:text-white bg-slate-800 w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUpdateJuryDecision} className="space-y-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1 font-medium">{t('protestsPage.updateStatusLabel', 'Aggiorna Stato della Protesta')}</label>
                <select
                  value={juryStatus}
                  onChange={(e) => setJuryStatus(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none cursor-pointer"
                >
                  <option value="pending">{t('protestsPage.statusPending', 'In Attesa')}</option>
                  <option value="scheduled">{t('protestsPage.statusScheduled', 'Udienza Fissata')}</option>
                  <option value="hearing">{t('protestsPage.statusHearing', 'In Udienza')}</option>
                  <option value="accepted">{t('protestsPage.statusAcceptedValid', 'Accolta (Valida)')}</option>
                  <option value="rejected">{t('protestsPage.statusRejectedInvalid', 'Respinta (Non Valida)')}</option>
                  <option value="withdrawn">{t('protestsPage.statusWithdrawn', 'Ritirata')}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1 font-medium">{t('protestsPage.juryDecisionTextLabel', 'Testo della Decisione / Verdetto Ufficiale')}</label>
                <textarea
                  rows={4}
                  required
                  placeholder={t('protestsPage.juryDecisionPlaceholder', 'Es. Protesta valida. La barca ITA-67890 ha infranto la regola 10 ed è squalificata dalla prova...')}
                  value={juryDecisionText}
                  onChange={(e) => setJuryDecisionText(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none resize-none"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedProtestForJury(null)}
                  className="flex-1 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-sm font-medium transition-colors cursor-pointer"
                >
                  {t('protestsPage.close', 'Chiudi')}
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl text-sm transition-colors shadow-lg cursor-pointer"
                >
                  {t('protestsPage.saveVerdict', 'Salva Verdetto')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default ProtestsPage;