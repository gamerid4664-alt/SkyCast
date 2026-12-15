-- Skycast & Skylix Neon PostgreSQL Initial Schema
-- Zero-friction client UUID scoping (no Supabase auth dependency)

CREATE TABLE IF NOT EXISTS public.user_profiles (
    client_id UUID PRIMARY KEY,
    temp_unit VARCHAR(2) NOT NULL DEFAULT 'C' CHECK (temp_unit IN ('C', 'F')),
    wind_unit VARCHAR(5) NOT NULL DEFAULT 'kmh' CHECK (wind_unit IN ('kmh', 'mph')),
    last_active_city JSONB,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pinned_locations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID NOT NULL REFERENCES public.user_profiles(client_id) ON DELETE CASCADE,
    city_id BIGINT,
    city_name VARCHAR(120) NOT NULL,
    region VARCHAR(120) NOT NULL DEFAULT '',
    country VARCHAR(120) NOT NULL DEFAULT '',
    latitude NUMERIC(8, 4) NOT NULL,
    longitude NUMERIC(8, 4) NOT NULL,
    timezone VARCHAR(64) NOT NULL DEFAULT 'auto',
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (client_id, latitude, longitude)
);

CREATE INDEX IF NOT EXISTS idx_pinned_locations_client
    ON public.pinned_locations (client_id, sort_order);

CREATE TABLE IF NOT EXISTS public.skylix_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID NOT NULL REFERENCES public.user_profiles(client_id) ON DELETE CASCADE,
    city_name VARCHAR(120) NOT NULL,
    role VARCHAR(16) NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    fallback_used BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_skylix_messages_client_time
    ON public.skylix_messages (client_id, created_at DESC);
