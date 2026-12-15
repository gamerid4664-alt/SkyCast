# Technology Stack: Skycast & Skylix

## 1. Stack Selection Philosophy
Every technology in **Skycast & Skylix** was selected to satisfy three constraints:
1. **Zero Heavy Client Compute:** Runs smoothly on standard integrated-GPU laptops and mobile browsers without heavy WebGL/3D bundle overhead.
2. **Rapid Iteration:** Unified TypeScript/Python typing with minimal boilerplate.
3. **Free-Tier Friendly:** Zero mandatory paid API keys required to run the core weather engine locally.

---

## 2. Frontend Stack

| Layer | Technology | Version | Purpose & Justification |
| :--- | :--- | :--- | :--- |
| **Framework** | React | `18.3+` | Component-driven architecture ideal for reactive weather widgets and the slide-over Skylix chat drawer. |
| **Build Tool** | Vite | `6.0+` | Sub-second HMR (Hot Module Replacement) and lean production bundles. |
| **Language** | TypeScript | `5.6+` | Strong typing for Open-Meteo weather payloads, unit conversions, and Skylix context objects. |
| **Styling** | Tailwind CSS | `3.4+` | Utility-first styling enabling dynamic glassmorphism themes and responsive desktop/mobile grids. |
| **Icons** | Lucide React | `0.460+` | Crisp, consistent vector icons mapped directly to normalized WMO weather codes. |
| **HTTP Client** | Native `fetch` | Browser API | Zero-dependency async requests with `AbortController` support for cancelling stale city searches. |

---

## 3. Backend Stack

| Layer | Technology | Version | Purpose & Justification |
| :--- | :--- | :--- | :--- |
| **Web Framework** | FastAPI | `0.115+` | High-performance async Python framework with automatic OpenAPI/Swagger docs (`/docs`). |
| **ASGI Server** | Uvicorn | `0.32+` | Lightweight, production-ready async server. |
| **HTTP Client** | HTTPX | `0.28+` | Async connection pooling (`AsyncClient`) for concurrent Open-Meteo Forecast + AQI + LLM calls. |
| **Validation** | Pydantic | `2.10+` | Strict request/response schema enforcement and payload sanitization. |
| **Caching** | `cachetools` | `5.5+` | Lightweight in-memory `TTLCache` for coordinate-based weather and briefing caching without needing Redis in v1.0. |
| **Config** | `python-dotenv` | `1.0+` | Clean `.env` management for `HF_TOKEN` and CORS origins. |

---

## 4. External APIs & AI Inference

| Service | Provider / Model | Auth Requirement | Role in Skycast |
| :--- | :--- | :--- | :--- |
| **Geocoding API** | Open-Meteo Geocoding | None (Free) | Converts city/postal queries into `(latitude, longitude, timezone)`. |
| **Weather API** | Open-Meteo Forecast | None (Free) | Provides current conditions, 24-hour trajectory, 7-day min/max, UV, and sunrise/sunset. |
| **Air Quality API** | Open-Meteo Air Quality | None (Free) | Provides US/European AQI, PM2.5, and PM10 readings. |
| **Skylix LLM** | Hugging Face Inference Router (`Qwen/Qwen2.5-7B-Instruct`) | `HF_TOKEN` (Free Tier available) | Fast, accurate structured JSON reasoning for natural-language weather guidance. |

---

## 5. Persistence & Deployment

| Component | Technology | Scope | Details |
| :--- | :--- | :--- | :--- |
| **Client Storage** | Browser `localStorage` | MVP (v1.0) | Stores pinned cities (up to 5), temperature/wind units, and a 10-minute client forecast cache. |
| **Cloud Database** | Supabase (PostgreSQL) | v1.1 Upgrade | Optional user authentication, cross-device pinned cities, and saved Skylix chat threads. |
| **Frontend Hosting** | Vercel / Netlify | Production | Static CDN hosting with automatic Git preview deployments. |
| **Backend Hosting** | Render / Hugging Face Spaces | Production | Containerized or native Python Uvicorn deployment with environment secret injection. |