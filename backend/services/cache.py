from cachetools import TTLCache

# 10-minute coordinate cache for aggregated forecast + AQI responses
forecast_cache: TTLCache[str, dict] = TTLCache(maxsize=256, ttl=600)

# 30-minute cache for Skylix auto-briefing responses (used in Phase 3)
briefing_cache: TTLCache[str, dict] = TTLCache(maxsize=256, ttl=1800)


def normalize_coord(value: float) -> float:
    """Round coordinate to 2 decimal places (~1.1 km) and avoid -0.0 keys."""
    return round(value, 2) + 0.0


def make_forecast_key(lat: float, lon: float) -> str:
    """Build deterministic cache key for coordinate forecast lookups."""
    return f"wx:{normalize_coord(lat):.2f}:{normalize_coord(lon):.2f}"


def make_briefing_key(lat: float, lon: float, hour_key: str) -> str:
    """Build deterministic cache key for Skylix auto-briefings."""
    return f"brief:{normalize_coord(lat):.2f}:{normalize_coord(lon):.2f}:{hour_key}"
