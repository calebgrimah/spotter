"""Pure domain engine for Spotter weather risk classification and route recommendation.

Implements the exact wind, rain, snow, and load-weight thresholds and the
4-tier route recommendation priority from the Spotter specification.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import IntEnum


class RiskLevel(IntEnum):
    """Ordered severity levels for weather risk."""

    LOW = 0
    MODERATE = 1
    HIGH = 2
    SEVERE = 3
    NO_TRAVEL = 4

    @property
    def code(self) -> str:
        return {
            RiskLevel.LOW: "low",
            RiskLevel.MODERATE: "moderate",
            RiskLevel.HIGH: "high",
            RiskLevel.SEVERE: "severe",
            RiskLevel.NO_TRAVEL: "no_travel",
        }[self]

    @property
    def label(self) -> str:
        return {
            RiskLevel.LOW: "Low",
            RiskLevel.MODERATE: "Moderate",
            RiskLevel.HIGH: "High",
            RiskLevel.SEVERE: "Severe",
            RiskLevel.NO_TRAVEL: "No Travel",
        }[self]


@dataclass(frozen=True)
class WeatherReading:
    """Weather metrics at a specific point and time."""

    wind_mph: float
    rain_in_hr: float
    snow_in_hr: float
    temperature_f: float | None = None
    weather_code: int | None = None


@dataclass(frozen=True)
class RiskEvaluation:
    """Detailed risk breakdown for a single checkpoint or grid cell."""

    overall_risk: RiskLevel
    wind_risk: RiskLevel
    rain_risk: RiskLevel
    snow_risk: RiskLevel
    load_rule_applied: str | None
    reasons: tuple[str, ...]


@dataclass(frozen=True)
class RouteRiskSummary:
    """Aggregated risk-mileage and travel-time metrics for one route."""

    no_travel_miles: float
    severe_miles: float
    high_miles: float
    moderate_miles: float
    low_miles: float
    average_risk_score: float
    max_risk_level: RiskLevel
    total_distance_miles: float
    duration_seconds: float


def classify_wind_risk(wind_mph: float, load_weight_lbs: int) -> tuple[RiskLevel, str | None]:
    """Classify wind speed (mph) incorporating Spotter load-weight rules.

    Thresholds:
      - <25 mph: Low
      - 25-34 mph: Moderate
      - 35-44 mph: High (escalates to Severe if load > 40,000 lb)
      - 45-54 mph: Severe (escalates to No Travel if load > 30,000 lb)
      - >=55 mph: No Travel for any load
    """
    if wind_mph >= 55.0:
        return RiskLevel.NO_TRAVEL, "Wind >= 55 mph: No Travel for any load"
    if wind_mph >= 45.0:
        if load_weight_lbs > 30_000:
            return (
                RiskLevel.NO_TRAVEL,
                f"Wind {wind_mph:.1f} mph (45-54 mph) + load {load_weight_lbs:,} lb "
                "(>30,000 lb) -> No Travel",
            )
        return RiskLevel.SEVERE, None
    if wind_mph >= 35.0:
        if load_weight_lbs > 40_000:
            return (
                RiskLevel.SEVERE,
                f"Wind {wind_mph:.1f} mph (35-44 mph) + load {load_weight_lbs:,} lb "
                "(>40,000 lb) -> Severe",
            )
        return RiskLevel.HIGH, None
    if wind_mph >= 25.0:
        return RiskLevel.MODERATE, None
    return RiskLevel.LOW, None


def classify_rain_risk(rain_in_hr: float) -> RiskLevel:
    """Classify rain intensity (in/hr).

    Thresholds:
      - <0.10: Low
      - 0.10-0.25: Moderate
      - 0.25-0.50: High
      - 0.50-1.00: Severe
      - >1.00: No Travel
    """
    if rain_in_hr > 1.00:
        return RiskLevel.NO_TRAVEL
    if rain_in_hr >= 0.50:
        return RiskLevel.SEVERE
    if rain_in_hr >= 0.25:
        return RiskLevel.HIGH
    if rain_in_hr >= 0.10:
        return RiskLevel.MODERATE
    return RiskLevel.LOW


def classify_snow_risk(snow_in_hr: float) -> RiskLevel:
    """Classify snowfall intensity (in/hr).

    Thresholds:
      - <0.5: Low
      - 0.5-1.0: Moderate
      - 1.0-2.0: High
      - 2.0-3.0: Severe
      - >3.0: No Travel
    """
    if snow_in_hr > 3.0:
        return RiskLevel.NO_TRAVEL
    if snow_in_hr >= 2.0:
        return RiskLevel.SEVERE
    if snow_in_hr >= 1.0:
        return RiskLevel.HIGH
    if snow_in_hr >= 0.5:
        return RiskLevel.MODERATE
    return RiskLevel.LOW


def evaluate_weather_risk(weather: WeatherReading, load_weight_lbs: int) -> RiskEvaluation:
    """Evaluate overall weather risk for a checkpoint or corridor cell."""
    wind_risk, load_rule = classify_wind_risk(weather.wind_mph, load_weight_lbs)
    rain_risk = classify_rain_risk(weather.rain_in_hr)
    snow_risk = classify_snow_risk(weather.snow_in_hr)

    overall = max(wind_risk, rain_risk, snow_risk)
    reasons: list[str] = []

    if load_rule:
        reasons.append(load_rule)
    elif wind_risk >= RiskLevel.MODERATE:
        reasons.append(f"Wind {weather.wind_mph:.1f} mph ({wind_risk.label})")

    if rain_risk >= RiskLevel.MODERATE:
        reasons.append(f"Rain {weather.rain_in_hr:.2f} in/hr ({rain_risk.label})")

    if snow_risk >= RiskLevel.MODERATE:
        reasons.append(f"Snow {weather.snow_in_hr:.2f} in/hr ({snow_risk.label})")

    if not reasons:
        reasons.append("Clear / favorable driving conditions")

    return RiskEvaluation(
        overall_risk=overall,
        wind_risk=wind_risk,
        rain_risk=rain_risk,
        snow_risk=snow_risk,
        load_rule_applied=load_rule,
        reasons=tuple(reasons),
    )


def summarize_checkpoint_risks(
    *,
    segment_miles_and_risks: list[tuple[float, RiskLevel]],
    total_distance_miles: float,
    duration_seconds: float,
) -> RouteRiskSummary:
    """Aggregate checkpoint risk segments into route-level risk mileage and averages."""
    buckets: dict[RiskLevel, float] = dict.fromkeys(RiskLevel, 0.0)
    weighted_sum = 0.0
    total_segment_miles = 0.0
    max_risk = RiskLevel.LOW

    for seg_miles, level in segment_miles_and_risks:
        buckets[level] += seg_miles
        weighted_sum += seg_miles * float(level.value)
        total_segment_miles += seg_miles
        if level > max_risk:
            max_risk = level

    avg_risk = weighted_sum / total_segment_miles if total_segment_miles > 0 else 0.0

    return RouteRiskSummary(
        no_travel_miles=round(buckets[RiskLevel.NO_TRAVEL], 1),
        severe_miles=round(buckets[RiskLevel.SEVERE], 1),
        high_miles=round(buckets[RiskLevel.HIGH], 1),
        moderate_miles=round(buckets[RiskLevel.MODERATE], 1),
        low_miles=round(buckets[RiskLevel.LOW], 1),
        average_risk_score=round(avg_risk, 3),
        max_risk_level=max_risk,
        total_distance_miles=round(total_distance_miles, 1),
        duration_seconds=round(duration_seconds, 1),
    )


def route_recommendation_sort_key(
    summary: RouteRiskSummary,
) -> tuple[float, float, float, float, float]:
    """Return the exact lexicographic sort key for Spotter route recommendation.

    Priority order:
      0. Fewest No Travel miles (safety invariant; ties at 0 fall through to #1)
      1. Fewest Severe miles
      2. Fewest High miles
      3. Lowest average risk
      4. Shortest travel time
    """
    return (
        summary.no_travel_miles,
        summary.severe_miles,
        summary.high_miles,
        summary.average_risk_score,
        summary.duration_seconds,
    )


def build_recommendation_rationale(
    best: RouteRiskSummary,
    alternatives: list[RouteRiskSummary],
) -> str:
    """Produce a concise, transparent explanation of why a route was recommended."""
    if not alternatives:
        return "Only available route option for this corridor."

    if best.no_travel_miles > 0:
        return (
            "Caution: All routes encounter No Travel weather. Recommended route minimizes "
            f"No Travel exposure ({best.no_travel_miles:.1f} mi) and "
            f"Severe miles ({best.severe_miles:.1f} mi)."
        )

    other_no_travel = [alt for alt in alternatives if alt.no_travel_miles > best.no_travel_miles]
    if other_no_travel:
        return (
            f"Avoids No Travel weather segments present on {len(other_no_travel)} alternative "
            f"route(s), with {best.severe_miles:.1f} Severe mi and {best.high_miles:.1f} High mi."
        )

    if any(alt.severe_miles > best.severe_miles for alt in alternatives):
        return (
            f"Fewest Severe weather miles ({best.severe_miles:.1f} mi) with "
            f"{best.high_miles:.1f} High mi and {best.average_risk_score:.2f} avg risk."
        )

    if any(alt.high_miles > best.high_miles for alt in alternatives):
        return (
            f"Fewest High weather miles ({best.high_miles:.1f} mi) with zero Severe miles "
            f"and {best.average_risk_score:.2f} avg risk."
        )

    if any(alt.average_risk_score > best.average_risk_score for alt in alternatives):
        return (
            f"Lowest average weather risk ({best.average_risk_score:.2f}/4.0) across the corridor."
        )

    return (
        f"Shortest travel time among routes with identical weather risk "
        f"({best.average_risk_score:.2f}/4.0 avg risk)."
    )
