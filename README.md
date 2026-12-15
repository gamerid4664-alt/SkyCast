# Skycast & Skylix

**Skycast** is a dark-mode weather telemetry dashboard paired with **Skylix**, a built-in AI copilot grounded in live Open-Meteo weather and air quality payloads, with **Neon PostgreSQL** persistence for user preferences, pinned cities, and chat history.

## Architecture Overview

- **Frontend (`frontend/`):** React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + `motion/react` + Lucide icons.
  - Asymmetric 12-column Bento layout with custom SVG instruments (`SolarArc`, `WindCompass`), 24-hour trajectory curve, 7-day thermal range bars, US AQI/UV/humidity/visibility metrics, adaptive weather backdrop (`themeEngine.ts`), and interactive `SkylixDrawer`.
- **Backend (`backend/`):** Python FastAPI + HTTPX + Pydantic + `cachetools` + `psycopg` / `psycopg-pool`.
  - Concurrently aggregates Open-Meteo Forecast & Air Quality (`10m` coordinate TTL cache) and serves Skylix briefings (`30m` cache) and chat via Hugging Face Inference Router (`Qwen/Qwen2.5-7B-Instruct`) with deterministic telemetry fallbacks when `HF_TOKEN` is absent or times out.
- **Database (Neon PostgreSQL):**
  - Zero-friction client UUID sync (`user_profiles`, `pinned_locations`, `skylix_messages`) defined in [001_init_skycast_neon.sql](backend/db/migrations/001_init_skycast_neon.sql).

## Project Structure

```text
├── backend/
│   ├── db/
│   │   ├── migrations/001_init_skycast_neon.sql
│   │   └── migrate.py
│   ├── models/              # Pydantic schemas (weather, skylix, sync)
│   ├── services/            # cache, weather, skylix, database
│   ├── tests/               # unittest suite
│   ├── Dockerfile
│   ├── main.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/      # TopBar, HeroWeatherCard, HourlyStrip, SevenDayCard, SolarArc, WindCompass, MetricsGrid, SkylixDrawer, etc.
│   │   ├── services/api.ts
│   │   ├── types/weather.ts
│   │   └── utils/           # units, storage, themeEngine
│   └── vercel.json
└── render.yaml
```

## Local Development

### 1. Backend Setup

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
```

Configure environment variables in `backend/.env` (or `.env.local` in the repo root for Neon):
- `HF_TOKEN`: Optional Hugging Face token for live `Qwen/Qwen2.5-7B-Instruct` responses (falls back cleanly to grounded deterministic replies when unset).
- `DATABASE_URL`: Neon PostgreSQL connection string (automatically read from `backend/.env` or repo-root `.env.local`).
- `CORS_ORIGINS`: Comma-separated allowed frontend origins.

Apply the Neon schema migration and start the API server:

```bash
python -m db.migrate
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

Interactive Swagger docs: `http://127.0.0.1:8000/docs`

### 2. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Ensure `frontend/.env` sets `VITE_API_BASE_URL=http://127.0.0.1:8000`, then open `http://127.0.0.1:5173/`.

## API Endpoints

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service status, `ai_enabled`, and `db_enabled` flags |
| `GET` | `/api/search?q={query}` | Global city search via Open-Meteo Geocoding |
| `GET` | `/api/forecast?lat={lat}&lon={lon}` | Current weather, US AQI, 24h trajectory, and 7-day forecast |
| `POST` | `/api/skylix/briefing` | 1-sentence proactive briefing + 3 threshold-aware prompt chips |
| `POST` | `/api/skylix/chat` | Telemetry-grounded Skylix Q&A (truncates history to last 6 turns) |
| `GET` | `/api/sync/{client_id}` | Load persisted preferences, pinned cities, and chat history from Neon |
| `PUT` | `/api/sync/{client_id}/preferences` | Save unit preferences and active city |
| `PUT` | `/api/sync/{client_id}/pinned` | Save up to 5 pinned cities |
| `POST` | `/api/sync/{client_id}/messages` | Append Skylix conversation turns |
| `DELETE` | `/api/sync/{client_id}/messages` | Clear persisted Skylix chat history |

## Verification

```bash
# Backend unit tests
cd backend
python -m unittest discover -s tests -v

# Frontend type-check, build, and lint
cd frontend
npm run build
npm run lint
```

## Deployment

- **Backend (Render / Docker):** Deploy using [render.yaml](render.yaml) or [backend/Dockerfile](backend/Dockerfile). Set `DATABASE_URL`, `HF_TOKEN`, and `CORS_ORIGINS` (your deployed Vercel URL) in environment secrets.
- **Frontend (Vercel):** Deploy `frontend/` using [frontend/vercel.json](frontend/vercel.json) and set `VITE_API_BASE_URL` to your deployed backend URL.
