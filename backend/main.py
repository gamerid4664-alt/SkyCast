from contextlib import asynccontextmanager
import os
from uuid import UUID

from dotenv import load_dotenv
from fastapi import FastAPI, Query, Request
from fastapi.middleware.cors import CORSMiddleware
import httpx

from models.skylix import BriefingRequest, BriefingResponse, ChatRequest, ChatResponse
from models.sync import (
    SyncMessagesAppendRequest,
    SyncPinnedCitiesRequest,
    SyncPreferencesRequest,
    SyncStateResponse,
)
from models.weather import ForecastResponse, LocationResult
from services.database import (
    append_messages,
    clear_messages,
    close_db_pool,
    get_sync_state,
    init_db_pool,
    is_db_enabled,
    replace_pinned_cities,
    upsert_preferences,
)
from services.skylix import generate_briefing, generate_chat_reply
from services.weather import fetch_forecast, search_locations

load_dotenv()

raw_origins = os.getenv(
    "CORS_ORIGINS",
    "http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:3000,http://localhost:3000",
)
allowed_origins = [origin.strip() for origin in raw_origins.split(",") if origin.strip()]


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Manage shared HTTPX async client and Neon DB pool across app lifetime."""
    await init_db_pool()
    try:
        async with httpx.AsyncClient(
            headers={"User-Agent": "Skycast/1.0 (+https://open-meteo.com)"},
            follow_redirects=True,
        ) as client:
            app.state.http_client = client
            yield
    finally:
        await close_db_pool()


app = FastAPI(
    title="Skycast & Skylix API",
    version="1.0.0",
    description="Weather & Air Quality Aggregator with Skylix AI Copilot and Neon Sync",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _has_hf_token() -> bool:
    token = os.getenv("HF_TOKEN", "").strip()
    return bool(token) and token != "hf_your_huggingface_token_here"


@app.get("/api/health")
async def health_check() -> dict[str, str | bool]:
    """Verify backend availability, Skylix LLM token status, and Neon DB status."""
    return {
        "status": "online",
        "app": "Skycast",
        "assistant": "Skylix",
        "ai_enabled": _has_hf_token(),
        "db_enabled": is_db_enabled(),
    }


@app.get("/api/search", response_model=list[LocationResult])
async def search_cities(
    request: Request,
    q: str = Query(..., min_length=2, max_length=100, description="City name or postal query"),
) -> list[LocationResult]:
    """Search global cities and regions via Open-Meteo Geocoding."""
    return await search_locations(q, request.app.state.http_client)


@app.get("/api/forecast", response_model=ForecastResponse)
async def get_forecast(
    request: Request,
    lat: float = Query(..., ge=-90.0, le=90.0, description="Latitude (-90 to 90)"),
    lon: float = Query(..., ge=-180.0, le=180.0, description="Longitude (-180 to 180)"),
) -> ForecastResponse:
    """Return normalized current weather, AQI, 24-hour trajectory, and 7-day forecast."""
    return await fetch_forecast(lat, lon, request.app.state.http_client)


@app.post("/api/skylix/briefing", response_model=BriefingResponse)
async def post_skylix_briefing(
    request: Request,
    payload: BriefingRequest,
) -> BriefingResponse:
    """Generate a single-sentence proactive summary and 3 context-aware prompt chips."""
    return await generate_briefing(payload, request.app.state.http_client)


@app.post("/api/skylix/chat", response_model=ChatResponse)
async def post_skylix_chat(
    request: Request,
    payload: ChatRequest,
) -> ChatResponse:
    """Answer natural-language user questions strictly grounded in active forecast JSON."""
    return await generate_chat_reply(payload, request.app.state.http_client)


@app.get("/api/sync/{client_id}", response_model=SyncStateResponse)
async def read_sync_state(client_id: UUID) -> SyncStateResponse:
    """Load persisted preferences, pinned cities, and Skylix history from Neon."""
    return await get_sync_state(client_id)


@app.put("/api/sync/{client_id}/preferences")
async def save_sync_preferences(
    client_id: UUID,
    payload: SyncPreferencesRequest,
) -> dict[str, bool]:
    """Upsert client unit preferences and active city into Neon."""
    await upsert_preferences(client_id, payload)
    return {"ok": True, "db_enabled": is_db_enabled()}


@app.put("/api/sync/{client_id}/pinned")
async def save_sync_pinned(
    client_id: UUID,
    payload: SyncPinnedCitiesRequest,
) -> dict[str, bool]:
    """Replace up to 5 pinned locations for a client in Neon."""
    await replace_pinned_cities(client_id, payload)
    return {"ok": True, "db_enabled": is_db_enabled()}


@app.post("/api/sync/{client_id}/messages")
async def save_sync_messages(
    client_id: UUID,
    payload: SyncMessagesAppendRequest,
) -> dict[str, bool]:
    """Append Skylix chat turns for a client in Neon."""
    await append_messages(client_id, payload)
    return {"ok": True, "db_enabled": is_db_enabled()}


@app.delete("/api/sync/{client_id}/messages")
async def delete_sync_messages(client_id: UUID) -> dict[str, bool]:
    """Clear persisted Skylix chat turns for a client in Neon."""
    await clear_messages(client_id)
    return {"ok": True, "db_enabled": is_db_enabled()}
