"""
Weather Routing Scoring (WRS) Algorithm Module

Implements the weather-compensated scoring system to address unfair wind distribution
during races, as specified in PRD Section 3.2.

Formula from PRD Section 3.2:
    T_corrected = T_elapsed × (Reference_PET / Individual_PET)

Where:
    T_elapsed = Actual elapsed time for the boat
    Reference_PET = Predicted Elapsed Time for a reference boat in ideal conditions
    Individual_PET = Predicted Elapsed Time for this specific boat given actual weather
"""

import math
from dataclasses import dataclass, field
from typing import Optional, List, Tuple, Dict
from datetime import datetime, timedelta
import logging

logger = logging.getLogger(__name__)


@dataclass
class WindVector:
    """Wind vector at a specific point and time."""
    speed_knots: float      # Wind speed in knots
    direction_true: float   # Direction wind is FROM (0-360 degrees true)
    height_m: float = 10.0  # Height above water (standard is 10m)


@dataclass
class CurrentVector:
    """Ocean current vector."""
    speed_knots: float      # Current speed in knots
    direction_true: float   # Direction current is TO (0-360 degrees true)


@dataclass
class WeatherPoint:
    """Weather conditions at a specific location and time."""
    latitude: float
    longitude: float
    timestamp: datetime
    wind: WindVector
    current: Optional[CurrentVector] = None
    wave_height: float = 0.0  # Significant wave height in meters
    wave_period: float = 0.0  # Wave period in seconds


@dataclass
class PolarPoint:
    """Single point on a boat's polar diagram."""
    twa: float          # True Wind Angle (degrees, 0-180)
    vmg_upwind: float   # Velocity Made Good upwind (knots)
    vmg_downwind: float # Velocity Made Good downwind (knots)
    boat_speed: float   # Actual boat speed (knots)


@dataclass
class BoatPolarCurve:
    """
    Velocity Prediction Program (VPP) polar curve for a specific boat.
    Defines theoretical maximum performance at various wind angles and speeds.
    """
    sail_number: str
    boat_type: str
    length_lwl: float
    polars_by_wind_speed: Dict[float, List[PolarPoint]] = field(default_factory=dict)
    
    def get_polar_for_wind_speed(self, wind_speed: float) -> Optional[List[PolarPoint]]:
        """Get polar curve interpolated for given wind speed."""
        available_ws = sorted(self.polars_by_wind_speed.keys())
        
        if not available_ws:
            return None
            
        if wind_speed in self.polars_by_wind_speed:
            return self.polars_by_wind_speed[wind_speed]
            
        if wind_speed < available_ws[0]:
            return self.polars_by_wind_speed[available_ws[0]]
        if wind_speed > available_ws[-1]:
            return self.polars_by_wind_speed[available_ws[-1]]
            
        for i in range(len(available_ws) - 1):
            if available_ws[i] <= wind_speed <= available_ws[i + 1]:
                ws_low = available_ws[i]
                ws_high = available_ws[i + 1]
                fraction = (wind_speed - ws_low) / (ws_high - ws_low)
                
                polars_low = self.polars_by_wind_speed[ws_low]
                polars_high = self.polars_by_wind_speed[ws_high]
                
                interpolated = []
                for p_low, p_high in zip(polars_low, polars_high):
                    interpolated.append(PolarPoint(
                        twa=p_low.twa,
                        vmg_upwind=p_low.vmg_upwind + fraction * (p_high.vmg_upwind - p_low.vmg_upwind),
                        vmg_downwind=p_low.vmg_downwind + fraction * (p_high.vmg_downwind - p_low.vmg_downwind),
                        boat_speed=p_low.boat_speed + fraction * (p_high.boat_speed - p_low.boat_speed)
                    ))
                return interpolated
                
        return None
    
    def get_speed_for_twa(self, twa: float, wind_speed: float) -> float:
        """Get predicted boat speed for a given TWA and wind speed."""
        polars = self.get_polar_for_wind_speed(wind_speed)
        if not polars:
            return 0.0
            
        twa = abs(twa % 360)
        if twa > 180:
            twa = 360 - twa
            
        sorted_polars = sorted(polars, key=lambda p: p.twa)
        for i in range(len(sorted_polars) - 1):
            if sorted_polars[i].twa <= twa <= sorted_polars[i + 1].twa:
                fraction = (twa - sorted_polars[i].twa) / (sorted_polars[i + 1].twa - sorted_polars[i].twa)
                return sorted_polars[i].boat_speed + fraction * (sorted_polars[i + 1].boat_speed - sorted_polars[i].boat_speed)
                
        closest = min(polars, key=lambda p: abs(p.twa - twa))
        return closest.boat_speed


@dataclass
class RaceCourse:
    """Defines a race course with multiple legs."""
    id: int
    name: str
    start_position: Tuple[float, float]
    marks: List[Tuple[float, float, str]]
    finish_position: Tuple[float, float]


class GRIBDataStore:
    """Mock GRIB data store for weather routing and spatial/temporal interpolation."""
    
    def __init__(self):
        self._weather_cache: Dict[Tuple[float, float, int], WeatherPoint] = {}
        
    def get_weather_at(self, lat: float, lon: float, timestamp: datetime) -> WeatherPoint:
        time_key = int(timestamp.timestamp() // 3600)
        cache_key = (round(lat, 2), round(lon, 2), time_key)
        
        if cache_key not in self._weather_cache:
            import hashlib
            hash_input = f"{cache_key}{timestamp}"
            hash_val = int(hashlib.md5(hash_input.encode()).hexdigest(), 16)
            
            wind_speed = 8 + (hash_val % 12)
            wind_dir = (hash_val // 12) % 360
            
            self._weather_cache[cache_key] = WeatherPoint(
                latitude=lat,
                longitude=lon,
                timestamp=timestamp,
                wind=WindVector(speed_knots=wind_speed, direction_true=wind_dir),
                wave_height=1.0 + (hash_val % 5) / 10
            )
            
        return self._weather_cache[cache_key]


class WRSWeatherRoutingEngine:
    """
    Weather Routing Scoring Engine implementing PRD Section 3.2 algorithm.
    """
    
    def __init__(self, grib_store: GRIBDataStore):
        self.grib_store = grib_store

    def _optimize_leg_heading(
        self,
        target_bearing: float,
        wind_direction_from: float,
        wind_speed: float,
        boat_polar: BoatPolarCurve
    ) -> Tuple[float, float, float]:
        best_heading = target_bearing
        best_vmg = 0.5
        best_twa = 90.0

        direct_twa = abs(((wind_direction_from - target_bearing + 180) % 360) - 180)
        direct_speed = boat_polar.get_speed_for_twa(direct_twa, wind_speed)

        if direct_twa >= 32.0 and direct_speed > 0:
            best_heading = target_bearing
            best_vmg = direct_speed
            best_twa = direct_twa

        for heading in range(0, 360, 2):
            twa = abs(((wind_direction_from - heading + 180) % 360) - 180)
            if twa < 30.0:
                continue

            speed = boat_polar.get_speed_for_twa(twa, wind_speed)
            if speed <= 0:
                continue

            angle_to_mark = abs(((heading - target_bearing + 180) % 360) - 180)
            if angle_to_mark >= 88.0:
                continue

            vmg = speed * math.cos(math.radians(angle_to_mark))
            if vmg > best_vmg:
                best_vmg = vmg
                best_heading = float(heading)
                best_twa = twa

        return (best_heading, max(best_vmg, 0.5), best_twa)

    def calculate_pet(
        self,
        boat_polar: BoatPolarCurve,
        course: RaceCourse,
        start_time: datetime
    ) -> Tuple[float, List[Dict]]:
        waypoints = [course.start_position] + [m[:2] for m in course.marks] + [course.finish_position]
        
        total_pet_seconds = 0.0
        route_segments = []
        current_time = start_time
        
        for i in range(len(waypoints) - 1):
            from_pos = waypoints[i]
            to_pos = waypoints[i + 1]
            
            dist_nm, target_bearing = self._haversine_distance_bearing(from_pos, to_pos)
            
            mid_lat = (from_pos[0] + to_pos[0]) / 2
            mid_lon = (from_pos[1] + to_pos[1]) / 2
            weather = self.grib_store.get_weather_at(mid_lat, mid_lon, current_time)
            
            best_heading, best_vmg, best_twa = self._optimize_leg_heading(
                target_bearing,
                weather.wind.direction_true,
                weather.wind.speed_knots,
                boat_polar
            )
            
            leg_time_seconds = (dist_nm / best_vmg) * 3600 if best_vmg > 0 else float('inf')
            
            total_pet_seconds += leg_time_seconds
            current_time += timedelta(seconds=leg_time_seconds)
            
            route_segments.append({
                'from': from_pos,
                'to': to_pos,
                'distance_nm': round(dist_nm, 3),
                'bearing_true': round(target_bearing, 1),
                'wind_speed_knots': weather.wind.speed_knots,
                'wind_direction_true': weather.wind.direction_true,
                'twa': round(best_twa, 1),
                'predicted_vmg_knots': round(best_vmg, 2),
                'heading': round(best_heading, 1),
                'leg_time_seconds': round(leg_time_seconds, 1)
            })
            
        return (total_pet_seconds, route_segments)

    def calculate_corrected_time(
        self,
        elapsed_time_seconds: float,
        reference_pet_seconds: float,
        individual_pet_seconds: float
    ) -> float:
        """Apply WRS formula: T_corrected = T_elapsed × (Reference_PET / Individual_PET)."""
        if individual_pet_seconds <= 0:
            return elapsed_time_seconds
            
        return elapsed_time_seconds * (reference_pet_seconds / individual_pet_seconds)

    def evaluate_race_result(
        self,
        sail_number: str,
        boat_polar: BoatPolarCurve,
        course: RaceCourse,
        start_time: datetime,
        elapsed_time_seconds: float,
        reference_pet_seconds: float = None
    ) -> Dict:
        individual_pet_seconds, route_segments = self.calculate_pet(
            boat_polar, course, start_time
        )
        
        if reference_pet_seconds is None:
            reference_pet_seconds = individual_pet_seconds * 0.6
            
        corrected_time = self.calculate_corrected_time(
            elapsed_time_seconds,
            reference_pet_seconds,
            individual_pet_seconds
        )
        
        # Fattore meteo WRS pulito e proporzionale
        weather_factor = reference_pet_seconds / individual_pet_seconds
        time_adjustment = elapsed_time_seconds - corrected_time
        
        return {
            'sail_number': sail_number,
            'elapsed_time_seconds': round(elapsed_time_seconds, 1),
            'elapsed_time_formatted': self._format_time(elapsed_time_seconds),
            'individual_pet_seconds': round(individual_pet_seconds, 1),
            'reference_pet_seconds': round(reference_pet_seconds, 1),
            'corrected_time_seconds': round(corrected_time, 1),
            'corrected_time_formatted': self._format_time(corrected_time),
            'weather_factor': round(weather_factor, 4),
            'time_adjustment_seconds': round(time_adjustment, 1),
            'route_segments': route_segments,
            'optimized_headings': [r.get('heading', None) for r in route_segments]
        }

    def _haversine_distance_bearing(
        self, 
        pos1: Tuple[float, float], 
        pos2: Tuple[float, float]
    ) -> Tuple[float, float]:
        lat1, lon1 = math.radians(pos1[0]), math.radians(pos1[1])
        lat2, lon2 = math.radians(pos2[0]), math.radians(pos2[1])
        
        dlat = lat2 - lat1
        dlon = lon2 - lon1
        
        a = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
        c = 2 * math.asin(math.sqrt(a))
        earth_radius_nm = 3440.065
        distance_nm = earth_radius_nm * c
        
        y = math.sin(dlon) * math.cos(lat2)
        x = math.cos(lat1) * math.sin(lat2) - math.sin(lat1) * math.cos(lat2) * math.cos(dlon)
        bearing = math.degrees(math.atan2(y, x))
        bearing = (bearing + 360) % 360
        
        return (distance_nm, bearing)

    def _format_time(self, seconds: float) -> str:
        hours = int(seconds // 3600)
        minutes = int((seconds % 3600) // 60)
        secs = seconds % 60
        return f"{hours:02d}:{minutes:02d}:{secs:06.3f}"