"""Django admin registrations for Spotter domain models."""

from __future__ import annotations

from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from api.models import RouteAnalysis, User


@admin.register(User)
class UserAdmin(BaseUserAdmin):  # type: ignore[type-arg]
    ordering = ("email",)
    list_display = ("email", "first_name", "last_name", "is_staff", "is_active")
    search_fields = ("email", "first_name", "last_name")


@admin.register(RouteAnalysis)
class RouteAnalysisAdmin(admin.ModelAdmin):  # type: ignore[type-arg]
    list_display = (
        "id",
        "origin_label",
        "destination_label",
        "load_weight_lbs",
        "sampling_interval_miles",
        "recommended_route_name",
        "created_at",
    )
    list_filter = ("sampling_interval_miles", "created_at")
    search_fields = ("origin_label", "destination_label")
    readonly_fields = ("created_at",)
