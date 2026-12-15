import type { LocationResult, TempUnit, WindUnit } from "../types/weather";

export function convertTemp(celsius: number, unit: TempUnit): number {
  if (unit === "F") {
    return Math.round((celsius * 9) / 5 + 32);
  }
  return Math.round(celsius);
}

export function formatTemp(celsius: number, unit: TempUnit): string {
  return `${convertTemp(celsius, unit)}°`;
}

export function convertWind(kmh: number, unit: WindUnit): number {
  if (unit === "mph") {
    return Math.round(kmh * 0.621371);
  }
  return Math.round(kmh);
}

export function formatWind(kmh: number, unit: WindUnit): string {
  return `${convertWind(kmh, unit)} ${unit === "mph" ? "mph" : "km/h"}`;
}

export function formatVisibility(meters: number | null, windUnit: WindUnit): string {
  if (meters === null) return "—";
  if (windUnit === "mph") {
    const miles = meters / 1609.34;
    return `${miles >= 10 ? Math.round(miles) : miles.toFixed(1)} mi`;
  }
  const km = meters / 1000;
  return `${km >= 10 ? Math.round(km) : km.toFixed(1)} km`;
}

export function formatClockTime(isoString: string): string {
  if (!isoString) return "--:--";
  const match = isoString.match(/T(\d{2}:\d{2})/);
  return match ? match[1] : isoString;
}

export function formatWeekday(dateStr: string, index: number): string {
  if (index === 0) return "Today";
  const parsed = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", { weekday: "short" });
}

export function formatCityLabel(city: LocationResult): string {
  return [city.name, city.region || city.country].filter(Boolean).join(", ");
}

export function formatCardinalDirection(degrees: number | null): string {
  if (degrees === null) return "—";
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const index = Math.round((((degrees % 360) + 360) % 360) / 45) % 8;
  return dirs[index];
}
