# Product Requirements Document (PRD): Skycast & Skylix

| Metadata | Details |
| :--- | :--- |
| **Product Name** | Skycast |
| **Built-in AI Copilot** | Skylix |
| **Document Version** | 1.1 (Complete Production Spec) |
| **Status** | Approved for Development |
| **Target Platforms** | Web (Responsive Desktop & Mobile) |

---

## 1. Executive Summary & Vision

**Skycast** is a modern, lightweight weather forecasting web application paired with **Skylix**, an embedded context-aware AI assistant. While traditional weather platforms overwhelm users with raw meteorological charts and fragmented data, Skycast delivers immediate visual clarity alongside actionable, conversational guidance tailored to the user's active location and live forecast.

---

## 2. Problem Statement & Solution

### 2.1 The Problem
* **Data Overload:** Most weather apps present raw numbers (dew point, barometric pressure, dense hourly tables) without translating what those metrics mean for a user's actual plans.
* **Generic AI Assistants:** Standalone chatbots lack real-time, hyper-local telemetry or require users to manually describe their current weather before asking for advice.

### 2.2 The Solution
Skycast pairs an adaptive, single-screen forecast dashboard with **Skylix**, a built-in AI copilot automatically grounded in the active location's live JSON telemetry (current conditions, air quality, 24-hour trajectory, and 7-day outlook). Users can ask natural questions—such as *"Should I take the bike out at 6 PM?"* or *"What should I pack for tomorrow?"*—and receive accurate, grounded answers in seconds.

---

## 3. Target Audience & User Personas

1. **Daily Commuters:** Need quick, reliable checks on rain timing, wind, visibility, and temperature shifts before leaving home.
2. **Outdoor Athletes & Riders:** Want to identify optimal windows for running, cycling, or outdoor training based on UV index, Air Quality Index (AQI), humidity, and precipitation probability.
3. **Travelers & Planners:** Need multi-city tracking and natural-language summaries for upcoming trips.

---

## 4. Functional Requirements

### 4.1 Core Weather Dashboard (Skycast)

| ID | Feature | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **FR-01** | **Location Search & Geolocation** | P0 | • Instant city autocomplete via Open-Meteo Geocoding API (debounced at 300ms).<br>• One-click browser geolocation (`navigator.geolocation`) button.<br>• Persist up to 5 pinned cities in `localStorage` with quick-switch pills (Supabase sync planned for v1.2). |
| **FR-02** | **Current Weather Hero** | P0 | • Display city name, region/country, local time, current temperature, "Feels Like" temperature, WMO condition label, and daily high/low range.<br>• Support instant `°C` / `°F` and `km/h` / `mph` unit toggle across all components without re-fetching APIs. |
| **FR-03** | **24-Hour & 7-Day Forecasts** | P0 | • Horizontal scrollable 24-hour timeline showing hourly temperature, condition icon, and precipitation probability.<br>• 7-day forecast card with visual min/max temperature range bars, rain chance badges, and UV index indicators. |
| **FR-04** | **Extended Atmospheric & Air Quality Grid** | P1 | • Metrics grid displaying Wind Speed & Direction, Relative Humidity, Max UV Index, Peak Rain Probability, Sunrise/Sunset times, Visibility, and US/European Air Quality Index (AQI via Open-Meteo Air Quality API). |
| **FR-05** | **Dynamic Adaptive UI** | P1 | • Background gradient and subtle ambient particles (rain, snow, clouds, stars) shift smoothly based on `is_day` and `weather_code`. |

---

### 4.2 Skylix AI Copilot

| ID | Feature | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **FR-06** | **Context-Grounded Chat Drawer** | P0 | • Slide-over right-hand drawer (bottom sheet on mobile) accessible via a persistent **"Ask Skylix"** button.<br>• Automatically attaches the active city's trimmed forecast JSON (`current`, `aqi`, `hourly_24`, `daily_7`) and the last 6 conversation turns to every request. |
| **FR-07** | **Skylix Auto-Briefing Banner** | P0 | • Displays a concise 1-sentence actionable insight directly beneath the current temperature upon loading a city (e.g., *"Humid afternoon ahead with a 75% chance of rain after 5 PM—carry a rain shell."*). |
| **FR-08** | **Dynamic Quick-Prompt Chips** | P1 | • Renders 3 context-aware prompt chips above the chat input based on live thresholds (e.g., high rain probability → *"When will the rain peak?"*; high UV/AQI → *"Best window for an outdoor run?"*). |
| **FR-09** | **Skylix UX Controls & Guardrails** | P1 | • Includes typing/streaming indicator, message timestamps, and a **"Clear Chat"** button (auto-resets or inserts a divider when switching cities).<br>• System prompt enforces strict grounding in active telemetry and politely redirects off-topic non-weather/planning queries. |

---

### 4.3 Resilience, Caching & Error Handling

| ID | Feature | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **FR-10** | **Client & Server Caching** | P1 | • Cache forecast payloads and Skylix auto-briefings per `(lat, lon)` coordinate pair for **10 minutes** (TTL) to prevent redundant API calls and unnecessary LLM token consumption. |
| **FR-11** | **Graceful Fallbacks & Empty States** | P0 | • If browser geolocation is denied or unavailable, boot cleanly into a default city (e.g., Kochi or user's last pinned city) with a non-intrusive toast notification.<br>• If city search returns 0 results, display a clear *"No matching locations found"* state.<br>• If the LLM endpoint times out or lacks an API key, Skylix returns a deterministic template summary generated from the live forecast JSON. |

---

## 5. Non-Functional Requirements

* **Performance:** Initial forecast load `< 1.2s`; Skylix chat response `< 2.5s` (enforced by trimming hourly arrays to 24 points).
* **Resource Efficiency:** Zero heavy client-side 3D/WebGL dependencies; subtle CSS/Canvas animations optimized for integrated-GPU laptops and mobile browsers.
* **Accessibility & Contrast (WCAG AA):** Minimum `4.5:1` text contrast across all dynamic day/night and storm background gradients; full keyboard navigation (`ArrowUp`/`ArrowDown`/`Enter`/`Escape`) for city search autocomplete and drawer controls; ARIA labels on all weather icons and toggles.
* **Security:** API keys (`HF_TOKEN`) stored strictly in backend environment variables (`.env`), never exposed in frontend bundles; CORS restricted to allowed frontend origins in production.

---

## 6. System Architecture & Data Flow

```text
[User Browser / React UI]
       │
       ├──► GET /api/search?q=city ──────► [FastAPI Backend] ──► Open-Meteo Geocoding
       ├──► GET /api/forecast?lat&lon ───► [FastAPI Backend] ──► Open-Meteo Weather + AQI
       └──► POST /api/skylix/chat ───────► [FastAPI Backend] ──► Hugging Face Router (Qwen-2.5-7B)
             (sends user prompt + trimmed active forecast JSON)
```

---

## 7. API Contract Specification

### 7.1 `GET /api/search?q={query}`
* **Description:** Searches global cities matching `query` (minimum 2 characters).
* **Response (`200 OK`):**
  ```json
  [
    {
      "id": 1267254,
      "name": "Kochi",
      "region": "Kerala",
      "country": "India",
      "latitude": 9.9399,
      "longitude": 76.2602,
      "timezone": "Asia/Kolkata"
    }
  ]
  ```

### 7.2 `GET /api/forecast?lat={float}&lon={float}`
* **Description:** Fetches normalized current weather, AQI, 24-hour forecast, and 7-day outlook.
* **Response (`200 OK`):**
  ```json
  {
    "timezone": "Asia/Kolkata",
    "current": {
      "temperature_2m": 29.4,
      "apparent_temperature": 33.1,
      "relative_humidity_2m": 74,
      "wind_speed_10m": 14.2,
      "visibility": 10000,
      "us_aqi": 42,
      "is_day": 1,
      "weather_code": 2,
      "condition": "Partly cloudy",
      "icon": "cloud-sun"
    },
    "hourly": [
      { "time": "2026-12-15T12:00", "temp": 30.1, "rain_prob": 20, "condition": "Partly cloudy" }
    ],
    "daily": [
      {
        "date": "2026-12-15",
        "temp_max": 31.5,
        "temp_min": 24.2,
        "uv_max": 7.8,
        "rain_prob_max": 40,
        "sunrise": "2026-12-15T06:36",
        "sunset": "2026-12-15T18:08",
        "condition": "Partly cloudy",
        "icon": "cloud-sun"
      }
    ]
  }
  ```

### 7.3 `POST /api/skylix/chat`
* **Description:** Sends user prompt grounded in the active forecast context to Skylix.
* **Request Body:**
  ```json
  {
    "city": "Kochi, India",
    "message": "Is it good weather for an evening run around 6 PM?",
    "weather_context": { "...": "trimmed forecast payload" },
    "history": []
  }
  ```
* **Response (`200 OK`):**
  ```json
  {
    "assistant": "Skylix",
    "reply": "Around 6 PM in Kochi, temperatures will cool down to ~27°C with partly cloudy skies and low rain risk (20%). Air quality is good (AQI 42), making it a great window for a run—just stay hydrated due to ~74% humidity."
  }
  ```

---

## 8. UI / UX Screen Blueprint

1. **Top Navigation Bar:**
   * Skycast logo mark + active pinned city pills.
   * Debounced city search input with keyboard-navigable dropdown + geolocation pin button.
   * `°C / °F` unit switch + glowing **"Ask Skylix"** CTA button.
2. **Main Dashboard (2-Column Desktop / Single-Column Mobile):**
   * **Primary Column:** Hero Weather Card (current temp, condition, high/low, feels-like) + **Skylix Auto-Briefing** strip + 24-Hour Scrollable Timeline.
   * **Secondary Column:** 7-Day Outlook Card (with temperature range bars) + Extended Atmospheric & AQI Metrics Grid (Wind, Humidity, UV Index, Rain Chance, Sunrise/Sunset, AQI).
3. **Skylix Slide-Over Drawer:**
   * Header with Skylix avatar, live context badge (*"Synced with {City}"*), and **"Clear Chat"** button.
   * Scrollable message history with timestamps + 3 dynamic quick-prompt chips + input bar.

---

## 9. Milestones & Roadmap

* **Milestone 1 (Complete):** Complete PRD v1.1 specification, data schemas, and system architecture.
* **Milestone 2:** FastAPI backend implementation (`/api/search`, `/api/forecast` with AQI & caching, `/api/skylix/chat`).
* **Milestone 3:** React + Vite + Tailwind frontend dashboard, adaptive weather themes, and Skylix interactive drawer.
* **Milestone 4:** End-to-end testing, accessibility contrast audit, and cloud deployment (Vercel + Render / Hugging Face Spaces).