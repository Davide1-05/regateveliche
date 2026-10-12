import { useState, useEffect } from 'react'
import axios from 'axios'
import backgroundImg from '../images/background.png'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AnimatedDeleteButton } from '../components/common/AnimatedDeleteButton'
import { 
  ClubIcon, 
  PhoneIcon, 
  MapPinIcon, 
  FlagIcon, 
  UsersIcon 
} from '../components/common/DashboardIcons'

interface Club {
  id: string
  name: string
  federation_code: string | null
  email: string
  phone: string | null
  address: string | null
  city: string | null
  postal_code: string | null
  country?: string | null
  certification_level: string
  created_at: string
}

interface ClubMember {
  id: string
  user_id: string
  club_id: string
  role: string
  created_at: string
}

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://api.sail.local'

// Elenco completo di tutte le nazioni del mondo
const WORLD_COUNTRIES = [
  "Afghanistan", "Albania", "Algeria", "Andorra", "Angola", "Antigua e Barbuda", "Arabia Saudita", "Argentina", "Armenia", "Australia", "Austria", "Azerbaigian",
  "Bahamas", "Bahrein", "Bangladesh", "Barbados", "Belgio", "Belize", "Benin", "Bhutan", "Bielorussia", "Bolivia", "Bosnia ed Erzegovina", "Botswana", "Brasile", "Brunei", "Bulgaria", "Burkina Faso", "Burundi",
  "Cambogia", "Camerun", "Canada", "Capo Verde", "Ciad", "Cile", "Cina", "Cipro", "Colombia", "Comore", "Corea del Nord", "Corea del Sud", "Costa d'Avorio", "Costa Rica", "Croazia", "Cuba",
  "Danimarca", "Dominica",
  "Ecuador", "Egitto", "El Salvador", "Emirati Arabi Uniti", "Eritrea", "Estonia", "Etiopia",
  "Figi", "Filippine", "Finlandia", "Francia",
  "Gabon", "Gambia", "Georgia", "Germania", "Ghana", "Giamaica", "Giappone", "Gibuti", "Giordania", "Grecia", "Grenada", "Guatemala", "Guinea", "Guinea-Bissau", "Guinea Equatoriale", "Guyana",
  "Haiti", "Honduras",
  "India", "Indonesia", "Iran", "Iraq", "Irlanda", "Islanda", "Isole Marshall", "Isole Salomone", "Israele", "Italia",
  "Kazakistan", "Kenya", "Kirghizistan", "Kiribati", "Kuwait",
  "Laos", "Lesotho", "Lettonia", "Libano", "Liberia", "Libia", "Liechtenstein", "Lituania", "Lussemburgo",
  "Macedonia del Nord", "Madagascar", "Malawi", "Malesia", "Maldive", "Mali", "Malta", "Marocco", "Mauritania", "Mauritius", "Messico", "Micronesia", "Moldavia", "Monaco", "Mongolia", "Montenegro", "Mozambico", "Myanmar",
  "Namibia", "Nauru", "Nepal", "Nicaragua", "Niger", "Nigeria", "Norvegia", "Nuova Zelanda",
  "Oman",
  "Paesi Bassi", "Pakistan", "Palau", "Panama", "Papua Nuova Guinea", "Paraguay", "Perù", "Polonia", "Portogallo",
  "Qatar",
  "Regno Unito", "Repubblica Ceca", "Repubblica Centrafricana", "Repubblica del Congo", "Repubblica Democratica del Congo", "Repubblica Dominicana", "Romania", "Ruanda", "Russia",
  "Saint Kitts e Nevis", "Saint Lucia", "Saint Vincent e Grenadine", "Samoa", "San Marino", "Sao Tomé e Principe", "Senegal", "Serbia", "Seychelles", "Sierra Leone", "Singapore", "Siria", "Slovacchia", "Slovenia", "Somalia", "Spagna", "Sri Lanka", "Stati Uniti", "Sudafrica", "Sudan", "Sudan del Sud", "Suriname", "Svezia", "Svizzera",
  "Tagikistan", "Taiwan", "Tanzania", "Thailandia", "Timor Est", "Togo", "Tonga", "Trinidad e Tobago", "Tunisia", "Turchia", "Turkmenistan", "Tuvalu",
  "Ucraina", "Uganda", "Ungheria", "Uruguay", "Uzbekistan",
  "Vanuatu", "Vaticano", "Venezuela", "Vietnam",
  "Yemen",
  "Zambia", "Zimbabwe"
]

const emptyForm = {
  name: '',
  federation_code: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  postal_code: '',
  country: '',
  certification_level: 'bronze',
}

export function ClubsPage() {
  const { t } = useTranslation()

  // Controllo RBAC: verifica privilegi di amministratore
  const userRole = localStorage.getItem('user_role') || 'sailor'
  const isAdmin = userRole.toLowerCase() === 'admin'

  const [clubs, setClubs] = useState<Club[]>([])
  const [filteredClubs, setFilteredClubs] = useState<Club[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [certificationFilter, setCertificationFilter] = useState<string>('all')
  const [countryFilter, setCountryFilter] = useState<string>('all')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [editingClub, setEditingClub] = useState<Club | null>(null)
  const [selectedClubId, setSelectedClubId] = useState<string | null>(null)
  const [clubMembers, setClubMembers] = useState<ClubMember[]>([])
  const [loadingMembers, setLoadingMembers] = useState(false)
  
  const [formData, setFormData] = useState({ ...emptyForm })

  useEffect(() => {
    fetchClubs()
  }, [])

  useEffect(() => {
    let filtered = clubs

    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      filtered = filtered.filter(
        c =>
          c.name.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          (c.country && c.country.toLowerCase().includes(q))
      )
    }

    if (certificationFilter !== 'all') {
      filtered = filtered.filter(c => c.certification_level === certificationFilter)
    }

    if (countryFilter !== 'all') {
      filtered = filtered.filter(
        c => (c.country || '').toLowerCase() === countryFilter.toLowerCase()
      )
    }

    setFilteredClubs(filtered)
  }, [clubs, searchQuery, certificationFilter, countryFilter])

  const fetchClubs = async () => {
    try {
      setLoading(true)
      const response = await axios.get(`${API_BASE_URL}/clubs`)
      setClubs(response.data.clubs || [])
    } catch (error: any) {
      console.error('Failed to fetch clubs:', error)
    } finally {
      setLoading(false)
    }
  }

  const fetchClubMembers = async (clubId: string) => {
    try {
      setLoadingMembers(true)
      setSelectedClubId(clubId)
      const response = await axios.get(`${API_BASE_URL}/clubs/${clubId}/members`)
      setClubMembers(response.data.memberships || [])
    } catch (error: any) {
      console.error('Failed to fetch club members:', error)
    } finally {
      setLoadingMembers(false)
    }
  }

  const handleOpenCreate = () => {
    setFormData({ ...emptyForm })
    setShowCreateModal(true)
  }

  const handleCloseCreate = () => {
    setShowCreateModal(false)
    setFormData({ ...emptyForm })
  }

  const handleCloseEdit = () => {
    setEditingClub(null)
    setFormData({ ...emptyForm })
  }

  const handleCreate = async () => {
    try {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token')
      await axios.post(`${API_BASE_URL}/clubs`, formData, {
        headers: { Authorization: `Bearer ${token}` },
      })
      handleCloseCreate()
      fetchClubs()
    } catch (error: any) {
      console.error('Failed to create club:', error)
      alert(error.response?.data?.detail || 'Failed to create club')
    }
  }

  const handleUpdate = async () => {
    if (!editingClub) return
    try {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token')
      await axios.put(`${API_BASE_URL}/clubs/${editingClub.id}`, formData, {
        headers: { Authorization: `Bearer ${token}` },
      })
      handleCloseEdit()
      fetchClubs()
    } catch (error: any) {
      console.error('Failed to update club:', error)
      alert(error.response?.data?.detail || 'Failed to update club')
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm(t('clubsPage.deleteConfirm'))) return
    try {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token')
      await axios.delete(`${API_BASE_URL}/clubs/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      fetchClubs()
    } catch (error: any) {
      console.error('Failed to delete club:', error)
      alert(error.response?.data?.detail || 'Failed to delete club')
    }
  }

  const openEdit = (club: Club) => {
    setEditingClub(club)
    setFormData({
      name: club.name || '',
      federation_code: club.federation_code || '',
      email: club.email || '',
      phone: club.phone || '',
      address: club.address || '',
      city: club.city || '',
      postal_code: club.postal_code || '',
      country: club.country || '',
      certification_level: club.certification_level || 'bronze',
    })
  }

  const getCertificationBadge = (level: string) => {
    const badges: Record<string, string> = {
      bronze: 'bg-amber-100 text-amber-800 border-amber-300',
      silver: 'bg-gray-200 text-gray-700 border-gray-400',
      gold: 'bg-yellow-100 text-yellow-800 border-yellow-300',
      platinum: 'bg-cyan-100 text-cyan-800 border-cyan-300',
    }
    return badges[level] || badges.bronze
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
      {/* Background overlay */}
      <div
        className="fixed inset-0 bg-cover bg-center bg-no-repeat -z-10"
        style={{ backgroundImage: `url(${backgroundImg})` }}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-blue-900/92 via-blue-800/88 to-cyan-700/85"></div>
      </div>

      {/* Content */}
      <div className="relative z-10 container mx-auto px-4 max-w-6xl">
        {/* Header */}
        <header className="mb-8">
          <div className="flex justify-between items-start">
            <div>
              <h1 className="text-3xl font-bold text-white flex items-center gap-3">
                <span className="text-cyan-300">
                  <ClubIcon className="w-7 h-7" />
                </span>
                <span>{t('clubsPage.title')}</span>
              </h1>
              <p className="text-blue-200 mt-2">{t('clubsPage.manageClubsAndMemberships')}</p>
            </div>
            <Link to="/dashboard" className="px-4 py-2 bg-white/10 border border-white/20 rounded-lg text-sm text-white hover:bg-white/15 transition-colors">
              ← {t('common.back')} {t('clubsPage.title')}
            </Link>
          </div>
        </header>

        {/* Filters */}
        <div className="bg-white/10 backdrop-blur-sm rounded-xl shadow-sm border border-white/20 p-4 mb-6">
          <div className="flex flex-wrap gap-4 items-center">
            <input
              type="text"
              autoComplete="off"
              placeholder={t('clubsPage.searchClubs')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="px-3 py-1.5 border border-white/20 bg-white/10 rounded-lg text-sm focus:ring-2 focus:ring-cyan-400 text-blue-100 placeholder-blue-300 outline-none"
            />

            <select
              value={certificationFilter}
              onChange={(e) => setCertificationFilter(e.target.value)}
              className="px-3 py-1.5 border border-white/20 bg-white/10 rounded-lg text-sm focus:ring-2 focus:ring-cyan-400 text-blue-100 outline-none cursor-pointer [&>option]:bg-slate-800 [&>option]:text-white"
            >
              <option value="all">{t('clubsPage.allLevels')}</option>
              <option value="bronze">{t('clubsPage.bronze')}</option>
              <option value="silver">{t('clubsPage.silver')}</option>
              <option value="gold">{t('clubsPage.gold')}</option>
              <option value="platinum">{t('clubsPage.platinum')}</option>
            </select>

            {/* Filtro Dropdown per Nazione */}
            <select
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              className="px-3 py-1.5 border border-white/20 bg-white/10 rounded-lg text-sm focus:ring-2 focus:ring-cyan-400 text-blue-100 outline-none cursor-pointer [&>option]:bg-slate-800 [&>option]:text-white"
            >
              <option value="all">{t('clubsPage.allCountries', 'Tutte le Nazioni')}</option>
              {WORLD_COUNTRIES.map((country) => (
                <option key={country} value={country}>
                  {country}
                </option>
              ))}
            </select>

            {/* VISIBILE SOLO SE ADMIN */}
            {isAdmin && (
              <button
                onClick={handleOpenCreate}
                className="ml-auto px-4 py-1.5 bg-cyan-500 hover:bg-cyan-600 text-white rounded-lg text-sm font-medium transition-colors cursor-pointer"
              >
                {t('clubsPage.newClub')}
              </button>
            )}
          </div>
        </div>

        {/* Club List */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredClubs.length === 0 ? (
            <div className="md:col-span-2 lg:col-span-3 bg-white/10 backdrop-blur-sm rounded-xl shadow-sm border border-white/20 p-12 text-center flex flex-col items-center justify-center">
              <ClubIcon className="w-12 h-12 text-slate-400 mb-4 stroke-[1.5]" />
              <p className="text-blue-200">{searchQuery ? t('clubsPage.noMatchSearch') : t('clubsPage.noClubsFound')}</p>
            </div>
          ) : (
            filteredClubs.map((club) => (
              <div key={club.id} className="bg-white/10 backdrop-blur-sm rounded-xl shadow-sm border border-white/20 p-6 hover:bg-white/15 transition-colors flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between mb-3">
                    <h3 className="font-semibold text-lg text-white">{club.name}</h3>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${getCertificationBadge(club.certification_level)}`}>
                      {club.certification_level.toUpperCase()}
                    </span>
                  </div>

                  <p className="text-sm text-blue-300 mb-4">{club.email}</p>

                  <div className="space-y-2 text-sm text-blue-200 mb-4">
                    {club.phone && (
                      <p className="flex items-center gap-2">
                        <PhoneIcon className="w-3.5 h-3.5 text-blue-300 shrink-0" />
                        <span>{club.phone}</span>
                      </p>
                    )}
                    {(club.city || club.country) && (
                      <p className="flex items-center gap-2">
                        <MapPinIcon className="w-3.5 h-3.5 text-blue-300 shrink-0" />
                        <span>
                          {club.city}{club.postal_code ? `, ${club.postal_code}` : ''}
                          {club.country ? ` (${club.country})` : ''}
                        </span>
                      </p>
                    )}
                    {club.federation_code && (
                      <p className="flex items-center gap-2">
                        <FlagIcon className="w-3.5 h-3.5 text-blue-300 shrink-0" />
                        <span>Federation: {club.federation_code}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex gap-2 items-center pt-3 border-t border-white/10">
                  <button 
                    onClick={() => fetchClubMembers(club.id)} 
                    className="flex-1 px-3 py-1.5 bg-cyan-500/20 border border-cyan-400/30 text-cyan-300 rounded-lg text-sm hover:bg-cyan-500/30 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <UsersIcon className="w-3.5 h-3.5" />
                    <span>{t('clubsPage.members')}</span>
                  </button>

                  {/* MODIFICA ED ELIMINA SOLO PER ADMIN */}
                  {isAdmin && (
                    <>
                      <button onClick={() => openEdit(club)} className="px-3 py-1.5 bg-blue-500/20 border border-blue-400/30 text-blue-300 rounded-lg text-sm hover:bg-blue-500/30 transition-colors cursor-pointer">
                        {t('clubsPage.edit')}
                      </button>
                      <AnimatedDeleteButton
                        size="sm"
                        onClick={() => handleDelete(club.id)}
                        title={t('clubsPage.delete', 'Elimina')}
                      />
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Club Members Panel */}
        {selectedClubId && (
          <div className="mt-8 bg-white/10 backdrop-blur-sm rounded-xl shadow-sm border border-white/20 p-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                <UsersIcon className="w-5 h-5 text-cyan-300" />
                <span>{t('clubsPage.clubMembers')}</span>
              </h3>
              <button 
                onClick={() => setSelectedClubId(null)}
                className="text-xs text-blue-200 hover:text-white px-2.5 py-1 bg-white/10 rounded transition-colors cursor-pointer"
              >
                ✕ {t('common.close', 'Chiudi')}
              </button>
            </div>
            {loadingMembers ? (
              <p className="text-blue-200">{t('clubsPage.loading')}</p>
            ) : clubMembers.length === 0 ? (
              <p className="text-blue-200">{t('clubsPage.noMembersFound')}</p>
            ) : (
              <div className="space-y-3">
                {clubMembers.map((member) => (
                  <div key={member.id} className="flex items-center justify-between bg-white/5 rounded-lg p-3">
                    <span className="text-blue-100 text-sm">{member.user_id}</span>
                    <span className="px-2 py-1 bg-cyan-500/20 text-cyan-300 rounded text-xs uppercase font-semibold">{member.role}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* CREATE MODAL (SOLO SE ADMIN) */}
      {isAdmin && showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-slate-800 rounded-xl shadow-xl border border-slate-700 w-full max-w-lg p-6 overflow-y-auto" style={{ maxHeight: '90vh' }}>
            <h2 className="text-xl font-bold text-white mb-4">{t('clubsPage.createNewClub')}</h2>

            <form autoComplete="off" onSubmit={(e) => { e.preventDefault(); handleCreate(); }} className="space-y-3">
              <input type="text" autoComplete="off" placeholder={t('clubsPage.name')} value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-cyan-400 text-sm outline-none" />
              <input type="text" autoComplete="off" placeholder={t('clubsPage.federationCode')} value={formData.federation_code} onChange={(e) => setFormData({ ...formData, federation_code: e.target.value })} className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-cyan-400 text-sm outline-none" />
              <input type="email" autoComplete="off" placeholder={t('clubsPage.emailAddress')} value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-cyan-400 text-sm outline-none" />
              <input type="text" autoComplete="off" placeholder={t('clubsPage.phone')} value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-cyan-400 text-sm outline-none" />
              <input type="text" autoComplete="off" placeholder={t('clubsPage.address')} value={formData.address} onChange={(e) => setFormData({ ...formData, address: e.target.value })} className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-cyan-400 text-sm outline-none" />
              <input type="text" autoComplete="off" placeholder={t('clubsPage.city')} value={formData.city} onChange={(e) => setFormData({ ...formData, city: e.target.value })} className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-cyan-400 text-sm outline-none" />
              <input type="text" autoComplete="off" placeholder={t('clubsPage.postalCode')} value={formData.postal_code} onChange={(e) => setFormData({ ...formData, postal_code: e.target.value })} className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-cyan-400 text-sm outline-none" />
              
              {/* Select per Nazione */}
              <select
                value={formData.country}
                onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-cyan-400 text-sm outline-none cursor-pointer [&>option]:bg-slate-800 [&>option]:text-white"
              >
                <option value="">{t('clubsPage.selectCountry', 'Seleziona Nazione')}</option>
                {WORLD_COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select value={formData.certification_level} onChange={(e) => setFormData({ ...formData, certification_level: e.target.value })} className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-cyan-400 text-sm outline-none cursor-pointer [&>option]:bg-slate-800 [&>option]:text-white">
                <option value="bronze">{t('clubsPage.bronze')}</option>
                <option value="silver">{t('clubsPage.silver')}</option>
                <option value="gold">{t('clubsPage.gold')}</option>
                <option value="platinum">{t('clubsPage.platinum')}</option>
              </select>

              <div className="flex gap-3 pt-3">
                <button type="button" onClick={handleCloseCreate} className="flex-1 px-4 py-2 bg-slate-700 text-white rounded-lg hover:bg-slate-600 transition-colors text-sm cursor-pointer">{t('common.cancel')}</button>
                <button type="submit" className="flex-1 px-4 py-2 bg-cyan-500 hover:bg-cyan-600 text-white rounded-lg text-sm font-medium transition-colors cursor-pointer">{t('clubsPage.create')}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT MODAL (SOLO SE ADMIN) */}
      {isAdmin && editingClub && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-slate-800 rounded-xl shadow-xl border border-slate-700 w-full max-w-lg p-6 overflow-y-auto" style={{ maxHeight: '90vh' }}>
            <h2 className="text-xl font-bold text-white mb-4">{t('clubsPage.editingClub')}</h2>

            <form autoComplete="off" onSubmit={(e) => { e.preventDefault(); handleUpdate(); }} className="space-y-3">
              <input type="text" autoComplete="off" placeholder={t('clubsPage.name')} value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-cyan-400 text-sm outline-none" />
              <input type="text" autoComplete="off" placeholder={t('clubsPage.federationCode')} value={formData.federation_code} onChange={(e) => setFormData({ ...formData, federation_code: e.target.value })} className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-cyan-400 text-sm outline-none" />
              <input type="email" autoComplete="off" placeholder={t('clubsPage.emailAddress')} value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-cyan-400 text-sm outline-none" />
              <input type="text" autoComplete="off" placeholder={t('clubsPage.phone')} value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-cyan-400 text-sm outline-none" />
              <input type="text" autoComplete="off" placeholder={t('clubsPage.address')} value={formData.address} onChange={(e) => setFormData({ ...formData, address: e.target.value })} className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-cyan-400 text-sm outline-none" />
              <input type="text" autoComplete="off" placeholder={t('clubsPage.city')} value={formData.city} onChange={(e) => setFormData({ ...formData, city: e.target.value })} className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-cyan-400 text-sm outline-none" />
              <input type="text" autoComplete="off" placeholder={t('clubsPage.postalCode')} value={formData.postal_code} onChange={(e) => setFormData({ ...formData, postal_code: e.target.value })} className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-cyan-400 text-sm outline-none" />
              
              {/* Select per Nazione */}
              <select
                value={formData.country}
                onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-cyan-400 text-sm outline-none cursor-pointer [&>option]:bg-slate-800 [&>option]:text-white"
              >
                <option value="">{t('clubsPage.selectCountry', 'Seleziona Nazione')}</option>
                {WORLD_COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select value={formData.certification_level} onChange={(e) => setFormData({ ...formData, certification_level: e.target.value })} className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-cyan-400 text-sm outline-none cursor-pointer [&>option]:bg-slate-800 [&>option]:text-white">
                <option value="bronze">{t('clubsPage.bronze')}</option>
                <option value="silver">{t('clubsPage.silver')}</option>
                <option value="gold">{t('clubsPage.gold')}</option>
                <option value="platinum">{t('clubsPage.platinum')}</option>
              </select>

              <div className="flex gap-3 pt-3">
                <button type="button" onClick={handleCloseEdit} className="flex-1 px-4 py-2 bg-slate-700 text-white rounded-lg hover:bg-slate-600 transition-colors text-sm cursor-pointer">{t('common.cancel')}</button>
                <button type="submit" className="flex-1 px-4 py-2 bg-cyan-500 hover:bg-cyan-600 text-white rounded-lg text-sm font-medium transition-colors cursor-pointer">{t('clubsPage.saveChanges')}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default ClubsPage