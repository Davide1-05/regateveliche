import sys
from pathlib import Path

# Risolve il percorso radice (/app in Docker o root del progetto locale)
ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

# Aggiunge anche la cartella backend corrente per sicurezza
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import json
import uuid
import datetime
from sqlmodel import Session, select

from backend.database import engine
from backend.models import Regatta, Registration, Mark, Club, User

# Localizzazione del database JSON dei certificati ORC
JSON_PATH = BACKEND_DIR / "data" / "orc_certificates.json"
if not JSON_PATH.exists():
    JSON_PATH = Path("/app/backend/data/orc_certificates.json")
if not JSON_PATH.exists():
    JSON_PATH = Path("/app/data/orc_certificates.json")

if not JSON_PATH.exists():
    print(f"ERRORE: File {JSON_PATH} non trovato. Generalo prima eseguendo convert_orc.py.")
    sys.exit(1)

with open(JSON_PATH, "r", encoding="utf-8") as f:
    orc_catalog = json.load(f)

# 5 barche reali presenti nel catalogo ORC con rating differenziati
CHOSEN_SAILS = ["ITA-15705", "ITA-2093", "ITA-10457", "ITA-14381", "ITA-17899"]
SKIPPERS = [
    "Gianluigi Rossi",
    "Matteo Colombo",
    "Francesca Ricci",
    "Alessandro Conti",
    "Davide Marino"
]

with Session(engine) as session:
    # 1. Recupero o creazione del Club organizzatore
    club = session.exec(select(Club)).first()
    if not club:
        club = Club(
            name="Yacht Club Costa Smeralda",
            email="info@yccs.it",
            federation_code="FIV-001",
            certification_level="gold"
        )
        session.add(club)
        session.commit()
        session.refresh(club)

    # 2. Recupero o creazione di un utente per associare le iscrizioni
    user = session.exec(select(User)).first()
    if not user:
        user = User(
            email="regatta.admin@example.com",
            hashed_password="hashed_demo_pw",
            full_name="Ufficiale di Regata",
            role="admin",
            is_active=True
        )
        session.add(user)
        session.commit()
        session.refresh(user)

    user_id = user.id

    # 3. Creazione della nuova Regata ORC
    center_lat = 41.1350
    center_lon = 9.5680
    now = datetime.datetime.utcnow()

    new_regatta = Regatta(
        name="Trofeo Nazionale ORC 2026",
        code=f"ORC-{now.strftime('%m%d')}",
        organizer_id=club.id,
        start_date=now,
        end_date=now + datetime.timedelta(days=2),
        scoring_class="ORC",
        latitude=center_lat,
        longitude=center_lon,
        entry_fee=150.0,
        max_boats=20,
        status="active"
    )
    session.add(new_regatta)
    session.commit()
    session.refresh(new_regatta)

    print(f"\n[OK] Creata nuova regata: '{new_regatta.name}' (ID: {new_regatta.id})")

    # 4. Configurazione delle boe del percorso (Campo di regata)
    course_marks = [
        Mark(regatta_id=new_regatta.id, mark_letter="A", mark_type="windward", latitude=41.1440, longitude=9.5680, is_robotic=False),
        Mark(regatta_id=new_regatta.id, mark_letter="B", mark_type="leeward", latitude=41.1280, longitude=9.5680, is_robotic=False),
        Mark(regatta_id=new_regatta.id, mark_letter="FL1", mark_type="finish", latitude=41.1260, longitude=9.5640, is_robotic=False),
        Mark(regatta_id=new_regatta.id, mark_letter="FL2", mark_type="finish", latitude=41.1260, longitude=9.5720, is_robotic=False),
    ]
    for mark in course_marks:
        session.add(mark)

    # 5. Registrazione ufficiale delle barche verificate nel JSON
    for i, sail in enumerate(CHOSEN_SAILS):
        cert = orc_catalog.get(sail, {})
        boat_name = cert.get("boat_name") or f"Barca {sail}"
        boat_model = cert.get("boat_model") or "ORC Standard"

        registration = Registration(
            regatta_id=new_regatta.id,
            user_id=user_id,
            boat_class=boat_model,
            hull_number=boat_name,
            sail_number=sail,
            skipper_name=SKIPPERS[i],
            crew_names="Equipaggio Ufficiale",
            signature_hash=f"sig_{sail.lower().replace('-', '_')}",
            status="confirmed"
        )
        session.add(registration)

    session.commit()

    print(f"[OK] Iscritte {len(CHOSEN_SAILS)} imbarcazioni stazzate ORC:")
    for sail in CHOSEN_SAILS:
        info = orc_catalog.get(sail, {})
        print(f"  * {sail.ljust(10)} | Nome: {info.get('boat_name', 'N/D').ljust(15)} | Modello: {info.get('boat_model', 'N/D').ljust(18)} | ToT: {info.get('tot_factor')}")