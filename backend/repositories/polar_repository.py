import json
import os
import hashlib
from typing import Optional, List, Dict
from dataclasses import dataclass
from backend.algorithms.wrs_algorithm import BoatPolarCurve, PolarPoint

@dataclass
class PolarData:
    sail_number: str
    boat_type: str
    length_lwl: float
    polars_by_wind_speed: Dict[float, List[PolarPoint]]

class PolarRepository:
    def __init__(self):
        self.data_dir = os.getenv("POLAR_DATA_DIR", "data/polars")

    def get_default_polar(self, sail_number: str = "DEFAULT") -> BoatPolarCurve:
        """
        Genera una polare realistica ma differenziata in modo deterministico
        in base al numero velico della barca.
        """
        # Calcolo seed numerico deterministico dal sail_number
        seed = sum(ord(c) for c in sail_number)
        
        # Variazione prestazioni: tra 0.88 (-12%) e 1.12 (+12%)
        perf_factor = 0.88 + ((seed % 25) / 100.0)
        lwl = round(8.5 + (seed % 35) / 10.0, 2)  # Lunghezza linea di galleggiamento tra 8.5m e 12.0m

        def scale_pt(twa: float, up: float, down: float, spd: float) -> PolarPoint:
            return PolarPoint(
                twa=twa,
                vmg_upwind=round(up * perf_factor, 2),
                vmg_downwind=round(down * perf_factor, 2),
                boat_speed=round(spd * perf_factor, 2)
            )

        return BoatPolarCurve(
            sail_number=sail_number,
            boat_type=f"Custom VPP ({lwl}m)",
            length_lwl=lwl,
            polars_by_wind_speed={
                8.0: [
                    scale_pt(45, 4.1, 0.0, 5.1),
                    scale_pt(60, 4.6, 0.0, 5.8),
                    scale_pt(90, 0.0, 6.5, 6.5),
                    scale_pt(135, 0.0, 5.9, 6.2),
                    scale_pt(160, 0.0, 4.8, 5.2),
                ],
                12.0: [
                    scale_pt(45, 4.9, 0.0, 6.3),
                    scale_pt(60, 5.5, 0.0, 7.1),
                    scale_pt(90, 0.0, 7.8, 7.8),
                    scale_pt(135, 0.0, 7.2, 7.6),
                    scale_pt(160, 0.0, 6.0, 6.5),
                ],
                16.0: [
                    scale_pt(45, 5.4, 0.0, 7.0),
                    scale_pt(60, 6.1, 0.0, 7.8),
                    scale_pt(90, 0.0, 8.6, 8.6),
                    scale_pt(135, 0.0, 8.1, 8.5),
                    scale_pt(160, 0.0, 7.0, 7.5),
                ]
            }
        )

    def get_polar(self, sail_number: str) -> Optional[BoatPolarCurve]:
        file_path = os.path.join(self.data_dir, f"{sail_number}.json")
        if not os.path.exists(file_path):
            return self.get_default_polar(sail_number)

        try:
            with open(file_path, 'r') as f:
                data = json.load(f)

            polars_by_ws = {}
            for ws, points in data.get("polars_by_wind_speed", {}).items():
                polars_by_ws[float(ws)] = [
                    PolarPoint(
                        twa=p["twa"],
                        vmg_upwind=p["vmg_upwind"],
                        vmg_downwind=p["vmg_downwind"],
                        boat_speed=p["boat_speed"]
                    ) for p in points
                ]

            return BoatPolarCurve(
                sail_number=data["sail_number"],
                boat_type=data["boat_type"],
                length_lwl=data["length_lwl"],
                polars_by_wind_speed=polars_by_ws
            )
        except Exception:
            return self.get_default_polar(sail_number)

    def add_polar(self, sail_number: str, data: dict):
        file_path = os.path.join(self.data_dir, f"{sail_number}.json")
        os.makedirs(self.data_dir, exist_ok=True)
        with open(file_path, 'w') as f:
            json.dump(data, f, indent=2)