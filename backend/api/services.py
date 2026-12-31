"""Pure business logic services accepting typed dataclasses/primitives (SOLID)."""

from __future__ import annotations

import logging
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from django.db import DatabaseError, connection

from api.geometry import (
    Coordinate,
    SampledCheckpoint,
    build_corridor_grid,
    sample_route_checkpoints,
    simplify_polyline,
)
from api.models import RouteAnalysis, User
from api.providers import (
    GeocodedPlace,
    GeocodingProvider,
    HourlyForecastSeries,
    NominatimGeocodingProvider,
    OpenMeteoWeatherProvider,
    OsrmRoutingProvider,
    RoutingProvider,
    WeatherProvider,
    resolve_place,
)
from api.risk_engine import (
    RiskEvaluation,
    RouteRiskSummary,
    WeatherReading,
    build_recommendation_rationale,
    evaluate_weather_risk,
    route_recommendation_sort_key,
    summarize_checkpoint_risks,
)

logger = logging.getLogger(__name__)


# =============================================================================
# Health Check Service
# =============================================================================
@dataclass(frozen=True)
class HealthStatusResult:
    """Typed output of HealthCheckService."""

    status: str
    database: str
    version: str
    timestamp: datetime


class HealthCheckService:
    """Verifies database connectivity and overall API readiness."""

    APP_VERSION = "1.0.0"

    def check(self) -> HealthStatusResult:
        db_status = "ok"
        overall = "healthy"
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
        except DatabaseError:
            logger.exception("Health check database probe failed")
            db_status = "unreachable"
            overall = "degraded"

        return HealthStatusResult(
            status=overall,
            database=db_status,
            version=self.APP_VERSION,
            timestamp=datetime.now(UTC),
        )


# =============================================================================
# Geocoding Service
# =============================================================================
class GeocodeService:
    """Searches geographic locations via an injected GeocodingProvider."""

    def __init__(self, geocoder: GeocodingProvider | None = None) -> None:
        self._geocoder: GeocodingProvider = geocoder or NominatimGeocodingProvider()

    def search(self, *, query: str, limit: int = 5) -> list[GeocodedPlace]:
        return self._geocoder.search(query=query, limit=limit)


# =============================================================================
# Route Planning & Weather Heatmap Service
# =============================================================================
@dataclass(frozen=True)
class RoutePlanCommand:
    """Typed input command for RoutePlanningService (decoupled from HTTP request)."""

    origin: str
    destination: str
    departure_time: datetime
    load_weight_lbs: int
    sampling_interval_miles: int = 25
    origin_lat: float | None = None
    origin_lon: float | None = None
    destination_lat: float | None = None
    destination_lon: float | None = None
    user: User | None = None


@dataclass(frozen=True)
class EvaluatedCheckpoint:
    """Checkpoint combined with its ETA weather reading and risk evaluation."""

    checkpoint: SampledCheckpoint
    weather: WeatherReading
    risk: RiskEvaluation


@dataclass(frozen=True)
class EvaluatedRoute:
    """A fully evaluated route option ready for recommendation and serialization."""

    route_id: str
    rank: int
    is_recommended: bool
    name: str
    summary: RouteRiskSummary
    eta: datetime
    geometry: list[tuple[float, float]]
    checkpoints: list[EvaluatedCheckpoint]


@dataclass(frozen=True)
class CorridorHeatmapFrame:
    """Single hour snapshot (0..48) across the corridor weather grid."""

    hour_offset: int
    timestamp: datetime
    cells: list[dict[str, Any]]


@dataclass(frozen=True)
class CorridorWeatherHeatmap:
    """0-48 hour corridor weather heatmap payload."""

    points: list[Coordinate]
    frames: list[CorridorHeatmapFrame]


@dataclass(frozen=True)
class RoutePlanResult:
    """Complete result returned by RoutePlanningService."""

    analysis_id: str | None
    origin: GeocodedPlace
    destination: GeocodedPlace
    departure_time: datetime
    load_weight_lbs: int
    sampling_interval_miles: int
    recommended_route_id: str
    recommendation_rationale: str
    routes: list[EvaluatedRoute]
    heatmap: CorridorWeatherHeatmap


class RoutePlanningService:
    """Orchestrates routing, checkpoint weather sampling, risk evaluation, and heatmaps."""

    HEATMAP_HOURS = 48

    def __init__(
        self,
        *,
        geocoder: GeocodingProvider | None = None,
        router: RoutingProvider | None = None,
        weather_provider: WeatherProvider | None = None,
        persist_history: bool = True,
    ) -> None:
        self._geocoder: GeocodingProvider = geocoder or NominatimGeocodingProvider()
        self._router: RoutingProvider = router or OsrmRoutingProvider()
        self._weather: WeatherProvider = weather_provider or OpenMeteoWeatherProvider()
        self._persist_history = persist_history

    def plan_routes(self, command: RoutePlanCommand) -> RoutePlanResult:
        departure_utc = (
            command.departure_time.astimezone(UTC)
            if command.departure_time.tzinfo is not None
            else command.departure_time.replace(tzinfo=UTC)
        )

        # 1. Resolve origin & destination concurrently
        with ThreadPoolExecutor(max_workers=2) as pool:
            origin_future = pool.submit(
                resolve_place,
                label=command.origin,
                lat=command.origin_lat,
                lon=command.origin_lon,
                geocoder=self._geocoder,
            )
            dest_future = pool.submit(
                resolve_place,
                label=command.destination,
                lat=command.destination_lat,
                lon=command.destination_lon,
                geocoder=self._geocoder,
            )
            origin_place = origin_future.result()
            dest_place = dest_future.result()

        # 2. Fetch 3 route options
        raw_routes = self._router.get_routes(
            origin=Coordinate(lat=origin_place.lat, lon=origin_place.lon),
            destination=Coordinate(lat=dest_place.lat, lon=dest_place.lon),
            count=3,
        )

        # 3. Sample checkpoints every 10 / 25 / 50 miles with ETAs on full-precision geometry
        sampled_per_route: list[list[SampledCheckpoint]] = [
            sample_route_checkpoints(
                geojson_coords=route.coordinates,
                total_distance_miles=route.distance_miles,
                total_duration_seconds=route.duration_seconds,
                departure_time=departure_utc,
                interval_miles=command.sampling_interval_miles,
            )
            for route in raw_routes
        ]

        # 4. Build corridor-hugging grid for 0-48h heatmap
        corridor_points = build_corridor_grid(
            [route.coordinates for route in raw_routes], rows=8, cols=10, max_points=42
        )

        # 5. Batch-fetch weather for all checkpoints + corridor grid points
        checkpoint_coords: list[Coordinate] = [
            Coordinate(lat=cp.lat, lon=cp.lon)
            for route_cps in sampled_per_route
            for cp in route_cps
        ]
        all_coords = checkpoint_coords + corridor_points

        max_duration_hours = max(
            (r.duration_seconds / 3600.0 for r in raw_routes), default=0.0
        )
        now_utc = datetime.now(UTC)
        hours_from_now = max(
            0.0, (departure_utc - now_utc).total_seconds() / 3600.0
        ) + max(self.HEATMAP_HOURS, max_duration_hours)
        forecast_days = max(3, min(7, int(hours_from_now // 24) + 2))

        all_forecasts = self._weather.get_hourly_forecasts(
            points=all_coords, forecast_days=forecast_days
        )

        # 6. Evaluate risk at each checkpoint using truck's ETA
        cursor = 0
        provisional_routes: list[
            tuple[
                str,
                RouteRiskSummary,
                datetime,
                list[tuple[float, float]],
                list[EvaluatedCheckpoint],
            ]
        ] = []

        for raw_route, checkpoints in zip(raw_routes, sampled_per_route, strict=True):
            evaluated_cps: list[EvaluatedCheckpoint] = []
            segment_risks: list[tuple[float, Any]] = []

            for cp in checkpoints:
                series = all_forecasts[cursor]
                cursor += 1
                reading = series.reading_at(cp.eta)
                risk = evaluate_weather_risk(reading, command.load_weight_lbs)
                evaluated_cps.append(
                    EvaluatedCheckpoint(checkpoint=cp, weather=reading, risk=risk)
                )
                segment_risks.append((cp.segment_miles, risk.overall_risk))

            summary = summarize_checkpoint_risks(
                segment_miles_and_risks=segment_risks,
                total_distance_miles=raw_route.distance_miles,
                duration_seconds=raw_route.duration_seconds,
            )
            eta = departure_utc + timedelta(seconds=raw_route.duration_seconds)
            display_geometry = simplify_polyline(raw_route.coordinates, tolerance_deg=0.004)
            provisional_routes.append(
                (raw_route.name, summary, eta, display_geometry, evaluated_cps)
            )

        # 7. Rank routes per Spotter recommendation rules
        indexed = list(enumerate(provisional_routes))
        indexed.sort(key=lambda item: route_recommendation_sort_key(item[1][1]))

        evaluated_routes: list[EvaluatedRoute] = []
        for rank_idx, (_, (name, summary, eta, geometry, cps)) in enumerate(indexed, start=1):
            route_id = f"route-{rank_idx}"
            evaluated_routes.append(
                EvaluatedRoute(
                    route_id=route_id,
                    rank=rank_idx,
                    is_recommended=(rank_idx == 1),
                    name=name,
                    summary=summary,
                    eta=eta,
                    geometry=geometry,
                    checkpoints=cps,
                )
            )

        recommended = evaluated_routes[0]
        rationale = build_recommendation_rationale(
            recommended.summary, [r.summary for r in evaluated_routes[1:]]
        )

        # 8. Build 0-48h weather heatmap frames
        corridor_forecasts = all_forecasts[len(checkpoint_coords) :]
        heatmap = self._build_heatmap(
            points=corridor_points,
            forecasts=corridor_forecasts,
            departure_time=departure_utc,
            load_weight_lbs=command.load_weight_lbs,
        )

        # 9. Persist lightweight analysis record
        analysis_id: str | None = None
        if self._persist_history:
            analysis = RouteAnalysis.objects.create(
                user=command.user if (command.user and command.user.is_authenticated) else None,
                origin_label=origin_place.label[:255],
                origin_lat=origin_place.lat,
                origin_lon=origin_place.lon,
                destination_label=dest_place.label[:255],
                destination_lat=dest_place.lat,
                destination_lon=dest_place.lon,
                departure_time=departure_utc,
                load_weight_lbs=command.load_weight_lbs,
                sampling_interval_miles=command.sampling_interval_miles,
                recommended_route_name=recommended.name[:255],
                recommended_average_risk=recommended.summary.average_risk_score,
            )
            analysis_id = str(analysis.id)

        return RoutePlanResult(
            analysis_id=analysis_id,
            origin=origin_place,
            destination=dest_place,
            departure_time=departure_utc,
            load_weight_lbs=command.load_weight_lbs,
            sampling_interval_miles=command.sampling_interval_miles,
            recommended_route_id=recommended.route_id,
            recommendation_rationale=rationale,
            routes=evaluated_routes,
            heatmap=heatmap,
        )

    def _build_heatmap(
        self,
        *,
        points: list[Coordinate],
        forecasts: list[HourlyForecastSeries],
        departure_time: datetime,
        load_weight_lbs: int,
    ) -> CorridorWeatherHeatmap:
        frames: list[CorridorHeatmapFrame] = []
        for hour in range(self.HEATMAP_HOURS + 1):
            ts = departure_time + timedelta(hours=hour)
            cells: list[dict[str, Any]] = []
            for series in forecasts:
                reading = series.reading_at(ts)
                risk = evaluate_weather_risk(reading, load_weight_lbs)
                cells.append(
                    {
                        "risk_level": risk.overall_risk.code,
                        "risk_score": int(risk.overall_risk.value),
                        "wind_mph": reading.wind_mph,
                        "rain_in_hr": reading.rain_in_hr,
                        "snow_in_hr": reading.snow_in_hr,
                    }
                )
            frames.append(CorridorHeatmapFrame(hour_offset=hour, timestamp=ts, cells=cells))

        return CorridorWeatherHeatmap(points=points, frames=frames)
