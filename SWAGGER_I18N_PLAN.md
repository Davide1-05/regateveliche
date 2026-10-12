# Piano Aggiornamento Documentazione Swagger - Traduzione Italiana

## Panoramica del Progetto

### File API da Aggiornare

| File | Linee | Endpoint Stimati | Stato Attuale |
|------|-------|------------------|---------------|
| `backend/main.py` | 1433 | ~40 endpoint | Parzialmente tradotto |
| `backend/api/dashboard_api.py` | 91 | 1 endpoint | Non tradotto |
| `backend/api/tactical_api.py` | 393 | 3 endpoint | Non tradotto |
| `backend/api/notification_api.py` | 345 | 10 endpoint | Non traduto |
| `backend/api/sail_inventory_api.py` | 290 | 10 endpoint | Non tradotto |

**Totale**: ~64 endpoint da aggiornare

---

## Analisi dello Stato Attuale

### Endpoint Già Tradotti (main.py)
Gli seguenti endpoint hanno già `summary` e `description` in italiano:
- `/api/feature-flags` (GET, PUT)
- `/auth/register`, `/auth/login`, `/auth/refresh`
- `/auth/forgot-password`, `/auth/reset-password`
- `/users/me` (GET, PATCH, POST avatar)

### Endpoint Non Tradotti (main.py)
Gli seguenti endpoint mancano di documentazione o hanno testi in inglese:
- `/registrations/*` - 4 endpoint
- `/payments` - 1 endpoint
- `/regattas/*` - 7 endpoint (CRUD + protests)
- `/clubs/*` - 8 endpoint
- `/notices/*` - 3 endpoint
- `/notification-preferences/*` - 2 endpoint
- `/ratings/orc` - 1 endpoint
- `/tactical/*` - 2 endpoint
- `/scoring/*` - 2 endpoint
- `/standings/*` - 1 endpoint
- `/marks/*` - 3 endpoint

### API Secondarie Non Tradotte
Tutti gli endpoint nei file `backend/api/*.py` necessitano traduzione completa.

---

## Suddivisione in Subtask

Per non eccedere il contesto disponibile, divido il lavoro in **4 subtask**:

### Subtask 1: Autenticazione e Registrazioni (main.py)
**File**: `backend/main.py` (linee 569-780)
**Endpoint da aggiornare**:
- POST `/registrations` - Creazione iscrizione barca
- DELETE `/registrations/{registration_id}` - Eliminazione iscrizione
- GET `/registrations/regatta/{regatta_id}/entries` - Iscrizioni regata
- GET `/registrations/user/{user_id}` - Iscrizioni utente
- POST `/payments` - Elaborazione pagamento

**Stima**: ~5 endpoint, 30 minuti di lavoro

---

### Subtask 2: Regate e Club (main.py)
**File**: `backend/main.py` (linee 781-1162)
**Endpoint da aggiornare**:
- GET `/regattas` - Lista regate
- POST `/regattas` - Creazione regata
- GET `/regattas/{regatta_id}` - Dettaglio regata
- PUT `/regattas/{regatta_id}` - Aggiornamento regata
- DELETE `/regattas/{regatta_id}` - Eliminazione regata
- GET `/regattas/{regatta_id}/protests` - Proteste regata
- POST `/regattas/{regatta_id}/protests` - Creazione protesta
- PUT `/protests/{protest_id}` - Aggiornamento verdetto giuria
- GET/POST/PUT/DELETE `/clubs/*` - 8 endpoint club

**Stima**: ~16 endpoint, 45 minuti di lavoro

---

### Subtask 3: Avvisi, Tactical e Scoring (main.py + tactical_api.py)
**File**: `backend/main.py` (linee 1163-1420), `backend/api/tactical_api.py`
**Endpoint da aggiornare**:
- GET/POST `/notices/*` - Avvisi bacheca
- POST `/notices/{notice_id}/publish` - Pubblicazione avviso
- GET/PUT `/notification-preferences/*` - Preferenze notifiche
- GET `/ratings/orc` - Consultazione rating ORC
- GET `/regattas/{regatta_id}/races` - Gare regata
- GET `/tactical/time-to-burn` - Calcolo tempo residuo
- GET `/tactical/ocs-status` - Stato OCS
- POST `/scoring/calculate-results` - Calcolo risultati gara
- POST `/api/scoring/calculate-wrs` - Calcolo classifica WRS
- GET `/standings/{regatta_id}` - Classifica regata
- GET/POST/DELETE `/marks/*` - Gestione boe
- GET `/api/tactical/boats` - Lista barche disponibili
- POST `/api/tactical/simulate` - Simulazione tattica
- GET `/api/tactical/weather/preset` - Preset meteo

**Stima**: ~18 endpoint, 45 minuti di lavoro

---

### Subtask 4: Notifiche e Inventario Vele (notification_api.py + sail_inventory_api.py)
**File**: `backend/api/notification_api.py`, `backend/api/sail_inventory_api.py`
**Endpoint da aggiornare**:
- POST `/api/notifications/send` - Invio notifica
- POST `/api/notifications/send/bulk` - Invio massivo
- POST `/api/notifications/regatta-update` - Aggiornamento regata
- POST `/api/notifications/payment-confirmation` - Conferma pagamento
- POST `/api/notifications/ocs-alert` - Allerta OCS
- GET `/api/notifications/logs*` - Log notifiche (2 endpoint)
- GET/PUT `/api/notifications/preferences/*` - Preferenze utente
- POST `/api/notifications/quiet-hours/check` - Controllo quiet hours
- POST `/api/notifications/test/{channel}` - Notifica test
- GET/POST `/api/sail-inventory/inventory/*` - Inventario vele (6 endpoint)
- GET `/api/sail-inventory/inventory/{hull_id}/recommendations` - Raccomandazioni
- GET `/api/sail-inventory/inventory/{hull_id}/certificates` - Validazione certificati
- GET `/api/sail-inventory/inventory/{hull_id}/summary` - Riepilogo inventario
- POST `/api/sail-inventory/inventory/{hull_id}/sync` - Sincronizzazione ORC/IRC
- GET/POST `/api/sail-inventory/registration-history/*` - Storico iscrizioni

**Stima**: ~20 endpoint, 45 minuti di lavoro

---

## Formato Documentazione Richiesto

### Per Ogni Endpoint

```python
@app.get(
    "/endpoint/path",
    summary="Titolo Conciso in Italiano",
    description="""Descrizione dettagliata del funzionamento dell'endpoint.
    
    Include:
    - Scopo e funzionalità principale
    - Requisiti di autenticazione/autorizzazione
    - Casi d'uso tipici
    """,
    tags=["Categoria Italiana"]
)
def endpoint_function(
    param1: str = Query(..., description="Descrizione parametro in italiano"),
    param2: Optional[int] = Query(None, description="Descrizione opzionale"),
):
    """Docstring in italiano che descrive la funzione."""
    pass
```

### Per I Modelli Pydantic

```python
class ModelName(BaseModel):
    field1: str = Field(..., description="Descrizione campo in italiano")
    field2: Optional[int] = Field(None, description="Campo opzionale descritto")
```

---

## Categorie/Tags da Utilizzare

| Tag Attuale | Tag Italiano Proposto |
|-------------|----------------------|
| Authentication | Autenticazione |
| User Profile | Profilo Utente |
| Registrations | Iscrizioni |
| Payments | Pagamenti |
| Regattas | Regate |
| Clubs | Club Velici |
| Notices | Avvisi |
| Notifications | Notifiche |
| Tactical Dashboard | Pannello Tattico |
| Scoring | Classifiche |
| Feature Flags | Flag Funzionalità |
| Sail Inventory | Inventario Vele |
| Dashboard | Cruscotto |

---

## Diagramma di Flusso del Lavoro

```mermaid
graph TD
    A[Inizio] --> B[Subtask 1: Auth & Registrazioni]
    B --> C[Subtask 2: Regate & Club]
    C --> D[Subtask 3: Tactical & Scoring]
    D --> E[Subtask 4: Notifiche & Vele]
    E --> F[Rivedere Coerenza Terminologia]
    F --> G[Test Documentazione Swagger]
    G --> H[Completato]
```

---

## Note Importanti

1. **Coerenza Terminologica**: Mantenere coerenza nei termini tecnici velici (es: "skipper", "sail number" → "numero di vela")
2. **Parametri Query**: Documentare tutti i parametri con `Query(..., description="...")` in italiano
3. **Codici di Errore**: Includere nella descrizione i possibili codici HTTP restituiti
4. **Esempi Response**: Dove utile, aggiungere esempi di risposta nella docstring
5. **Tags Uniformi**: Standardizzare tutti i tags nelle categorie italiane proposte

---

## Stima Totale Lavoro

| Subtask | Endpoint | Tempo Stimato |
|---------|----------|---------------|
| 1 | 5 | 30 min |
| 2 | 16 | 45 min |
| 3 | 18 | 45 min |
| 4 | 20 | 45 min |
| **TOTALE** | **~60** | **~2 ore e 45 minuti** |

---

## Approvazione Richiesta

Prima di procedere con l'implementazione, confermare:
1. La suddivisione in subtask è accettabile?
2. Il formato di documentazione proposto è appropriato?
3. I tags italiani proposti sono corretti?
4. Vuoi che salvi il piano in un file markdown?