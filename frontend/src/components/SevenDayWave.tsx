import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";

import type { DailyForecast, TempUnit } from "../types/weather";
import { convertTemp } from "../utils/units";

interface SevenDayWaveProps {
  daily: DailyForecast[];
  tempUnit: TempUnit;
}

interface Point {
  x: number;
  y: number;
}

function buildSmoothSplinePath(points: Point[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let path = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    path += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return path;
}

function fullWeekday(dateStr: string): string {
  const parsed = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", { weekday: "long" });
}

export function SevenDayWave({ daily, tempUnit }: SevenDayWaveProps) {
  const prefersReducedMotion = useReducedMotion();
  const [selectedIdx, setSelectedIdx] = useState(0);

  const days = daily.slice(0, 7);
  if (days.length === 0) return null;

  const activeIdx = Math.min(selectedIdx, days.length - 1);
  const temps = days.map((d) => convertTemp(d.temp_max, tempUnit));
  const minT = Math.min(...temps);
  const maxT = Math.max(...temps);
  const span = Math.max(maxT - minT, 1);

  const svgWidth = 840;
  const svgHeight = 96;
  const padY = 20;

  const points: Point[] = temps.map((val, idx) => {
    const colWidth = svgWidth / days.length;
    const x = colWidth * idx + colWidth / 2;
    const y = padY + (1 - (val - minT) / span) * (svgHeight - padY * 2);
    return { x, y };
  });

  const splinePath = buildSmoothSplinePath(points);
  const activePoint = points[activeIdx];
  const activeDay = days[activeIdx];

  return (
    <section aria-label="7-day forecast wave" className="w-full pt-4">
      {/* Day Labels Row */}
      <div className="grid grid-cols-7 gap-1 text-center">
        {days.map((day, idx) => {
          const active = idx === activeIdx;
          return (
            <button
              key={day.date}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              onMouseEnter={() => setSelectedIdx(idx)}
              className={`truncate py-1 text-xs font-medium transition-colors sm:text-sm ${
                active ? "text-white" : "text-white/65 hover:text-white/90"
              }`}
            >
              {fullWeekday(day.date)}
            </button>
          );
        })}
      </div>

      {/* Glowing Spline Curve */}
      <div className="relative mt-1">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="h-24 w-full overflow-visible"
          role="img"
          aria-label={`7-day temperature curve, ${fullWeekday(activeDay.date)} high ${temps[activeIdx]} degrees`}
        >
          <defs>
            <filter id="starGlow" x="-120%" y="-120%" width="340%" height="340%">
              <feGaussianBlur stdDeviation="5" result="glow" />
              <feMerge>
                <feMergeNode in="glow" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Vertical dashed indicator from selected weekday down to node */}
          <motion.line
            animate={{ x1: activePoint.x, x2: activePoint.x, y2: activePoint.y }}
            y1={0}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            stroke="rgba(255,255,255,0.45)"
            strokeWidth="1.2"
            strokeDasharray="3 4"
          />

          {/* Flowing temperature curve */}
          <motion.path
            d={splinePath}
            fill="none"
            stroke="rgba(255,255,255,0.78)"
            strokeWidth="1.75"
            strokeLinecap="round"
            initial={prefersReducedMotion ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          />

          {/* Glowing orb / starburst on active node */}
          <motion.g
            animate={{ x: activePoint.x, y: activePoint.y }}
            transition={{ type: "spring", stiffness: 320, damping: 26 }}
            filter="url(#starGlow)"
          >
            <circle r="9" fill="rgba(255,255,255,0.22)" />
            <circle r="4" fill="#FFFFFF" />
          </motion.g>
        </svg>
      </div>

      {/* Temperatures Row */}
      <div className="mt-1 grid grid-cols-7 gap-1 text-center">
        {days.map((day, idx) => {
          const active = idx === activeIdx;
          return (
            <button
              key={day.date}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={`font-mono text-xl transition-all tabular-nums sm:text-3xl ${
                active ? "font-medium text-white" : "font-light text-white/45 hover:text-white/75"
              }`}
            >
              {temps[idx]}°
            </button>
          );
        })}
      </div>

      {/* Subtle Active Day Telemetry Strip */}
      <div className="mt-3 flex flex-wrap items-center justify-center gap-4 font-mono text-[11px] text-white/70 tabular-nums">
        <span>{activeDay.condition}</span>
        <span>•</span>
        <span>
          Low {convertTemp(activeDay.temp_min, tempUnit)}° / High{" "}
          {convertTemp(activeDay.temp_max, tempUnit)}°
        </span>
        <span>•</span>
        <span>Rain {activeDay.rain_prob_max}%</span>
        <span>•</span>
        <span>UV {activeDay.uv_max.toFixed(1)}</span>
      </div>
    </section>
  );
}
