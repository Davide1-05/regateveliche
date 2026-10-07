import xml.etree.ElementTree as ET
import json
import os
from pathlib import Path
// questa libreria viene utilizzata per gestire i percorsi dei file e delle directory in modo indipendente dal sistema operativo, semplificando la lettura e la scrittura di file come XML e JSON.
BASE_DIR = Path(__file__).resolve().parent
XML_INPUT = BASE_DIR / "Certificati.xml"
DATA_DIR = BASE_DIR / "data"
JSON_OUTPUT = DATA_DIR / "orc_certificates.json"

DATA_DIR.mkdir(parents=True, exist_ok=True)

if not XML_INPUT.exists():
    print(f"File non trovato: {XML_INPUT}")
    exit(1)

tree = ET.parse(XML_INPUT)
root = tree.getroot()

certificates = {}

for row in root.findall(".//ROW"):
    sail_el = row.find("SailNo")
    if sail_el is None or not sail_el.text:
        continue

    raw_sail = sail_el.text.strip().replace(" ", "-")
    if not raw_sail.startswith("ITA-") and raw_sail.isdigit():
        raw_sail = f"ITA-{raw_sail}"

    yacht_name = (row.findtext("YachtName") or "N/D").strip()
    boat_class = (row.findtext("Class") or "Libera").strip()
    
    try:
        aphd = float(row.findtext("APHD") or "600.0")
    except ValueError:
        aphd = 600.0

    try:
        cdl = float(row.findtext("CDL") or "0.0")
    except ValueError:
        cdl = 0.0

    # Formula ORC Time-on-Time: ToT = 600 / APHD
    tot_factor = round(600.0 / aphd, 4) if aphd > 0 else 1.0000

    certificates[raw_sail] = {
        "boat_name": yacht_name,
        "boat_model": boat_class,
        "gph": aphd,
        "cdl": cdl,
        "tot_factor": tot_factor,
        "cert_name": (row.findtext("CertName") or "Standard").strip()
    }

# Barche demo di fallback da RegattaMapPage.tsx
demo_boats = {
    "ITA-12345": {"boat_name": "Siren", "boat_model": "Solaris 40", "gph": 610.0, "cdl": 10.50, "tot_factor": 0.9836},
    "ITA-67890": {"boat_name": "Aurora", "boat_model": "Italia 11.98", "gph": 625.0, "cdl": 9.80, "tot_factor": 0.9600},
    "ITA-11111": {"boat_name": "Tsunami", "boat_model": "Farr 40", "gph": 570.0, "cdl": 11.80, "tot_factor": 1.0526},
    "ITA-22222": {"boat_name": "Bora", "boat_model": "First 36.7", "gph": 660.0, "cdl": 8.90, "tot_factor": 0.9091},
    "ITA-33333": {"boat_name": "Maestrale", "boat_model": "X-35", "gph": 630.0, "cdl": 9.50, "tot_factor": 0.9524}
}

for sail, data in demo_boats.items():
    if sail not in certificates:
        certificates[sail] = data

with open(JSON_OUTPUT, "w", encoding="utf-8") as f:
    json.dump(certificates, f, indent=2, ensure_ascii=False)

print(f"Generato con successo {JSON_OUTPUT} con {len(certificates)} certificati ORC.")