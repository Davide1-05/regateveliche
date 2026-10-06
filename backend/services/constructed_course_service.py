import math
import random
from typing import List, Dict, Any, Optional

# Matrice Polare VPP Ufficiale (Target Boat Speed in nodi: TWS x TWA)
POLAR_VPP_MATRICES: Dict[str, Dict[int, Dict[int, float]]] = {
    "LATINI 52": {
        8:  {40: 6.2, 52: 7.1, 60: 7.5, 90: 8.1, 110: 8.0, 135: 7.2, 150: 6.0},
        12: {40: 7.4, 52: 8.2, 60: 8.7, 90: 9.4, 110: 9.6, 135: 9.0, 150: 7.8},
        16: {40: 7.9, 52: 8.6, 60: 9.1, 90: 10.2, 110: 10.8, 135: 11.2, 150: 9.5},
        20: {40: 8.1, 52: 8.8, 60: 9.3, 90: 10.8, 110: 12.0, 135: 13.5, 150: 11.8},
    },
    "FAX 33": {
        8:  {40: 4.8, 52: 5.4, 60: 5.7, 90: 6.0, 110: 5.8, 135: 5.1, 150: 4.2},
        12: {40: 5.8, 52: 6.4, 60: 6.7, 90: 7.1, 110: 7.0, 135: 6.5, 150: 5.6},
        16: {40: 6.3, 52: 6.8, 60: 7.2, 90: 7.6, 110: 7.8, 135: 7.5, 150: 6.6},
        20: {40: 6.5, 52: 7.0, 60: 7.4, 90: 7.9, 110: 8.2, 135: 8.4, 150: 7.4},
    },
    "GRAND SOLEIL 39": {
        8:  {40: 5.4, 52: 6.1, 60: 6.5, 90: 7.0, 110: 6.8, 135: 6.0, 150: 5.1},
        12: {40: 6.6, 52: 7.3, 60: 7.7, 90: 8.2, 110: 8.3, 135: 7.8, 150: 6.8},
        16: {40: 7.1, 52: 7.7, 60: 8.1, 90: 8.9, 110: 9.2, 135: 9.3, 150: 8.0},
        20: {40: 7.3, 52: 7.9, 60: 8.3, 90: 9.4, 110: 10.1, 135: 10.8, 150: 9.6},
    },
    "ELAN 40": {
        8:  {40: 5.5, 52: 6.2, 60: 6.6, 90: 7.1, 110: 6.9, 135: 6.1, 150: 5.2},
        12: {40: 6.7, 52: 7.4, 60: 7.8, 90: 8.3, 110: 8.4, 135: 7.9, 150: 6.9},
        16: {40: 7.2, 52: 7.8, 60: 8.2, 90: 9.0, 110: 9.3, 135: 9.5, 150: 8.2},
        20: {40: 7.4, 52: 8.0, 60: 8.4, 90: 9.6, 110: 10.3, 135: 11.0, 150: 9.8},
    },
    "ITALIA 9.98": {
        8:  {40: 5.3, 52: 6.0, 60: 6.4, 90: 6.9, 110: 6.7, 135: 5.9, 150: 5.0},
        12: {40: 6.5, 52: 7.2, 60: 7.6, 90: 8.1, 110: 8.2, 135: 7.7, 150: 6.7},
        16: {40: 7.0, 52: 7.6, 60: 8.0, 90: 8.8, 110: 9.1, 135: 9.2, 150: 7.9},
        20: {40: 7.2, 52: 7.8, 60: 8.2, 90: 9.3, 110: 10.0, 135: 10.6, 150: 9.4},
    },
}

DEFAULT_POLAR = POLAR_VPP_MATRICES["GRAND SOLEIL 39"]


def calculate_haversine_distance_nm(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calcola la distanza geodesica in Miglia Nautiche (NM)."""
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lon2 - lon1)

    a = math.sin(delta_phi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(delta_lambda / 2.0) ** 2
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    distance_km = 6371.0 * c
    distance_nm = distance_km / 1.852
    return max(0.1, round(distance_nm, 2))


def calculate_bearing_deg(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calcola la rotta bussola iniziale (0-359 gradi)."""
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    delta_lambda = math.radians(lon2 - lon1)

    y = math.sin(delta_lambda) * math.cos(phi2)
    x = math.cos(phi1) * math.sin(phi2) - math.sin(phi1) * math.cos(phi2) * math.cos(delta_lambda)
    bearing = math.degrees(math.atan2(y, x))
    return round((bearing + 360.0) % 360.0, 1)


def interpolate_boat_speed(boat_model: str, tws: float, twa: float) -> float:
    """Esegue l'interpolazione per ottenere la velocità bersaglio VPP dello scafo."""
    matrix = POLAR_VPP_MATRICES.get(boat_model.strip().upper(), DEFAULT_POLAR)
    available_tws = sorted(matrix.keys())

    # Selezione o interpolazione TWS
    if tws <= available_tws[0]:
        tws_key = available_tws[0]
    elif tws >= available_tws[-1]:
        tws_key = available_tws[-1]
    else:
        # Trova il punto più vicino
        tws_key = min(available_tws, key=lambda x: abs(x - tws))

    twa_dict = matrix[tws_key]
    available_twa = sorted(twa_dict.keys())

    # Clamp TWA (0 - 180 gradi)
    eff_twa = max(0.0, min(180.0, float(twa)))
    if eff_twa < 32.0:
        return 0.5  # No-Go Zone

    if eff_twa <= available_twa[0]:
        return twa_dict[available_twa[0]]
    if eff_twa >= available_twa[-1]:
        return twa_dict[available_twa[-1]]

    # Interpolazione lineare tra angoli contigui
    for i in range(len(available_twa) - 1):
        low, high = available_twa[i], available_twa[i + 1]
        if low <= eff_twa <= high:
            ratio = (eff_twa - low) / (high - low)
            spd = twa_dict[low] + ratio * (twa_dict[high] - twa_dict[low])
            return round(spd, 2)

    return 6.0


def build_constructed_legs(marks: List[Dict[str, Any]], base_tws: float = 12.0, base_twd: float = 45.0) -> List[Dict[str, Any]]:
    """Costruisce le singole tratte tra le boe con meteo e geometria associati."""
    if len(marks) < 2:
        return []

    legs = []
    current_tws = base_tws
    current_twd = base_twd

    for i in range(len(marks) - 1):
        m1 = marks[i]
        m2 = marks[i + 1]

        dist_nm = calculate_haversine_distance_nm(m1["latitude"], m1["longitude"], m2["latitude"], m2["longitude"])
        bearing = calculate_bearing_deg(m1["latitude"], m1["longitude"], m2["latitude"], m2["longitude"])

        # Variazione meteo controllata per la tratta
        leg_tws = max(5.0, round(current_tws + math.sin(i * 1.5) * 2.2, 1))
        leg_twd = round((current_twd + math.cos(i * 1.8) * 12.0 + 360.0) % 360.0, 1)

        twa = abs(bearing - leg_twd) % 360.0
        if twa > 180.0:
            twa = 360.0 - twa
        twa = round(twa, 1)

        leg_type = "Bolina" if twa < 55.0 else "Poppa" if twa > 130.0 else "Traverso"

        legs.append({
            "leg_index": i + 1,
            "from_mark": m1.get("mark_letter", f"M{i+1}"),
            "to_mark": m2.get("mark_letter", f"M{i+2}"),
            "distance_nm": dist_nm,
            "bearing_deg": bearing,
            "tws_knots": leg_tws,
            "twd_deg": leg_twd,
            "twa_deg": twa,
            "leg_type": leg_type
        })

    return legs


def score_constructed_course(
    finished_boats: List[Dict[str, Any]],
    constructed_legs: List[Dict[str, Any]]
) -> List[Dict[str, Any]]:
    """
    Calcola la classifica PCS su Percorso Costruito.
    Per ogni barca:
      1. Calcola il target teorico sommando il tempo al miglio su ogni singola tratta.
      2. Pesa il tempo reale contro il target teorico della barca su quel preciso profilo.
    """
    if not constructed_legs:
        return []

    scored_entries = []

    for boat in finished_boats:
        sail_number = boat.get("sail_number", "UNKNOWN")
        boat_model = boat.get("boat_model", "GRAND SOLEIL 39")
        elapsed_sec = float(boat.get("elapsed_seconds", 0.0))

        total_target_seconds = 0.0
        leg_breakdowns = []

        for leg in constructed_legs:
            dist = leg["distance_nm"]
            tws = leg["tws_knots"]
            twa = leg["twa_deg"]

            target_speed = interpolate_boat_speed(boat_model, tws, twa)
            leg_sec = (dist / max(1.0, target_speed)) * 3600.0

            total_target_seconds += leg_sec
            leg_breakdowns.append({
                "leg_index": leg["leg_index"],
                "target_speed_knots": target_speed,
                "leg_target_seconds": round(leg_sec, 1)
            })

        # Indice di efficienza su percorso costruito (Rapporto tra prestazione reale e modello)
        # Se impiega meno del suo target, il fattore è premiante (< 1.0)
        perf_ratio = elapsed_sec / max(1.0, total_target_seconds)
        corrected_sec = round(total_target_seconds * perf_ratio, 1)

        scored_entries.append({
            "sail_number": sail_number,
            "boat_model": boat_model,
            "elapsed_seconds": elapsed_sec,
            "theoretical_target_seconds": round(total_target_seconds, 1),
            "performance_factor": round(perf_ratio, 4),
            "corrected_seconds": corrected_sec,
            "leg_details": leg_breakdowns
        })

    # Ordinamento classifica per tempo compensato
    scored_entries.sort(key=lambda x: x["corrected_seconds"])

    # Assegnazione posizioni e distacchi
    winner_time = scored_entries[0]["corrected_seconds"] if scored_entries else 0.0
    for idx, entry in enumerate(scored_entries):
        entry["position"] = idx + 1
        delta = round(entry["corrected_seconds"] - winner_time, 1)
        entry["delta_seconds"] = delta

    return scored_entries