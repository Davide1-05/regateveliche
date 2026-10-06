import json
from pathlib import Path
from typing import List, Dict, Any, Optional

# Risoluzione percorso file compatibile con ambiente host e container Docker (/app/backend o /app)
BASE_DIR = Path(__file__).resolve().parent.parent
DATA_PATH = BASE_DIR / "data" / "orc_certificates.json"

if not DATA_PATH.exists():
    DATA_PATH = Path("/app/backend/data/orc_certificates.json")
if not DATA_PATH.exists():
    DATA_PATH = Path("/app/data/orc_certificates.json")

def load_orc_database() -> Dict[str, Any]:
    if DATA_PATH.exists():
        with open(DATA_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    return {}

ORC_DATABASE = load_orc_database()

def calculate_official_leaderboard(finished_boats: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    global ORC_DATABASE
    if not ORC_DATABASE:
        ORC_DATABASE = load_orc_database()

    leaderboard = []

    for boat in finished_boats:
        raw_sail = str(boat.get("sail_number", "")).strip().replace(" ", "-")
        if not raw_sail.startswith("ITA-") and raw_sail.isdigit():
            raw_sail = f"ITA-{raw_sail}"

        elapsed = float(boat.get("elapsed_seconds", 0))
        boat_id = str(boat.get("boat_id", raw_sail))
        boat_name = boat.get("boat_name", "")
        skipper_name = boat.get("skipper_name", "Skipper")
        club_name = boat.get("club_name", "Circolo")

        # Lookup sul catalogo ufficiale ORC
        cert = ORC_DATABASE.get(raw_sail)
        if cert:
            tot_factor = float(cert.get("tot_factor", 1.0))
            display_name = cert.get("boat_name") or boat_name or f"Barca {raw_sail}"
            display_class = cert.get("boat_model") or club_name or "ORC"
        else:
            tot_factor = 1.0000
            display_name = boat_name or f"Barca {raw_sail}"
            display_class = club_name or "Libera"

        # Formula ORC Time-on-Time: T_corretto = T_reale * ToT
        corrected_seconds = round(elapsed * tot_factor, 1)

        leaderboard.append({
            "boatId": boat_id,
            "boatName": display_name,
            "sailNumber": raw_sail,
            "skipperName": skipper_name,
            "clubName": display_class,
            "elapsedSeconds": elapsed,
            "wrsFactor": tot_factor,
            "correctedSeconds": corrected_seconds,
            "rank": 0,
            "deltaSeconds": 0.0
        })

    # Ordina per tempo compensato crescente
    leaderboard.sort(key=lambda x: x["correctedSeconds"])

    # Calcolo distacchi dal 1°
    if leaderboard:
        winner_time = leaderboard[0]["correctedSeconds"]
        for idx, row in enumerate(leaderboard):
            row["rank"] = idx + 1
            row["deltaSeconds"] = round(row["correctedSeconds"] - winner_time, 1)

    return leaderboard


class ScoringService:
    """Classe di servizio richiesta dagli endpoint standard di main.py"""
    def __init__(self, db=None):
        self.db = db

    async def calculate_race_results(
        self,
        regatta_id: Any,
        boat_times: Dict[str, float],
        custom_marks: Optional[List[Any]] = None,
        start_time: Optional[Any] = None
    ) -> List[Dict[str, Any]]:
        finished_boats = [
            {
                "boat_id": str(sail),
                "sail_number": str(sail),
                "elapsed_seconds": float(elapsed),
            }
            for sail, elapsed in boat_times.items()
        ]
        return calculate_official_leaderboard(finished_boats)