"""Custom domain exceptions and global DRF exception handler."""

from __future__ import annotations

import logging
from typing import Any

from rest_framework import status
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger(__name__)


class DomainError(Exception):
    """Base exception for application-level domain errors."""

    code: str = "domain_error"
    status_code: int = status.HTTP_400_BAD_REQUEST

    def __init__(self, message: str, details: Any = None, code: str | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.details = details
        if code:
            self.code = code


class GeocodingError(DomainError):
    """Raised when an origin or destination cannot be geocoded."""

    code = "geocoding_error"
    status_code = status.HTTP_400_BAD_REQUEST


class RoutingError(DomainError):
    """Raised when no drivable routes can be computed."""

    code = "routing_error"
    status_code = status.HTTP_502_BAD_GATEWAY


class ExternalServiceError(DomainError):
    """Raised when an upstream third-party provider fails."""

    code = "external_service_error"
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE


def _build_error_envelope(
    *, code: str, message: str, details: Any = None
) -> dict[str, dict[str, Any]]:
    return {
        "error": {
            "code": code,
            "message": message,
            "details": details,
        }
    }


def custom_exception_handler(exc: Exception, context: dict[str, Any]) -> Response:
    """Return a consistent JSON error envelope for all API exceptions."""
    if isinstance(exc, DomainError):
        return Response(
            _build_error_envelope(
                code=exc.code,
                message=exc.message,
                details=exc.details,
            ),
            status=exc.status_code,
        )

    response = exception_handler(exc, context)
    if response is not None:
        if isinstance(exc, ValidationError):
            code = "validation_error"
            message = "Request validation failed."
            details = response.data
        elif isinstance(exc, APIException):
            default_code = getattr(exc, "default_code", "api_error")
            code = str(default_code)
            detail = response.data.get("detail") if isinstance(response.data, dict) else None
            message = str(detail) if detail is not None else str(exc.detail)
            details = response.data if not isinstance(detail, str) else None
        else:
            code = "api_error"
            message = "An API error occurred."
            details = response.data

        response.data = _build_error_envelope(code=code, message=message, details=details)
        return response

    logger.exception("Unhandled exception in API view", exc_info=exc)
    return Response(
        _build_error_envelope(
            code="internal_server_error",
            message="An unexpected internal server error occurred.",
            details=None,
        ),
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )
