# System Architecture: Skycast & Skylix

## 1. High-Level Architecture Overview

**Skycast & Skylix** follows a decoupled, three-tier client-server architecture designed for low latency, minimal local compute overhead, and strict API key isolation.

```text
+-------------------------------------------------------------------------+
|                           CLIENT TIER (Browser)                         |
|  +-----------------------+  +--------------------+  +----------------+  |
|  |  Forecast Dashboard   |  |  Skylix AI Drawer  |  |  Local Cache   |  |
|  | (Hero, 24h, 7d, AQI)  |  | (Chat & Briefing)  |  | (localStorage) |  |
|  +-----------+-----------+  +---------+----------+  +-------+--------+  |
+--------------|------------------------|---------------------|-----------+
               | HTTPS / JSON           | HTTPS / JSON        |
               v                        v                     |
+-------------------------------------------------------------|-----------+
|                        APPLICATION TIER (FastAPI)           |           |
|  +-----------------------+  +----------------------------+  |           |
|  |   Weather Aggregator  |  |   Skylix Context Engine    |  |           |
|  |  (Forecast + AQI +    |  | (JSON Trimmer + Prompt     |  |           |
|  |   WMO Normalizer)     |  |  Guardrails + Fallbacks)   |  |           |
|  +-----------+-----------+  +-------------+--------------+  |           |
|              |                            |                 |           |
|  +-----------v----------------------------v--------------+  |           |
|  |          In-Memory TTL Cache (10-min / 30-min)        |  |           |
|  +-----------+----------------------------+--------------+  |           |
+--------------|----------------------------|-----------------|-----------+
               |                            |                 |
       +-------+-------+                    |                 |
       v               v                    v                 v
+-------------+ +-------------+    +------------------+ +-------------+
| Open-Meteo  | | Open-Meteo  |    |   Hugging Face   | |  Supabase   |
|  Weather &  | | Air Quality |    | Inference Router | | (PostgreSQL |
|  Geocoding  | |     API     |    |  (Qwen-2.5-7B)   | |  v1.1 Sync) |
+-------------+ +-------------+    +------------------+ +-------------+
```

---

## 2. Component Responsibilities

### 2.1 Client Tier (React + Vite + Tailwind CSS)
* **State & Unit Management:** Stores active city coordinates, unit preference (`metric` vs. `imperial`), and pinned cities in `localStorage` for zero-latency boot. Performs `°C ↔ °F` and `km/h ↔ mph` conversions client-side to avoid re-fetching API data on unit toggles.
* **Adaptive Theme Engine:** Maps the active location's `is_day` flag and WMO `weather_code` to CSS custom properties and lightweight ambient canvas effects (e.g., subtle rain streaks, starfield, or clear-sky gradients).
* **Skylix Context Dispatcher:** Attaches the active location's trimmed telemetry payload (`current`, `aqi`, `hourly_24`, `daily_7`) to every `/api/skylix/chat` request, keeping the backend stateless across user sessions.

### 2.2 Application Tier (Python FastAPI)
* **Weather Aggregator (`services/weather.py`):** Concurrently fetches meteorological data (`api.open-meteo.com`) and air quality metrics (`air-quality-api.open-meteo.com`) via `asyncio.gather`, normalizes WMO weather codes into human-readable labels and icon identifiers, and trims hourly arrays from 168 points down to 24 points.
* **TTL Cache Layer (`services/cache.py`):** Rounds incoming `(lat, lon)` coordinates to 2 decimal places (~1.1 km grid resolution) and caches aggregated weather responses for 10 minutes and Skylix auto-briefings for 30 minutes to minimize external latency and token consumption.
* **Skylix Context Engine (`services/skylix.py`):** Injects the trimmed forecast JSON into a strictly scoped system prompt, enforces off-topic guardrails, manages timeouts (`15s`), and falls back to a deterministic rule-based weather summary if the LLM provider is unreachable.

### 2.3 External Services & Persistence Tier
* **Open-Meteo APIs:** Primary unauthenticated upstream providers for global geocoding, hourly/daily forecasts, UV index, sunrise/sunset, and European/US AQI.
* **Hugging Face Inference Router:** Hosts `Qwen/Qwen2.5-7B-Instruct` for fast structured JSON reasoning and natural-language weather guidance.
* **Supabase (Optional v1.1):** Provides optional cloud persistence for user preferences, pinned locations, and saved Skylix conversations.

---

## 3. Core Request Lifecycle

### 3.1 Location Load & Auto-Briefing Flow
1. User selects a city (or grants browser geolocation).
2. Frontend checks `localStorage` for a fresh (<10 min) payload for those coordinates; if absent, calls `GET /api/forecast?lat={lat}&lon={lon}`.
3. FastAPI checks its in-memory TTL cache. On a cache miss, it fires parallel async `httpx` requests to Open-Meteo Forecast and Open-Meteo Air Quality, merges the JSON, stores it in cache, and returns it to the client.
4. Frontend renders the dashboard immediately and asynchronously triggers `POST /api/skylix/briefing` to populate the 1-sentence **Skylix Auto-Briefing** banner without blocking the UI.

### 3.2 Conversational Skylix Query Flow
1. User submits a prompt in the Skylix drawer (or clicks a dynamic weather chip).
2. Frontend sends `{ city, message, weather_context, history }` to `POST /api/skylix/chat`.
3. Backend validates payload size, constructs the grounded system prompt with the last 6 conversation turns, and streams/awaits the response from Hugging Face.
4. Backend returns the formatted reply; frontend appends it to the session chat log.

---

## 4. Security & Resilience Boundaries
* **Secret Isolation:** `HF_TOKEN` and `SUPABASE_SERVICE_KEY` reside exclusively in backend environment variables (`.env`).
* **Input Sanitization:** Query strings and chat messages are validated via Pydantic models (`min_length`, `max_length=500`) to prevent prompt-stuffing or oversized payloads.
* **Graceful Degradation:** If the Air Quality API fails, the forecast endpoint still returns core weather data with `aqi: null`. If the LLM times out, Skylix serves a deterministic telemetry summary instead of an HTTP 500 error.