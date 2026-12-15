import { Droplets } from "lucide-react";

import type { HourlyForecast, TempUnit } from "../types/weather";
import { convertTemp, formatClockTime, formatTemp } from "../utils/units";
import { WeatherIcon } from "./WeatherIcon";

interface HourlyStripProps {
  hourly: HourlyForecast[];
  tempUnit: TempUnit;
}

export function HourlyStrip({ hourly, tempUnit }: HourlyStripProps) {
  if (hourly.length === 0) return null;

  const convertedTemps = hourly.map((item) => convertTemp(item.temp, tempUnit));
  const minTemp = Math.min(...convertedTemps);
  const maxTemp = Math.max(...convertedTemps);
  const tempSpan = Math.max(maxTemp - minTemp, 1);

  const svgWidth = 560;
  const svgHeight = 44;
  const padX = 12;
  const padY = 8;

  const points = convertedTemps.map((value, idx) => {
    const x =
      hourly.length === 1
        ? svgWidth / 2
        : padX + (idx / (hourly.length - 1)) * (svgWidth - padX * 2);
    const y = padY + (1 - (value - minTemp) / tempSpan) * (svgHeight - padY * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const polylinePoints = points.join(" ");

  return (
    <section
      aria-label="24-hour forecast"
      className="rounded-2xl border border-white/15 bg-surface p-6"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-mono text-[11px] tracking-[0.14em] text-text-secondary uppercase">
          24-Hour Trajectory
        </h2>
        <span className="font-mono text-[11px] text-text-muted tabular-nums">
          {minTemp}° – {maxTemp}°{tempUnit}
        </span>
      </div>

      {/* Subtle SVG Temperature Curve */}
      <div className="mt-3 overflow-hidden rounded-xl border border-white/6 bg-surface-elevated/50 px-2 py-1.5">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="h-10 w-full overflow-visible"
          role="img"
          aria-label="24-hour temperature curve"
        >
          <defs>
            <linearGradient id="hourlyCurveGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="50%" stopColor="#FF5E1A" />
              <stop offset="100%" stopColor="#818CF8" />
            </linearGradient>
          </defs>
          <polyline
            fill="none"
            stroke="url(#hourlyCurveGrad)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polylinePoints}
          />
        </svg>
      </div>

      {/* Horizontal Scrollable Hourly Cards */}
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
        {hourly.map((hour, index) => {
          const isNow = index === 0;
          return (
            <div
              key={hour.time}
              className={`flex min-w-[78px] shrink-0 flex-col items-center justify-between rounded-xl border px-2.5 py-3 ${
                isNow
                  ? "border-sky/60 bg-surface-elevated"
                  : "border-white/12 bg-canvas"
              }`}
            >
              <span className="font-mono text-[11px] text-text-secondary tabular-nums">
                {isNow ? "Now" : formatClockTime(hour.time)}
              </span>

              <div className="my-2.5">
                <WeatherIcon icon={hour.icon} className="h-5 w-5" />
              </div>

              <span className="font-mono text-sm font-medium text-text-primary tabular-nums">
                {formatTemp(hour.temp, tempUnit)}
              </span>

              <div className="mt-2 flex w-full flex-col items-center gap-1">
                <div className="flex items-center gap-0.5 font-mono text-[10px] text-sky tabular-nums">
                  <Droplets className="h-2.5 w-2.5" aria-hidden="true" />
                  <span>{hour.rain_prob}%</span>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-white/8">
                  <div
                    className="h-full rounded-full bg-sky transition-all"
                    style={{ width: `${Math.min(100, Math.max(4, hour.rain_prob))}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
