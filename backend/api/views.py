"""Thin DRF HTTP controllers delegating all logic to services and selectors."""

from __future__ import annotations

from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from api.models import User
from api.selectors import list_recent_route_analyses
from api.serializers import (
    GeocodePlaceSerializer,
    GeocodeQuerySerializer,
    HealthStatusSerializer,
    RouteAnalysisHistorySerializer,
    RoutePlanRequestSerializer,
    serialize_route_plan_result,
)
from api.services import (
    GeocodeService,
    HealthCheckService,
    RoutePlanCommand,
    RoutePlanningService,
)


class HealthCheckView(APIView):
    """API and database health check endpoint."""

    authentication_classes: list[type] = []
    permission_classes: list[type] = []

    @extend_schema(responses={200: HealthStatusSerializer})
    def get(self, request: Request) -> Response:
        result = HealthCheckService().check()
        payload = {
            "status": result.status,
            "database": result.database,
            "version": result.version,
            "timestamp": result.timestamp,
        }
        serializer = HealthStatusSerializer(payload)
        http_status = (
            status.HTTP_200_OK
            if result.status == "healthy"
            else status.HTTP_503_SERVICE_UNAVAILABLE
        )
        return Response(serializer.data, status=http_status)


class GeocodeSearchView(APIView):
    """Search places/cities for origin and destination autocomplete."""

    @extend_schema(
        parameters=[
            OpenApiParameter(name="q", type=str, required=True),
            OpenApiParameter(name="limit", type=int, required=False),
        ],
        responses={200: GeocodePlaceSerializer(many=True)},
    )
    def get(self, request: Request) -> Response:
        query_serializer = GeocodeQuerySerializer(data=request.query_params)
        query_serializer.is_valid(raise_exception=True)
        validated = query_serializer.validated_data

        places = GeocodeService().search(
            query=validated["q"],
            limit=validated["limit"],
        )
        output = GeocodePlaceSerializer(
            [{"label": p.label, "lat": p.lat, "lon": p.lon} for p in places],
            many=True,
        )
        return Response({"results": output.data}, status=status.HTTP_200_OK)


class RoutePlanView(APIView):
    """Generate 3 weather-evaluated truck routes, recommendation, and 0-48h heatmap."""

    @extend_schema(request=RoutePlanRequestSerializer)
    def post(self, request: Request) -> Response:
        serializer = RoutePlanRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        user = request.user if isinstance(request.user, User) else None
        command = RoutePlanCommand(
            origin=data["origin"],
            destination=data["destination"],
            departure_time=data["departure_time"],
            load_weight_lbs=data["load_weight_lbs"],
            sampling_interval_miles=data["sampling_interval_miles"],
            origin_lat=data.get("origin_lat"),
            origin_lon=data.get("origin_lon"),
            destination_lat=data.get("destination_lat"),
            destination_lon=data.get("destination_lon"),
            user=user,
        )

        result = RoutePlanningService().plan_routes(command)
        return Response(serialize_route_plan_result(result), status=status.HTTP_200_OK)


class RouteHistoryView(APIView):
    """List recent route analyses."""

    @extend_schema(responses={200: RouteAnalysisHistorySerializer(many=True)})
    def get(self, request: Request) -> Response:
        user = request.user if isinstance(request.user, User) else None
        analyses = list_recent_route_analyses(user=user, limit=10)
        serializer = RouteAnalysisHistorySerializer(analyses, many=True)
        return Response({"results": serializer.data}, status=status.HTTP_200_OK)
