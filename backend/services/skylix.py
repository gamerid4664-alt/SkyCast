from datetime import datetime, timezone
import json
import logging
import os
from typing import Any

import httpx

from models.skylix import BriefingRequest, BriefingResponse, ChatRequest, ChatResponse
from services.cache import briefing_cache, make_briefing_key

logger = logging.getLogger(__name__)

HF_ROUTER_URL = "https://router.huggingface.co/v1/chat/completions"
HF_MODEL = "Qwen/Qwen2.5-7B-Instruct"
LLM_TIMEOUT_SECONDS = 15.0
MAX_HISTORY_TURNS = 6

WEATHER_KEYWORDS = {
    "weather", "forecast", "temp", "temperature", "hot", "cold", "warm", "cool",
    "humid", "humidity", "rain", "umbrella", "storm", "thunder", "wind", "breeze",
    "uv", "sun", "sunrise", "sunset", "sunscreen", "aqi", "air", "pm2", "smoke",
    "fog", "snow", "cloud", "cloudy", "clear", "sky", "run", "walk", "bike",
    "cycling", "hike", "outdoor", "outside", "picnic", "commute", "drive",
    "visibility", "wear", "pack", "jacket", "coat", "layer", "today", "tonight",
    "tomorrow", "week", "evening", "morning", "afternoon", "weekend", "hour",
}

DEFAULT_CHIPS = [
    "Best time for an evening walk?",
    "Do I need sun protection today?",
    "Will it rain later tonight?",
    "What's the 7-day outlook?",
]


def _get_hf_token() -> str | None:
    token = os.getenv("HF_TOKEN", "").strip()
    if not token or token == "hf_your_huggingface_token_here":
        return None
    return token


def trim_weather_context(raw: dict[str, Any]) -> dict[str, Any]:
    """Keep only bounded telemetry keys to minimize prompt size and latency."""
    trimmed: dict[str, Any] = {}
    if "timezone" in raw:
        trimmed["timezone"] = raw["timezone"]
    if isinstance(raw.get("current"), dict):
        trimmed["current"] = raw["current"]
    if isinstance(raw.get("aqi"), dict):
        trimmed["aqi"] = raw["aqi"]
    if isinstance(raw.get("hourly"), list):
        trimmed["hourly"] = raw["hourly"][:24]
    if isinstance(raw.get("daily"), list):
        trimmed["daily"] = raw["daily"][:7]
    return trimmed


def generate_dynamic_chips(weather_context: dict[str, Any]) -> list[str]:
    """Generate 3 context-aware quick-prompt chips from live weather thresholds."""
    current = weather_context.get("current") or {}
    aqi = weather_context.get("aqi") or {}
    hourly = weather_context.get("hourly") or []
    daily = weather_context.get("daily") or []

    today = daily[0] if daily and isinstance(daily[0], dict) else {}
    hourly_rain_max = max(
        (int(h.get("rain_prob", 0)) for h in hourly if isinstance(h, dict) and h.get("rain_prob") is not None),
        default=0,
    )
    daily_rain_max = int(today.get("rain_prob_max") or 0)
    peak_rain = max(hourly_rain_max, daily_rain_max)

    uv_max = float(today.get("uv_max") or 0.0)
    us_aqi = aqi.get("us_aqi")
    wind_speed = float(current.get("wind_speed_10m") or 0.0)
    temp = current.get("temperature_2m")
    apparent_temp = current.get("apparent_temperature")

    candidates: list[str] = []
    if peak_rain >= 50:
        candidates.append("When will the rain peak?")
    elif peak_rain >= 20:
        candidates.append("Will it rain later tonight?")

    if uv_max >= 7.0:
        candidates.append("Safe UV hours for a run?")
    if us_aqi is not None and int(us_aqi) >= 100:
        candidates.append("Is air quality safe for outdoor exercise?")
    if wind_speed >= 25.0:
        candidates.append("How windy will it get today?")
    if (apparent_temp is not None and float(apparent_temp) >= 33.0) or (temp is not None and float(temp) >= 32.0):
        candidates.append("Best time for an evening walk?")
    elif temp is not None and float(temp) <= 10.0:
        candidates.append("What layers should I wear today?")

    selected: list[str] = []
    for chip in [*candidates, *DEFAULT_CHIPS]:
        if chip not in selected:
            selected.append(chip)
        if len(selected) == 3:
            break
    return selected


def build_system_prompt(city: str, trimmed_context: dict[str, Any], mode: str = "chat") -> str:
    """Construct strict telemetry-grounded system prompt for Skylix."""
    context_json = json.dumps(trimmed_context, separators=(",", ":"), ensure_ascii=False)
    if mode == "briefing":
        return (
            "You are Skylix, Skycast's built-in weather telemetry copilot. "
            f"Active location: {city}. "
            "Write exactly ONE concise, practical sentence summarizing the current weather and the most "
            "important near-term factor (rain risk, UV, heat/cold, wind, or AQI) using ONLY the JSON below. "
            "Do not invent metrics that are absent from the JSON.\n"
            f"Telemetry JSON: {context_json}"
        )

    return (
        "You are Skylix, Skycast's built-in weather and air quality assistant. "
        f"Active location: {city}. "
        "Rules:\n"
        "1. Answer strictly using the Telemetry JSON below. Never fabricate numbers or dates.\n"
        "2. Keep replies concise (2-4 sentences), actionable, and natural.\n"
        "3. If a user asks about topics unrelated to weather, air quality, clothing, commute, or outdoor/travel planning "
        f"for {city}, politely decline and steer them back to {city}'s forecast.\n"
        f"Telemetry JSON: {context_json}"
    )


def _deterministic_briefing(city: str, context: dict[str, Any]) -> str:
    """Rule-based 1-sentence briefing fallback when HF_TOKEN is absent or LLM fails."""
    current = context.get("current") or {}
    aqi = context.get("aqi") or {}
    hourly = context.get("hourly") or []
    daily = context.get("daily") or []
    today = daily[0] if daily and isinstance(daily[0], dict) else {}

    temp = current.get("temperature_2m")
    feels = current.get("apparent_temperature")
    condition = str(current.get("condition") or "current conditions").lower()
    wind = current.get("wind_speed_10m")

    rain_max = int(today.get("rain_prob_max") or 0)
    hourly_rain_max = max(
        (int(h.get("rain_prob", 0)) for h in hourly if isinstance(h, dict) and h.get("rain_prob") is not None),
        default=0,
    )
    peak_rain = max(rain_max, hourly_rain_max)
    uv_max = today.get("uv_max")
    us_aqi = aqi.get("us_aqi")

    lead = f"In {city}, it's {round(float(temp))}°C" if temp is not None else f"In {city}, expect {condition}"
    if temp is not None:
        lead += f", {condition}"
    if feels is not None and temp is not None and abs(float(feels) - float(temp)) >= 2.5:
        lead += f" (feels like {round(float(feels))}°C)"

    if peak_rain >= 50:
        advice = f"—pack rain gear with up to a {peak_rain}% chance of rain."
    elif us_aqi is not None and int(us_aqi) > 100:
        advice = f"—air quality is elevated (US AQI {int(us_aqi)}), so consider lighter outdoor exertion."
    elif uv_max is not None and float(uv_max) >= 7:
        advice = f"—UV peaks at {float(uv_max):.1f}, so sunglasses and sunscreen are smart midday."
    elif wind is not None and float(wind) >= 25:
        advice = f"—expect breezy conditions around {round(float(wind))} km/h."
    else:
        advice = "—conditions look steady for outdoor plans today."

    return f"{lead}{advice}"


def _format_hour_label(iso_time: str) -> str:
    return iso_time[11:16] if len(iso_time) >= 16 else iso_time


def _deterministic_chat_reply(city: str, message: str, context: dict[str, Any]) -> str:
    """Telemetry-grounded rule-based reply when HF_TOKEN is missing or LLM times out."""
    lower = message.lower()
    tokens = {word.strip("?!.,'\"") for word in lower.split()}

    current = context.get("current") or {}
    aqi = context.get("aqi") or {}
    hourly = [h for h in (context.get("hourly") or []) if isinstance(h, dict)]
    daily = [d for d in (context.get("daily") or []) if isinstance(d, dict)]
    today = daily[0] if daily else {}

    if not any(kw in lower for kw in WEATHER_KEYWORDS) and not (tokens & WEATHER_KEYWORDS):
        return (
            f"I'm Skylix, Skycast's weather copilot—I can only help with {city}'s forecast, "
            "air quality, clothing, and outdoor planning. Try asking about rain risk, UV levels, or the best time to head out."
        )

    parts: list[str] = []
    temp = current.get("temperature_2m")
    feels = current.get("apparent_temperature")
    condition = current.get("condition")
    humidity = current.get("relative_humidity_2m")
    wind = current.get("wind_speed_10m")
    us_aqi = aqi.get("us_aqi")
    aqi_cat = aqi.get("category")

    if any(w in lower for w in ("rain", "umbrella", "shower", "wet", "storm")):
        peak_h = max(hourly, key=lambda h: int(h.get("rain_prob") or 0), default=None)
        rain_max = today.get("rain_prob_max")
        if peak_h and peak_h.get("rain_prob") is not None:
            parts.append(
                f"In {city}, rain probability peaks around {_format_hour_label(str(peak_h.get('time', '')))} "
                f"at {int(peak_h['rain_prob'])}%."
            )
        elif rain_max is not None:
            parts.append(f"Today's peak rain probability in {city} is {int(rain_max)}%.")
        if condition:
            parts.append(f"Current sky conditions are {str(condition).lower()}.")

    elif any(w in lower for w in ("aqi", "air", "breath", "pm2", "pollution")):
        if us_aqi is not None:
            detail = f"Current air quality in {city} is {aqi_cat} (US AQI {int(us_aqi)}"
            if aqi.get("pm2_5") is not None:
                detail += f", PM2.5 {aqi['pm2_5']} µg/m³"
            detail += ")."
            parts.append(detail)
        else:
            parts.append(f"Air quality telemetry is currently unavailable for {city}.")

    elif any(w in lower for w in ("uv", "sun", "sunscreen", "sunrise", "sunset")):
        uv_max = today.get("uv_max")
        sunrise = _format_hour_label(str(today.get("sunrise", "")))
        sunset = _format_hour_label(str(today.get("sunset", "")))
        if uv_max is not None:
            parts.append(f"Today's max UV index in {city} is {float(uv_max):.1f}.")
        if sunrise and sunset:
            parts.append(f"Sunrise is at {sunrise} and sunset is at {sunset}.")

    elif any(w in lower for w in ("week", "7-day", "7 day", "tomorrow", "outlook")):
        if len(daily) >= 2:
            tmrw = daily[1]
            parts.append(
                f"Tomorrow in {city} looks {str(tmrw.get('condition', '')).lower()} "
                f"with a high of {tmrw.get('temp_max')}°C, low of {tmrw.get('temp_min')}°C, "
                f"and {tmrw.get('rain_prob_max')}% max rain chance."
            )
        if daily:
            week_min = min((d.get("temp_min") for d in daily if d.get("temp_min") is not None), default=None)
            week_max = max((d.get("temp_max") for d in daily if d.get("temp_max") is not None), default=None)
            if week_min is not None and week_max is not None:
                parts.append(f"Across the 7-day outlook, temperatures range from {week_min}°C to {week_max}°C.")

    elif any(w in lower for w in ("run", "walk", "bike", "cycling", "exercise", "outdoor", "evening")):
        evening_hours = [
            h for h in hourly
            if isinstance(h.get("time"), str) and "T17:" <= h["time"][10:14] <= "T20:"
        ]
        target = evening_hours[0] if evening_hours else (hourly[0] if hourly else None)
        if target:
            parts.append(
                f"Around {_format_hour_label(str(target.get('time', '')))} in {city}, expect "
                f"{target.get('temp')}°C ({str(target.get('condition', '')).lower()}) "
                f"with a {int(target.get('rain_prob') or 0)}% rain chance."
            )
        if us_aqi is not None:
            parts.append(f"Air quality is {aqi_cat} (AQI {int(us_aqi)}).")
        if humidity is not None:
            parts.append(f"Humidity is {humidity}%, so hydrate accordingly.")

    if not parts:
        summary_bits: list[str] = []
        if temp is not None:
            summary_bits.append(f"{temp}°C")
        if feels is not None:
            summary_bits.append(f"feels like {feels}°C")
        if condition:
            summary_bits.append(str(condition).lower())
        summary = ", ".join(summary_bits) if summary_bits else "live conditions"
        parts.append(f"Right now in {city}: {summary}.")
        if humidity is not None and wind is not None:
            parts.append(f"Humidity is {humidity}% with {wind} km/h winds.")
        if us_aqi is not None:
            parts.append(f"Air quality is {aqi_cat} (US AQI {int(us_aqi)}).")

    return " ".join(parts)


async def _call_huggingface(
    messages: list[dict[str, str]],
    client: httpx.AsyncClient,
    max_tokens: int,
    temperature: float,
) -> str | None:
    """Query Hugging Face Inference Router with strict 15s timeout."""
    token = _get_hf_token()
    if not token:
        return None

    try:
        response = await client.post(
            HF_ROUTER_URL,
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
            },
            json={
                "model": HF_MODEL,
                "messages": messages,
                "max_tokens": max_tokens,
                "temperature": temperature,
            },
            timeout=LLM_TIMEOUT_SECONDS,
        )
        response.raise_for_status()
        payload = response.json()
        choices = payload.get("choices") or []
        if not choices:
            return None
        content = choices[0].get("message", {}).get("content", "")
        cleaned = str(content).strip()
        return cleaned or None
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
        logger.warning("Skylix LLM call failed, using deterministic fallback: %r", exc)
        return None


def _build_briefing_cache_key(payload: BriefingRequest, trimmed_context: dict[str, Any]) -> str:
    current = trimmed_context.get("current") or {}
    raw_time = str(current.get("time") or "")
    hour_key = raw_time[:13] if len(raw_time) >= 13 else datetime.now(timezone.utc).strftime("%Y-%m-%dT%H")

    if payload.lat is not None and payload.lon is not None:
        return make_briefing_key(payload.lat, payload.lon, hour_key)
    return f"brief:city:{payload.city.lower()}:{hour_key}"


async def generate_briefing(
    payload: BriefingRequest, client: httpx.AsyncClient
) -> BriefingResponse:
    """Generate a 1-sentence proactive briefing and 3 dynamic prompt chips (30-min cache)."""
    trimmed = trim_weather_context(payload.weather_context)
    cache_key = _build_briefing_cache_key(payload, trimmed)
    cached = briefing_cache.get(cache_key)
    if cached is not None:
        return BriefingResponse(**cached)

    chips = generate_dynamic_chips(trimmed)
    system_prompt = build_system_prompt(payload.city, trimmed, mode="briefing")
    llm_briefing = await _call_huggingface(
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": f"Give a 1-sentence weather briefing for {payload.city}."},
        ],
        client=client,
        max_tokens=110,
        temperature=0.3,
    )

    briefing_text = llm_briefing or _deterministic_briefing(payload.city, trimmed)
    response = BriefingResponse(
        assistant="Skylix",
        briefing=briefing_text,
        suggested_prompts=chips,
    )
    briefing_cache[cache_key] = response.model_dump()
    return response


async def generate_chat_reply(
    payload: ChatRequest, client: httpx.AsyncClient
) -> ChatResponse:
    """Answer user weather/planning prompt strictly grounded in live telemetry JSON."""
    trimmed = trim_weather_context(payload.weather_context)
    system_prompt = build_system_prompt(payload.city, trimmed, mode="chat")

    recent_history = payload.history[-MAX_HISTORY_TURNS:]
    messages: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]
    for turn in recent_history:
        messages.append({"role": turn.role, "content": turn.content})
    messages.append({"role": "user", "content": payload.message})

    llm_reply = await _call_huggingface(
        messages=messages,
        client=client,
        max_tokens=240,
        temperature=0.3,
    )

    if llm_reply:
        return ChatResponse(assistant="Skylix", reply=llm_reply, fallback_used=False)

    fallback_reply = _deterministic_chat_reply(payload.city, payload.message, trimmed)
    return ChatResponse(assistant="Skylix", reply=fallback_reply, fallback_used=True)
