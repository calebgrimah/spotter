"""DRF Serializers for input validation and output serialization only (Single Responsibility)."""

from __future__ import annotations

from typing import Any

from rest_framework import serializers

from api.models import RouteAnalysis
from api.services import EvaluatedCheckpoint, EvaluatedRoute, RoutePlanResult


class HealthStatusSerializer(serializers.Serializer[dict[str, Any]]):
    status = serializers.CharField()
    database = serializers.CharField()
    version = serializers.CharField()
    timestamp = serializers.DateTimeField()


class GeocodeQuerySerializer(serializers.Serializer[dict[str, Any]]):
    q = serializers.CharField(min_length=2, max_length=200)
    limit = serializers.IntegerField(min_value=1, max_value=10, default=5)


class GeocodePlaceSerializer(serializers.Serializer[Any]):
    label = serializers.CharField()  # type: ignore[assignment]
    lat = serializers.FloatField()
    lon = serializers.FloatField()


class RoutePlanRequestSerializer(serializers.Serializer[dict[str, Any]]):
    origin = serializers.CharField(min_length=2, max_length=255)
    destination = serializers.CharField(min_length=2, max_length=255)
    departure_time = serializers.DateTimeField()
    load_weight_lbs = serializers.IntegerField(min_value=0, max_value=200_000)
    sampling_interval_miles = serializers.ChoiceField(choices=[10, 25, 50], default=25)
    origin_lat = serializers.FloatField(
        min_value=-90.0, max_value=90.0, required=False, allow_null=True
    )
    origin_lon = serializers.FloatField(
        min_value=-180.0, max_value=180.0, required=False, allow_null=True
    )
    destination_lat = serializers.FloatField(
        min_value=-90.0, max_value=90.0, required=False, allow_null=True
    )
    destination_lon = serializers.FloatField(
        min_value=-180.0, max_value=180.0, required=False, allow_null=True
    )

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if (attrs.get("origin_lat") is None) != (attrs.get("origin_lon") is None):
            raise serializers.ValidationError(
                "origin_lat and origin_lon must both be provided or both omitted."
            )
        if (attrs.get("destination_lat") is None) != (attrs.get("destination_lon") is None):
            raise serializers.ValidationError(
                "destination_lat and destination_lon must both be provided or both omitted."
            )
        return attrs


class RouteAnalysisHistorySerializer(serializers.ModelSerializer[RouteAnalysis]):
    class Meta:
        model = RouteAnalysis
        fields = [
            "id",
            "origin_label",
            "destination_label",
            "departure_time",
            "load_weight_lbs",
            "sampling_interval_miles",
            "recommended_route_name",
            "recommended_average_risk",
            "created_at",
        ]
        read_only_fields = fields


def serialize_checkpoint(item: EvaluatedCheckpoint) -> dict[str, Any]:
    """Serialize an EvaluatedCheckpoint dataclass into a JSON-ready dictionary."""
    return {
        "index": item.checkpoint.index,
        "lat": item.checkpoint.lat,
        "lon": item.checkpoint.lon,
        "distance_from_origin_miles": item.checkpoint.distance_from_origin_miles,
        "segment_miles": item.checkpoint.segment_miles,
        "eta": item.checkpoint.eta.isoformat(),
        "weather": {
            "wind_mph": item.weather.wind_mph,
            "rain_in_hr": item.weather.rain_in_hr,
            "snow_in_hr": item.weather.snow_in_hr,
            "temperature_f": item.weather.temperature_f,
            "weather_code": item.weather.weather_code,
        },
        "risk": {
            "overall": item.risk.overall_risk.code,
            "overall_label": item.risk.overall_risk.label,
            "score": int(item.risk.overall_risk.value),
            "wind": item.risk.wind_risk.code,
            "rain": item.risk.rain_risk.code,
            "snow": item.risk.snow_risk.code,
            "load_rule_applied": item.risk.load_rule_applied,
            "reasons": list(item.risk.reasons),
        },
    }


def serialize_route(route: EvaluatedRoute) -> dict[str, Any]:
    """Serialize an EvaluatedRoute dataclass into a JSON-ready dictionary."""
    return {
        "route_id": route.route_id,
        "rank": route.rank,
        "is_recommended": route.is_recommended,
        "name": route.name,
        "eta": route.eta.isoformat(),
        "summary": {
            "total_distance_miles": route.summary.total_distance_miles,
            "duration_seconds": route.summary.duration_seconds,
            "no_travel_miles": route.summary.no_travel_miles,
            "severe_miles": route.summary.severe_miles,
            "high_miles": route.summary.high_miles,
            "moderate_miles": route.summary.moderate_miles,
            "low_miles": route.summary.low_miles,
            "average_risk_score": route.summary.average_risk_score,
            "max_risk_level": route.summary.max_risk_level.code,
        },
        "geometry": {
            "type": "LineString",
            "coordinates": [[lon, lat] for lon, lat in route.geometry],
        },
        "checkpoints": [serialize_checkpoint(cp) for cp in route.checkpoints],
    }


def serialize_route_plan_result(result: RoutePlanResult) -> dict[str, Any]:
    """Serialize a RoutePlanResult dataclass into a JSON-ready dictionary."""
    return {
        "analysis_id": result.analysis_id,
        "origin": {
            "label": result.origin.label,
            "lat": result.origin.lat,
            "lon": result.origin.lon,
        },
        "destination": {
            "label": result.destination.label,
            "lat": result.destination.lat,
            "lon": result.destination.lon,
        },
        "departure_time": result.departure_time.isoformat(),
        "load_weight_lbs": result.load_weight_lbs,
        "sampling_interval_miles": result.sampling_interval_miles,
        "recommended_route_id": result.recommended_route_id,
        "recommendation_rationale": result.recommendation_rationale,
        "routes": [serialize_route(route) for route in result.routes],
        "heatmap": {
            "points": [{"lat": p.lat, "lon": p.lon} for p in result.heatmap.points],
            "frames": [
                {
                    "hour_offset": frame.hour_offset,
                    "timestamp": frame.timestamp.isoformat(),
                    "cells": frame.cells,
                }
                for frame in result.heatmap.frames
            ],
        },
    }
