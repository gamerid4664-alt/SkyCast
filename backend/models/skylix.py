from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator


class ChatMessage(BaseModel):
    """Single conversation turn in Skylix chat history."""

    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=2000)


class BriefingRequest(BaseModel):
    """Request payload for POST /api/skylix/briefing."""

    city: str = Field(..., min_length=1, max_length=160)
    weather_context: dict[str, Any] = Field(default_factory=dict)
    lat: float | None = Field(default=None, ge=-90.0, le=90.0)
    lon: float | None = Field(default=None, ge=-180.0, le=180.0)

    @field_validator("city")
    @classmethod
    def strip_city(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("city must not be blank")
        return cleaned


class BriefingResponse(BaseModel):
    """Response payload for POST /api/skylix/briefing."""

    assistant: str = "Skylix"
    briefing: str
    suggested_prompts: list[str]


class ChatRequest(BaseModel):
    """Request payload for POST /api/skylix/chat."""

    city: str = Field(..., min_length=1, max_length=160)
    message: str = Field(..., min_length=1, max_length=500)
    weather_context: dict[str, Any] = Field(default_factory=dict)
    history: list[ChatMessage] = Field(default_factory=list)

    @field_validator("city", "message")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("field must not be blank")
        return cleaned


class ChatResponse(BaseModel):
    """Response payload for POST /api/skylix/chat."""

    assistant: str = "Skylix"
    reply: str
    fallback_used: bool = False
