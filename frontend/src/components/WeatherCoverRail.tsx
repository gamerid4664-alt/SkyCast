import { ChevronRight, Info, MapPin } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

import type { LocationResult, PinnedCity } from "../types/weather";
import { isSameCoords } from "../utils/storage";
import type { WeatherStatusSummary } from "../utils/themeEngine";
import { formatCityLabel } from "../utils/units";
import { SkycastLogo } from "./SkycastLogo";

interface WeatherCoverRailProps {
  activeCity: LocationResult;
  pinnedCities: PinnedCity[];
  status: WeatherStatusSummary;
  onSelectCity: (city: LocationResult) => void;
  onOpenDetails: () => void;
  onOpenSearch: () => void;
  onGoHome: () => void;
}

function projectToGlobe(lat: number, lon: number): { cx: number; cy: number } {
  // Simple equirectangular projection inside a circle centered at (60, 60) radius 42
  const normX = Math.max(-1, Math.min(1, lon / 180));
  const normY = Math.max(-1, Math.min(1, lat / 90));
  return {
    cx: 60 + normX * 30,
    cy: 60 - normY * 26,
  };
}

export function WeatherCoverRail({
  activeCity,
  pinnedCities,
  status,
  onSelectCity,
  onOpenDetails,
  onOpenSearch,
  onGoHome,
}: WeatherCoverRailProps) {
  const prefersReducedMotion = useReducedMotion();

  // Compute endpoint along quadratic curve M 16 74 Q 115 72 174 16
  const t = Math.max(0.2, Math.min(0.96, status.severityRatio));
  const u = 1 - t;
  const endX = u * u * 16 + 2 * u * t * 115 + t * t * 174;
  const endY = u * u * 74 + 2 * u * t * 72 + t * t * 16;

  const pinPos = projectToGlobe(activeCity.latitude, activeCity.longitude);

  return (
    <aside
      aria-label="Skycast telemetry sidebar"
      className="glass-rail flex w-full shrink-0 flex-col justify-between gap-6 rounded-3xl p-5 lg:w-[276px]"
    >
      {/* Brand Title with Horizon Arc */}
      <button
        type="button"
        onClick={onGoHome}
        aria-label="Return to Skycast landing page"
        className="group pt-1 text-center"
      >
        <div className="flex items-center justify-center gap-2.5">
          <SkycastLogo className="h-7 w-7 transition-transform duration-200 group-hover:scale-105" />
          <span className="font-display text-[22px] font-medium tracking-[-0.02em] text-white">
            Skycast
          </span>
        </div>
        <svg
          viewBox="0 0 180 14"
          className="mx-auto mt-1 h-3 w-36"
          aria-hidden="true"
        >
          <path
            d="M 16 11 Q 90 1 164 11"
            fill="none"
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
        </svg>
      </button>

      {/* Status Telemetry Card */}
      <div>
        <span className="mb-2 block text-xs font-medium text-white/75">Status</span>
        <div className="glass-card rounded-2xl p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-md bg-white/15 px-2 py-0.5 font-mono text-[11px] font-medium text-white tabular-nums">
              {status.deltaText}
            </span>
            <button
              type="button"
              onClick={onOpenDetails}
              aria-label="Inspect atmospheric status details"
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/10 hover:text-white"
            >
              <Info className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="relative mt-2">
            <svg
              viewBox="0 0 190 90"
              className="h-24 w-full overflow-visible"
              role="img"
              aria-label={`Atmospheric status is ${status.label}`}
            >
              <defs>
                <linearGradient id="statusCurveGrad" x1="0" y1="1" x2="1" y2="0">
                  <stop offset="0%" stopColor="#38BDF8" />
                  <stop offset="55%" stopColor="#F59E0B" />
                  <stop offset="100%" stopColor="#FB7185" />
                </linearGradient>
                <filter id="dotGlow" x="-60%" y="-60%" width="220%" height="220%">
                  <feGaussianBlur stdDeviation="3" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              <motion.path
                d="M 16 74 Q 115 72 174 16"
                fill="none"
                stroke="url(#statusCurveGrad)"
                strokeWidth="2.5"
                strokeLinecap="round"
                initial={prefersReducedMotion ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
              />

              {/* Glowing indicator point */}
              <motion.g
                animate={{ x: endX, y: endY }}
                transition={{ type: "spring", stiffness: 260, damping: 24 }}
                filter="url(#dotGlow)"
              >
                <circle r="6" fill="rgba(255,255,255,0.28)" />
                <circle r="3.5" fill="#FFFFFF" />
              </motion.g>
            </svg>

            {/* Floating status badge */}
            <span
              className="absolute top-6 left-6 rounded-full border border-white/25 bg-white/90 px-3 py-0.5 text-[11px] font-semibold text-slate-900 shadow-lg"
            >
              {status.label}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenDetails}
          className="mt-2.5 flex w-full items-center justify-center gap-1 text-xs font-medium text-white/80 transition-colors hover:text-white"
        >
          <span>See more details</span>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Select Area Globe Card */}
      <div className="pt-1">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-white/75">Select Area</span>
          <div className="flex items-center gap-1.5" role="group" aria-label="Pinned city quick dots">
            {pinnedCities.slice(0, 5).map((city) => {
              const active = isSameCoords(city, activeCity);
              return (
                <button
                  key={`${city.id}-${city.latitude}`}
                  type="button"
                  onClick={() => onSelectCity(city)}
                  aria-label={`Switch to ${city.name}`}
                  title={city.name}
                  className={`h-2 rounded-full transition-all ${
                    active ? "w-4 bg-white" : "w-2 bg-white/35 hover:bg-white/65"
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* Stylized Globe with Dynamic Pin */}
        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Open city search and area selector"
          className="group relative mx-auto mt-4 flex h-32 w-32 items-center justify-center rounded-full transition-transform duration-200 hover:scale-[1.03]"
        >
          <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-xl" aria-hidden="true">
            <defs>
              <radialGradient id="globeBase" cx="38%" cy="32%" r="68%">
                <stop offset="0%" stopColor="rgba(255,255,255,0.45)" />
                <stop offset="55%" stopColor="rgba(165,138,112,0.55)" />
                <stop offset="100%" stopColor="rgba(42,35,30,0.85)" />
              </radialGradient>
              <clipPath id="globeClip">
                <circle cx="60" cy="60" r="46" />
              </clipPath>
            </defs>

            <circle
              cx="60"
              cy="60"
              r="46"
              fill="url(#globeBase)"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="1.25"
            />

            {/* Stylized continent silhouettes clipped inside globe */}
            <g clipPath="url(#globeClip)" fill="rgba(34,26,20,0.58)">
              <path d="M 18 38 Q 34 26 48 36 T 58 56 Q 48 72 34 78 Q 22 65 18 38 Z" />
              <path d="M 56 26 Q 78 20 96 34 Q 102 52 88 64 Q 72 60 62 46 Z" />
              <path d="M 66 66 Q 82 62 94 74 Q 88 92 72 90 Q 62 80 66 66 Z" />
            </g>

            {/* Subtle latitude & meridian hairlines */}
            <ellipse
              cx="60"
              cy="60"
              rx="24"
              ry="46"
              fill="none"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="0.8"
            />
            <line
              x1="14"
              y1="60"
              x2="106"
              y2="60"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="0.8"
            />
          </svg>

          {/* Animated location marker */}
          <motion.div
            animate={{ left: `${(pinPos.cx / 120) * 100}%`, top: `${(pinPos.cy / 120) * 100}%` }}
            transition={{ type: "spring", stiffness: 260, damping: 22 }}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-full"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-slate-900 shadow-lg">
              <MapPin className="h-4 w-4 fill-slate-900" aria-hidden="true" />
            </div>
          </motion.div>
        </button>

        {/* Active City Pill */}
        <button
          type="button"
          onClick={onOpenSearch}
          className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-full border border-white/15 bg-black/30 px-3 py-2 text-center text-[11px] font-medium text-white/90 transition-colors hover:border-white/35 hover:bg-black/45"
        >
          <span className="truncate">{formatCityLabel(activeCity)}</span>
        </button>
      </div>
    </aside>
  );
}
