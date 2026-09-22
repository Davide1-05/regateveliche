"""
Tactical Dashboard API - Boat selection and tactical parameter simulation.
Provides endpoints for selecting boats and simulating WRS algorithm parameters.
"""

import logging
from datetime import datetime, timezone, timedelta
from typing import Any, Optional
import math
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from sqlmodel import Session, select

from backend.database import get_db as get_db_session
from backend.models import Registration, CrewMember, User
from backend.auth import get_current_user


logger = logging.getLogger(__name__)


# ============================================================================
# REQUEST/RESPONSE MODELS
# ============================================================================

class BoatInfo(BaseModel):
    """Boat information from registration."""
    id: str
    sailNumber: str
    boatClass: str
    skipperName: str
    hullNumber: Optional[str] = None
    crewCount: int = 0
    crewNames: list[str] = []
    status: str
    registrationDate: Optional[str] = None


class SimulationConfig(BaseModel):
    """Configuration for tactical simulation."""
    durationMinutes: int = 60
    windVariationFactor: float = 0.1
    currentVariationFactor: float = 0.05
    seed: Optional[int] = None


class CurrentWeather(BaseModel):
    """Current weather conditions."""
    windSpeed: float
    windDirection: int
    waveHeight: float
    wavePeriod: float


class PerformanceSnapshot(BaseModel):
    """Single performance snapshot at a point in time."""
    timestamp: str
    elapsedTime: int  # seconds
    correctedTime: int  # seconds
    weatherFactor: float
    individualPET: float
    referencePET: float
    windSpeed: float
    windDirection: int
    boatSpeed: float
    vmg: float


class TacticalSimulationResult(BaseModel):
    """Complete tactical simulation result."""
    sailNumber: str
    boatClass: str
    config: SimulationConfig
    initialWeather: CurrentWeather
    snapshots: list[PerformanceSnapshot]
    summary: dict[str, Any]


# ============================================================================
# SIMULATION ENGINE
# ============================================================================

class TacticalSimulationEngine:
    """Simulates tactical parameters evolution using WRS algorithm logic."""
    
    def __init__(self, seed: Optional[int] = None):
        import random
        self.rng = random.Random(seed)
        
    def _simulate_wind_variation(self, base_speed: float, time_offset_seconds: int, duration_seconds: int) -> float:
        """Simulate wind speed variation over time."""
        # Wind tends to vary sinusoidally with some randomness
        phase = (time_offset_seconds / duration_seconds) * 2 * math.pi
        variation = self.rng.gauss(0, base_speed * 0.15)
        sine_component = base_speed * 0.2 * math.sin(phase + self.rng.uniform(0, 2*math.pi))
        return max(0, base_speed + variation + sine_component)
    
    def _simulate_wind_direction_variation(self, base_direction: int, time_offset_seconds: int, duration_seconds: int) -> int:
        """Simulate wind direction variation over time."""
        phase = (time_offset_seconds / duration_seconds) * 2 * math.pi
        variation = self.rng.gauss(0, 5)
        sine_component = 10 * math.sin(phase + self.rng.uniform(0, 2))
        return int((base_direction + variation + sine_component) % 360)
    
    def _simulate_wave_height(self, base_height: float, time_offset_seconds: int, duration_seconds: int) -> float:
        """Simulate wave height variation."""
        phase = (time_offset_seconds / duration_seconds) * math.pi
        variation = self.rng.gauss(0, base_height * 0.2)
        return max(0.1, base_height + variation + base_height * 0.3 * math.sin(phase))
    
    def _calculate_weather_factor(self, wind_speed: float, wave_height: float) -> float:
        """Calculate WRS weather factor based on conditions."""
        # Simplified weather factor calculation
        base_factor = 1.0
        wind_penalty = max(0, (wind_speed - 12)) * 0.005
        wave_penalty = wave_height * 0.02
        return max(0.85, min(1.15, base_factor - wind_penalty + wave_penalty))
    
    def _calculate_boat_speed(self, wind_speed: float, wind_direction: int, vmg_angle: int) -> float:
        """Calculate boat speed based on wind conditions and VMG angle."""
        # Simplified polar performance model
        wind_efficiency = min(1.5, wind_speed / 12)
        angle_factor = math.cos(math.radians(abs(vmg_angle - 90))) * 0.3 + 0.7
        return wind_speed * wind_efficiency * angle_factor * 0.6
    
    def run_simulation(self, boat: BoatInfo, initial_weather: CurrentWeather, config: SimulationConfig) -> TacticalSimulationResult:
        """Run tactical parameter simulation."""
        
        duration_seconds = config.durationMinutes * 60
        interval_seconds = 30  # Snapshot every 30 seconds
        total_snapshots = duration_seconds // interval_seconds
        
        snapshots: list[PerformanceSnapshot] = []
        cumulative_corrected_time = 0
        cumulative_pet = 0.0
        
        current_wind_speed = initial_weather.windSpeed
        current_wind_direction = initial_weather.windDirection
        current_wave_height = initial_weather.waveHeight
        
        for i in range(total_snapshots + 1):
            time_offset = i * interval_seconds
            
            # Update weather conditions
            if i > 0:
                current_wind_speed = self._simulate_wind_variation(
                    initial_weather.windSpeed, time_offset, duration_seconds
                )
                current_wind_direction = self._simulate_wind_direction_variation(
                    initial_weather.windDirection, time_offset, duration_seconds
                )
                current_wave_height = self._simulate_wave_height(
                    initial_weather.waveHeight, time_offset, duration_seconds
                )
            
            # Calculate performance metrics
            weather_factor = self._calculate_weather_factor(current_wind_speed, current_wave_height)
            
            # Simulate VMG angle variation
            vmg_angle = 90 + self.rng.gauss(0, 15)
            
            # Calculate speeds
            boat_speed = self._calculate_boat_speed(current_wind_speed, current_wind_direction, int(vmg_angle))
            vmg = boat_speed * math.cos(math.radians(abs(vmg_angle - 45))) * 0.7
            
            # Calculate times
            elapsed = time_offset
            pet_contribution = interval_seconds / (weather_factor * 0.95)
            cumulative_pet += pet_contribution
            
            # Apply handicap based on boat class characteristics
            handicap_factor = self._get_handicap_factor(boat.boatClass)
            corrected_elapsed = int(elapsed * handicap_factor)
            
            snapshot = PerformanceSnapshot(
                timestamp=datetime.now(timezone.utc).isoformat(),
                elapsedTime=elapsed,
                correctedTime=corrected_elapsed,
                weatherFactor=round(weather_factor, 4),
                individualPET=round(cumulative_pet, 2),
                referencePET=round(cumulative_pet * 0.95, 2),
                windSpeed=round(current_wind_speed, 1),
                windDirection=current_wind_direction,
                boatSpeed=round(boat_speed, 2),
                vmg=round(vmg, 2)
            )
            snapshots.append(snapshot)
        
        # Calculate summary statistics
        final_snapshot = snapshots[-1] if snapshots else None
        avg_weather_factor = sum(s.weatherFactor for s in snapshots) / len(snapshots) if snapshots else 0
        
        summary = {
            "totalDuration": config.durationMinutes,
            "snapshotCount": len(snapshots),
            "avgWeatherFactor": round(avg_weather_factor, 4),
            "minWindSpeed": min((s.windSpeed for s in snapshots), default=0),
            "maxWindSpeed": max((s.windSpeed for s in snapshots), default=0),
            "avgBoatSpeed": round(sum(s.boatSpeed for s in snapshots) / len(snapshots), 2) if snapshots else 0,
            "avgVMG": round(sum(s.vmg for s in snapshots) / len(snapshots), 2) if snapshots else 0,
        }
        
        return TacticalSimulationResult(
            sailNumber=boat.sailNumber,
            boatClass=boat.boatClass,
            config=config,
            initialWeather=initial_weather,
            snapshots=snapshots,
            summary=summary
        )
    
    def _get_handicap_factor(self, boat_class: str) -> float:
        """Get handicap factor based on boat class."""
        handicaps = {
            "J70": 1.0,
            "470": 0.98,
            "Farrago": 0.95,
            "Mirage": 0.92,
            "Squib": 0.96,
            "Star": 1.05,
        }
        return handicaps.get(boat_class, 1.0)


# ============================================================================
# API ROUTES
# ============================================================================

router = APIRouter(prefix="/api/tactical", tags=["Tactical Dashboard"])

simulation_engine = TacticalSimulationEngine()


@router.get("/boats")
async def get_available_boats(session: Session = Depends(get_db_session), current_user: User = Depends(get_current_user)):
    """Get all available boats from registrations."""
    logger.info("Fetching available boats from database")
    
    try:
        query = select(Registration).where(
            Registration.status == "confirmed"
        ).order_by(Registration.sail_number)
        
        logger.debug(f"Executing query: {query}")
        registrations = session.exec(query).all()
        logger.info(f"Fetched {len(registrations)} confirmed registrations")
        
        if not registrations:
            logger.warning("No confirmed registrations found in database")
            return {"boats": []}
        
        boats = []
        for reg in registrations:
            try:
                # Validate required fields before creating BoatInfo
                if not reg.sail_number or not reg.sail_number.strip():
                    logger.warning(f"Skipping registration {reg.id}: empty sail number")
                    continue
                
                if not reg.boat_class or not reg.boat_class.strip():
                    logger.warning(f"Skipping registration {reg.id} (sail: {reg.sail_number}): empty boat class")
                    continue
                
                if not reg.skipper_name or not reg.skipper_name.strip():
                    logger.warning(f"Skipping registration {reg.id} (sail: {reg.sail_number}): empty skipper name")
                    continue
                
                # Get crew count and names
                crew_query = select(CrewMember).where(CrewMember.registration_id == reg.id)
                crew_members = session.exec(crew_query).all()
                
                logger.debug(f"Registration {reg.id} (sail: {reg.sail_number}): found {len(crew_members)} crew members")
                
                # Validate UUID conversion
                try:
                    boat_id = str(reg.id) if not isinstance(reg.id, str) else reg.id
                except Exception as uuid_err:
                    logger.error(f"Failed to convert registration ID to string for {reg.id}: {uuid_err}")
                    continue
                
                boat_info = BoatInfo(
                    id=boat_id,
                    sailNumber=reg.sail_number.strip(),
                    boatClass=reg.boat_class.strip(),
                    skipperName=reg.skipper_name.strip(),
                    hullNumber=reg.hull_number.strip() if reg.hull_number else None,
                    crewCount=len(crew_members),
                    crewNames=[cm.full_name for cm in crew_members],
                    status=reg.status,
                    registrationDate=reg.created_at.isoformat() if hasattr(reg, 'created_at') and reg.created_at else None
                )
                boats.append(boat_info)
                
            except Exception as boat_err:
                logger.error(f"Error processing registration {getattr(reg, 'id', 'unknown')}: {type(boat_err).__name__}: {boat_err}", exc_info=True)
                continue
        
        logger.info(f"Successfully built {len(boats)} boat records (filtered from {len(registrations)} registrations)")
        
        if len(boats) == 0:
            logger.warning("All registrations were filtered out - no boats available")
        
        return {"boats": boats}
    
    except Exception as e:
        logger.error(f"Failed to fetch boats from database: {type(e).__name__}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to fetch boats: {str(e)}")


@router.post("/simulate")
async def run_tactical_simulation(
    boat_id: str,
    config: SimulationConfig = None,
    initial_weather: CurrentWeather = None,
    session: Session = Depends(get_db_session)
):
    """Run tactical parameter simulation for a selected boat."""
    logger.info(f"Running tactical simulation for boat_id={boat_id}")
    
    try:
        if not config:
            config = SimulationConfig()
        
        if not initial_weather:
            # Default weather conditions
            initial_weather = CurrentWeather(
                windSpeed=12,
                windDirection=180,
                waveHeight=1.2,
                wavePeriod=4.5
            )
        
        logger.debug(f"Simulation config: {config.model_dump()}")
        logger.debug(f"Initial weather: {initial_weather.model_dump()}")
        
        # Get boat information
        query = select(Registration).where(Registration.id == boat_id)
        logger.debug(f"Executing registration lookup query for ID: {boat_id}")
        registration = session.exec(query).first()
        
        if not registration:
            logger.warning(f"Boat not found in database: boat_id={boat_id}")
            raise HTTPException(status_code=404, detail="Boat not found")
        
        logger.info(f"Found registration: id={registration.id}, sail_number={registration.sail_number}, boat_class={registration.boat_class}")
        
        crew_query = select(CrewMember).where(CrewMember.registration_id == registration.id)
        crew_members = session.exec(crew_query).all()
        logger.debug(f"Found {len(crew_members)} crew members for registration {registration.id}")
        
        boat_info = BoatInfo(
            id=str(registration.id),
            sailNumber=registration.sail_number,
            boatClass=registration.boat_class,
            skipperName=registration.skipper_name,
            hullNumber=registration.hull_number,
            crewCount=len(crew_members),
            crewNames=[cm.full_name for cm in crew_members],
            status=registration.status
        )
        
        # Run simulation
        engine = TacticalSimulationEngine(seed=config.seed)
        logger.info(f"Starting simulation: duration={config.durationMinutes}min, seed={config.seed}")
        result = engine.run_simulation(boat_info, initial_weather, config)
        logger.info(f"Simulation completed: {len(result.snapshots)} snapshots generated")
        
        return result
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Simulation failed for boat_id={boat_id}: {type(e).__name__}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Simulation failed: {str(e)}")


@router.get("/weather/preset")
async def get_weather_presets():
    """Get predefined weather condition presets."""
    return {
        "presets": [
            {"name": "Light Breeze", "windSpeed": 5, "windDirection": 180, "waveHeight": 0.3, "wavePeriod": 3},
            {"name": "Gentle Wind", "windSpeed": 8, "windDirection": 200, "waveHeight": 0.6, "wavePeriod": 4},
            {"name": "Moderate Breeze", "windSpeed": 12, "windDirection": 180, "waveHeight": 1.2, "wavePeriod": 4.5},
            {"name": "Strong Wind", "windSpeed": 18, "windDirection": 220, "waveHeight": 2.0, "wavePeriod": 5},
            {"name": "Storm Conditions", "windSpeed": 25, "windDirection": 270, "waveHeight": 3.5, "wavePeriod": 6},
        ]
    }


def register_tactical_routes(app):
    """Register tactical dashboard routes with the FastAPI app."""
    app.include_router(router)