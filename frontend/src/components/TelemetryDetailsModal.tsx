import { useEffect } from "react";
import { X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import type { ForecastResponse, LocationResult, TempUnit, WindUnit } from "../types/weather";
import { formatCityLabel } from "../utils/units";
import { HourlyStrip } from "./HourlyStrip";
import { MetricsGrid } from "./MetricsGrid";
import { SolarArc } from "./SolarArc";
import { WindCompass } from "./WindCompass";

interface TelemetryDetailsModalProps {
  isOpen: boolean;
  city: LocationResult;
  forecast: ForecastResponse | null;
  tempUnit: TempUnit;
  windUnit: WindUnit;
  onToggleWindUnit: () => void;
  onClose: () => void;
}

export function TelemetryDetailsModal({
  isOpen,
  city,
  forecast,
  tempUnit,
  windUnit,
  onToggleWindUnit,
  onClose,
}: TelemetryDetailsModalProps) {
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  const today = forecast?.daily[0];

  return (
    <AnimatePresence>
      {isOpen && forecast && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
            aria-hidden="true"
          />

          <motion.section
            role="dialog"
            aria-modal="true"
            aria-label="Detailed weather telemetry and instruments"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 360, damping: 30, mass: 0.85 }}
            className="glass-rail relative z-10 flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-white/15 px-6 py-4">
              <div>
                <span className="font-mono text-[10px] tracking-[0.14em] text-sky uppercase">
                  Atmospheric Instruments • {forecast.timezone}
                </span>
                <h2 className="font-display mt-0.5 text-lg font-semibold text-white">
                  {formatCityLabel(city)} — 24h &amp; Telemetry Breakdown
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleWindUnit}
                  className="glass-pill rounded-full px-3 py-1 font-mono text-xs text-white transition-colors hover:bg-white/20"
                >
                  {windUnit === "kmh" ? "km/h" : "mph"}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close telemetry details"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/20"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="space-y-5 overflow-y-auto p-6">
              <HourlyStrip hourly={forecast.hourly} tempUnit={tempUnit} />

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-7">
                  <SolarArc
                    currentTime={forecast.current.time}
                    sunrise={today?.sunrise ?? ""}
                    sunset={today?.sunset ?? ""}
                    isDay={forecast.current.is_day}
                  />
                  <WindCompass
                    windSpeedKmh={forecast.current.wind_speed_10m}
                    windDirectionDeg={forecast.current.wind_direction_10m}
                    windUnit={windUnit}
                  />
                </div>
                <div className="lg:col-span-5">
                  <MetricsGrid
                    current={forecast.current}
                    aqi={forecast.aqi}
                    today={today}
                    windUnit={windUnit}
                  />
                </div>
              </div>
            </div>
          </motion.section>
        </div>
      )}
    </AnimatePresence>
  );
}
