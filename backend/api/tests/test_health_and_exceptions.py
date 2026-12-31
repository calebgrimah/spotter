"""Tests for HealthCheckService, custom exception formatting, and /api/health/."""

from __future__ import annotations

from unittest.mock import patch

import pytest
from django.db import DatabaseError
from rest_framework.exceptions import ValidationError
from rest_framework.test import APIClient

from api.exceptions import GeocodingError, custom_exception_handler
from api.services import HealthCheckService


@pytest.mark.django_db
def test_health_check_service_healthy() -> None:
    result = HealthCheckService().check()
    assert result.status == "healthy"
    assert result.database == "ok"
    assert result.version == "1.0.0"
    assert result.timestamp is not None


@pytest.mark.django_db
def test_health_check_service_degraded_on_db_error() -> None:
    with patch("api.services.connection.cursor", side_effect=DatabaseError("db down")):
        result = HealthCheckService().check()
    assert result.status == "degraded"
    assert result.database == "unreachable"


@pytest.mark.django_db
def test_health_endpoint_returns_200() -> None:
    client = APIClient()
    response = client.get("/api/health/")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "healthy"
    assert body["database"] == "ok"
    assert "timestamp" in body


def test_custom_exception_handler_formats_domain_error() -> None:
    response = custom_exception_handler(GeocodingError("Location not found"), {})
    assert response.status_code == 400
    assert response.data == {
        "error": {
            "code": "geocoding_error",
            "message": "Location not found",
            "details": None,
        }
    }


def test_custom_exception_handler_formats_validation_error() -> None:
    response = custom_exception_handler(
        ValidationError({"origin": ["This field is required."]}), {}
    )
    assert response.status_code == 400
    assert response.data["error"]["code"] == "validation_error"
    assert response.data["error"]["message"] == "Request validation failed."
    assert "origin" in response.data["error"]["details"]


def test_custom_exception_handler_formats_unhandled_error() -> None:
    response = custom_exception_handler(RuntimeError("boom"), {})
    assert response.status_code == 500
    assert response.data == {
        "error": {
            "code": "internal_server_error",
            "message": "An unexpected internal server error occurred.",
            "details": None,
        }
    }
