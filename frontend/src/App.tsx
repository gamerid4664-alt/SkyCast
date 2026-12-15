import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import { AtmosphericCanvas } from "./components/AtmosphericCanvas";
import { AuthModal } from "./components/AuthModal";
import { LandingCover } from "./components/LandingCover";
import { MainWeatherStage } from "./components/MainWeatherStage";
import { SearchOverlay } from "./components/SearchOverlay";
import { SkylixDrawer, type DrawerItem } from "./components/SkylixDrawer";
import { TelemetryDetailsModal } from "./components/TelemetryDetailsModal";
import { ToastStack, type ToastItem } from "./components/ToastStack";
import { WeatherCoverRail } from "./components/WeatherCoverRail";
import {
  getActiveSessionUser,
  signOutAccount,
  type AuthUser,
} from "./lib/auth";
import {
  appendSyncedMessages,
  clearSyncedMessages,
  fetchForecast,
  fetchSkylixBriefing,
  fetchSyncState,
  sendSkylixChat,
  syncPinnedCities,
  syncPreferences,
} from "./services/api";
import type {
  BriefingResponse,
  ChatTurn,
  ForecastResponse,
  LocationResult,
  PinnedCity,
  TempUnit,
} from "./types/weather";
import {
  DEFAULT_CITY,
  MAX_PINNED_CITIES,
  getCachedForecast,
  getOrCreateClientId,
  isSameCoords,
  loadPinnedCities,
  loadPreferences,
  savePinnedCities,
  savePreferences,
  setCachedForecast,
} from "./utils/storage";
import { computeWeatherStatus } from "./utils/themeEngine";
import { formatCityLabel } from "./utils/units";

function nowTimestamp(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function App() {
  const prefersReducedMotion = useReducedMotion();
  const [view, setView] = useState<"landing" | "app">("landing");
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [guestClientId] = useState(() => getOrCreateClientId());
  const syncId = authUser?.id ?? guestClientId;

  const [prefs, setPrefs] = useState(() => loadPreferences());
  const [activeCity, setActiveCity] = useState<LocationResult>(
    () => loadPreferences().last_active_city,
  );
  const [pinnedCities, setPinnedCities] = useState<PinnedCity[]>(() => loadPinnedCities());

  const [forecast, setForecast] = useState<ForecastResponse | null>(null);
  const [briefing, setBriefing] = useState<BriefingResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLocating, setIsLocating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Overlays & Drawers
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Skylix Chat & Toasts
  const [chatItems, setChatItems] = useState<DrawerItem[]>([]);
  const [isSendingChat, setIsSendingChat] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const chatAbortRef = useRef<AbortController | null>(null);
  const toastTimersRef = useRef<number[]>([]);
  const dbEnabledRef = useRef(false);
  const hydratedRef = useRef(false);

  const pushToast = useCallback((message: string, variant: "info" | "error" = "info") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, variant }]);
    const timer = window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
    toastTimersRef.current.push(timer);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      chatAbortRef.current?.abort();
    };
  }, []);

  // Global "/" or Cmd/Ctrl+K shortcut for search
  useEffect(() => {
    const handleGlobalKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isInputFocused =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;

      if (
        (event.key === "k" && (event.metaKey || event.ctrlKey)) ||
        (!isInputFocused && event.key === "/")
      ) {
        event.preventDefault();
        setIsSearchOpen(true);
      }
    };
    window.addEventListener("keydown", handleGlobalKey);
    return () => window.removeEventListener("keydown", handleGlobalKey);
  }, []);

  // Restore Neon Auth session
  useEffect(() => {
    let mounted = true;
    void getActiveSessionUser().then((sessionUser) => {
      if (mounted && sessionUser) {
        setAuthUser(sessionUser);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Hydrate profile, pinned cities, and chat history from Neon PostgreSQL
  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;
    hydratedRef.current = false;

    async function hydrateFromNeon() {
      try {
        const synced = await fetchSyncState(syncId, controller.signal);
        if (!mounted) return;
        dbEnabledRef.current = synced.db_enabled;

        if (!synced.db_enabled) {
          hydratedRef.current = true;
          return;
        }

        if (synced.has_profile) {
          setPrefs((prev) => ({
            ...prev,
            temp_unit: synced.temp_unit,
            wind_unit: synced.wind_unit,
            last_active_city: synced.last_active_city ?? prev.last_active_city,
          }));
          if (synced.last_active_city) {
            setActiveCity(synced.last_active_city);
          }
          if (synced.pinned_cities.length > 0) {
            setPinnedCities(synced.pinned_cities);
          }
          setChatItems(
            synced.messages.map((msg) => ({
              id: msg.id,
              kind: "message" as const,
              role: msg.role,
              content: msg.content,
              fallbackUsed: msg.fallback_used,
              timestamp: new Date(msg.created_at).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              }),
            })),
          );
        } else {
          const initialPrefs = loadPreferences();
          const initialPinned = loadPinnedCities();
          void syncPreferences(
            syncId,
            initialPrefs.temp_unit,
            initialPrefs.wind_unit,
            initialPrefs.last_active_city,
          );
          void syncPinnedCities(syncId, initialPinned);
        }
      } catch {
        // Non-blocking: localStorage remains active
      } finally {
        if (mounted) {
          hydratedRef.current = true;
        }
      }
    }

    void hydrateFromNeon();
    return () => {
      mounted = false;
      controller.abort();
    };
  }, [syncId]);

  useEffect(() => {
    savePreferences({ ...prefs, last_active_city: activeCity });
    if (hydratedRef.current && dbEnabledRef.current) {
      void syncPreferences(syncId, prefs.temp_unit, prefs.wind_unit, activeCity).catch(() => {});
    }
  }, [syncId, prefs, activeCity]);

  useEffect(() => {
    savePinnedCities(pinnedCities);
    if (hydratedRef.current && dbEnabledRef.current) {
      void syncPinnedCities(syncId, pinnedCities).catch(() => {});
    }
  }, [syncId, pinnedCities]);

  // Fetch forecast & non-blocking Skylix briefing
  useEffect(() => {
    const forecastController = new AbortController();
    const briefingController = new AbortController();
    let active = true;

    async function loadWeather() {
      setErrorMessage(null);
      setBriefing(null);

      const cached = getCachedForecast(activeCity.latitude, activeCity.longitude);
      let weatherData = cached;

      if (weatherData) {
        setForecast(weatherData);
        setIsLoading(false);
      } else {
        setIsLoading(true);
        try {
          weatherData = await fetchForecast(
            activeCity.latitude,
            activeCity.longitude,
            forecastController.signal,
          );
          if (!active) return;
          setCachedForecast(activeCity.latitude, activeCity.longitude, weatherData);
          setForecast(weatherData);
          setIsLoading(false);
        } catch (err) {
          if (!active || (err as Error).name === "AbortError") return;
          const msg = (err as Error).message || "Unable to fetch forecast telemetry.";
          setErrorMessage(msg);
          pushToast(msg, "error");
          setIsLoading(false);
          return;
        }
      }

      if (!weatherData || !active) return;

      try {
        const briefRes = await fetchSkylixBriefing(
          formatCityLabel(activeCity),
          weatherData,
          activeCity.latitude,
          activeCity.longitude,
          briefingController.signal,
        );
        if (active) {
          setBriefing(briefRes);
        }
      } catch {
        // Non-blocking fallback
      }
    }

    loadWeather();

    return () => {
      active = false;
      forecastController.abort();
      briefingController.abort();
    };
  }, [activeCity, reloadNonce, pushToast]);

  const switchCity = (nextCity: LocationResult) => {
    if (isSameCoords(nextCity, activeCity) && nextCity.name === activeCity.name) {
      return;
    }
    setActiveCity(nextCity);
    setChatItems((prev) => {
      const hasMessages = prev.some((item) => item.kind === "message");
      if (!hasMessages) return prev;
      return [
        ...prev,
        {
          id: `div-${Date.now()}`,
          kind: "divider",
          content: `Switched to ${formatCityLabel(nextCity)}`,
        },
      ];
    });
  };

  const handleTogglePin = () => {
    const exists = pinnedCities.some((item) => isSameCoords(item, activeCity));
    if (exists) {
      setPinnedCities((prev) => prev.filter((item) => !isSameCoords(item, activeCity)));
      pushToast(`Removed ${activeCity.name} from pinned cities.`);
      return;
    }
    if (pinnedCities.length >= MAX_PINNED_CITIES) {
      pushToast(`Maximum ${MAX_PINNED_CITIES} pinned cities reached.`, "info");
      return;
    }
    setPinnedCities((prev) => [...prev, { ...activeCity, pinned_at: new Date().toISOString() }]);
    pushToast(`Pinned ${activeCity.name}.`);
  };

  const handleUnpinCity = (city: LocationResult) => {
    setPinnedCities((prev) => prev.filter((item) => !isSameCoords(item, city)));
  };

  const handleUseGeolocation = () => {
    if (!navigator.geolocation) {
      pushToast("Geolocation is unavailable in this browser. Showing default city.", "info");
      switchCity(DEFAULT_CITY);
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setIsLocating(false);
        setIsSearchOpen(false);
        switchCity({
          id: Date.now(),
          name: "Current Location",
          region: `${position.coords.latitude.toFixed(2)}°, ${position.coords.longitude.toFixed(2)}°`,
          country: "",
          latitude: Number(position.coords.latitude.toFixed(4)),
          longitude: Number(position.coords.longitude.toFixed(4)),
          timezone: "auto",
        });
      },
      () => {
        setIsLocating(false);
        pushToast(`Location permission denied. Staying on ${activeCity.name}.`, "info");
      },
      { timeout: 8000 },
    );
  };

  const handleToggleTempUnit = (unit: TempUnit) => {
    setPrefs((prev) => ({ ...prev, temp_unit: unit }));
  };

  const handleToggleWindUnit = () => {
    setPrefs((prev) => ({
      ...prev,
      wind_unit: prev.wind_unit === "kmh" ? "mph" : "kmh",
    }));
  };

  const handleAuthSuccess = (user: AuthUser) => {
    setAuthUser(user);
    setView("app");
    pushToast(`Signed in as ${user.name || user.email}. Cloud sync active.`);
  };

  const handleSignOut = async () => {
    await signOutAccount();
    setAuthUser(null);
    setChatItems([]);
    pushToast("Signed out.");
  };

  const handleSendChat = async (message: string) => {
    if (!forecast) {
      pushToast("Wait for weather telemetry to load before asking Skylix.", "info");
      return;
    }

    const userItem: DrawerItem = {
      id: `u-${Date.now()}`,
      kind: "message",
      role: "user",
      content: message,
      timestamp: nowTimestamp(),
    };

    let lastDividerIdx = -1;
    for (let i = chatItems.length - 1; i >= 0; i -= 1) {
      if (chatItems[i].kind === "divider") {
        lastDividerIdx = i;
        break;
      }
    }
    const activeSlice = lastDividerIdx >= 0 ? chatItems.slice(lastDividerIdx + 1) : chatItems;
    const historyTurns: ChatTurn[] = activeSlice
      .filter((item): item is DrawerItem & { role: "user" | "assistant" } =>
        item.kind === "message" && Boolean(item.role),
      )
      .slice(-6)
      .map((item) => ({ role: item.role, content: item.content }));

    setChatItems((prev) => [...prev, userItem]);
    setIsSendingChat(true);

    chatAbortRef.current?.abort();
    const controller = new AbortController();
    chatAbortRef.current = controller;

    try {
      const response = await sendSkylixChat(
        formatCityLabel(activeCity),
        message,
        forecast,
        historyTurns,
        controller.signal,
      );
      const assistantItem: DrawerItem = {
        id: `a-${Date.now()}`,
        kind: "message",
        role: "assistant",
        content: response.reply,
        timestamp: nowTimestamp(),
        fallbackUsed: response.fallback_used,
      };
      setChatItems((prev) => [...prev, assistantItem]);
      if (dbEnabledRef.current) {
        void appendSyncedMessages(syncId, formatCityLabel(activeCity), [
          { role: "user", content: message, fallback_used: false },
          { role: "assistant", content: response.reply, fallback_used: response.fallback_used },
        ]).catch(() => {});
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        pushToast("Skylix could not reach the backend. Please try again.", "error");
      }
    } finally {
      setIsSendingChat(false);
    }
  };

  const handleClearChat = () => {
    chatAbortRef.current?.abort();
    setIsSendingChat(false);
    setChatItems([]);
    if (dbEnabledRef.current) {
      void clearSyncedMessages(syncId).catch(() => {});
    }
  };

  const today = forecast?.daily[0];
  const weatherStatus = computeWeatherStatus(
    forecast?.current.weather_code ?? 2,
    forecast?.current.is_day ?? 1,
    forecast?.aqi ?? null,
    today,
  );

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-canvas text-white">
      <AtmosphericCanvas
        backdrop={weatherStatus.backdrop}
        backdropUrl={weatherStatus.backdropUrl}
      />

      <AnimatePresence mode="wait">
        {view === "landing" ? (
          <motion.div
            key="landing"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
            transition={{ duration: 0.3 }}
          >
            <LandingCover
              activeCity={activeCity}
              forecast={forecast}
              tempUnit={prefs.temp_unit}
              user={authUser}
              onEnterApp={() => setView("app")}
              onAuthSuccess={handleAuthSuccess}
              onSignOut={handleSignOut}
            />
          </motion.div>
        ) : (
          <motion.main
            key="app"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            transition={{ duration: 0.3 }}
            className="relative z-10 mx-auto flex min-h-screen max-w-[1440px] flex-col gap-6 p-4 sm:p-6 lg:flex-row lg:items-stretch lg:gap-8 lg:p-8"
          >
            <WeatherCoverRail
              activeCity={activeCity}
              pinnedCities={pinnedCities}
              status={weatherStatus}
              onSelectCity={switchCity}
              onOpenDetails={() => setIsDetailsOpen(true)}
              onOpenSearch={() => setIsSearchOpen(true)}
              onGoHome={() => setView("landing")}
            />

            <div className="flex min-w-0 flex-1 flex-col justify-between">
              {errorMessage && (
                <div
                  role="alert"
                  className="glass-card mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4"
                >
                  <div className="flex items-center gap-2.5">
                    <AlertCircle className="h-5 w-5 text-red-400" aria-hidden="true" />
                    <span className="text-xs text-white/90">{errorMessage}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReloadNonce((n) => n + 1)}
                    className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-white hover:bg-white/20"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Retry
                  </button>
                </div>
              )}

              <MainWeatherStage
                activeCity={activeCity}
                pinnedCities={pinnedCities}
                forecast={forecast}
                briefing={briefing}
                isLoading={isLoading}
                tempUnit={prefs.temp_unit}
                user={authUser}
                onSelectCity={switchCity}
                onToggleTempUnit={handleToggleTempUnit}
                onOpenSearch={() => setIsSearchOpen(true)}
                onOpenSkylix={() => setIsDrawerOpen(true)}
                onOpenAuth={() => setIsAuthOpen(true)}
              />
            </div>
          </motion.main>
        )}
      </AnimatePresence>

      <SearchOverlay
        isOpen={isSearchOpen}
        activeCity={activeCity}
        pinnedCities={pinnedCities}
        isLocating={isLocating}
        onClose={() => setIsSearchOpen(false)}
        onSelectCity={switchCity}
        onTogglePinActive={handleTogglePin}
        onUnpinCity={handleUnpinCity}
        onUseGeolocation={handleUseGeolocation}
      />

      <TelemetryDetailsModal
        isOpen={isDetailsOpen}
        city={activeCity}
        forecast={forecast}
        tempUnit={prefs.temp_unit}
        windUnit={prefs.wind_unit}
        onToggleWindUnit={handleToggleWindUnit}
        onClose={() => setIsDetailsOpen(false)}
      />

      <AuthModal
        isOpen={isAuthOpen}
        user={authUser}
        onClose={() => setIsAuthOpen(false)}
        onAuthSuccess={handleAuthSuccess}
        onSignOut={handleSignOut}
      />

      <SkylixDrawer
        isOpen={isDrawerOpen}
        city={activeCity}
        briefing={briefing}
        items={chatItems}
        isSending={isSendingChat}
        onClose={() => setIsDrawerOpen(false)}
        onSendMessage={handleSendChat}
        onClearChat={handleClearChat}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
