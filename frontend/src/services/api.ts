import type {
  BriefingResponse,
  ChatResponse,
  ChatTurn,
  ForecastResponse,
  LocationResult,
  PinnedCity,
  SyncStateResponse,
  TempUnit,
  WindUnit,
} from "../types/weather";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(
  /\/+$/,
  "",
);

async function parseErrorDetail(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: string };
    return body.detail || `Request failed (${response.status})`;
  } catch {
    return `Request failed (${response.status})`;
  }
}

export async function searchLocations(
  query: string,
  signal?: AbortSignal,
): Promise<LocationResult[]> {
  const url = `${API_BASE_URL}/api/search?q=${encodeURIComponent(query.trim())}`;
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(await parseErrorDetail(response));
  }
  return (await response.json()) as LocationResult[];
}

export async function fetchForecast(
  lat: number,
  lon: number,
  signal?: AbortSignal,
): Promise<ForecastResponse> {
  const url = `${API_BASE_URL}/api/forecast?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`;
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(await parseErrorDetail(response));
  }
  return (await response.json()) as ForecastResponse;
}

export async function fetchSkylixBriefing(
  city: string,
  weatherContext: ForecastResponse,
  lat: number,
  lon: number,
  signal?: AbortSignal,
): Promise<BriefingResponse> {
  const response = await fetch(`${API_BASE_URL}/api/skylix/briefing`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      city,
      weather_context: weatherContext,
      lat,
      lon,
    }),
    signal,
  });
  if (!response.ok) {
    throw new Error(await parseErrorDetail(response));
  }
  return (await response.json()) as BriefingResponse;
}

export async function sendSkylixChat(
  city: string,
  message: string,
  weatherContext: ForecastResponse,
  history: ChatTurn[],
  signal?: AbortSignal,
): Promise<ChatResponse> {
  const response = await fetch(`${API_BASE_URL}/api/skylix/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      city,
      message,
      weather_context: weatherContext,
      history: history.slice(-6).map(({ role, content }) => ({ role, content })),
    }),
    signal,
  });
  if (!response.ok) {
    throw new Error(await parseErrorDetail(response));
  }
  return (await response.json()) as ChatResponse;
}

export async function fetchSyncState(
  clientId: string,
  signal?: AbortSignal,
): Promise<SyncStateResponse> {
  const response = await fetch(`${API_BASE_URL}/api/sync/${encodeURIComponent(clientId)}`, {
    signal,
  });
  if (!response.ok) {
    throw new Error(await parseErrorDetail(response));
  }
  return (await response.json()) as SyncStateResponse;
}

export async function syncPreferences(
  clientId: string,
  tempUnit: TempUnit,
  windUnit: WindUnit,
  lastActiveCity: LocationResult,
): Promise<void> {
  await fetch(`${API_BASE_URL}/api/sync/${encodeURIComponent(clientId)}/preferences`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      temp_unit: tempUnit,
      wind_unit: windUnit,
      last_active_city: lastActiveCity,
    }),
  });
}

export async function syncPinnedCities(
  clientId: string,
  cities: PinnedCity[],
): Promise<void> {
  await fetch(`${API_BASE_URL}/api/sync/${encodeURIComponent(clientId)}/pinned`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cities }),
  });
}

export async function appendSyncedMessages(
  clientId: string,
  cityName: string,
  messages: Array<{ role: "user" | "assistant"; content: string; fallback_used?: boolean }>,
): Promise<void> {
  await fetch(`${API_BASE_URL}/api/sync/${encodeURIComponent(clientId)}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ city_name: cityName, messages }),
  });
}

export async function clearSyncedMessages(clientId: string): Promise<void> {
  await fetch(`${API_BASE_URL}/api/sync/${encodeURIComponent(clientId)}/messages`, {
    method: "DELETE",
  });
}

