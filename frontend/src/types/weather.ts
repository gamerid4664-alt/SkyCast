export type TempUnit = "C" | "F";
export type WindUnit = "kmh" | "mph";

export interface LocationResult {
  id: number;
  name: string;
  region: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface PinnedCity extends LocationResult {
  pinned_at: string;
}

export interface UserPreferences {
  temp_unit: TempUnit;
  wind_unit: WindUnit;
  last_active_city: LocationResult;
}

export interface CurrentWeather {
  time: string;
  temperature_2m: number;
  apparent_temperature: number;
  relative_humidity_2m: number;
  wind_speed_10m: number;
  wind_direction_10m: number | null;
  visibility: number | null;
  is_day: number;
  weather_code: number;
  condition: string;
  icon: string;
}

export interface AirQuality {
  us_aqi: number | null;
  category: string;
  pm2_5: number | null;
  pm10: number | null;
}

export interface HourlyForecast {
  time: string;
  temp: number;
  rain_prob: number;
  condition: string;
  icon: string;
}

export interface DailyForecast {
  date: string;
  temp_max: number;
  temp_min: number;
  uv_max: number;
  rain_prob_max: number;
  sunrise: string;
  sunset: string;
  condition: string;
  icon: string;
}

export interface ForecastResponse {
  timezone: string;
  cached: boolean;
  current: CurrentWeather;
  aqi: AirQuality | null;
  hourly: HourlyForecast[];
  daily: DailyForecast[];
}

export interface BriefingResponse {
  assistant: string;
  briefing: string;
  suggested_prompts: string[];
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
  timestamp?: string;
}

export interface ChatResponse {
  assistant: string;
  reply: string;
  fallback_used: boolean;
}

export interface SyncMessageItem {
  id: string;
  city_name: string;
  role: "user" | "assistant";
  content: string;
  fallback_used: boolean;
  created_at: string;
}

export interface SyncStateResponse {
  db_enabled: boolean;
  has_profile: boolean;
  temp_unit: TempUnit;
  wind_unit: WindUnit;
  last_active_city: LocationResult | null;
  pinned_cities: PinnedCity[];
  messages: SyncMessageItem[];
}

