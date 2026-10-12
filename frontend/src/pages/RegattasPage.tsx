import { useState, useEffect } from 'react'
import axios from 'axios'
import backgroundImg from '../images/background.png'
import { Link, useNavigate } from 'react-router-dom'
import BuoyMapManager from '../components/BuoyMapManager'
import { useTranslation } from 'react-i18next'
import { AnimatedDeleteButton } from '../components/common/AnimatedDeleteButton'
import { 
  BoatIcon, 
  RegattaFlagIcon, 
  CalendarIcon, 
  TrophyIcon, 
  CoinsIcon, 
  UsersIcon, 
  AnchorIcon 
} from '../components/common/DashboardIcons'

interface Regatta {
  id: string
  name: string
  code: string
  organizer_id: string | null
  start_date: string
  end_date: string
  latitude: number | null
  longitude: number | null
  scoring_class: string
  entry_fee?: number
  max_boats?: number
  status: string
  created_at: string
}

interface Club {
  id: string
  name: string
  federation_code: string | null
  email: string
  phone: string | null
  address: string | null
  city: string | null
  postal_code: string | null
  certification_level: string
  created_at: string
}

interface Buoy {
  id?: string
  regatta_id: string
  race_id?: string | null
  mark_letter: string
  mark_type: 'windward' | 'leeward' | 'gate_left' | 'gate_right' | 'finish'
  latitude: number
  longitude: number
  is_robotic: boolean
  device_id?: string | null
}

interface CrewMemberView {
  id: string
  name: string
  email: string
  phone?: string
  role: string
  status: string
}

interface RegistrationEntry {
  id: string
  sail_number: string
  boat_class: string
  hull_number?: string
  skipper_name: string
  status: string
  registered_at: string
  crew_count: number
  crew_members: CrewMemberView[]
}

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://api.sail.local'
const DEFAULT_CENTER_LAT = 44.0
const DEFAULT_CENTER_LON = 10.0

const INITIAL_FORM_DATA = {
  name: '',
  code: '',
  organizer_id: '',
  start_date: '',
  end_date: '',
  latitude: '',
  longitude: '',
  scoring_class: 'ORC',
  entry_fee: 0,
  max_boats: 50,
  status: 'planning',
}

export function RegattasPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()

  // Controllo RBAC: verifica se l'utente ha privilegi di amministratore
  const userRole = localStorage.getItem('user_role') || 'sailor'
  const isAdmin = userRole.toLowerCase() === 'admin'

  const [regattas, setRegattas] = useState<Regatta[]>([])
  const [filteredRegattas, setFilteredRegattas] = useState<Regatta[]>([])
  const [clubs, setClubs] = useState<Club[]>([])
  const [loading, setLoading] = useState(true)

  // Filters
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [clubFilter, setClubFilter] = useState<string>('all')
  const [startDateFrom, setStartDateFrom] = useState('')
  const [startDateTo, setStartDateTo] = useState('')

  // Modals and Forms
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [editingRegatta, setEditingRegatta] = useState<Regatta | null>(null)

  // Race Course Map View
  const [activeMapRegatta, setActiveMapRegatta] = useState<Regatta | null>(null)
  const [buoys, setBuoys] = useState<Buoy[]>([])

  // Entries / Crew Modal
  const [selectedRegattaForEntries, setSelectedRegattaForEntries] = useState<Regatta | null>(null)
  const [entries, setEntries] = useState<RegistrationEntry[]>([])
  const [entriesLoading, setEntriesLoading] = useState(false)

  const [formData, setFormData] = useState({ ...INITIAL_FORM_DATA })

  useEffect(() => {
    fetchRegattas()
    fetchClubs()
  }, [])

  // Filter application con supporto al range delle date
  useEffect(() => {
    let filtered = regattas

    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      filtered = filtered.filter(
        r => r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q)
      )
    }

    if (statusFilter !== 'all') {
      filtered = filtered.filter(r => r.status === statusFilter)
    }

    if (clubFilter !== 'all') {
      filtered = filtered.filter(r => r.organizer_id === clubFilter)
    }

    if (startDateFrom) {
      filtered = filtered.filter(r => {
        const rDate = r.start_date.split('T')[0]
        return rDate >= startDateFrom
      })
    }

    if (startDateTo) {
      filtered = filtered.filter(r => {
        const rDate = r.start_date.split('T')[0]
        return rDate <= startDateTo
      })
    }

    setFilteredRegattas(filtered)
  }, [regattas, searchQuery, statusFilter, clubFilter, startDateFrom, startDateTo])

  const fetchRegattas = async () => {
    try {
      setLoading(true)
      const response = await axios.get(`${API_BASE_URL}/regattas`)
      setRegattas(response.data.regattas || [])
    } catch (error: any) {
      console.error('Failed to fetch regattas:', error)
    } finally {
      setLoading(false)
    }
  }

  const fetchClubs = async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/clubs`)
      setClubs(response.data.clubs || [])
    } catch (error: any) {
      console.error('Failed to fetch clubs:', error)
    }
  }

  const fetchBuoys = async (regattaId: string) => {
    try {
      const response = await axios.get(`${API_BASE_URL}/regattas/${regattaId}/marks`)
      setBuoys(response.data.marks || [])
    } catch (error: any) {
      console.error('Failed to fetch buoys:', error)
    }
  }

  const fetchEntries = async (regatta: Regatta) => {
    try {
      setSelectedRegattaForEntries(regatta)
      setEntriesLoading(true)
      const token = localStorage.getItem('access_token') || localStorage.getItem('token')
      const response = await axios.get(`${API_BASE_URL}/registrations/regatta/${regatta.id}/entries`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      setEntries(response.data.entries || [])
    } catch (error) {
      console.error('Failed to fetch entries:', error)
      setEntries([])
    } finally {
      setEntriesLoading(false)
    }
  }

  const handleDeleteEntry = async (registrationId: string) => {
    if (!window.confirm(t('regattasPage.removeBoatConfirm', 'Sei sicuro di voler rimuovere questa barca dalla regata?'))) return
    try {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token')
      await axios.delete(`${API_BASE_URL}/registrations/${registrationId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      setEntries(prev => prev.filter(entry => entry.id !== registrationId))
    } catch (error: any) {
      alert(error.response?.data?.detail || t('regattasPage.deleteEntryError', 'Impossibile eliminare l\'iscrizione della barca.'))
    }
  }

  const handleOpenCreate = () => {
    setFormData({ ...INITIAL_FORM_DATA })
    setShowCreateModal(true)
  }

  const handleCloseCreate = () => {
    setShowCreateModal(false)
    setFormData({ ...INITIAL_FORM_DATA })
  }

  const handleCloseEdit = () => {
    setEditingRegatta(null)
    setFormData({ ...INITIAL_FORM_DATA })
  }

  const handleCreate = async () => {
    try {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token')
      const payload: any = { ...formData }

      const parsedLat = formData.latitude ? parseFloat(formData.latitude) : null
      const parsedLon = formData.longitude ? parseFloat(formData.longitude) : null

      if (parsedLat !== null && !isNaN(parsedLat)) payload.latitude = parsedLat
      if (parsedLon !== null && !isNaN(parsedLon)) payload.longitude = parsedLon
      payload.entry_fee = parseFloat(String(formData.entry_fee)) || 0
      payload.max_boats = parseInt(String(formData.max_boats)) || 50

      const response = await axios.post(`${API_BASE_URL}/regattas`, payload, {
        headers: { Authorization: `Bearer ${token}` },
      })

      const newRegatta = response.data.regatta || response.data
      handleCloseCreate()
      await fetchRegattas()

      if (newRegatta?.id) {
        const regattaForMap: Regatta = {
          ...newRegatta,
          latitude: parsedLat !== null && !isNaN(parsedLat) ? parsedLat : (newRegatta.latitude ?? null),
          longitude: parsedLon !== null && !isNaN(parsedLon) ? parsedLon : (newRegatta.longitude ?? null),
        }
        openCourseMap(regattaForMap)
      }
    } catch (error: any) {
      alert(error.response?.data?.detail || t('regattasPage.createFailed', 'Failed to create regatta'))
    }
  }

  const handleUpdate = async () => {
    if (!editingRegatta) return
    try {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token')
      const payload: any = { ...formData }
      if (formData.latitude) payload.latitude = parseFloat(formData.latitude)
      if (formData.longitude) payload.longitude = parseFloat(formData.longitude)
      payload.entry_fee = parseFloat(String(formData.entry_fee)) || 0
      payload.max_boats = parseInt(String(formData.max_boats)) || 50

      await axios.put(`${API_BASE_URL}/regattas/${editingRegatta.id}`, payload, {
        headers: { Authorization: `Bearer ${token}` },
      })

      handleCloseEdit()
      fetchRegattas()
    } catch (error: any) {
      alert(error.response?.data?.detail || t('regattasPage.updateFailed', 'Failed to update regatta'))
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm(t('regattasPage.deleteRegattaConfirm', 'Are you sure you want to delete this regatta?'))) return
    try {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token')
      await axios.delete(`${API_BASE_URL}/regattas/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      fetchRegattas()
    } catch (error: any) {
      alert(error.response?.data?.detail || t('regattasPage.deleteFailed', 'Failed to delete regatta'))
    }
  }

  const openEdit = (regatta: Regatta) => {
    setEditingRegatta(regatta)
    setFormData({
      name: regatta.name,
      code: regatta.code,
      organizer_id: regatta.organizer_id || '',
      start_date: regatta.start_date.split('T')[0],
      end_date: regatta.end_date.split('T')[0],
      latitude: regatta.latitude?.toString() || '',
      longitude: regatta.longitude?.toString() || '',
      scoring_class: regatta.scoring_class || 'ORC',
      entry_fee: regatta.entry_fee ?? 0,
      max_boats: regatta.max_boats ?? 50,
      status: regatta.status,
    })
  }

  const openCourseMap = async (regatta: Regatta) => {
    setActiveMapRegatta(regatta)
    await fetchBuoys(regatta.id)
  }

  const closeCourseMap = () => {
    setActiveMapRegatta(null)
    fetchRegattas()
  }

  const getStatusBadge = (status: string) => {
    const badges: Record<string, string> = {
      planning: 'bg-gray-500/20 text-gray-300 border-gray-400/30',
      open: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
      closed: 'bg-rose-500/20 text-rose-300 border-rose-400/30',
      active: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/30',
      completed: 'bg-purple-500/20 text-purple-300 border-purple-400/30',
    }
    return badges[status?.toLowerCase()] || badges.planning
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-400"></div>
      </div>
    )
  }

  return (
    <div className="min-h-screen py-8">
      {/* Background */}
      <div
        className="fixed inset-0 bg-cover bg-center bg-no-repeat -z-10"
        style={{ backgroundImage: `url(${backgroundImg})` }}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-blue-900/92 via-blue-800/88 to-cyan-700/85"></div>
      </div>

      <div className="relative z-10 container mx-auto px-4 max-w-7xl">
        {activeMapRegatta ? (
          <div className="mt-4">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h1 className="text-2xl font-bold text-white flex items-center gap-3">
                  {isAdmin
                    ? t('regattasPage.placeRaceCourseMarks')
                    : `${t('regattasPage.courseMap', 'Mappa Percorso')}`}
                </h1>
                <p className="text-blue-200 mt-1">{t('regattasPage.regatta')}: {activeMapRegatta.name}</p>
              </div>

              <button
                type="button"
                onClick={closeCourseMap}
                className="px-4 py-2 bg-white/10 border border-white/20 rounded-lg text-sm text-white hover:bg-white/15 transition-colors flex items-center gap-1.5 shadow-sm"
              >
                {t('regattasPage.backToRegattas', 'Torna alle Regate')}
              </button>
            </div>

            <div className="h-[calc(100vh-340px)] min-h-[550px] rounded-xl overflow-hidden shadow-lg border border-white/20">
              <BuoyMapManager
                regattaId={activeMapRegatta.id}
                centerLat={
                  activeMapRegatta.latitude !== null && !isNaN(Number(activeMapRegatta.latitude))
                    ? Number(activeMapRegatta.latitude)
                    : DEFAULT_CENTER_LAT
                }
                centerLon={
                  activeMapRegatta.longitude !== null && !isNaN(Number(activeMapRegatta.longitude))
                    ? Number(activeMapRegatta.longitude)
                    : DEFAULT_CENTER_LON
                }
                zoom={14}
                initialBuoys={buoys}
                readOnly={!isAdmin}
                onSave={(b) => setBuoys(b)}
              />
            </div>

            <div className="mt-8 mb-6 flex justify-center">
              <button
                type="button"
                onClick={closeCourseMap}
                className="px-8 py-3 bg-cyan-500 hover:bg-cyan-600 text-white rounded-xl text-base font-semibold transition-all shadow-lg hover:shadow-cyan-500/25 flex items-center gap-2 cursor-pointer"
              >
                {isAdmin ? t('regattasPage.donePlacingBuoys', 'Termina Posizionamento Boe') : t('common.close', 'Chiudi Mappa')}
              </button>
            </div>
          </div>
        ) : (
          <div>
            <header className="mb-8 flex justify-between items-start">
              <div>
                <h1 className="text-3xl font-bold text-white flex items-center gap-3">
                  <span className="text-cyan-300">
                    <RegattaFlagIcon className="w-7 h-7" />
                  </span>
                  <span>{t('regattasPage.title')}</span>
                </h1>
                <p className="text-blue-200 mt-2">{t('regattasPage.manageSailingRegattas')}</p>
              </div>
              <Link to="/dashboard" className="px-4 py-2 bg-white/10 border border-white/20 rounded-lg text-sm text-white hover:bg-white/15 transition-colors">
                ← {t('common.back')} {t('regattasPage.title')}
              </Link>
            </header>

            {/* FILTER BAR */}
            <div className="bg-white/10 backdrop-blur-sm rounded-xl shadow-sm border border-white/20 p-4 mb-6">
              <div className="flex flex-wrap gap-4 items-center">
                <input
                  type="text"
                  autoComplete="off"
                  placeholder={t('regattasPage.searchRegattas')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="px-3 py-1.5 border border-white/20 bg-white/10 rounded-lg text-sm focus:ring-2 focus:ring-cyan-400 text-blue-100 placeholder-blue-300 outline-none"
                />

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-1.5 border border-white/20 bg-white/10 rounded-lg text-sm focus:ring-2 focus:ring-cyan-400 text-blue-100 outline-none cursor-pointer [&>option]:bg-slate-800 [&>option]:text-white"
                >
                  <option value="all">{t('regattasPage.allStatus')}</option>
                  <option value="planning">{t('regattasPage.planning')}</option>
                  <option value="open">{t('regattasPage.open')}</option>
                  <option value="closed">{t('regattasPage.closed')}</option>
                  <option value="active">{t('regattasPage.active')}</option>
                  <option value="completed">{t('regattasPage.completed')}</option>
                </select>

                <select
                  value={clubFilter}
                  onChange={(e) => setClubFilter(e.target.value)}
                  className="px-3 py-1.5 border border-white/20 bg-white/10 rounded-lg text-sm focus:ring-2 focus:ring-cyan-400 text-blue-100 outline-none cursor-pointer [&>option]:bg-slate-800 [&>option]:text-white"
                >
                  <option value="all">{t('regattasPage.allClubs')}</option>
                  {clubs.map((club) => (
                    <option key={club.id} value={club.id}>{club.name}</option>
                  ))}
                </select>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-blue-200">
                    {t('regattasPage.dateFrom', 'Inizio Da')}:
                  </span>
                  <input
                    type="date"
                    value={startDateFrom}
                    onChange={(e) => setStartDateFrom(e.target.value)}
                    className="px-2.5 py-1.5 border border-white/20 bg-white/10 rounded-lg text-sm focus:ring-2 focus:ring-cyan-400 text-blue-100 outline-none [color-scheme:dark]"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-blue-200">
                    {t('regattasPage.dateTo', 'A')}:
                  </span>
                  <input
                    type="date"
                    min={startDateFrom}
                    value={startDateTo}
                    onChange={(e) => setStartDateTo(e.target.value)}
                    className="px-2.5 py-1.5 border border-white/20 bg-white/10 rounded-lg text-sm focus:ring-2 focus:ring-cyan-400 text-blue-100 outline-none [color-scheme:dark]"
                  />
                </div>

                {(startDateFrom || startDateTo) && (
                  <button
                    type="button"
                    onClick={() => { setStartDateFrom(''); setStartDateTo(''); }}
                    className="text-xs text-cyan-300 hover:text-white underline cursor-pointer"
                  >
                    {t('regattasPage.clearDates', 'Azzera date')}
                  </button>
                )}

                {isAdmin && (
                  <button
                    onClick={handleOpenCreate}
                    className="ml-auto px-4 py-1.5 bg-cyan-500 hover:bg-cyan-600 text-white rounded-lg text-sm font-medium transition-colors"
                  >
                    {t('regattasPage.newRegatta')}
                  </button>
                )}
              </div>
            </div>

            {/* Regattas Grid */}
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredRegattas.map((regatta) => {
                const isRegistrationOpen = regatta.status?.toLowerCase() === 'open'

                return (
                  <div key={regatta.id} className="bg-white/10 backdrop-blur-sm rounded-xl border border-white/20 p-6 flex flex-col justify-between hover:bg-white/15 transition-colors">
                    <div>
                      <div className="flex items-start justify-between mb-2">
                        <h3 className="font-semibold text-lg text-white">{regatta.name}</h3>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${getStatusBadge(regatta.status)}`}>
                          {regatta.status.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-sm text-blue-300 mb-1">Code: {regatta.code}</p>
                      
                      <div className="flex items-center justify-between mb-3">
                        <p className="text-xs text-cyan-300 font-medium flex items-center gap-1.5">
                          <TrophyIcon className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                          <span>{regatta.scoring_class || 'ORC'}</span>
                        </p>
                        {regatta.entry_fee !== undefined && regatta.entry_fee > 0 && (
                          <p className="text-xs text-emerald-300 font-semibold flex items-center gap-1">
                            <CoinsIcon className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                            <span>€{Number(regatta.entry_fee).toFixed(2)}</span>
                          </p>
                        )}
                      </div>

                      <p className="text-xs text-blue-200 mb-2 flex items-center gap-1.5">
                        <CalendarIcon className="w-3.5 h-3.5 text-blue-300 shrink-0" />
                        <span>{new Date(regatta.start_date).toLocaleDateString()} - {new Date(regatta.end_date).toLocaleDateString()}</span>
                      </p>

                      {regatta.max_boats && (
                        <p className="text-xs text-slate-300 mb-4 flex items-center gap-1.5">
                          <BoatIcon className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                          <span>
                            {t('regattasPage.maxBoatsText', 'Tetto massimo:')} <span className="font-bold text-cyan-200">{regatta.max_boats} {t('regattasPage.boatsUnit', 'barche')}</span>
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="space-y-2 pt-4 border-t border-white/10">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={!isRegistrationOpen}
                          onClick={() => isRegistrationOpen && navigate(`/regattas/${regatta.id}/register`)}
                          title={!isRegistrationOpen ? t('regattasPage.closedTooltip', 'Iscrizioni chiuse o non disponibili') : ''}
                          className={`flex-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                            isRegistrationOpen
                              ? 'bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 hover:bg-emerald-500/30 cursor-pointer shadow-sm'
                              : 'bg-white/5 border border-white/10 text-white/30 cursor-not-allowed opacity-50 select-none'
                          }`}
                        >
                          <BoatIcon className="w-3.5 h-3.5" />
                          <span>{t('common.register')}</span>
                        </button>

                        <button
                          onClick={() => fetchEntries(regatta)}
                          className="flex-1 px-3 py-1.5 bg-amber-500/20 border border-amber-400/30 text-amber-300 hover:bg-amber-500/30 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <UsersIcon className="w-3.5 h-3.5" />
                          <span>{t('regattasPage.entries')}</span>
                        </button>
                      </div>

                      <div className="flex gap-2 items-center">
                        <button
                          onClick={() => openCourseMap(regatta)}
                          className="flex-1 px-3 py-1.5 bg-cyan-500/20 border border-cyan-400/30 text-cyan-300 hover:bg-cyan-500/30 rounded-lg text-xs transition-colors"
                        >
                          {t('regattasPage.courseMap')}
                        </button>

                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(regatta)}
                              className="px-3 py-1.5 bg-cyan-500/20 border border-cyan-400/30 text-cyan-300 hover:bg-cyan-500/30 rounded-lg text-xs transition-colors cursor-pointer"
                            >
                              {t('common.edit')}
                            </button>

                            <AnimatedDeleteButton
                              size="sm"
                              onClick={() => handleDelete(regatta.id)}
                              title={t('common.delete', 'Elimina')}
                            />
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* MODAL: EDIT REGATTA */}
        {isAdmin && editingRegatta && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-slate-800 rounded-xl shadow-xl border border-slate-700 w-full max-w-lg p-6 overflow-y-auto" style={{ maxHeight: '90vh' }}>
              <h2 className="text-xl font-bold text-white mb-4">
                {t('regattasPage.editingRegatta', 'Modifica Regata')}
              </h2>

              <form autoComplete="off" onSubmit={(e) => { e.preventDefault(); handleUpdate(); }} className="space-y-3">
                <input
                  type="text"
                  autoComplete="off"
                  placeholder={t('common.name')}
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none"
                />
                <input
                  type="text"
                  autoComplete="off"
                  placeholder={t('regattasPage.code')}
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none"
                />
                <select
                  value={formData.organizer_id}
                  onChange={(e) => setFormData({ ...formData, organizer_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none cursor-pointer [&>option]:bg-slate-800 [&>option]:text-white"
                >
                  <option value="">{t('regattasPage.selectClubOrganizer')}</option>
                  {clubs.map((club) => (
                    <option key={club.id} value={club.id}>{club.name}</option>
                  ))}
                </select>
                <input
                  type="date"
                  value={formData.start_date}
                  onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none [color-scheme:dark]"
                />
                <input
                  type="date"
                  value={formData.end_date}
                  onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none [color-scheme:dark]"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    autoComplete="off"
                    placeholder={t('regattasPage.latitude', 'Latitude')}
                    value={formData.latitude}
                    onChange={(e) => setFormData({ ...formData, latitude: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none"
                  />
                  <input
                    type="text"
                    autoComplete="off"
                    placeholder={t('regattasPage.longitude', 'Longitude')}
                    value={formData.longitude}
                    onChange={(e) => setFormData({ ...formData, longitude: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none"
                  />
                </div>
                
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">{t('regattasPage.entryFeeLabel', 'Quota di Iscrizione (€)')}</label>
                    <input
                      type="number"
                      min="0"
                      step="5.00"
                      value={formData.entry_fee}
                      onChange={(e) => setFormData({ ...formData, entry_fee: parseFloat(e.target.value) || 0 })}
                      className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none"
                      placeholder="0.00"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">{t('regattasPage.maxBoatsLabel', 'Max Barche Iscritte')}</label>
                    <input
                      type="number"
                      min="1"
                      value={formData.max_boats}
                      onChange={(e) => setFormData({ ...formData, max_boats: parseInt(e.target.value) || 50 })}
                      className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none"
                      placeholder="50"
                    />
                  </div>
                </div>

                <select
                  value={formData.scoring_class}
                  onChange={(e) => setFormData({ ...formData, scoring_class: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none cursor-pointer [&>option]:bg-slate-800 [&>option]:text-white"
                >
                  <option value="Mista">{t('regattasPage.mixedClass', "Mista / Multi-classe (Scelta all'iscrizione)")}</option>
                  <option value="ORC">ORC (Club / International)</option>
                  <option value="IRC">IRC</option>
                  <option value="One Design">One Design (Monotipo)</option>
                  <option value="Libera">Classe Libera / Open</option>
                  <option value="Yardstick">Portsmouth Yardstick (Derive)</option>
                  <option value="PHRF">PHRF</option>
                  <option value="Classic">Vele d'Epoca (CIM)</option>
                </select>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none cursor-pointer [&>option]:bg-slate-800 [&>option]:text-white"
                >
                  <option value="planning">{t('regattasPage.planning')}</option>
                  <option value="open">{t('regattasPage.open')}</option>
                  <option value="closed">{t('regattasPage.closed')}</option>
                  <option value="active">{t('regattasPage.active')}</option>
                  <option value="completed">{t('regattasPage.completed')}</option>
                </select>

                <div className="flex gap-3 mt-6">
                  <button
                    type="button"
                    onClick={handleCloseEdit}
                    className="flex-1 px-4 py-2 bg-slate-700 text-white rounded-lg hover:bg-slate-600 transition-colors text-sm cursor-pointer"
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2 bg-cyan-500 hover:bg-cyan-600 text-white rounded-lg text-sm font-medium transition-colors cursor-pointer"
                  >
                    {t('common.save')} {t('regattasPage.changes')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: CREATE REGATTA */}
        {isAdmin && showCreateModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-slate-800 rounded-xl shadow-xl border border-slate-700 w-full max-w-lg p-6 overflow-y-auto" style={{ maxHeight: '90vh' }}>
              <h2 className="text-xl font-bold text-white mb-4">{t('regattasPage.createNewRegatta')}</h2>

              <form autoComplete="off" onSubmit={(e) => { e.preventDefault(); handleCreate(); }} className="space-y-3">
                <input
                  type="text"
                  autoComplete="off"
                  placeholder={t('common.name')}
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none"
                />
                <input
                  type="text"
                  autoComplete="off"
                  placeholder={t('regattasPage.code')}
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none"
                />
                <select
                  value={formData.organizer_id}
                  onChange={(e) => setFormData({ ...formData, organizer_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none cursor-pointer [&>option]:bg-slate-800 [&>option]:text-white"
                >
                  <option value="">{t('regattasPage.selectClubOrganizer')}</option>
                  {clubs.map((club) => (
                    <option key={club.id} value={club.id}>{club.name}</option>
                  ))}
                </select>
                <input
                  type="date"
                  value={formData.start_date}
                  onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none [color-scheme:dark]"
                />
                <input
                  type="date"
                  value={formData.end_date}
                  onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none [color-scheme:dark]"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    autoComplete="off"
                    placeholder={t('regattasPage.latitude', 'Latitude')}
                    value={formData.latitude}
                    onChange={(e) => setFormData({ ...formData, latitude: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none"
                  />
                  <input
                    type="text"
                    autoComplete="off"
                    placeholder={t('regattasPage.longitude', 'Longitude')}
                    value={formData.longitude}
                    onChange={(e) => setFormData({ ...formData, longitude: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">{t('regattasPage.entryFeeLabel', 'Quota di Iscrizione (€)')}</label>
                    <input
                      type="number"
                      min="0"
                      step="5.00"
                      value={formData.entry_fee}
                      onChange={(e) => setFormData({ ...formData, entry_fee: parseFloat(e.target.value) || 0 })}
                      className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none"
                      placeholder="0.00"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">{t('regattasPage.maxBoatsLabel', 'Max Barche Iscritte')}</label>
                    <input
                      type="number"
                      min="1"
                      value={formData.max_boats}
                      onChange={(e) => setFormData({ ...formData, max_boats: parseInt(e.target.value) || 50 })}
                      className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none"
                      placeholder="50"
                    />
                  </div>
                </div>

                <select
                  value={formData.scoring_class}
                  onChange={(e) => setFormData({ ...formData, scoring_class: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none cursor-pointer [&>option]:bg-slate-800 [&>option]:text-white"
                >
                  <option value="Mista">{t('regattasPage.mixedClass', "Mista / Multi-classe (Scelta all'iscrizione)")}</option>
                  <option value="ORC">ORC (Club / International)</option>
                  <option value="IRC">IRC</option>
                  <option value="One Design">One Design (Monotipo)</option>
                  <option value="Libera">Classe Libera / Open</option>
                  <option value="Yardstick">Portsmouth Yardstick (Derive)</option>
                  <option value="PHRF">PHRF</option>
                  <option value="Classic">Vele d'Epoca (CIM)</option>
                </select>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-cyan-400 outline-none cursor-pointer [&>option]:bg-slate-800 [&>option]:text-white"
                >
                  <option value="planning">{t('regattasPage.planning')}</option>
                  <option value="open">{t('regattasPage.open')}</option>
                  <option value="closed">{t('regattasPage.closed')}</option>
                  <option value="active">{t('regattasPage.active')}</option>
                  <option value="completed">{t('regattasPage.completed')}</option>
                </select>

                <div className="flex gap-3 mt-6">
                  <button
                    type="button"
                    onClick={handleCloseCreate}
                    className="flex-1 px-4 py-2 bg-slate-700 text-white rounded-lg hover:bg-slate-600 transition-colors text-sm cursor-pointer"
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2 bg-cyan-500 hover:bg-cyan-600 text-white rounded-lg text-sm font-medium transition-colors cursor-pointer"
                  >
                    {t('regattasPage.createAndPlaceMarks')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: REGISTERED BOATS & CREWS VIEW */}
        {selectedRegattaForEntries && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-slate-800 rounded-xl shadow-xl border border-slate-700 w-full max-w-3xl overflow-hidden flex flex-col max-h-[85vh]">
              <div className="p-5 border-b border-slate-700 flex justify-between items-center bg-slate-800">
                <div>
                  <h2 className="text-xl font-bold text-white flex items-center gap-2.5">
                    <span className="text-cyan-400">
                      <BoatIcon className="w-5 h-5" />
                    </span>
                    <span>{t('regattasPage.registeredBoatsAndCrews')}</span>
                    <span className="text-xs font-normal text-cyan-300 bg-cyan-950 px-2.5 py-1 rounded-full border border-cyan-500/30">
                      {entries.length} {selectedRegattaForEntries.max_boats ? `/ ${selectedRegattaForEntries.max_boats}` : ''} {t('regattasPage.boatsUnit', 'barche')}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">{selectedRegattaForEntries.name}</p>
                </div>
                <button
                  onClick={() => setSelectedRegattaForEntries(null)}
                  className="px-3 py-1.5 bg-slate-700 text-white hover:bg-slate-600 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                >
                  ✕ {t('common.close', 'Chiudi')}
                </button>
              </div>

              <div className="p-6 overflow-y-auto flex-1 space-y-4">
                {entriesLoading ? (
                  <div className="text-center py-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-cyan-400 mx-auto"></div>
                    <p className="text-sm text-slate-400 mt-3">{t('regattasPage.loadingEntries')}</p>
                  </div>
                ) : entries.length === 0 ? (
                  <div className="bg-slate-900/60 rounded-xl border border-slate-700 p-12 text-center text-slate-400 flex flex-col items-center justify-center">
                    <AnchorIcon className="w-10 h-10 text-slate-500 mb-3" />
                    <p className="text-base font-semibold text-white">{t('regattasPage.noEntriesFound')}</p>
                    <p className="text-xs text-slate-500 mt-1">{t('regattasPage.noBoatsRegistered')}</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {entries.map((entry) => (
                      <div
                        key={entry.id}
                        className="p-5 bg-slate-900/60 rounded-xl border border-slate-700 shadow-sm"
                      >
                        <div className="flex justify-between items-start">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-base font-bold text-cyan-300">{entry.sail_number}</span>
                              <span className="text-xs px-2 py-0.5 bg-slate-800 border border-slate-700 text-slate-300 rounded">
                                {entry.boat_class}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400 mt-1.5">
                              {t('regattasPage.skipperOwner')}: <b className="text-white font-medium">{entry.skipper_name}</b>
                            </p>
                          </div>

                          <div className="flex items-center gap-3">
                            <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 font-semibold">
                              {entry.crew_count} {t('regattasPage.onBoard')}
                            </span>

                            {isAdmin && (
                              <AnimatedDeleteButton
                                size="sm"
                                onClick={() => handleDeleteEntry(entry.id)}
                                title={t('regattasPage.removeBoatTooltip', 'Rimuovi barca')}
                              />
                            )}
                          </div>
                        </div>

                        <div className="mt-4 pt-3 border-t border-slate-700">
                          <h4 className="text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2.5">
                            {t('regattasPage.crewMembers')}: ({entry.crew_members.length})
                          </h4>
                          {entry.crew_members.length === 0 ? (
                            <p className="text-xs text-slate-500 italic">{t('regattasPage.noCrewListRegistered')}</p>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {entry.crew_members.map((c) => (
                                <div
                                  key={c.id}
                                  className="p-2.5 rounded-lg bg-slate-800 border border-slate-700 flex justify-between items-center text-xs"
                                >
                                  <div>
                                    <p className="font-semibold text-white">{c.name}</p>
                                    <p className="text-[11px] text-slate-400">{c.email}</p>
                                  </div>
                                  <span className="px-2 py-0.5 bg-cyan-950 text-cyan-300 border border-cyan-500/30 rounded text-[10px] uppercase font-bold tracking-wider">
                                    {c.role}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default RegattasPage