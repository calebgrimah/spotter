"""Tests for checkpoint sampling, RoutePlanningService, and route planning endpoints."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from unittest.mock import patch

import pytest
from rest_framework.test import APIClient

from api.geometry import (
    Coordinate,
    build_corridor_grid,
    sample_route_checkpoints,
    simplify_polyline,
)
from api.providers import (
    GeocodedPlace,
    HourlyForecastSeries,
    OpenMeteoWeatherProvider,
    RawRoute,
)
from api.risk_engine import WeatherReading
from api.services import RoutePlanCommand, RoutePlanningService


class FakeGeocodingProvider:
    def search(self, query: str, limit: int = 5) -> list[GeocodedPlace]:
        if "chicago" in query.lower():
            return [GeocodedPlace(label="Chicago, IL", lat=41.8781, lon=-87.6298)]
        if "denver" in query.lower():
            return [GeocodedPlace(label="Denver, CO", lat=39.7392, lon=-104.9903)]
        return [GeocodedPlace(label=query, lat=40.0, lon=-95.0)]


class FakeRoutingProvider:
    def get_routes(
        self, origin: Coordinate, destination: Coordinate, count: int = 3
    ) -> list[RawRoute]:
        return [
            RawRoute(
                name="via I-80 W (Stormy)",
                distance_miles=100.0,
                duration_seconds=5400.0,
                coordinates=[(-87.63, 41.88), (-88.50, 41.88), (-89.50, 41.88)],
            ),
            RawRoute(
                name="via I-88 W (Safe)",
                distance_miles=110.0,
                duration_seconds=6000.0,
                coordinates=[(-87.63, 41.88), (-88.50, 41.50), (-89.50, 41.88)],
            ),
            RawRoute(
                name="via I-55 S (Moderate)",
                distance_miles=120.0,
                duration_seconds=6600.0,
                coordinates=[(-87.63, 41.88), (-88.50, 41.00), (-89.50, 41.88)],
            ),
        ][:count]


class FakeWeatherProvider:
    def get_hourly_forecasts(
        self, points: list[Coordinate], forecast_days: int = 4
    ) -> list[HourlyForecastSeries]:
        base = datetime(2026, 12, 31, 8, 0, tzinfo=UTC)
        times = tuple(base + timedelta(hours=h) for h in range(72))
        series: list[HourlyForecastSeries] = []
        for p in points:
            # Interior northern corridor (I-80 W) has 48 mph storm; southern corridors vary
            if -89.2 < p.lon < -88.0 and p.lat >= 41.75:
                reading = WeatherReading(
                    wind_mph=48.0, rain_in_hr=0.0, snow_in_hr=0.0, temperature_f=34.0
                )
            elif -89.2 < p.lon < -88.0 and p.lat < 41.3:
                reading = WeatherReading(
                    wind_mph=28.0, rain_in_hr=0.15, snow_in_hr=0.0, temperature_f=38.0
                )
            else:
                reading = WeatherReading(
                    wind_mph=12.0, rain_in_hr=0.0, snow_in_hr=0.0, temperature_f=40.0
                )
            series.append(HourlyForecastSeries(times=times, readings=tuple(reading for _ in times)))
        return series


@pytest.mark.parametrize("interval_miles", [10, 25, 50])
def test_sample_route_checkpoints_respects_interval_and_total_distance(
    interval_miles: int,
) -> None:
    departure = datetime(2026, 12, 31, 8, 0, tzinfo=UTC)
    checkpoints = sample_route_checkpoints(
        geojson_coords=[(-87.63, 41.88), (-89.50, 41.88)],
        total_distance_miles=100.0,
        total_duration_seconds=7200.0,
        departure_time=departure,
        interval_miles=interval_miles,
    )
    assert checkpoints[0].distance_from_origin_miles == 0.0
    assert checkpoints[0].eta == departure
    assert checkpoints[-1].distance_from_origin_miles == 100.0
    assert checkpoints[-1].eta == departure + timedelta(hours=2)
    assert round(sum(cp.segment_miles for cp in checkpoints), 1) == 100.0
    expected_count = (100 // interval_miles) + 1
    assert len(checkpoints) == expected_count


@pytest.mark.django_db
def test_route_planning_service_recommends_safest_route_and_generates_48h_heatmap() -> None:
    service = RoutePlanningService(
        geocoder=FakeGeocodingProvider(),
        router=FakeRoutingProvider(),
        weather_provider=FakeWeatherProvider(),
        persist_history=True,
    )
    result = service.plan_routes(
        RoutePlanCommand(
            origin="Chicago, IL",
            destination="Denver, CO",
            departure_time=datetime(2026, 12, 31, 8, 0, tzinfo=UTC),
            load_weight_lbs=45_000,
            sampling_interval_miles=25,
        )
    )
    assert len(result.routes) == 3
    assert result.routes[0].is_recommended is True
    assert result.routes[0].name == "via I-88 W (Safe)"
    # Route via I-80 W had 48 mph wind + 45,000 lb load -> No Travel!
    stormy_route = next(r for r in result.routes if "I-80" in r.name)
    assert stormy_route.summary.no_travel_miles > 0
    assert len(result.heatmap.frames) == 49  # 0..48 hours inclusive
    assert 1 <= len(result.heatmap.points) <= 42  # corridor-hugging grid


def test_simplify_polyline_reduces_collinear_vertices() -> None:
    dense = [(-90.0 + i * 0.01, 40.0) for i in range(100)]
    simplified = simplify_polyline(dense, tolerance_deg=0.004)
    assert simplified[0] == dense[0]
    assert simplified[-1] == dense[-1]
    assert len(simplified) == 2


def test_build_corridor_grid_hugs_diagonal_corridor() -> None:
    diagonal = [(-122.3, 47.6), (-117.0, 44.0), (-111.9, 40.7)]
    grid = build_corridor_grid([diagonal], rows=8, cols=10, max_points=42)
    assert 1 <= len(grid) <= 42
    # Far-off SW corner (-122.3, 40.7) should be excluded by corridor buffer
    assert all(not (p.lon < -121.0 and p.lat < 42.0) for p in grid)


def test_open_meteo_spatial_deduplication_batches_unique_points_only() -> None:
    provider = OpenMeteoWeatherProvider()
    # 4 points that all fall within the same 0.05-degree (~3 mi) weather cell
    points = [
        Coordinate(lat=41.8801, lon=-87.6301),
        Coordinate(lat=41.8810, lon=-87.6310),
        Coordinate(lat=41.8799, lon=-87.6295),
        Coordinate(lat=40.0000, lon=-90.0000),
    ]
    base = datetime(2026, 12, 31, 8, 0, tzinfo=UTC)
    fake_series = [
        HourlyForecastSeries(times=(base,), readings=(WeatherReading(10.0, 0.0, 0.0),)),
        HourlyForecastSeries(times=(base,), readings=(WeatherReading(20.0, 0.0, 0.0),)),
    ]
    with patch.object(provider, "_fetch_chunk", return_value=fake_series) as mock_fetch:
        results = provider.get_hourly_forecasts(points, forecast_days=3)

    assert mock_fetch.call_count == 1
    sent_chunk = mock_fetch.call_args.args[1]
    assert len(sent_chunk) == 2  # 4 input points deduplicated to 2 unique cells
    assert len(results) == 4
    assert results[0].readings[0].wind_mph == 10.0
    assert results[1].readings[0].wind_mph == 10.0
    assert results[2].readings[0].wind_mph == 10.0
    assert results[3].readings[0].wind_mph == 20.0


@pytest.mark.django_db
def test_route_plan_endpoint_validation_error_envelope() -> None:
    client = APIClient()
    response = client.post(
        "/api/routes/plan/",
        {"origin": "A", "destination": "", "sampling_interval_miles": 15},
        format="json",
    )
    assert response.status_code == 400
    body = response.json()
    assert body["error"]["code"] == "validation_error"


@pytest.mark.django_db
def test_route_plan_endpoint_success() -> None:
    fake_service = RoutePlanningService(
        geocoder=FakeGeocodingProvider(),
        router=FakeRoutingProvider(),
        weather_provider=FakeWeatherProvider(),
        persist_history=True,
    )
    client = APIClient()
    with patch("api.views.RoutePlanningService", return_value=fake_service):
        response = client.post(
            "/api/routes/plan/",
            {
                "origin": "Chicago, IL",
                "destination": "Denver, CO",
                "departure_time": "2026-12-31T08:00:00Z",
                "load_weight_lbs": 35000,
                "sampling_interval_miles": 25,
            },
            format="json",
        )

    assert response.status_code == 200
    body = response.json()
    assert len(body["routes"]) == 3
    assert body["recommended_route_id"] == "route-1"
    assert len(body["heatmap"]["frames"]) == 49
