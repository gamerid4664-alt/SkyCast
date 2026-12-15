# API Specification: Skycast & Skylix

* **Base URL (Local):** `http://127.0.0.1:8000`
* **Content-Type:** `application/json`
* **Interactive Docs:** `GET /docs` (Swagger UI)

---

## 1. Health & Service Status

### `GET /api/health`
Verifies backend availability and reports whether the Skylix LLM token is configured.

* **Response (`200 OK`):**
```json
{
  "status": "online",
  "app": "Skycast",
  "assistant": "Skylix",
  "ai_enabled": true
}
```

---

## 2. Location Search

### `GET /api/search`
Searches global cities and regions via Open-Meteo Geocoding.

* **Query Parameters:**
  * `q` (string, required, min length: `2`, max length: `100`): City name or postal query.
* **Example Request:** `GET /api/search?q=Kochi`
* **Response (`200 OK`):**
```json
[
  {
    "id": 1269843,
    "name": "Kochi",
    "region": "Kerala",
    "country": "India",
    "latitude": 9.9312,
    "longitude": 76.2673,
    "timezone": "Asia/Kolkata"
  }
]
```
* **Error Responses:**
  * `422 Unprocessable Entity`: Query string shorter than 2 characters.
  * `502 Bad Gateway`: Upstream geocoding service unavailable.

---

## 3. Aggregated Forecast & Air Quality

### `GET /api/forecast`
Returns normalized current weather, air quality, 24-hour trajectory, and 7-day forecast for a coordinate pair. Results are cached for 10 minutes per rounded `(lat, lon)`.

* **Query Parameters:**
  * `lat` (float, required, range `-90` to `90`)
  * `lon` (float, required, range `-180` to `180`)
* **Example Request:** `GET /api/forecast?lat=9.9312&lon=76.2673`
* **Response (`200 OK`):**
```json
{
  "timezone": "Asia/Kolkata",
  "cached": false,
  "current": {
    "time": "2026-12-15T11:30",
    "temperature_2m": 31.2,
    "apparent_temperature": 35.4,
    "relative_humidity_2m": 68,
    "wind_speed_10m": 14.5,
    "visibility": 10000,
    "is_day": 1,
    "weather_code": 2,
    "condition": "Partly cloudy",
    "icon": "cloud-sun"
  },
  "aqi": {
    "us_aqi": 48,
    "category": "Good",
    "pm2_5": 11.4,
    "pm10": 22.1
  },
  "hourly": [
    {
      "time": "2026-12-15T11:00",
      "temp": 31.2,
      "rain_prob": 10,
      "condition": "Partly cloudy",
      "icon": "cloud-sun"
    }
  ],
  "daily": [
    {
      "date": "2026-12-15",
      "temp_max": 32.5,
      "temp_min": 24.1,
      "uv_max": 8.4,
      "rain_prob_max": 20,
      "sunrise": "2026-12-15T06:34",
      "sunset": "2026-12-15T18:08",
      "condition": "Partly cloudy",
      "icon": "cloud-sun"
    }
  ]
}
```

---

## 4. Skylix Auto-Briefing

### `POST /api/skylix/briefing`
Generates a single-sentence proactive summary and 3 context-aware quick-prompt chips for the active city.

* **Request Body:**
```json
{
  "city": "Kochi, India",
  "weather_context": {
    "current": { "temperature_2m": 31.2, "condition": "Partly cloudy" },
    "aqi": { "us_aqi": 48, "category": "Good" },
    "daily": [{ "uv_max": 8.4, "rain_prob_max": 20 }]
  }
}
```
* **Response (`200 OK`):**
```json
{
  "assistant": "Skylix",
  "briefing": "Warm and breezy at 31°C with high midday UV—sunglasses and hydration are smart if you're heading out.",
  "suggested_prompts": [
    "Best time for an evening walk?",
    "Do I need sun protection today?",
    "Will it rain later tonight?"
  ]
}
```

---

## 5. Skylix Conversational Chat

### `POST /api/skylix/chat`
Answers natural-language user questions strictly grounded in the provided forecast JSON.

* **Request Body:**
```json
{
  "city": "Kochi, India",
  "message": "Is it good weather for a 6 PM outdoor run?",
  "weather_context": {
    "current": { "...": "..." },
    "aqi": { "...": "..." },
    "hourly": [ "...24 items..." ],
    "daily": [ "...7 items..." ]
  },
  "history": [
    { "role": "user", "content": "How humid is it right now?" },
    { "role": "assistant", "content": "Humidity is currently 68%, making 31.2°C feel closer to 35.4°C." }
  ]
}
```
* **Validation Rules:**
  * `message`: required, `1` to `500` characters.
  * `history`: optional array; backend truncates to the most recent `6` messages.
* **Response (`200 OK`):**
```json
{
  "assistant": "Skylix",
  "reply": "6 PM looks solid for a run—temperatures dip from 31°C down toward 28°C around sunset (18:08) with low rain risk (20%) and Good air quality (AQI 48). Just bring water since humidity stays moderate.",
  "fallback_used": false
}
```