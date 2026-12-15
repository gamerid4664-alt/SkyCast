# Database & Storage Schema: Skycast & Skylix

## 1. Storage Strategy Overview
Skycast uses a **hybrid storage model** so the MVP works immediately without requiring user registration or database setup, while remaining ready for cloud persistence in v1.1:
* **v1.0 (MVP):** Browser `localStorage` for user preferences/pinned cities + Backend in-memory `TTLCache` for telemetry and AI briefings.
* **v1.1 (Cloud Sync):** **Supabase (PostgreSQL)** with Row-Level Security (RLS) for authenticated cross-device sync.

---

## 2. Client-Side Storage Schema (`localStorage` — v1.0)

### 2.1 `skycast_preferences`
Stores user display units and default boot location.
```json
{
  "temp_unit": "C",
  "wind_unit": "kmh",
  "last_active_city": {
    "id": 1269843,
    "name": "Kochi",
    "region": "Kerala",
    "country": "India",
    "latitude": 9.9312,
    "longitude": 76.2673,
    "timezone": "Asia/Kolkata"
  }
}
```

### 2.2 `skycast_pinned_cities`
Array of up to **5** saved locations.
```json
[
  {
    "id": 1269843,
    "name": "Kochi",
    "region": "Kerala",
    "country": "India",
    "latitude": 9.9312,
    "longitude": 76.2673,
    "timezone": "Asia/Kolkata",
    "pinned_at": "2026-12-15T06:00:00Z"
  }
]
```

---

## 3. Backend In-Memory Cache Schema (`TTLCache` — v1.0)

| Cache Namespace | Key Format | TTL | Stored Value |
| :--- | :--- | :--- | :--- |
| `forecast_cache` | `wx:{round(lat,2)}:{round(lon,2)}` | `600s` (10 min) | Normalized `{ current, aqi, hourly, daily, meta }` JSON object. |
| `briefing_cache` | `brief:{round(lat,2)}:{round(lon,2)}:{hour}` | `1800s` (30 min) | 1-sentence Skylix auto-briefing string for that location and hour. |

---

## 4. Relational Database Schema (PostgreSQL / Supabase — v1.1)

### 4.1 Entity-Relationship Diagram

```text
+-----------------------+       +-------------------------+
|     auth.users        |       |     user_profiles       |
|-----------------------|       |-------------------------|
| id (UUID, PK)         |<---+--| user_id (UUID, PK, FK)  |
| email                 |    |  | temp_unit (VARCHAR)     |
+-----------------------+    |  | wind_unit (VARCHAR)     |
                             |  | updated_at (TIMESTAMPTZ)|
                             |  +-------------------------+
                             |
                             |  +-------------------------+
                             +--|    pinned_locations     |
                             |  |-------------------------|
                             |  | id (UUID, PK)           |
                             |  | user_id (UUID, FK)      |
                             |  | city_name (VARCHAR)     |
                             |  | region (VARCHAR)        |
                             |  | country (VARCHAR)       |
                             |  | latitude (NUMERIC)      |
                             |  | longitude (NUMERIC)     |
                             |  | timezone (VARCHAR)      |
                             |  | sort_order (INT)        |
                             |  | created_at (TIMESTAMPTZ)|
                             |  +-------------------------+
                             |
                             |  +-------------------------+
                             +--|    skylix_messages      |
                                |-------------------------|
                                | id (UUID, PK)           |
                                | user_id (UUID, FK)      |
                                | city_name (VARCHAR)     |
                                | role (VARCHAR)          |
                                | content (TEXT)          |
                                | created_at (TIMESTAMPTZ)|
                                +-------------------------+
```

### 4.2 SQL DDL Migration (`001_init_skycast.sql`)

```sql
-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. User Preferences
CREATE TABLE public.user_profiles (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    temp_unit VARCHAR(2) NOT NULL DEFAULT 'C' CHECK (temp_unit IN ('C', 'F')),
    wind_unit VARCHAR(5) NOT NULL DEFAULT 'kmh' CHECK (wind_unit IN ('kmh', 'mph')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Pinned Cities (Max 5 enforced at application/trigger level)
CREATE TABLE public.pinned_locations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    city_name VARCHAR(120) NOT NULL,
    region VARCHAR(120) DEFAULT '',
    country VARCHAR(120) NOT NULL,
    latitude NUMERIC(8, 4) NOT NULL,
    longitude NUMERIC(8, 4) NOT NULL,
    timezone VARCHAR(64) NOT NULL DEFAULT 'auto',
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, latitude, longitude)
);

CREATE INDEX idx_pinned_locations_user ON public.pinned_locations(user_id, sort_order);

-- 3. Skylix Conversation History
CREATE TABLE public.skylix_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    city_name VARCHAR(120) NOT NULL,
    role VARCHAR(16) NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_skylix_messages_user_time ON public.skylix_messages(user_id, created_at DESC);

-- 4. Row-Level Security (RLS)
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pinned_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skylix_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own profile"
    ON public.user_profiles FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users manage own pinned locations"
    ON public.pinned_locations FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users manage own Skylix messages"
    ON public.skylix_messages FOR ALL USING (auth.uid() = user_id);
```