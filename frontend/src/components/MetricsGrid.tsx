import { Droplets, Eye, ShieldCheck, Sun } from "lucide-react";

import type { AirQuality, CurrentWeather, DailyForecast, WindUnit } from "../types/weather";
import { formatVisibility } from "../utils/units";

interface MetricsGridProps {
  current: CurrentWeather;
  aqi: AirQuality | null;
  today?: DailyForecast;
  windUnit: WindUnit;
}

function getUvLabel(uv: number): { label: string; colorClass: string } {
  if (uv >= 11) return { label: "Extreme", colorClass: "text-red-400" };
  if (uv >= 8) return { label: "Very High", colorClass: "text-solar" };
  if (uv >= 6) return { label: "High", colorClass: "text-solar" };
  if (uv >= 3) return { label: "Moderate", colorClass: "text-amber-300" };
  return { label: "Low", colorClass: "text-emerald-400" };
}

function getAqiAccent(usAqi: number | null): string {
  if (usAqi === null) return "text-text-muted";
  if (usAqi <= 50) return "text-emerald-400";
  if (usAqi <= 100) return "text-amber-300";
  if (usAqi <= 150) return "text-solar";
  return "text-red-400";
}

export function MetricsGrid({ current, aqi, today, windUnit }: MetricsGridProps) {
  const uvMax = today?.uv_max ?? 0;
  const uvMeta = getUvLabel(uvMax);
  const aqiAccent = getAqiAccent(aqi?.us_aqi ?? null);

  return (
    <div className="flex h-full flex-col justify-between gap-3.5">
      {/* Air Quality Card */}
      <section
        aria-label="Air quality index"
        className="rounded-2xl border border-white/15 bg-surface p-5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] tracking-[0.14em] text-text-secondary uppercase">
            <ShieldCheck className="h-3.5 w-3.5 text-sky" aria-hidden="true" />
            Air Quality
          </span>
          <span className={`font-mono text-[10px] uppercase ${aqiAccent}`}>
            {aqi?.category ?? "Unavailable"}
          </span>
        </div>

        <div className="mt-2.5 flex items-baseline justify-between gap-2">
          <span className="font-mono text-2xl font-medium text-text-primary tabular-nums">
            {aqi?.us_aqi ?? "—"}
          </span>
          <span className="font-mono text-[11px] text-text-muted tabular-nums">
            {aqi?.pm2_5 !== null && aqi?.pm2_5 !== undefined ? `PM2.5 ${aqi.pm2_5}` : "US AQI"}
            {aqi?.pm10 !== null && aqi?.pm10 !== undefined ? ` • PM10 ${aqi.pm10}` : ""}
          </span>
        </div>
      </section>

      {/* UV Index Card */}
      <section
        aria-label="UV index"
        className="rounded-2xl border border-white/15 bg-surface p-5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] tracking-[0.14em] text-text-secondary uppercase">
            <Sun className="h-3.5 w-3.5 text-solar" aria-hidden="true" />
            UV Peak
          </span>
          <span className={`font-mono text-[10px] uppercase ${uvMeta.colorClass}`}>
            {uvMeta.label}
          </span>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-3">
          <span className="font-mono text-2xl font-medium text-text-primary tabular-nums">
            {uvMax.toFixed(1)}
          </span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/8">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-300 to-solar"
              style={{ width: `${Math.min(100, Math.max(8, (uvMax / 11) * 100))}%` }}
            />
          </div>
        </div>
      </section>

      {/* Humidity & Visibility Compact Stack */}
      <div className="grid grid-cols-2 gap-3.5">
        <section
          aria-label="Humidity"
          className="rounded-2xl border border-white/15 bg-surface p-4"
        >
          <span className="inline-flex items-center gap-1 font-mono text-[10px] tracking-[0.12em] text-text-secondary uppercase">
            <Droplets className="h-3 w-3 text-sky" aria-hidden="true" />
            Humidity
          </span>
          <p className="mt-2 font-mono text-xl font-medium text-text-primary tabular-nums">
            {current.relative_humidity_2m}%
          </p>
        </section>

        <section
          aria-label="Visibility"
          className="rounded-2xl border border-white/15 bg-surface p-4"
        >
          <span className="inline-flex items-center gap-1 font-mono text-[10px] tracking-[0.12em] text-text-secondary uppercase">
            <Eye className="h-3 w-3 text-text-secondary" aria-hidden="true" />
            Visibility
          </span>
          <p className="mt-2 font-mono text-xl font-medium text-text-primary tabular-nums">
            {formatVisibility(current.visibility, windUnit)}
          </p>
        </section>
      </div>
    </div>
  );
}
