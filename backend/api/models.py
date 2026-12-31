"""Pure domain models and database constraints (Single Responsibility Principle)."""

from __future__ import annotations

import uuid
from typing import Any, ClassVar

from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class UserManager(BaseUserManager["User"]):
    """Custom manager using email as the unique authentication identifier."""

    def create_user(
        self, email: str, password: str | None = None, **extra_fields: Any
    ) -> User:
        if not email:
            raise ValueError("An email address is required.")
        normalized_email = self.normalize_email(email)
        extra_fields.setdefault("username", normalized_email)
        user = self.model(email=normalized_email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(
        self, email: str, password: str | None = None, **extra_fields: Any
    ) -> User:
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)

        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser must have is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser must have is_superuser=True.")
        return self.create_user(email=email, password=password, **extra_fields)


class User(AbstractUser):
    """Custom User model using email as the primary identifier."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True, db_index=True)
    username = models.CharField(max_length=150, blank=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS: ClassVar[list[str]] = []

    objects: ClassVar[UserManager] = UserManager()  # type: ignore[assignment]

    class Meta:
        ordering = ["-date_joined"]

    def __str__(self) -> str:
        return self.email


class RouteAnalysis(models.Model):
    """Persisted record of a completed weather-aware truck route analysis."""

    class SamplingInterval(models.IntegerChoices):
        TEN_MILES = 10, "10 miles"
        TWENTY_FIVE_MILES = 25, "25 miles"
        FIFTY_MILES = 50, "50 miles"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="route_analyses",
    )
    origin_label = models.CharField(max_length=255)
    origin_lat = models.FloatField()
    origin_lon = models.FloatField()
    destination_label = models.CharField(max_length=255)
    destination_lat = models.FloatField()
    destination_lon = models.FloatField()
    departure_time = models.DateTimeField()
    load_weight_lbs = models.PositiveIntegerField(
        validators=[MinValueValidator(0), MaxValueValidator(200_000)]
    )
    sampling_interval_miles = models.PositiveSmallIntegerField(
        choices=SamplingInterval.choices,
        default=SamplingInterval.TWENTY_FIVE_MILES,
    )
    recommended_route_name = models.CharField(max_length=255, blank=True)
    recommended_average_risk = models.FloatField(default=0.0)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["-created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.origin_label} -> {self.destination_label} ({self.load_weight_lbs} lb)"
