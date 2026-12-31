"""External API provider protocols and concrete HTTP implementations (Dependency Inversion).

Optimized with:
- Shared httpx.Client connection pooling & transient retry/backoff
- Spatial deduplication (~0.05 deg / ~3 mi grid) before weather batch requests
- Parallel chunk fetching & detour routing via ThreadPoolExecutor
- Fast Open-Meteo geocoding primary with Nominatim fallback for street addresses
"""

from __future__ import annotations

import hashlib
import logging
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Protocol

import httpx
from django.conf import settings
from django.core.cache import cache

from api.exceptions import ExternalServiceError, GeocodingError, RoutingError
from api.geometry import Coordinate, generate_detour_waypoints, haversine_miles
from api.risk_engine import WeatherReading

logger = logging.getLogger(__name__)

METERS_PER_MILE = 1609.344
CM_PER_INCH = 2.54
SPATIAL_DEDUP_STEP_DEG = 0.05  # ~3 miles, matching Open-Meteo forecast grid resolution
RETRYABLE_STATUS_CODES = {429, 500, 502, 503, 504}


def _get_with_retry(
    client: httpx.Client,
    url: str,
    *,
    params: dict[str, Any],
    max_retries: int = 2,
) -> httpx.Response:
    """Execute an HTTP GET with short exponential backoff on transient failures."""
    last_exc: Exception | None = None
    for attempt in range(max_retries + 1):
        try:
            resp = client.get(url, params=params)
            if resp.status_code in RETRYABLE_STATUS_CODES and attempt < max_retries:
                time.sleep(0.35 * (2**attempt))
                continue
            resp.raise_for_status()
            return resp
        except httpx.HTTPError as exc:
            last_exc = exc
            if attempt < max_retries:
                time.sleep(0.35 * (2**attempt))
                continue
            raise
    if last_exc is not None:
        raise last_exc
    raise httpx.HTTPError(f"HTTP GET failed for {url}")


@dataclass(frozen=True)
class GeocodedPlace:
    """Resolved geographic place."""

    label: str
    lat: float
    lon: float


@dataclass(frozen=True)
class RawRoute:
    """Raw drivable route returned by a routing provider."""

    name: str
    distance_miles: float
    duration_seconds: float
    coordinates: list[tuple[float, float]]  # GeoJSON [lon, lat]


@dataclass(frozen=True)
class HourlyForecastSeries:
    """Hourly weather forecast for a single coordinate."""

    times: tuple[datetime, ...]
    readings: tuple[WeatherReading, ...]

    def reading_at(self, target_time: datetime) -> WeatherReading:
        """Return the closest hourly forecast reading to target_time."""
        if not self.times:
            return WeatherReading(wind_mph=0.0, rain_in_hr=0.0, snow_in_hr=0.0)

        target_utc = (
            target_time.astimezone(UTC)
            if target_time.tzinfo is not None
            else target_time.replace(tzinfo=UTC)
        )
        best_idx = 0
        best_diff = abs((self.times[0] - target_utc).total_seconds())
        for idx in range(1, len(self.times)):
            diff = abs((self.times[idx] - target_utc).total_seconds())
            if diff < best_diff:
                best_diff = diff
                best_idx = idx
        return self.readings[best_idx]


class GeocodingProvider(Protocol):
    """Protocol for geocoding search providers."""

    def search(self, query: str, limit: int = 5) -> list[GeocodedPlace]: ...


class RoutingProvider(Protocol):
    """Protocol for multi-route driving directions providers."""

    def get_routes(
        self, origin: Coordinate, destination: Coordinate, count: int = 3
    ) -> list[RawRoute]: ...


class WeatherProvider(Protocol):
    """Protocol for batch hourly weather forecast providers."""

    def get_hourly_forecasts(
        self, points: list[Coordinate], forecast_days: int = 4
    ) -> list[HourlyForecastSeries]: ...


class NominatimGeocodingProvider:
    """Fast geocoder using Open-Meteo for city/state queries and Nominatim for addresses."""

    def __init__(self, timeout: float | None = None) -> None:
        self.base_url = settings.NOMINATIM_BASE_URL
        self.timeout = timeout or settings.EXTERNAL_API_TIMEOUT_SECONDS

    def search(self, query: str, limit: int = 5) -> list[GeocodedPlace]:
        cleaned = query.strip()
        if not cleaned:
            return []

        cache_key = f"geocode:{hashlib.sha256(f'{cleaned.lower()}:{limit}'.encode()).hexdigest()}"
        cached = cache.get(cache_key)
        if cached is not None:
            return cached  # type: ignore[no-any-return]

        # Queries with street numbers/ZIPs go to Nominatim first; city names try fast Open-Meteo
        looks_like_address = any(ch.isdigit() for ch in cleaned) or cleaned.count(",") >= 2
        if looks_like_address:
            results = self._search_nominatim(cleaned, limit)
            if not results:
                results = self._search_open_meteo(cleaned, limit)
        else:
            results = self._search_open_meteo(cleaned, limit)
            if not results:
                results = self._search_nominatim(cleaned, limit)

        if results:
            cache.set(cache_key, results, timeout=3600)
        return results

    def _search_nominatim(self, query: str, limit: int) -> list[GeocodedPlace]:
        try:
            with httpx.Client(
                timeout=self.timeout,
                headers={"User-Agent": "SpotterTruckRouting/1.0 (weather-routing-app)"},
            ) as client:
                resp = _get_with_retry(
                    client,
                    f"{self.base_url}/search",
                    params={
                        "q": query,
                        "format": "jsonv2",
                        "limit": limit,
                        "addressdetails": 1,
                    },
                    max_retries=1,
                )
                items: list[dict[str, Any]] = resp.json()
        except httpx.HTTPError as exc:
            logger.warning("Nominatim geocoding failed for '%s': %s", query, exc)
            return []

        places: list[GeocodedPlace] = []
        for item in items:
            try:
                places.append(
                    GeocodedPlace(
                        label=str(item.get("display_name", query)),
                        lat=float(item["lat"]),
                        lon=float(item["lon"]),
                    )
                )
            except (KeyError, ValueError, TypeError):
                continue
        return places

    def _search_open_meteo(self, query: str, limit: int) -> list[GeocodedPlace]:
        # Open-Meteo geocoding matches city names cleanly; strip trailing ", ST" if needed
        primary_term = query.split(",")[0].strip() if "," in query else query
        state_hint = query.split(",")[1].strip().lower() if "," in query else ""
        try:
            with httpx.Client(timeout=self.timeout) as client:
                resp = _get_with_retry(
                    client,
                    "https://geocoding-api.open-meteo.com/v1/search",
                    params={
                        "name": primary_term,
                        "count": max(limit, 8),
                        "language": "en",
                        "format": "json",
                    },
                    max_retries=1,
                )
                payload: dict[str, Any] = resp.json()
        except httpx.HTTPError as exc:
            logger.warning("Open-Meteo geocoding failed for '%s': %s", query, exc)
            return []

        raw_results: list[dict[str, Any]] = payload.get("results", [])
        if state_hint:
            filtered = [
                item
                for item in raw_results
                if state_hint in str(item.get("admin1", "")).lower()
                or state_hint in str(item.get("country_code", "")).lower()
                or state_hint in str(item.get("country", "")).lower()
            ]
            if filtered:
                raw_results = filtered

        places: list[GeocodedPlace] = []
        for item in raw_results[:limit]:
            name_parts = [
                part
                for part in (item.get("name"), item.get("admin1"), item.get("country"))
                if part
            ]
            places.append(
                GeocodedPlace(
                    label=", ".join(str(p) for p in name_parts) or query,
                    lat=float(item["latitude"]),
                    lon=float(item["longitude"]),
                )
            )
        return places


class OsrmRoutingProvider:
    """Routing provider using public OSRM API with pooled parallel detour discovery."""

    def __init__(self, timeout: float | None = None) -> None:
        self.base_url = settings.OSRM_BASE_URL
        self.timeout = timeout or settings.EXTERNAL_API_TIMEOUT_SECONDS

    def get_routes(
        self, origin: Coordinate, destination: Coordinate, count: int = 3
    ) -> list[RawRoute]:
        cache_key = (
            f"osrm:{origin.lat:.4f},{origin.lon:.4f}:"
            f"{destination.lat:.4f},{destination.lon:.4f}:{count}"
        )
        cached = cache.get(cache_key)
        if cached is not None:
            return cached  # type: ignore[no-any-return]

        with httpx.Client(timeout=self.timeout) as client:
            routes = self._fetch_osrm_alternatives(client, origin, destination)
            if not routes:
                raise RoutingError(
                    "Could not compute driving routes between the selected origin and destination."
                )

            # Query perpendicular detour corridors concurrently if OSRM returned < count routes
            if len(routes) < count:
                waypoints = generate_detour_waypoints(origin, destination)
                with ThreadPoolExecutor(max_workers=len(waypoints)) as pool:
                    futures = [
                        pool.submit(
                            self._fetch_osrm_via_waypoint,
                            client,
                            origin,
                            wp,
                            destination,
                            idx + 1,
                        )
                        for idx, wp in enumerate(waypoints)
                    ]
                    for future in futures:
                        if len(routes) >= count:
                            break
                        detour = future.result()
                        if detour and not self._is_duplicate_route(detour, routes):
                            routes.append(detour)

        final_routes = routes[:count]
        cache.set(cache_key, final_routes, timeout=1800)
        return final_routes

    def _fetch_osrm_alternatives(
        self, client: httpx.Client, origin: Coordinate, destination: Coordinate
    ) -> list[RawRoute]:
        coords_str = f"{origin.lon},{origin.lat};{destination.lon},{destination.lat}"
        try:
            resp = _get_with_retry(
                client,
                f"{self.base_url}/route/v1/driving/{coords_str}",
                params={
                    "alternatives": "3",
                    "overview": "full",
                    "geometries": "geojson",
                    "steps": "false",
                },
            )
            payload: dict[str, Any] = resp.json()
        except httpx.HTTPError as exc:
            logger.error("OSRM routing request failed: %s", exc)
            raise ExternalServiceError(
                "Routing service is temporarily unavailable. Please retry shortly."
            ) from exc

        if payload.get("code") != "Ok":
            return []

        return self._parse_osrm_routes(payload.get("routes", []))

    def _fetch_osrm_via_waypoint(
        self,
        client: httpx.Client,
        origin: Coordinate,
        waypoint: Coordinate,
        destination: Coordinate,
        detour_number: int,
    ) -> RawRoute | None:
        coords_str = (
            f"{origin.lon},{origin.lat};"
            f"{waypoint.lon},{waypoint.lat};"
            f"{destination.lon},{destination.lat}"
        )
        try:
            resp = _get_with_retry(
                client,
                f"{self.base_url}/route/v1/driving/{coords_str}",
                params={
                    "alternatives": "false",
                    "overview": "full",
                    "geometries": "geojson",
                    "steps": "false",
                },
                max_retries=1,
            )
            payload: dict[str, Any] = resp.json()
        except httpx.HTTPError:
            return None

        if payload.get("code") != "Ok":
            return None

        parsed = self._parse_osrm_routes(
            payload.get("routes", []), fallback_prefix=f"Alternate Corridor {detour_number}"
        )
        return parsed[0] if parsed else None

    def _parse_osrm_routes(
        self, raw_list: list[dict[str, Any]], fallback_prefix: str = "Route"
    ) -> list[RawRoute]:
        parsed: list[RawRoute] = []
        for idx, item in enumerate(raw_list):
            geometry = item.get("geometry", {})
            raw_coords = geometry.get("coordinates", [])
            if not raw_coords:
                continue

            legs = item.get("legs", [])
            leg_summaries = [
                str(leg.get("summary", "")).strip() for leg in legs if leg.get("summary")
            ]
            summary_label = " / ".join(s for s in leg_summaries if s)
            name = f"via {summary_label}" if summary_label else f"{fallback_prefix} {idx + 1}"

            coords: list[tuple[float, float]] = [
                (float(pair[0]), float(pair[1])) for pair in raw_coords
            ]
            distance_miles = float(item.get("distance", 0.0)) / METERS_PER_MILE
            duration_seconds = float(item.get("duration", 0.0))
            parsed.append(
                RawRoute(
                    name=name,
                    distance_miles=distance_miles,
                    duration_seconds=duration_seconds,
                    coordinates=coords,
                )
            )
        return parsed

    @staticmethod
    def _is_duplicate_route(candidate: RawRoute, existing: list[RawRoute]) -> bool:
        """Check whether candidate is effectively identical to an existing route."""
        cand_mid = candidate.coordinates[len(candidate.coordinates) // 2]
        for route in existing:
            dist_diff = abs(candidate.distance_miles - route.distance_miles)
            exist_mid = route.coordinates[len(route.coordinates) // 2]
            mid_sep = haversine_miles(cand_mid[1], cand_mid[0], exist_mid[1], exist_mid[0])
            if dist_diff < max(3.0, route.distance_miles * 0.02) and mid_sep < 5.0:
                return True
        return False


def _quantize_coordinate(point: Coordinate) -> tuple[float, float]:
    """Quantize a coordinate to ~0.05 deg (~3 mi) for spatial weather deduplication."""
    inv = 1.0 / SPATIAL_DEDUP_STEP_DEG
    return (round(point.lat * inv) / inv, round(point.lon * inv) / inv)


class OpenMeteoWeatherProvider:
    """Batch hourly weather forecast provider with spatial deduplication & parallel chunks."""

    BATCH_SIZE = 45
    MAX_WORKERS = 4

    def __init__(self, timeout: float | None = None) -> None:
        self.base_url = settings.OPEN_METEO_BASE_URL
        self.timeout = timeout or settings.EXTERNAL_API_TIMEOUT_SECONDS

    def get_hourly_forecasts(
        self, points: list[Coordinate], forecast_days: int = 4
    ) -> list[HourlyForecastSeries]:
        if not points:
            return []

        # Deduplicate spatially close points (~3 mi) so overlapping routes share weather calls
        unique_coords: list[Coordinate] = []
        key_to_unique_idx: dict[tuple[float, float], int] = {}
        point_to_unique_idx: list[int] = []

        for point in points:
            key = _quantize_coordinate(point)
            if key not in key_to_unique_idx:
                key_to_unique_idx[key] = len(unique_coords)
                unique_coords.append(Coordinate(lat=key[0], lon=key[1]))
            point_to_unique_idx.append(key_to_unique_idx[key])

        chunks = [
            unique_coords[start : start + self.BATCH_SIZE]
            for start in range(0, len(unique_coords), self.BATCH_SIZE)
        ]

        unique_results: list[HourlyForecastSeries] = []
        with httpx.Client(timeout=self.timeout) as client:
            if len(chunks) == 1:
                unique_results = self._fetch_chunk(client, chunks[0], forecast_days)
            else:
                with ThreadPoolExecutor(max_workers=min(self.MAX_WORKERS, len(chunks))) as pool:
                    chunk_outputs = list(
                        pool.map(
                            lambda ch: self._fetch_chunk(client, ch, forecast_days),
                            chunks,
                        )
                    )
                for part in chunk_outputs:
                    unique_results.extend(part)

        return [unique_results[idx] for idx in point_to_unique_idx]

    def _fetch_chunk(
        self, client: httpx.Client, chunk: list[Coordinate], forecast_days: int
    ) -> list[HourlyForecastSeries]:
        lat_str = ",".join(f"{p.lat:.4f}" for p in chunk)
        lon_str = ",".join(f"{p.lon:.4f}" for p in chunk)
        cache_key = (
            f"openmeteo:{hashlib.sha256(f'{lat_str}|{lon_str}|{forecast_days}'.encode()).hexdigest()}"
        )
        cached = cache.get(cache_key)
        if cached is not None:
            return cached  # type: ignore[no-any-return]

        try:
            resp = _get_with_retry(
                client,
                f"{self.base_url}/forecast",
                params={
                    "latitude": lat_str,
                    "longitude": lon_str,
                    "hourly": "wind_speed_10m,rain,snowfall,temperature_2m,weather_code",
                    "wind_speed_unit": "mph",
                    "precipitation_unit": "inch",
                    "temperature_unit": "fahrenheit",
                    "timezone": "UTC",
                    "forecast_days": str(max(2, min(7, forecast_days))),
                },
            )
            payload = resp.json()
        except httpx.HTTPError as exc:
            logger.error("Open-Meteo weather request failed: %s", exc)
            raise ExternalServiceError(
                "Weather forecast service is temporarily unavailable. Please retry shortly."
            ) from exc

        items: list[dict[str, Any]] = payload if isinstance(payload, list) else [payload]
        series_list = [self._parse_forecast_item(item) for item in items]
        cache.set(cache_key, series_list, timeout=900)
        return series_list

    @staticmethod
    def _parse_forecast_item(item: dict[str, Any]) -> HourlyForecastSeries:
        hourly: dict[str, Any] = item.get("hourly", {})
        units: dict[str, Any] = item.get("hourly_units", {})

        raw_times: list[str] = hourly.get("time", [])
        winds: list[float | None] = hourly.get("wind_speed_10m", [])
        rains: list[float | None] = hourly.get("rain", [])
        snows: list[float | None] = hourly.get("snowfall", [])
        temps: list[float | None] = hourly.get("temperature_2m", [])
        codes: list[int | None] = hourly.get("weather_code", [])

        snow_unit = str(units.get("snowfall", "cm")).lower()
        snow_divisor = CM_PER_INCH if snow_unit == "cm" else 1.0

        times: list[datetime] = []
        readings: list[WeatherReading] = []

        for idx, time_str in enumerate(raw_times):
            dt = datetime.fromisoformat(time_str).replace(tzinfo=UTC)
            raw_wind = winds[idx] if idx < len(winds) else None
            raw_rain = rains[idx] if idx < len(rains) else None
            raw_snow_val = snows[idx] if idx < len(snows) else None
            raw_temp = temps[idx] if idx < len(temps) else None
            raw_code = codes[idx] if idx < len(codes) else None

            wind = float(raw_wind) if raw_wind is not None else 0.0
            rain = float(raw_rain) if raw_rain is not None else 0.0
            snow_in = (float(raw_snow_val) if raw_snow_val is not None else 0.0) / snow_divisor
            temp = float(raw_temp) if raw_temp is not None else None
            code = int(raw_code) if raw_code is not None else None

            times.append(dt)
            readings.append(
                WeatherReading(
                    wind_mph=round(wind, 1),
                    rain_in_hr=round(rain, 3),
                    snow_in_hr=round(snow_in, 3),
                    temperature_f=round(temp, 1) if temp is not None else None,
                    weather_code=code,
                )
            )

        return HourlyForecastSeries(times=tuple(times), readings=tuple(readings))


def resolve_place(
    *,
    label: str,
    lat: float | None,
    lon: float | None,
    geocoder: GeocodingProvider,
) -> GeocodedPlace:
    """Resolve explicit coordinates or geocode a text address/city."""
    if lat is not None and lon is not None:
        return GeocodedPlace(label=label.strip() or f"{lat:.4f}, {lon:.4f}", lat=lat, lon=lon)

    matches = geocoder.search(label, limit=1)
    if not matches:
        raise GeocodingError(
            f"Could not find location '{label}'. Try a city and state such as 'Chicago, IL'."
        )
    return matches[0]
