import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import json
from sqlmodel import Session, select

from backend.database import engine
from backend.models import Regatta, Registration, CrewMember

# Caricamento catalogo ORC
JSON_PATH = BACKEND_DIR / "data" / "orc_certificates.json"
if not JSON_PATH.exists():
    JSON_PATH = Path("/app/backend/data/orc_certificates.json")
if not JSON_PATH.exists():
    JSON_PATH = Path("/app/data/orc_certificates.json")

with open(JSON_PATH, "r", encoding="utf-8") as f:
    orc_catalog = json.load(f)

# Le 5 barche stazzate ORC
TARGET_SAILS = ["ITA-15705", "ITA-2093", "ITA-10457", "ITA-14381", "ITA-17899"]
NEW_SKIPPERS = [
    "Gianluigi Rossi",
    "Matteo Colombo",
    "Francesca Ricci",
    "Alessandro Conti",
    "Davide Marino"
]

with Session(engine) as session:
    # 1. Recupero Dave Regatta
    regatta = session.exec(
        select(Regatta).where(Regatta.name.ilike("%Dave Regatta%"))
    ).first()

    if not regatta:
        print("ERRORE: 'Dave Regatta' non trovata nel database!")
        sys.exit(1)

    # 2. Imposta la classe su ORC (aggiorna il badge da IRC a ORC)
    regatta.scoring_class = "ORC"
    session.add(regatta)

    # 3. Recupera le 5 registrazioni esistenti
    registrations = session.exec(
        select(Registration).where(Registration.regatta_id == regatta.id)
    ).all()

    print(f"\nAggiornamento 'Dave Regatta' in corso...")
    print(f"Barche registrate trovate: {len(registrations)}\n")

    for idx, reg in enumerate(registrations):
        if idx >= len(TARGET_SAILS):
            break

        sail = TARGET_SAILS[idx]
        new_skipper = NEW_SKIPPERS[idx]
        cert = orc_catalog.get(sail, {})

        old_sail = reg.sail_number
        old_skipper = reg.skipper_name

        # Aggiornamento dati scafo e stazza ORC
        reg.sail_number = sail
        reg.hull_number = cert.get("boat_name") or f"Barca {sail}"
        reg.boat_class = cert.get("boat_model") or "ORC Standard"
        reg.skipper_name = new_skipper
        session.add(reg)

        # Gestione mirata dell'equipaggio nella tabella CrewMember
        crew_members = session.exec(
            select(CrewMember).where(CrewMember.registration_id == reg.id)
        ).all()

        kept_crew = []
        for member in crew_members:
            if member.role and member.role.upper() == "SKIPPER":
                # Lo skipper viene aggiornato con il nuovo nominativo
                member.full_name = new_skipper
                member.email = f"{new_skipper.lower().replace(' ', '.')}@gmail.com"
                session.add(member)
            else:
                # Tutti gli altri membri (HELM, TACTICIAN, ecc.) rimangono INALTERATI
                kept_crew.append(f"{member.full_name} ({member.role})")

        print(f"Barca #{idx + 1}: {old_sail} -> {sail} [{reg.boat_class}]")
        print(f"  * Skipper: '{old_skipper}' -> '{new_skipper}'")
        if kept_crew:
            print(f"  * Equipaggio salvaguardato: {', '.join(kept_crew)}")
        else:
            print(f"  * Nessun altro membro a bordo oltre allo skipper.")
        print("-" * 60)

    session.commit()
    print("\n[OK] 'Dave Regatta' sincronizzata con i certificati ORC e l'equipaggio salvato!")