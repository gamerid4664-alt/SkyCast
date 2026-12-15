import asyncio
import json
import logging
from uuid import UUID

from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from psycopg_pool import ConnectionPool

from db.migrate import MIGRATION_FILE, resolve_database_url
from models.sync import (
    SyncMessageOut,
    SyncMessagesAppendRequest,
    SyncPinnedCitiesRequest,
    SyncPinnedCityInput,
    SyncPreferencesRequest,
    SyncStateResponse,
)
from models.weather import LocationResult

logger = logging.getLogger(__name__)

_pool: ConnectionPool | None = None


def _get_database_url() -> str | None:
    return resolve_database_url()


def is_db_enabled() -> bool:
    """Return True when the Neon PostgreSQL connection pool is active."""
    return _pool is not None


def _init_pool_sync() -> ConnectionPool | None:
    dsn = _get_database_url()
    if not dsn:
        logger.info("DATABASE_URL not set; running without Neon persistence.")
        return None

    pool = ConnectionPool(conninfo=dsn, min_size=1, max_size=5, timeout=10.0, open=True)
    sql = MIGRATION_FILE.read_text(encoding="utf-8")
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute(sql)
        conn.commit()
    logger.info("Connected to Neon PostgreSQL and verified schema.")
    return pool


async def init_db_pool() -> None:
    """Initialize Neon connection pool and verify schema on application startup."""
    global _pool
    try:
        _pool = await asyncio.to_thread(_init_pool_sync)
    except Exception as exc:
        logger.warning("Neon DB initialization failed, falling back to stateless mode: %r", exc)
        _pool = None


async def close_db_pool() -> None:
    """Close Neon connection pool cleanly on shutdown."""
    global _pool
    if _pool is not None:
        pool = _pool
        _pool = None
        await asyncio.to_thread(pool.close)


def _ensure_profile_row(cur, client_id: UUID) -> None:
    cur.execute(
        """
        INSERT INTO public.user_profiles (client_id)
        VALUES (%s)
        ON CONFLICT (client_id) DO NOTHING
        """,
        (client_id,),
    )


def _get_sync_state_sync(client_id: UUID) -> SyncStateResponse:
    if _pool is None:
        return SyncStateResponse(db_enabled=False)

    with _pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """
                SELECT temp_unit, wind_unit, last_active_city
                FROM public.user_profiles
                WHERE client_id = %s
                """,
                (client_id,),
            )
            profile = cur.fetchone()
            if not profile:
                return SyncStateResponse(db_enabled=True, has_profile=False)

            cur.execute(
                """
                SELECT city_id, city_name, region, country, latitude, longitude, timezone, created_at
                FROM public.pinned_locations
                WHERE client_id = %s
                ORDER BY sort_order ASC, created_at ASC
                LIMIT 5
                """,
                (client_id,),
            )
            pinned_rows = cur.fetchall()

            cur.execute(
                """
                SELECT id, city_name, role, content, fallback_used, created_at
                FROM public.skylix_messages
                WHERE client_id = %s
                ORDER BY created_at DESC
                LIMIT 50
                """,
                (client_id,),
            )
            msg_rows = list(reversed(cur.fetchall()))

    raw_city = profile.get("last_active_city")
    if isinstance(raw_city, str):
        raw_city = json.loads(raw_city)
    last_city = LocationResult(**raw_city) if isinstance(raw_city, dict) else None

    pinned = [
        SyncPinnedCityInput(
            id=int(row["city_id"] or 0),
            name=row["city_name"],
            region=row["region"],
            country=row["country"],
            latitude=float(row["latitude"]),
            longitude=float(row["longitude"]),
            timezone=row["timezone"],
            pinned_at=row["created_at"].isoformat(),
        )
        for row in pinned_rows
    ]

    messages = [
        SyncMessageOut(
            id=str(row["id"]),
            city_name=row["city_name"],
            role=row["role"],
            content=row["content"],
            fallback_used=bool(row["fallback_used"]),
            created_at=row["created_at"].isoformat(),
        )
        for row in msg_rows
    ]

    return SyncStateResponse(
        db_enabled=True,
        has_profile=True,
        temp_unit=profile["temp_unit"],
        wind_unit=profile["wind_unit"],
        last_active_city=last_city,
        pinned_cities=pinned,
        messages=messages,
    )


def _upsert_preferences_sync(client_id: UUID, payload: SyncPreferencesRequest) -> None:
    if _pool is None:
        return
    city_json = Jsonb(payload.last_active_city.model_dump()) if payload.last_active_city else None
    with _pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO public.user_profiles (client_id, temp_unit, wind_unit, last_active_city, updated_at)
                VALUES (%s, %s, %s, %s, NOW())
                ON CONFLICT (client_id) DO UPDATE SET
                    temp_unit = EXCLUDED.temp_unit,
                    wind_unit = EXCLUDED.wind_unit,
                    last_active_city = COALESCE(EXCLUDED.last_active_city, public.user_profiles.last_active_city),
                    updated_at = NOW()
                """,
                (client_id, payload.temp_unit, payload.wind_unit, city_json),
            )
        conn.commit()


def _replace_pinned_cities_sync(client_id: UUID, payload: SyncPinnedCitiesRequest) -> None:
    if _pool is None:
        return
    with _pool.connection() as conn:
        with conn.cursor() as cur:
            _ensure_profile_row(cur, client_id)
            cur.execute("DELETE FROM public.pinned_locations WHERE client_id = %s", (client_id,))
            for idx, city in enumerate(payload.cities[:5]):
                cur.execute(
                    """
                    INSERT INTO public.pinned_locations (
                        client_id, city_id, city_name, region, country,
                        latitude, longitude, timezone, sort_order
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (client_id, latitude, longitude) DO UPDATE SET
                        sort_order = EXCLUDED.sort_order,
                        city_name = EXCLUDED.city_name
                    """,
                    (
                        client_id,
                        city.id,
                        city.name,
                        city.region,
                        city.country,
                        round(city.latitude, 4),
                        round(city.longitude, 4),
                        city.timezone,
                        idx,
                    ),
                )
        conn.commit()


def _append_messages_sync(client_id: UUID, payload: SyncMessagesAppendRequest) -> None:
    if _pool is None:
        return
    with _pool.connection() as conn:
        with conn.cursor() as cur:
            _ensure_profile_row(cur, client_id)
            for msg in payload.messages:
                cur.execute(
                    """
                    INSERT INTO public.skylix_messages (client_id, city_name, role, content, fallback_used)
                    VALUES (%s, %s, %s, %s, %s)
                    """,
                    (client_id, payload.city_name, msg.role, msg.content, msg.fallback_used),
                )
        conn.commit()


def _clear_messages_sync(client_id: UUID) -> None:
    if _pool is None:
        return
    with _pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM public.skylix_messages WHERE client_id = %s", (client_id,))
        conn.commit()


async def get_sync_state(client_id: UUID) -> SyncStateResponse:
    return await asyncio.to_thread(_get_sync_state_sync, client_id)


async def upsert_preferences(client_id: UUID, payload: SyncPreferencesRequest) -> None:
    await asyncio.to_thread(_upsert_preferences_sync, client_id, payload)


async def replace_pinned_cities(client_id: UUID, payload: SyncPinnedCitiesRequest) -> None:
    await asyncio.to_thread(_replace_pinned_cities_sync, client_id, payload)


async def append_messages(client_id: UUID, payload: SyncMessagesAppendRequest) -> None:
    await asyncio.to_thread(_append_messages_sync, client_id, payload)


async def clear_messages(client_id: UUID) -> None:
    await asyncio.to_thread(_clear_messages_sync, client_id)
