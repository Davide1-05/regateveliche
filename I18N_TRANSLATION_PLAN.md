# I18N Translation Plan - Regate Veliche v3

## Executive Summary

This document provides a comprehensive plan for translating all hardcoded strings in React components and static HTML parts across the five supported languages: **English (en)**, **Italian (it)**, **German (de)**, **French (fr)**, and **Spanish (es)**.

---

## Phase 1: Critical Pages with Hardcoded Strings

### 1.1 DashboardPage.tsx
**File:** [`frontend/src/pages/DashboardPage.tsx`](frontend/src/pages/DashboardPage.tsx)

| Line | Hardcoded String | Type | Suggested Key | English Translation |
|------|------------------|------|---------------|---------------------|
| 76 | "Cruscotto Tattico" | Fallback text | `plugins.tacticalDashboard` | Tactical Dashboard |
| 205 | "Il cruscotto tattico è attualmente disattivato (Plugin Off)." | Alert message | `tactical.disabled` | The tactical dashboard is currently disabled (Plugin Off). |
| 207 | "Torna alla Dashboard" | Button text | `dashboard.backToDashboard` | Back to Dashboard |
| 218 | "Plugin Off" | Status badge | `plugins.offStatus` | Plugin Off |

---

### 1.2 RegattasPage.tsx
**File:** [`frontend/src/pages/RegattasPage.tsx`](frontend/src/pages/RegattasPage.tsx)

| Line | Hardcoded String | Type | Suggested Key | English Translation |
|------|------------------|------|---------------|---------------------|
| 210 | "Sei sicuro di voler rimuovere questa barca dalla regata?" | Alert confirmation | `regattas.confirmDeleteEntry` | Are you sure you want to remove this boat from the regatta? |
| 219 | "Impossibile eliminare l'iscrizione della barca." | Error alert | `regattas.deleteEntryError` | Cannot delete boat registration. |
| 268 | "Failed to create regatta" | Error alert (partial) | - | Already English ✓ |
| 289 | "Failed to update regatta" | Error alert (partial) | - | Already English ✓ |
| 294 | "Are you sure you want to delete this regatta?" | Confirmation (partial) | - | Already English ✓ |
| 302 | "Failed to delete regatta" | Error alert (partial) | - | Already English ✓ |
| 540 | "Tetto massimo:" | Label | `regattas.maxBoatsLabel` | Max boats: |
| 551 | "Iscrizioni chiuse o non disponibili" | Tooltip | `regattas.registrationClosed` | Registration closed or not available |
| 654 | "Latitude" | Placeholder (partial) | `common.latitude` | Latitude |
| 662 | "Longitude" | Placeholder (partial) | `common.longitude` | Longitude |
| 671 | "Quota di Iscrizione (€)" | Label | `regattas.entryFeeLabel` | Entry Fee (€) |
| 683 | "Max Barche Iscritte" | Label | `regattas.maxBoatsLabelInput` | Max Registered Boats |
| 700-708 | Scoring class options (Italian) | Select options | `scoringClasses.*` | See detailed list below |
| 807 | "Quota di Iscrizione (€)" | Label (duplicate) | - | Entry Fee (€) |
| 819 | "Max Barche Iscritte" | Label (duplicate) | - | Max Registered Boats |
| 836-844 | Scoring class options (Italian, duplicate) | Select options | - | See detailed list below |
| 943 | "🗑️ Rimuovi" | Button text | `regattas.removeButton` | 🗑️ Remove |
| 951 | "Crew Members:" | Section header | `regattas.crewMembersHeader` | Crew Members: |
| 954 | "Nessun membro dell'equipaggio registrato." | Empty state | `regattas.noCrewRegistered` | No crew member registered. |

#### Scoring Class Options (Lines 700-708, 836-844):
| Italian Text | Suggested Key | English Translation |
|--------------|---------------|---------------------|
| Mista / Multi-classe (Scelta all'iscrizione) | `scoringClasses.mixed` | Mixed / Multi-class (Selected at registration) |
| ORC (Club / International) | `scoringClasses.orc` | ORC (Club / International) |
| IRC | `scoringClasses.irc` | IRC |
| One Design (Monotipo) | `scoringClasses.oneDesign` | One Design (One-design) |
| Classe Libera / Open | `scoringClasses.open` | Free Class / Open |
| Portsmouth Yardstick (Derive) | `scoringClasses.yardstick` | Portsmouth Yardstick (Dinghies) |
| PHRF | `scoringClasses.phrf` | PHRF |
| Vele d'Epoca (CIM) | `scoringClasses.classic` | Classic Yachts (CIM) |

---

### 1.3 BuoyMapManager.tsx
**File:** [`frontend/src/components/BuoyMapManager.tsx`](frontend/src/components/BuoyMapManager.tsx)

| Line | Hardcoded String | Type | Suggested Key | English Translation |
|------|------------------|------|---------------|---------------------|
| (various) | "Latitude" placeholder | Input placeholder | `common.latitude` | Latitude |
| (various) | "Longitude" placeholder | Input placeholder | `common.longitude` | Longitude |
| (various) | Mark type labels in Italian | Form labels | `markTypes.*` | See list below |

#### Mark Type Options:
| Italian Text | Suggested Key | English Translation |
|--------------|---------------|---------------------|
| Superamento | `markTypes.windward` | Windward |
| Arrivo | `markTypes.leeward` | Leeward/Finish |
| Porta Left | `markTypes.gateLeft` | Gate Left |
| Porta Right | `markTypes.gateRight` | Gate Right |

---

## Phase 2: Secondary Pages (Verify & Complete)

### 2.1 LoginPage.tsx
- **Status:** Likely has i18n implemented
- **Action:** Verify all strings use `t()` function

### 2.2 RegisterPage.tsx  
- **Status:** Likely has i18n implemented
- **Action:** Verify all strings use `t()` function

### 2.3 RegattaMapPage.tsx
- **Status:** Needs verification
- **Action:** Check for hardcoded Italian/English strings

### 2.4 ClubsPage.tsx
- **Status:** Needs verification
- **Action:** Check for hardcoded strings

### 2.5 PaymentPage.tsx
- **Status:** Needs verification
- **Action:** Check for currency-related hardcoded strings

### 2.6 RegattaRegistrationPage.tsx
- **Status:** Needs verification
- **Action:** Check for registration flow strings

### 2.7 TacticalDashboardPage.tsx
- **Status:** Needs verification
- **Action:** Check for tactical-specific strings

### 2.8 OfficialNoticeBoardPage.tsx
- **Status:** Needs verification
- **Action:** Check for notice board strings

---

## Phase 3: Shared Components

### 3.1 LanguageSwitcher.tsx
- **Status:** Should be complete (language names display)
- **Action:** Verify language names are translatable

### 3.2 Navbar.tsx
- **Status:** Needs verification
- **Action:** Check navigation labels

### 3.3 UserProfileDrawer.tsx
- **Status:** Needs verification
- **Action:** Check user profile strings

---

## Translation Priority Order

### Priority 1: High (User-facing alerts and confirmations)
1. RegattasPage.tsx - Delete/confirm dialogs
2. DashboardPage.tsx - Plugin status messages
3. BuoyMapManager.tsx - Form placeholders

### Priority 2: Medium (Form labels and options)
1. RegattasPage.tsx - Scoring class dropdowns
2. RegattasPage.tsx - Entry fee/max boats labels
3. BuoyMapManager.tsx - Mark type options

### Priority 3: Low (Static UI text)
1. Status badges ("Plugin Off")
2. Tooltip messages
3. Empty state messages

---

## Implementation Strategy

### Step-by-Step Approach:

1. **Create/Update English Base File** (`en.json`)
   - Establish base translations for all missing keys
   
2. **Map Italian Translations** (`it.json`)
   - Complete existing Italian translations
   
3. **Add German Translations** (`de.json`)
   - Translate from English base
   
4. **Add French Translations** (`fr.json`)
   - Translate from English base
   
5. **Add Spanish Translations** (`es.json`)
   - Translate from English base

6. **Update React Components**
   - Replace hardcoded strings with `t()` calls
   - Remove fallback parameters (use only key name)

7. **Verification Pass**
   - Check all pages for remaining hardcoded strings
   - Test language switching functionality

---

## Files to Modify

### Translation JSON Files:
- `frontend/src/i18n/locales/en.json`
- `frontend/src/i18n/locales/it.json`
- `frontend/src/i18n/locales/de.json`
- `frontend/src/i18n/locales/fr.json`
- `frontend/src/i18n/locales/es.json`

### React Component Files:
- `frontend/src/pages/DashboardPage.tsx`
- `frontend/src/pages/RegattasPage.tsx`
- `frontend/src/components/BuoyMapManager.tsx`
- `frontend/src/pages/*.tsx` (verify each)

---

## Estimated Work Breakdown

| Task | Estimated Complexity |
|------|---------------------|
| Create translation keys for all missing strings | Medium |
| Update RegattasPage.tsx (25+ strings) | High |
| Update DashboardPage.tsx (4 strings) | Low |
| Update BuoyMapManager.tsx (10+ strings) | Medium |
| Verify other pages | Medium |
| Add translations for all 5 languages | High |
| Testing and verification | Medium |

**Total:** Approximately 3-4 days of focused work