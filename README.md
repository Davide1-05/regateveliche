# ⛵ Sail Platform - Regatta & Race Course Management System

Piattaforma full-stack per la pianificazione cartografica, la gestione operativa, il monitoraggio telemetrico in tempo reale e il calcolo avanzato dei tempi compensati per regate veliche.

Il sistema rispetta le normative internazionali **World Sailing** e **FIV** (Federazione Italiana Vela), offrendo strumenti integrati per comitati di regata e giudici (tracciamento percorsi, albo comunicati, modulo proteste) e per armatori e tattici (telemetria live, simulatore polari VPP e calcolo compensati multi-modello).

---

## 🚀 Funzionalità Principali

### 1. Gestione Eventi, Circoli & Flotte
* **Anagrafica Circoli & Iscrizioni:** Gestione integrata di club nautici, gestione quote di iscrizione (*entry fee*) e flussi di pagamento.
* **Ruoli e Profili:** Accessi differenziati per armatori, comitato di regata, stazzatori e giuria protetti da autenticazione crittografica.
* **Albo Ufficiale dei Comunicati (Official Notice Board):** Pubblicazione di bandi, istruzioni di regata (IdR) e comunicati ufficiali con marcatura temporale e firma digitale certificata (*E-Signature Canvas*).
* **Modulo Udienze & Proteste:** Procedura guidata per il deposito e la discussione delle proteste con verbalizzazione dei verdetti della giuria (DSQ, DNE, RDG).

### 2. GIS & Course Builder (Mappa Interattiva Leaflet)
* **Pianificazione Geometrica del Campo di Regata:** Posizionamento interattivo drag-and-drop di boe con coordinate GPS WGS84 ad alta precisione.
* **Topologie di Percorso Regolamentari:** Percorsi a bastone (Windward/Leeward), triangoli olimpici, costiere e regate offshore.
* **Marcatori Specialistici:**
  * Boa al vento (Windward / Bolina) e boa di disimpegno (Offset).
  * Cancello di poppa (Gate Left / Gate Right).
  * Linee di partenza e arrivo orientate dinamicamente rispetto alla direzione media del vento (TWD).
* **Integrazione Boe Robotiche IoT:** Naming progressivo alfabetico automatico (A, B, C...) e supporto per boe a posizionamento dinamico motorizzato.

### 3. Engine di Scoring a Triplo Livello
* **ORC Single Number Standard:** Metodi tradizionali *Time-on-Time* (ToT) e *Time-on-Distance* (ToD) calcolati dai certificati di stazza ufficiali ORC XML / JSON (GPH).
* **WRS (Weather-adjusted Rating System):** Algoritmo dinamico proprietario basato sulle matrici polari VPP (*Velocity Prediction Program*). Calcola l'handicap effettivo confrontando il tempo teorico della barca su condizioni standard di riferimento (`Reference_PET`) con il tempo teorico calcolato sulle condizioni meteo e marine effettive della regata (`Individual_PET`).
* **ORC Percorso Costruito (Performance Curve Scoring - PCS):** Modulo avanzato per regate costiere e d'altura: consente di suddividere il percorso in singole tratte ($L_1, L_2, \dots$), associare i relativi dati anemometrici (TWS/TWA) e calcolare una curva di compenso personalizzata per ciascuna barca.

### 4. Telemetria Live & Dashboard Tattica 3D
* **Tracciamento Real-Time:** Riproduzione cartografica dei vettori delle barche e calcolo dei distacchi in tempo reale.
* **Dashboard Tattica 3D:** Vista tridimensionale interattiva sviluppata in Three.js per l'analisi di salti di vento, raffiche e layline.
* **Algoritmi di Regata:**
  * **OCS Detection:** Rilevamento automatico di partenze anticipate rispetto al segnale di via.
  * **StartSync & Tactical Timing:** Countdown di partenza a 5 minuti regolamentare con calcolo di tempo e distanza dalla linea (*Time-to-Burn*).

### 5. Internazionalizzazione & UX
* Supporto multilingua completo (**i18n**) per 5 lingue: Italiano, Inglese, Francese, Spagnolo e Tedesco.
* Interfaccia scura ad alto contrasto ottimizzata per schermi tattili e postazioni meteo da banchina.

---

## 🛠️ Stack Tecnologico

### Frontend
* **Core:** React 18, TypeScript, Vite
* **Routing:** React Router v6
* **GIS & Mappe:** Leaflet, React-Leaflet, CARTO Dark Matter Tiles
* **Grafica 3D:** Three.js, `@react-three/fiber`
* **Styling:** Tailwind CSS, Lucide React Icons
* **Internazionalizzazione:** i18next, react-i18next
* **Comunicazione API:** Axios (con interceptor per token JWT)

### Backend
* **Runtime & Framework:** Python 3.10+, FastAPI (Asincrono / ASGI)
* **Server ASGI:** Uvicorn
* **ORM & Database:** SQLAlchemy 2.x, Pydantic v2
* **Migrazioni Database:** Alembic
* **Autenticazione & Sicurezza:** OAuth2 con JWT (Jose), Hashing password (Passlib / Bcrypt)
* **Parser Certificati:** XML Parser per schemi certificati ORC

### Infrastruttura & DevOps
* **Database:** PostgreSQL 15+
* **Containerizzazione:** Docker & Docker Compose
* **Networking & Proxy:** Traefik / Nginx

---

## 📂 Struttura del Progetto

```text
regateveliche/
├── backend/                        # Server FastAPI & Logica applicativa
│   ├── alembic/                    # Versioni e script di migrazione database
│   │   └── versions/               # File di migrazione DDL
│   ├── algorithms/                 # Modelli matematici di regata
│   │   ├── ocs_detection.py        # Algoritmo identificazione partenze anticipate
│   │   ├── startsycn_algorithm.py  # Gestione sequenza di partenza e countdown
│   │   ├── tactical_timing.py      # Calcolo velocità target e layline
│   │   └── wrs_algorithm.py        # Motore Weather-adjusted Rating System (PET)
│   ├── api/                        # Router REST modulari
│   │   ├── dashboard_api.py        # Statistiche e aggregazioni per circoli
│   │   ├── notification_api.py     # Gestione comunicazioni e avvisi
│   │   ├── sail_inventory_api.py   # Registro vele e stazze
│   │   └── tactical_api.py         # Endpoint telemetria e posizioni boe
│   ├── repositories/               # Livello di accesso ai dati (es. matrici polari VPP)
│   ├── services/                   # Business logic (scoring, rating ORC, pagamenti)
│   ├── Certificati.xml             # Campionario certificati di stazza ORC per test
│   ├── config.py                   # Parametri di configurazione e variabili d'ambiente
│   ├── database.py                 # Connessione Engine e SessionMaker SQLAlchemy
│   ├── models.py                   # Entità DB (Regatte, Barche, Boe, Utenti, Giuria)
│   ├── requirements.txt            # Dipendenze Python
│   └── main.py                     # Entrypoint applicazione FastAPI
├── frontend/                       # Client Single Page Application (SPA)
│   ├── public/                     # Asset statici e bandiere SVG
│   ├── src/
│   │   ├── components/             # Componenti UI (BuoyMapManager, Navbar, Scene 3D)
│   │   ├── hooks/                  # Custom hooks React
│   │   ├── i18n/                   # File di traduzione (it, en, fr, es, de)
│   │   ├── pages/                  # Viste principali (Mappa, Classifiche, Proteste)
│   │   ├── types/                  # Definizioni TypeScript (Regatta, Telemetry, Boat)
│   │   ├── App.tsx                 # Router principale e layout
│   │   └── main.tsx                # Bootstrap dell'applicazione React
│   ├── package.json                # Dipendenze npm e script di build
│   ├── tailwind.config.js          # Configurazione utility CSS
│   └── vite.config.ts              # Configurazione bundler Vite
├── diagrams/                       # Schemi architetturali e grafici UML
├── docker-compose.yml              # Orchestrazione multi-container (DB, Backend, Frontend)
├── .gitignore                      # Regole di esclusione Git
└── README.md                       # Documentazione del progetto
👥 Autori & Riconoscimenti
Davide Petracca — Full-Stack Developer

Armando Pio La Rocca — Full-Stack Developer

Progetto accademico realizzato per la laurea in Informatica presso l'Università degli Studi di Salerno (UNISA), con la supervisione del Prof. Carmine Spagnuolo.
