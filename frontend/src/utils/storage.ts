import type {
  ForecastResponse,
  LocationResult,
  PinnedCity,
  UserPreferences,
} from "../types/weather";

export const DEFAULT_CITY: LocationResult = {
  id: 1269843,
  name: "Kochi",
  region: "Kerala",
  country: "India",
  latitude: 9.9312,
  longitude: 76.2673,
  timezone: "Asia/Kolkata",
};

const PREFS_KEY = "skycast_preferences";
const PINNED_KEY = "skycast_pinned_cities";
const CLIENT_ID_KEY = "skycast_client_id";
const FORECAST_CACHE_PREFIX = "skycast_wx_";
const CLIENT_TTL_MS = 10 * 60 * 1000;
export const MAX_PINNED_CITIES = 5;

function generateUuidV4(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getOrCreateClientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_KEY);
    if (existing && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(existing)) {
      return existing;
    }
    const created = generateUuidV4();
    localStorage.setItem(CLIENT_ID_KEY, created);
    return created;
  } catch {
    return generateUuidV4();
  }
}

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) {
      return { temp_unit: "C", wind_unit: "kmh", last_active_city: DEFAULT_CITY };
    }
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      temp_unit: parsed.temp_unit === "F" ? "F" : "C",
      wind_unit: parsed.wind_unit === "mph" ? "mph" : "kmh",
      last_active_city: parsed.last_active_city?.name ? parsed.last_active_city : DEFAULT_CITY,
    };
  } catch {
    return { temp_unit: "C", wind_unit: "kmh", last_active_city: DEFAULT_CITY };
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadPinnedCities(): PinnedCity[] {
  try {
    const raw = localStorage.getItem(PINNED_KEY);
    if (!raw) {
      return [{ ...DEFAULT_CITY, pinned_at: new Date().toISOString() }];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_PINNED_CITIES);
  } catch {
    return [];
  }
}

export function savePinnedCities(cities: PinnedCity[]): void {
  try {
    localStorage.setItem(PINNED_KEY, JSON.stringify(cities.slice(0, MAX_PINNED_CITIES)));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function isSameCoords(a: LocationResult, b: LocationResult): boolean {
  return (
    Math.abs(a.latitude - b.latitude) < 0.02 &&
    Math.abs(a.longitude - b.longitude) < 0.02
  );
}

function makeForecastStorageKey(lat: number, lon: number): string {
  return `${FORECAST_CACHE_PREFIX}${lat.toFixed(2)}_${lon.toFixed(2)}`;
}

export function getCachedForecast(lat: number, lon: number): ForecastResponse | null {
  try {
    const raw = localStorage.getItem(makeForecastStorageKey(lat, lon));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt: number; data: ForecastResponse };
    if (Date.now() - parsed.savedAt > CLIENT_TTL_MS) {
      localStorage.removeItem(makeForecastStorageKey(lat, lon));
      return null;
    }
    return { ...parsed.data, cached: true };
  } catch {
    return null;
  }
}

export function setCachedForecast(lat: number, lon: number, data: ForecastResponse): void {
  try {
    localStorage.setItem(
      makeForecastStorageKey(lat, lon),
      JSON.stringify({ savedAt: Date.now(), data }),
    );
  } catch {
    // Ignore storage quota errors cleanly
  }
}
