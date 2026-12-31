"""Read-only database query selectors with strict type hints (Interface Segregation)."""

from __future__ import annotations

from uuid import UUID

from django.db.models import QuerySet

from api.models import RouteAnalysis, User


def get_user_by_email(*, email: str) -> User | None:
    """Return a user matching the given email (case-insensitive), or None."""
    return User.objects.filter(email__iexact=email).first()


def list_recent_route_analyses(
    *, user: User | None = None, limit: int = 10
) -> QuerySet[RouteAnalysis]:
    """Return the most recent route analyses, optionally scoped to a user."""
    queryset = RouteAnalysis.objects.all()
    if user is not None and user.is_authenticated:
        queryset = queryset.filter(user=user)
    return queryset[:limit]


def get_route_analysis_by_id(*, analysis_id: UUID) -> RouteAnalysis | None:
    """Fetch a single RouteAnalysis by UUID, or None if not found."""
    return RouteAnalysis.objects.filter(id=analysis_id).first()
