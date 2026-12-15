import { ChevronRight, MapPin, Search, Sparkles, User } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

import type { AuthUser } from "../lib/auth";
import type {
  BriefingResponse,
  ForecastResponse,
  LocationResult,
  PinnedCity,
  TempUnit,
} from "../types/weather";
import { getCachedForecast, isSameCoords } from "../utils/storage";
import { formatCityLabel, formatTemp } from "../utils/units";
import { SevenDayWave } from "./SevenDayWave";
import { WeatherIcon } from "./WeatherIcon";

interface MainWeatherStageProps {
  activeCity: LocationResult;
  pinnedCities: PinnedCity[];
  forecast: ForecastResponse | null;
  briefing: BriefingResponse | null;
  isLoading: boolean;
  tempUnit: TempUnit;
  user: AuthUser | null;
  onSelectCity: (city: LocationResult) => void;
  onToggleTempUnit: (unit: TempUnit) => void;
  onOpenSearch: () => void;
  onOpenSkylix: () => void;
  onOpenAuth: () => void;
}

function formatTodayHeading(isoTime?: string): string {
  const date = isoTime ? new Date(isoTime) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

export function MainWeatherStage({
  activeCity,
  pinnedCities,
  forecast,
  briefing,
  isLoading,
  tempUnit,
  user,
  onSelectCity,
  onToggleTempUnit,
  onOpenSearch,
  onOpenSkylix,
  onOpenAuth,
}: MainWeatherStageProps) {
  const prefersReducedMotion = useReducedMotion();
  const today = forecast?.daily[0];

  // Up to 2 quick-switch cards for other pinned/recent cities
  const otherPinned = pinnedCities
    .filter((item) => !isSameCoords(item, activeCity))
    .slice(0, 2);

  return (
    <div className="flex min-w-0 flex-1 flex-col justify-between gap-8 py-2 lg:pl-4">
      {/* Top Bar: Location Title + Compact Frosted Actions */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onOpenSearch}
          className="group flex items-center gap-2.5 text-left"
        >
          <MapPin className="h-5 w-5 shrink-0 text-white" aria-hidden="true" />
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="font-display text-base font-semibold text-white group-hover:underline sm:text-lg">
              {formatCityLabel(activeCity)}
            </span>
            <span className="text-sm text-white/65">
              ({formatTodayHeading(forecast?.current.time)})
            </span>
          </div>
        </button>

        {/* Top-Right Compact Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search city (Press /)"
            title="Search city (/)"
            className="glass-pill inline-flex h-10 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/20"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>

          {/* Segmented °C / °F Pill */}
          <div
            role="group"
            aria-label="Temperature unit"
            className="glass-pill flex h-10 items-center rounded-full p-1"
          >
            {(["C", "F"] as const).map((unit) => {
              const selected = tempUnit === unit;
              return (
                <button
                  key={unit}
                  type="button"
                  onClick={() => onToggleTempUnit(unit)}
                  aria-pressed={selected}
                  className={`rounded-full px-2.5 py-1 font-mono text-xs font-semibold transition-colors ${
                    selected ? "bg-white text-slate-900" : "text-white/75 hover:text-white"
                  }`}
                >
                  °{unit}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onOpenSkylix}
            className="glass-pill inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-medium text-white transition-colors hover:bg-white/20"
          >
            <Sparkles className="h-3.5 w-3.5 text-skylix" aria-hidden="true" />
            <span>Ask Skylix</span>
          </button>

          <button
            type="button"
            onClick={onOpenAuth}
            className="glass-pill inline-flex h-10 items-center gap-2 rounded-full px-4 text-xs font-medium text-white transition-colors hover:bg-white/20"
          >
            <User className="h-3.5 w-3.5 text-white/85" aria-hidden="true" />
            <span className="max-w-[120px] truncate">
              {user ? user.name || user.email : "Sign In"}
            </span>
          </button>
        </div>
      </header>

      {/* Center Hero + Mid-Right Quick City Cards */}
      <div className="grid grid-cols-1 items-end gap-8 lg:grid-cols-12">
        {/* Left/Center Floating Weather Focal */}
        <div className="lg:col-span-7">
          {isLoading && !forecast ? (
            <div className="space-y-4">
              <div className="h-24 w-48 animate-pulse rounded-2xl bg-white/15" />
              <div className="h-12 w-72 animate-pulse rounded-xl bg-white/10" />
            </div>
          ) : forecast ? (
            <motion.div
              key={`${activeCity.latitude}-${activeCity.longitude}`}
              initial={prefersReducedMotion ? undefined : { opacity: 0, y: 12 }}
              animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
            >
              <div className="flex items-start gap-5">
                <span className="font-display text-7xl leading-none font-light tracking-tight text-white tabular-nums sm:text-[96px]">
                  {formatTemp(forecast.current.temperature_2m, tempUnit)}
                </span>

                {today && (
                  <div className="flex flex-col gap-2 pt-3">
                    <div className="glass-pill inline-flex items-center justify-between gap-4 rounded-full px-3.5 py-1 font-mono text-xs text-white/90 tabular-nums">
                      <span className="text-white/60">H</span>
                      <span>{formatTemp(today.temp_max, tempUnit)}</span>
                    </div>
                    <div className="glass-pill inline-flex items-center justify-between gap-4 rounded-full px-3.5 py-1 font-mono text-xs text-white/90 tabular-nums">
                      <span className="text-white/60">L</span>
                      <span>{formatTemp(today.temp_min, tempUnit)}</span>
                    </div>
                  </div>
                )}
              </div>

              <h1 className="font-display mt-4 text-3xl leading-[1.15] font-light tracking-[-0.02em] text-white/95 sm:text-5xl">
                {forecast.current.condition}
                <span className="block text-white/80">
                  feels like {formatTemp(forecast.current.apparent_temperature, tempUnit)}
                </span>
              </h1>

              {/* Subtle clickable Skylix 1-line whisper */}
              <button
                type="button"
                onClick={onOpenSkylix}
                className="mt-4 inline-flex max-w-xl items-center gap-2 rounded-full border border-white/15 bg-black/25 px-4 py-1.5 text-left text-xs text-white/85 backdrop-blur-md transition-colors hover:border-white/30 hover:bg-black/40"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-skylix" aria-hidden="true" />
                <span className="truncate">
                  {briefing?.briefing || `Ask Skylix about ${activeCity.name}'s forecast`}
                </span>
              </button>
            </motion.div>
          ) : null}
        </div>

        {/* Mid-Right Floating Pinned / Recently Searched Cards */}
        <div className="lg:col-span-5">
          <div className="mb-2.5 flex items-center justify-between text-xs">
            <span className="font-medium text-white/75">Pinned Cities</span>
            <button
              type="button"
              onClick={onOpenSearch}
              className="inline-flex items-center gap-0.5 font-medium text-white/80 transition-colors hover:text-white"
            >
              <span>See All</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {otherPinned.length > 0 ? (
              otherPinned.map((city) => {
                const cached = getCachedForecast(city.latitude, city.longitude);
                return (
                  <button
                    key={`${city.id}-${city.latitude}`}
                    type="button"
                    onClick={() => onSelectCity(city)}
                    className="glass-card group flex flex-col justify-between rounded-2xl p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-white/30 hover:bg-white/15"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <WeatherIcon
                        icon={cached?.current.icon ?? "cloud-sun"}
                        className="h-7 w-7"
                      />
                      <span className="font-mono text-2xl font-light text-white tabular-nums">
                        {cached ? formatTemp(cached.current.temperature_2m, tempUnit) : "—"}
                      </span>
                    </div>
                    <div className="mt-3">
                      <p className="truncate text-xs font-semibold text-white">
                        {formatCityLabel(city)}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-white/65">
                        {cached?.current.condition ?? "Tap to load live telemetry"}
                      </p>
                    </div>
                  </button>
                );
              })
            ) : (
              <button
                type="button"
                onClick={onOpenSearch}
                className="glass-card col-span-2 flex items-center justify-between rounded-2xl p-4 text-left transition-colors hover:border-white/30 hover:bg-white/12"
              >
                <div>
                  <p className="text-xs font-semibold text-white">Add another city</p>
                  <p className="mt-0.5 text-[11px] text-white/65">
                    Pin up to 5 global cities for instant switching
                  </p>
                </div>
                <Search className="h-4 w-4 text-white/75" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bottom: 7-Day Flowing Wave */}
      {forecast && <SevenDayWave daily={forecast.daily} tempUnit={tempUnit} />}
    </div>
  );
}
