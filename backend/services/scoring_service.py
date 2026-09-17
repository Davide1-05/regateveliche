import logging
import uuid
from typing import List, Dict, Optional
from datetime import datetime, timedelta
from sqlmodel import Session, select

from backend.models import Race, Regatta, Registration, RaceResult
from backend.algorithms.wrs_algorithm import WRSWeatherRoutingEngine, GRIBDataStore, RaceCourse
from backend.repositories.polar_repository import PolarRepository

logger = logging.getLogger(__name__)

class ScoringService:
    def __init__(self, db: Session):
        self.db = db
        self.grib_store = GRIBDataStore()
        self.wrs_engine = WRSWeatherRoutingEngine(self.grib_store)
        self.polar_repo = PolarRepository()

    async def calculate_race_results(
        self, 
        regatta_id: uuid.UUID,
        boat_times: Dict[str, float],
        custom_marks: Optional[List[tuple]] = None,
        start_time: Optional[datetime] = None
    ) -> List[dict]:
        # 1. Recupero Regata e Prova associata
        regatta = self.db.exec(select(Regatta).where(Regatta.id == regatta_id)).first()
        if not regatta:
            raise ValueError(f"Regatta {regatta_id} non trovata")

        race = self.db.exec(select(Race).where(Race.regatta_id == regatta_id)).first()
        if not race:
            race = Race(
                regatta_id=regatta.id,
                race_number=1,
                scheduled_start=start_time or datetime.utcnow(),
                course_type="WRS Course",
                status="completed"
            )
            self.db.add(race)
            self.db.commit()
            self.db.refresh(race)

        # 2. Percorso di regata
        start_lat = regatta.latitude if regatta.latitude is not None else 41.1350
        start_lon = regatta.longitude if regatta.longitude is not None else 9.5680
        start_pos = (start_lat, start_lon)

        marks = custom_marks or [(start_lat + 0.01, start_lon, "windward"), (start_lat, start_lon + 0.01, "run")]

        course = RaceCourse(
            id=1,
            name=regatta.name,
            start_position=start_pos,
            marks=marks,
            finish_position=start_pos
        )

        race_start = start_time or race.actual_start or race.scheduled_start or datetime.utcnow()
        registrations = self.db.exec(select(Registration).where(Registration.regatta_id == regatta_id)).all()
        reg_by_sail = {r.sail_number: r for r in registrations}

        # 3. Calcolo del Reference_PET comune per tutta la flotta (barca di riferimento/scratch)
        reference_polar = self.polar_repo.get_default_polar("SCRATCH-REF")
        reference_pet, _ = self.wrs_engine.calculate_pet(
            boat_polar=reference_polar,
            course=course,
            start_time=race_start
        )

        results = []

        # 4. Calcolo WRS per ciascuna barca usando il Reference_PET comune
        for sail_number, elapsed_seconds in boat_times.items():
            polar = self.polar_repo.get_polar(sail_number)
            reg = reg_by_sail.get(sail_number)

            eval_result = self.wrs_engine.evaluate_race_result(
                sail_number=sail_number,
                boat_polar=polar,
                course=course,
                start_time=race_start,
                elapsed_time_seconds=elapsed_seconds,
                reference_pet_seconds=reference_pet
            )

            if reg:
                existing_res = self.db.exec(
                    select(RaceResult).where(
                        RaceResult.race_id == race.id,
                        RaceResult.registration_id == reg.id
                    )
                ).first()

                res_record = existing_res or RaceResult(race_id=race.id, registration_id=reg.id)
                res_record.finish_time = race_start + timedelta(seconds=elapsed_seconds)
                res_record.net_time = timedelta(seconds=elapsed_seconds)
                res_record.scoring_code = "WRS"
                res_record.corrected_time = timedelta(seconds=eval_result["corrected_time_seconds"])
                self.db.add(res_record)

            results.append({
                "sailNumber": sail_number,
                "elapsedSeconds": elapsed_seconds,
                "wrsFactor": eval_result["weather_factor"],
                "correctedSeconds": eval_result["corrected_time_seconds"],
                "registration": reg
            })

        self.db.commit()

        # 5. Ordinamento e posizioni
        results.sort(key=lambda x: x["correctedSeconds"])
        winner_time = results[0]["correctedSeconds"] if results else 0

        leaderboard = []
        for idx, item in enumerate(results):
            reg = item["registration"]
            leaderboard.append({
                "boatId": str(reg.id) if reg else item["sailNumber"],
                "boatName": reg.hull_number if (reg and reg.hull_number) else f"Barca {item['sailNumber']}",
                "sailNumber": item["sailNumber"],
                "skipperName": reg.skipper_name if reg else "Skipper",
                "clubName": reg.boat_class if reg else "IRC",
                "elapsedSeconds": item["elapsedSeconds"],
                "wrsFactor": round(item["wrsFactor"], 4),
                "correctedSeconds": round(item["correctedSeconds"], 1),
                "rank": idx + 1,
                "deltaSeconds": round(item["correctedSeconds"] - winner_time, 1)
            })

        return leaderboard