import type { AirQuality, DailyForecast } from "../types/weather";

export type BackdropKey = "storm" | "clear-day" | "fog" | "night";

export interface WeatherStatusSummary {
  backdrop: BackdropKey;
  backdropUrl: string;
  label: "Good" | "Moderate" | "Elevated" | "Dangerous";
  deltaText: string;
  severityRatio: number; // 0.15 to 0.96
  badgeColor: string;
}

export function resolveBackdrop(weatherCode: number, isDay: number): BackdropKey {
  if (weatherCode >= 65 || weatherCode >= 95 || (weatherCode >= 80 && weatherCode <= 82)) {
    return "storm";
  }
  if (weatherCode === 45 || weatherCode === 48 || (weatherCode >= 51 && weatherCode <= 63)) {
    return "fog";
  }
  if (isDay === 0) {
    return "night";
  }
  return "clear-day";
}

export function computeWeatherStatus(
  weatherCode: number,
  isDay: number,
  aqi: AirQuality | null,
  today?: DailyForecast,
): WeatherStatusSummary {
  const backdrop = resolveBackdrop(weatherCode, isDay);
  const backdropUrl = `/backdrops/${backdrop}.jpg`;

  const usAqi = aqi?.us_aqi ?? 35;
  const rainMax = today?.rain_prob_max ?? 10;
  const uvMax = today?.uv_max ?? 3;

  // Normalized 0..1 atmospheric advisory score from live AQI, rain, UV, and storm code
  const aqiScore = Math.min(1, usAqi / 200);
  const rainScore = Math.min(1, rainMax / 100);
  const uvScore = Math.min(1, uvMax / 11);
  const stormBoost = weatherCode >= 95 ? 0.35 : weatherCode >= 61 ? 0.18 : 0;

  const combined = Math.min(
    0.96,
    Math.max(0.18, aqiScore * 0.45 + rainScore * 0.3 + uvScore * 0.25 + stormBoost),
  );

  if (combined >= 0.72 || weatherCode >= 95 || usAqi > 150) {
    return {
      backdrop,
      backdropUrl,
      label: "Dangerous",
      deltaText: usAqi > 100 ? `AQI ${usAqi}` : `${rainMax}% rain`,
      severityRatio: combined,
      badgeColor: "#FB7185",
    };
  }
  if (combined >= 0.5 || usAqi > 100 || uvMax >= 8 || rainMax >= 60) {
    return {
      backdrop,
      backdropUrl,
      label: "Elevated",
      deltaText: uvMax >= 8 ? `UV ${uvMax.toFixed(1)}` : `AQI ${usAqi}`,
      severityRatio: combined,
      badgeColor: "#F59E0B",
    };
  }
  if (combined >= 0.32 || usAqi > 50 || rainMax >= 30) {
    return {
      backdrop,
      backdropUrl,
      label: "Moderate",
      deltaText: `↑ ${Math.round(combined * 100)}% idx`,
      severityRatio: combined,
      badgeColor: "#38BDF8",
    };
  }
  return {
    backdrop,
    backdropUrl,
    label: "Good",
    deltaText: `AQI ${usAqi}`,
    severityRatio: combined,
    badgeColor: "#34D399",
  };
}
