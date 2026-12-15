from typing import Literal

from pydantic import BaseModel, Field

from models.weather import LocationResult


class SyncPreferencesRequest(BaseModel):
    """Upsert payload for client display units and last active city."""

    temp_unit: Literal["C", "F"] = "C"
    wind_unit: Literal["kmh", "mph"] = "kmh"
    last_active_city: LocationResult | None = None


class SyncPinnedCityInput(BaseModel):
    """Single pinned location entry stored in Neon."""

    id: int = 0
    name: str = Field(..., min_length=1, max_length=120)
    region: str = Field(default="", max_length=120)
    country: str = Field(default="", max_length=120)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    timezone: str = Field(default="auto", max_length=64)
    pinned_at: str | None = None


class SyncPinnedCitiesRequest(BaseModel):
    """Replace client pinned locations (capped at 5)."""

    cities: list[SyncPinnedCityInput] = Field(default_factory=list, max_length=5)


class SyncMessageInput(BaseModel):
    """Single Skylix chat turn to persist."""

    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=4000)
    fallback_used: bool = False


class SyncMessagesAppendRequest(BaseModel):
    """Append chat turns for a client and city."""

    city_name: str = Field(..., min_length=1, max_length=120)
    messages: list[SyncMessageInput] = Field(..., min_length=1, max_length=10)


class SyncMessageOut(BaseModel):
    """Persisted Skylix chat turn returned to client."""

    id: str
    city_name: str
    role: Literal["user", "assistant"]
    content: str
    fallback_used: bool = False
    created_at: str


class SyncStateResponse(BaseModel):
    """Complete client sync state loaded from Neon PostgreSQL."""

    db_enabled: bool
    has_profile: bool = False
    temp_unit: Literal["C", "F"] = "C"
    wind_unit: Literal["kmh", "mph"] = "kmh"
    last_active_city: LocationResult | None = None
    pinned_cities: list[SyncPinnedCityInput] = Field(default_factory=list)
    messages: list[SyncMessageOut] = Field(default_factory=list)
