# Implementation Plan: Skycast & Skylix

## Phase 1: Project Scaffold & Environment Setup
**Goal:** Establish a clean repository structure and verify local Python and Node toolchains.

* **Tasks:**
  1. Create root directory `skycast/` with `backend/` and `frontend/` subdirectories.
  2. Initialize Python virtual environment in `backend/` and install `fastapi`, `uvicorn[standard]`, `httpx`, `pydantic`, `cachetools`, and `python-dotenv`.
  3. Create `backend/.env` and `backend/.env.example` with `HF_TOKEN` placeholder.
  4. Scaffold React + Vite + TypeScript app in `frontend/` and configure Tailwind CSS + `lucide-react`.
* **Exit Criteria:** `uvicorn main:app` starts without errors and `npm run dev` renders the Vite starter page.

---

## Phase 2: Backend Core — Weather & AQI Aggregator
**Goal:** Build and test `/api/search` and `/api/forecast` matching `API_SPECIFICATION.md`.

* **Tasks:**
  1. Implement `backend/services/cache.py` with a 10-minute `TTLCache` keyed by rounded `(lat, lon)`.
  2. Implement `backend/services/weather.py`:
     * `search_locations(q)` querying Open-Meteo Geocoding.
     * `fetch_forecast(lat, lon)` firing parallel async requests to Open-Meteo Weather and Open-Meteo Air Quality (`asyncio.gather`).
     * Normalize WMO codes into `(condition, icon)` pairs and trim hourly arrays to 24 hours.
  3. Expose routes in `backend/main.py` with CORS enabled for local frontend ports (`5173`, `3000`).
* **Exit Criteria:** All endpoints verified via Swagger UI (`http://127.0.0.1:8000/docs`) with sub-second cached responses.

---

## Phase 3: Backend AI — Skylix Context Engine
**Goal:** Build `/api/skylix/briefing` and `/api/skylix/chat` with strict grounding and graceful fallbacks.

* **Tasks:**
  1. Implement `backend/services/skylix.py`:
     * Build system prompt injecting active city + trimmed forecast JSON (`current`, `aqi`, `hourly`, `daily`).
     * Add rule-based dynamic chip generator (e.g., triggering rain, UV, wind, or AQI chips based on live thresholds).
     * Implement deterministic fallback generator when `HF_TOKEN` is missing or Hugging Face times out (`>15s`).
  2. Add 30-minute `TTLCache` for `/api/skylix/briefing`.
  3. Wire endpoints into `backend/main.py`.
* **Exit Criteria:** Skylix returns accurate, grounded replies for live forecast payloads both with and without an active `HF_TOKEN`.

---

## Phase 4: Frontend Core — Skycast Dashboard
**Goal:** Build the responsive, adaptive weather dashboard in React + TypeScript.

* **Tasks:**
  1. Create `src/types/weather.ts` matching `API_SPECIFICATION.md`.
  2. Create `src/utils/units.ts` for instant client-side `°C ↔ °F` and `km/h ↔ mph` conversion.
  3. Build core components:
     * `TopBar.tsx`: Autocomplete city search with debounce (`300ms`), browser geolocation button, pinned cities bar, unit toggle, and **"Ask Skylix"** trigger button.
     * `HeroWeatherCard.tsx`: Current temperature, "Feels Like", High/Low, sunrise/sunset pills, and **Skylix Auto-Briefing** banner.
     * `HourlyStrip.tsx`: Horizontal scrollable 24-hour forecast cards with precipitation bars.
     * `SevenDayCard.tsx`: 7-day forecast rows with visual min/max temperature range bars.
     * `MetricsGrid.tsx`: 2x2 cards for Air Quality (AQI), Wind Speed, Humidity, and UV Index.
  4. Implement `localStorage` persistence for pinned cities (max 5) and unit preferences, with Kochi (`9.9312, 76.2673`) as the graceful default fallback city if geolocation is denied.
* **Exit Criteria:** Full end-to-end weather browsing, city pinning, and unit toggling work smoothly on desktop and mobile viewports.

---

## Phase 5: Frontend AI — Skylix Interactive Drawer & Polish
**Goal:** Integrate the Skylix chat experience and adaptive weather themes.

* **Tasks:**
  1. Build `SkylixDrawer.tsx`: Slide-over panel displaying active city sync badge, 3 dynamic quick-prompt chips, scrollable message bubbles, typing indicator, and "Clear Chat" action.
  2. Implement dynamic background gradients (`themeEngine.ts`) adapting to `is_day` and `weather_code` while maintaining WCAG AA text contrast.
  3. Add loading skeletons for initial fetch and toast notifications for network/geolocation errors.
* **Exit Criteria:** Complete MVP verified end-to-end across desktop and mobile screen sizes.

---

## Phase 6: Deployment & v1.1 Cloud Sync (Post-MVP)
**Goal:** Deploy Skycast & Skylix publicly and optionally enable Supabase persistence.

* **Tasks:**
  1. Deploy FastAPI backend to Render or Hugging Face Spaces with `HF_TOKEN` set in secrets.
  2. Deploy React frontend to Vercel with `VITE_API_BASE_URL` pointing to the live backend.
  3. *(Optional v1.1)* Run `001_init_skycast.sql` in Supabase to enable user login and cross-device pinned city sync.