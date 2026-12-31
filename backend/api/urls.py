"""URL routing for the Spotter API app."""

from django.urls import path

from api.views import (
    GeocodeSearchView,
    HealthCheckView,
    RouteHistoryView,
    RoutePlanView,
)

urlpatterns = [
    path("health/", HealthCheckView.as_view(), name="api-health"),
    path("geocode/", GeocodeSearchView.as_view(), name="api-geocode"),
    path("routes/plan/", RoutePlanView.as_view(), name="api-route-plan"),
    path("routes/history/", RouteHistoryView.as_view(), name="api-route-history"),
]
