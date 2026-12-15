import asyncio
import logging
from typing import Any

import httpx
from fastapi import HTTPException

from models.weather import (
    AirQuality,
    CurrentWeather,
    DailyForecast,
    ForecastResponse,
    HourlyForecast,
    LocationResult,
)
from services.cache import forecast_cache, make_forecast_key

logger = logging.getLogger(__name__)

GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
AIR_QUALITY_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"

REQUEST_TIMEOUT = 15.0

WMO_WEATHER_MAP: dict[int, tuple[str, str, str]] = {
    0: ("Clear sky", "sun", "moon"),
    1: ("Mainly clear", "cloud-sun", "cloud-moon"),
    2: ("Partly cloudy", "cloud-sun", "cloud-moon"),
    3: ("Overcast", "cloud", "cloud"),
    45: ("Fog", "cloud-fog", "cloud-fog"),
    48: ("Depositing rime fog", "cloud-fog", "cloud-fog"),
    51: ("Light drizzle", "cloud-drizzle", "cloud-drizzle"),
    53: ("Moderate drizzle", "cloud-drizzle", "cloud-drizzle"),
    55: ("Dense drizzle", "cloud-drizzle", "cloud-drizzle"),
    56: ("Light freezing drizzle", "cloud-drizzle", "cloud-drizzle"),
    57: ("Dense freezing drizzle", "cloud-drizzle", "cloud-drizzle"),
    61: ("Slight rain", "cloud-rain", "cloud-rain"),
    63: ("Moderate rain", "cloud-rain", "cloud-rain"),
    65: ("Heavy rain", "cloud-rain", "cloud-rain"),
    66: ("Light freezing rain", "cloud-rain", "cloud-rain"),
    67: ("Heavy freezing rain", "cloud-rain", "cloud-rain"),
    71: ("Slight snow", "cloud-snow", "cloud-snow"),
    73: ("Moderate snow", "cloud-snow", "cloud-snow"),
    75: ("Heavy snow", "cloud-snow", "cloud-snow"),
    77: ("Snow grains", "cloud-snow", "cloud-snow"),
    80: ("Slight rain showers", "cloud-rain", "cloud-rain"),
    81: ("Moderate rain showers", "cloud-rain", "cloud-rain"),
    82: ("Violent rain showers", "cloud-rain", "cloud-rain"),
    85: ("Slight snow showers", "cloud-snow", "cloud-snow"),
    86: ("Heavy snow showers", "cloud-snow", "cloud-snow"),
    95: ("Thunderstorm", "cloud-lightning", "cloud-lightning"),
    96: ("Thunderstorm with slight hail", "cloud-lightning", "cloud-lightning"),
    99: ("Thunderstorm with heavy hail", "cloud-lightning", "cloud-lightning"),
}


def normalize_wmo_code(weather_code: int, is_day: int = 1) -> tuple[str, str]:
    """Map WMO weather code + day/night flag to a (condition, icon) pair."""
    entry = WMO_WEATHER_MAP.get(weather_code)
    if entry is None:
        return ("Unknown", "cloud")
    label, day_icon, night_icon = entry
    return (label, day_icon if is_day == 1 else night_icon)


def get_aqi_category(us_aqi: int | None) -> str:
    """Return US EPA Air Quality Index category label."""
    if us_aqi is None:
        return "Unavailable"
    if us_aqi <= 50:
        return "Good"
    if us_aqi <= 100:
        return "Moderate"
    if us_aqi <= 150:
        return "Unhealthy for Sensitive Groups"
    if us_aqi <= 200:
        return "Unhealthy"
    if us_aqi <= 300:
        return "Very Unhealthy"
    return "Hazardous"


def _find_hourly_start_index(times: list[str], current_time: str) -> int:
    """Find the first hourly index at or after the current local hour."""
    if not times or len(current_time) < 13:
        return 0
    current_hour_prefix = f"{current_time[:13]}:00"
    for idx, t in enumerate(times):
        if t >= current_hour_prefix:
            return idx
    return 0


def _build_air_quality(raw_aqi: dict[str, Any] | None) -> AirQuality | None:
    """Normalize Open-Meteo Air Quality payload, or return None if unavailable."""
    if not raw_aqi:
        return None
    current = raw_aqi.get("current")
    if not isinstance(current, dict):
        return None

    raw_us_aqi = current.get("us_aqi")
    us_aqi = int(round(raw_us_aqi)) if raw_us_aqi is not None else None
    pm2_5 = round(float(current["pm2_5"]), 1) if current.get("pm2_5") is not None else None
    pm10 = round(float(current["pm10"]), 1) if current.get("pm10") is not None else None

    return AirQuality(
        us_aqi=us_aqi,
        category=get_aqi_category(us_aqi),
        pm2_5=pm2_5,
        pm10=pm10,
    )


async def search_locations(query: str, client: httpx.AsyncClient) -> list[LocationResult]:
    """Search global cities and regions via Open-Meteo Geocoding API."""
    try:
        response = await client.get(
            GEOCODING_URL,
            params={
                "name": query.strip(),
                "count": 8,
                "language": "en",
                "format": "json",
            },
            timeout=REQUEST_TIMEOUT,
        )
        response.raise_for_status()
        payload = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(
            status_code=502,
            detail="Upstream geocoding service unavailable",
        ) from exc

    results = payload.get("results") or []
    return [
        LocationResult(
            id=int(item["id"]),
            name=str(item.get("name", "")),
            region=str(item.get("admin1") or ""),
            country=str(item.get("country") or ""),
            latitude=float(item["latitude"]),
            longitude=float(item["longitude"]),
            timezone=str(item.get("timezone") or "auto"),
        )
        for item in results
    ]


async def _get_json(
    client: httpx.AsyncClient, url: str, params: dict[str, Any]
) -> dict[str, Any]:
    response = await client.get(url, params=params, timeout=REQUEST_TIMEOUT)
    response.raise_for_status()
    return response.json()


async def fetch_forecast(
    lat: float, lon: float, client: httpx.AsyncClient
) -> ForecastResponse:
    """Fetch and normalize weather + AQI concurrently, with 10-minute TTL cache."""
    cache_key = make_forecast_key(lat, lon)
    cached_payload = forecast_cache.get(cache_key)
    if cached_payload is not None:
        return ForecastResponse(**{**cached_payload, "cached": True})

    wx_params = {
        "latitude": lat,
        "longitude": lon,
        "timezone": "auto",
        "current": (
            "temperature_2m,apparent_temperature,relative_humidity_2m,"
            "wind_speed_10m,wind_direction_10m,visibility,is_day,weather_code"
        ),
        "hourly": "temperature_2m,precipitation_probability,weather_code,is_day",
        "daily": (
            "weather_code,temperature_2m_max,temperature_2m_min,"
            "uv_index_max,precipitation_probability_max,sunrise,sunset"
        ),
        "forecast_days": 7,
    }
    aqi_params = {
        "latitude": lat,
        "longitude": lon,
        "timezone": "auto",
        "current": "us_aqi,pm2_5,pm10",
    }

    wx_result, aqi_result = await asyncio.gather(
        _get_json(client, FORECAST_URL, wx_params),
        _get_json(client, AIR_QUALITY_URL, aqi_params),
        return_exceptions=True,
    )

    if isinstance(wx_result, Exception):
        logger.warning("Open-Meteo forecast request failed for (%s, %s): %r", lat, lon, wx_result)
        raise HTTPException(
            status_code=502,
            detail="Upstream weather forecast service unavailable",
        ) from wx_result

    raw_current = wx_result.get("current") or {}
    current_is_day = int(raw_current.get("is_day", 1))
    current_code = int(raw_current.get("weather_code", 0))
    current_condition, current_icon = normalize_wmo_code(current_code, current_is_day)

    raw_visibility = raw_current.get("visibility")
    raw_wind_dir = raw_current.get("wind_direction_10m")

    current = CurrentWeather(
        time=str(raw_current.get("time", "")),
        temperature_2m=round(float(raw_current.get("temperature_2m", 0.0)), 1),
        apparent_temperature=round(float(raw_current.get("apparent_temperature", 0.0)), 1),
        relative_humidity_2m=int(round(float(raw_current.get("relative_humidity_2m", 0)))),
        wind_speed_10m=round(float(raw_current.get("wind_speed_10m", 0.0)), 1),
        wind_direction_10m=int(round(float(raw_wind_dir))) if raw_wind_dir is not None else None,
        visibility=int(round(float(raw_visibility))) if raw_visibility is not None else None,
        is_day=current_is_day,
        weather_code=current_code,
        condition=current_condition,
        icon=current_icon,
    )

    raw_hourly = wx_result.get("hourly") or {}
    h_times: list[str] = raw_hourly.get("time") or []
    h_temps: list[Any] = raw_hourly.get("temperature_2m") or []
    h_rain: list[Any] = raw_hourly.get("precipitation_probability") or []
    h_codes: list[Any] = raw_hourly.get("weather_code") or []
    h_is_day: list[Any] = raw_hourly.get("is_day") or []

    start_idx = _find_hourly_start_index(h_times, current.time)
    end_idx = min(start_idx + 24, len(h_times))

    hourly: list[HourlyForecast] = []
    for idx in range(start_idx, end_idx):
        code = int(h_codes[idx]) if idx < len(h_codes) and h_codes[idx] is not None else 0
        is_day_val = int(h_is_day[idx]) if idx < len(h_is_day) and h_is_day[idx] is not None else 1
        condition, icon = normalize_wmo_code(code, is_day_val)
        temp_val = float(h_temps[idx]) if idx < len(h_temps) and h_temps[idx] is not None else 0.0
        rain_val = int(round(float(h_rain[idx]))) if idx < len(h_rain) and h_rain[idx] is not None else 0
        hourly.append(
            HourlyForecast(
                time=str(h_times[idx]),
                temp=round(temp_val, 1),
                rain_prob=rain_val,
                condition=condition,
                icon=icon,
            )
        )

    raw_daily = wx_result.get("daily") or {}
    d_dates: list[str] = raw_daily.get("time") or []
    d_max: list[Any] = raw_daily.get("temperature_2m_max") or []
    d_min: list[Any] = raw_daily.get("temperature_2m_min") or []
    d_uv: list[Any] = raw_daily.get("uv_index_max") or []
    d_rain: list[Any] = raw_daily.get("precipitation_probability_max") or []
    d_sunrise: list[str] = raw_daily.get("sunrise") or []
    d_sunset: list[str] = raw_daily.get("sunset") or []
    d_codes: list[Any] = raw_daily.get("weather_code") or []

    daily: list[DailyForecast] = []
    for idx in range(min(7, len(d_dates))):
        code = int(d_codes[idx]) if idx < len(d_codes) and d_codes[idx] is not None else 0
        condition, icon = normalize_wmo_code(code, 1)
        daily.append(
            DailyForecast(
                date=str(d_dates[idx]),
                temp_max=round(float(d_max[idx]), 1) if idx < len(d_max) and d_max[idx] is not None else 0.0,
                temp_min=round(float(d_min[idx]), 1) if idx < len(d_min) and d_min[idx] is not None else 0.0,
                uv_max=round(float(d_uv[idx]), 1) if idx < len(d_uv) and d_uv[idx] is not None else 0.0,
                rain_prob_max=int(round(float(d_rain[idx]))) if idx < len(d_rain) and d_rain[idx] is not None else 0,
                sunrise=str(d_sunrise[idx]) if idx < len(d_sunrise) else "",
                sunset=str(d_sunset[idx]) if idx < len(d_sunset) else "",
                condition=condition,
                icon=icon,
            )
        )

    if isinstance(aqi_result, Exception):
        logger.warning("Open-Meteo AQI degraded to null for (%s, %s): %r", lat, lon, aqi_result)
        aqi = None
    else:
        aqi = _build_air_quality(aqi_result)

    forecast = ForecastResponse(
        timezone=str(wx_result.get("timezone") or "auto"),
        cached=False,
        current=current,
        aqi=aqi,
        hourly=hourly,
        daily=daily,
    )
    forecast_cache[cache_key] = forecast.model_dump()
    return forecast
