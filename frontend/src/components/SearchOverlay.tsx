import { useEffect, useRef, useState } from "react";
import { Bookmark, Loader2, LocateFixed, MapPin, Search, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import { searchLocations } from "../services/api";
import type { LocationResult, PinnedCity } from "../types/weather";
import { MAX_PINNED_CITIES, isSameCoords } from "../utils/storage";
import { formatCityLabel } from "../utils/units";

interface SearchOverlayProps {
  isOpen: boolean;
  activeCity: LocationResult;
  pinnedCities: PinnedCity[];
  isLocating: boolean;
  onClose: () => void;
  onSelectCity: (city: LocationResult) => void;
  onTogglePinActive: () => void;
  onUnpinCity: (city: LocationResult) => void;
  onUseGeolocation: () => void;
}

export function SearchOverlay({
  isOpen,
  activeCity,
  pinnedCities,
  isLocating,
  onClose,
  onSelectCity,
  onTogglePinActive,
  onUnpinCity,
  onUseGeolocation,
}: SearchOverlayProps) {
  const prefersReducedMotion = useReducedMotion();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LocationResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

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

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearchError(null);
      setIsSearching(false);
      setHighlightedIndex(-1);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);
      try {
        const items = await searchLocations(trimmed, controller.signal);
        setResults(items);
        setHighlightedIndex(items.length > 0 ? 0 : -1);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setSearchError("Location search unavailable right now.");
          setResults([]);
        }
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const handleChoose = (city: LocationResult) => {
    onSelectCity(city);
    setQuery("");
    setResults([]);
    onClose();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (results.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % results.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1));
    } else if (event.key === "Enter" && highlightedIndex >= 0 && results[highlightedIndex]) {
      event.preventDefault();
      handleChoose(results[highlightedIndex]);
    }
  };

  const isActivePinned = pinnedCities.some((item) => isSameCoords(item, activeCity));

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-16 sm:pt-24">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            aria-hidden="true"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Search locations and manage pinned cities"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.98 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 32, mass: 0.8 }}
            className="glass-rail relative z-10 w-full max-w-xl overflow-hidden rounded-3xl p-5 sm:p-6"
          >
            {/* Search Input */}
            <div className="flex items-center gap-2.5 rounded-2xl border border-white/20 bg-black/35 px-4 py-2.5 focus-within:border-white/45">
              <Search className="h-4 w-4 shrink-0 text-white/70" aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Search any city or region..."
                aria-label="Search city"
                className="flex-1 bg-transparent text-sm text-white placeholder:text-white/50 focus:outline-none"
              />
              {isSearching && (
                <Loader2 className="h-4 w-4 animate-spin text-sky" aria-hidden="true" />
              )}
              <button
                type="button"
                onClick={onUseGeolocation}
                disabled={isLocating}
                aria-label="Use my current location"
                title="Use my location"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition-colors hover:bg-white/20 disabled:opacity-50"
              >
                {isLocating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close search"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Search Results */}
            {query.trim().length >= 2 && (
              <div className="mt-3 max-h-60 overflow-y-auto rounded-2xl border border-white/12 bg-black/30">
                {searchError ? (
                  <p className="px-4 py-3 text-xs text-red-300">{searchError}</p>
                ) : results.length === 0 && !isSearching ? (
                  <p className="px-4 py-3 text-xs text-white/70">No matching locations found</p>
                ) : (
                  <ul className="divide-y divide-white/10">
                    {results.map((item, idx) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => handleChoose(item)}
                          onMouseEnter={() => setHighlightedIndex(idx)}
                          className={`flex w-full items-center justify-between px-4 py-3 text-left transition-colors ${
                            idx === highlightedIndex ? "bg-white/15" : "hover:bg-white/8"
                          }`}
                        >
                          <span className="flex items-center gap-2.5 truncate">
                            <MapPin className="h-4 w-4 shrink-0 text-sky" aria-hidden="true" />
                            <span className="truncate text-sm font-medium text-white">
                              {item.name}
                            </span>
                            <span className="truncate text-xs text-white/65">
                              {[item.region, item.country].filter(Boolean).join(", ")}
                            </span>
                          </span>
                          <span className="ml-2 shrink-0 font-mono text-[11px] text-white/55 tabular-nums">
                            {item.latitude.toFixed(1)}, {item.longitude.toFixed(1)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Active & Pinned Cities Manager */}
            <div className="mt-5 border-t border-white/12 pt-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] tracking-[0.12em] text-white/70 uppercase">
                  Pinned Cities ({pinnedCities.length}/{MAX_PINNED_CITIES})
                </span>
                <button
                  type="button"
                  onClick={onTogglePinActive}
                  disabled={!isActivePinned && pinnedCities.length >= MAX_PINNED_CITIES}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-white/20 disabled:opacity-45"
                >
                  <Bookmark
                    className={`h-3.5 w-3.5 ${isActivePinned ? "fill-white" : ""}`}
                    aria-hidden="true"
                  />
                  <span>{isActivePinned ? `Pinned (${activeCity.name})` : `Pin ${activeCity.name}`}</span>
                </button>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {pinnedCities.map((city) => {
                  const active = isSameCoords(city, activeCity);
                  return (
                    <div
                      key={`${city.id}-${city.latitude}`}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs ${
                        active
                          ? "border-white/45 bg-white/20 text-white"
                          : "border-white/15 bg-black/25 text-white/80 hover:border-white/30"
                      }`}
                    >
                      <button type="button" onClick={() => handleChoose(city)}>
                        {formatCityLabel(city)}
                      </button>
                      {pinnedCities.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onUnpinCity(city)}
                          aria-label={`Unpin ${city.name}`}
                          className="rounded-full p-0.5 text-white/60 hover:text-white"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
