"""Comprehensive unit tests for Spotter risk thresholds, load rules, and route ranking."""

from __future__ import annotations

import pytest

from api.risk_engine import (
    RiskLevel,
    RouteRiskSummary,
    WeatherReading,
    build_recommendation_rationale,
    classify_rain_risk,
    classify_snow_risk,
    classify_wind_risk,
    evaluate_weather_risk,
    route_recommendation_sort_key,
    summarize_checkpoint_risks,
)


@pytest.mark.parametrize(
    ("wind_mph", "load_lbs", "expected"),
    [
        # Base wind thresholds (light load <= 30,000 lb)
        (0.0, 20_000, RiskLevel.LOW),
        (24.9, 20_000, RiskLevel.LOW),
        (25.0, 20_000, RiskLevel.MODERATE),
        (34.9, 20_000, RiskLevel.MODERATE),
        (35.0, 20_000, RiskLevel.HIGH),
        (44.9, 20_000, RiskLevel.HIGH),
        (45.0, 20_000, RiskLevel.SEVERE),
        (54.9, 20_000, RiskLevel.SEVERE),
        (55.0, 0, RiskLevel.NO_TRAVEL),
        # Load rule 1: >=55 mph -> No Travel for ANY load
        (55.0, 10_000, RiskLevel.NO_TRAVEL),
        (65.0, 80_000, RiskLevel.NO_TRAVEL),
        # Load rule 2: 45-54 mph + >30,000 lb -> No Travel
        (45.0, 30_000, RiskLevel.SEVERE),
        (45.0, 30_001, RiskLevel.NO_TRAVEL),
        (54.0, 35_000, RiskLevel.NO_TRAVEL),
        # Load rule 3: 35-44 mph + >40,000 lb -> Severe
        (35.0, 40_000, RiskLevel.HIGH),
        (35.0, 40_001, RiskLevel.SEVERE),
        (44.0, 60_000, RiskLevel.SEVERE),
    ],
)
def test_classify_wind_risk_and_load_rules(
    wind_mph: float, load_lbs: int, expected: RiskLevel
) -> None:
    level, _ = classify_wind_risk(wind_mph, load_lbs)
    assert level == expected


@pytest.mark.parametrize(
    ("rain_in_hr", "expected"),
    [
        (0.0, RiskLevel.LOW),
        (0.09, RiskLevel.LOW),
        (0.10, RiskLevel.MODERATE),
        (0.24, RiskLevel.MODERATE),
        (0.25, RiskLevel.HIGH),
        (0.49, RiskLevel.HIGH),
        (0.50, RiskLevel.SEVERE),
        (1.00, RiskLevel.SEVERE),
        (1.01, RiskLevel.NO_TRAVEL),
    ],
)
def test_classify_rain_risk(rain_in_hr: float, expected: RiskLevel) -> None:
    assert classify_rain_risk(rain_in_hr) == expected


@pytest.mark.parametrize(
    ("snow_in_hr", "expected"),
    [
        (0.0, RiskLevel.LOW),
        (0.49, RiskLevel.LOW),
        (0.50, RiskLevel.MODERATE),
        (0.99, RiskLevel.MODERATE),
        (1.00, RiskLevel.HIGH),
        (1.99, RiskLevel.HIGH),
        (2.00, RiskLevel.SEVERE),
        (3.00, RiskLevel.SEVERE),
        (3.01, RiskLevel.NO_TRAVEL),
    ],
)
def test_classify_snow_risk(snow_in_hr: float, expected: RiskLevel) -> None:
    assert classify_snow_risk(snow_in_hr) == expected


def test_evaluate_weather_risk_takes_worst_condition_and_records_load_rule() -> None:
    evaluation = evaluate_weather_risk(
        WeatherReading(wind_mph=46.0, rain_in_hr=0.15, snow_in_hr=0.0),
        load_weight_lbs=42_000,
    )
    assert evaluation.overall_risk == RiskLevel.NO_TRAVEL
    assert evaluation.wind_risk == RiskLevel.NO_TRAVEL
    assert evaluation.rain_risk == RiskLevel.MODERATE
    assert evaluation.snow_risk == RiskLevel.LOW
    assert evaluation.load_rule_applied is not None
    assert ">30,000 lb" in evaluation.load_rule_applied


def test_route_recommendation_priority_order() -> None:
    # Route A: 0 severe, 25 high, avg 0.5, 4 hours
    route_a = RouteRiskSummary(
        no_travel_miles=0.0,
        severe_miles=0.0,
        high_miles=25.0,
        moderate_miles=50.0,
        low_miles=125.0,
        average_risk_score=0.5,
        max_risk_level=RiskLevel.HIGH,
        total_distance_miles=200.0,
        duration_seconds=14400.0,
    )
    # Route B: 25 severe, 0 high, avg 0.375, 3 hours (faster, lower avg, but has severe miles!)
    route_b = RouteRiskSummary(
        no_travel_miles=0.0,
        severe_miles=25.0,
        high_miles=0.0,
        moderate_miles=0.0,
        low_miles=175.0,
        average_risk_score=0.375,
        max_risk_level=RiskLevel.SEVERE,
        total_distance_miles=200.0,
        duration_seconds=10800.0,
    )
    # Route C: 0 severe, 0 high, avg 0.5, 5 hours (slowest, but 0 severe and 0 high!)
    route_c = RouteRiskSummary(
        no_travel_miles=0.0,
        severe_miles=0.0,
        high_miles=0.0,
        moderate_miles=100.0,
        low_miles=100.0,
        average_risk_score=0.5,
        max_risk_level=RiskLevel.MODERATE,
        total_distance_miles=200.0,
        duration_seconds=18000.0,
    )

    ranked = sorted([route_b, route_a, route_c], key=route_recommendation_sort_key)
    assert ranked == [route_c, route_a, route_b]
    rationale = build_recommendation_rationale(ranked[0], ranked[1:])
    assert "Fewest Severe" in rationale


def test_summarize_checkpoint_risks_weighted_average() -> None:
    summary = summarize_checkpoint_risks(
        segment_miles_and_risks=[
            (50.0, RiskLevel.LOW),
            (50.0, RiskLevel.HIGH),
        ],
        total_distance_miles=100.0,
        duration_seconds=7200.0,
    )
    assert summary.low_miles == 50.0
    assert summary.high_miles == 50.0
    assert summary.average_risk_score == 1.0
    assert summary.max_risk_level == RiskLevel.HIGH
