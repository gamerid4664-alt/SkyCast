import { useState, type ReactNode } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Sparkles,
} from "lucide-react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";

import {
  isNeonAuthConfigured,
  signInWithEmail,
  signUpWithEmail,
  type AuthUser,
} from "../lib/auth";
import type { ForecastResponse, LocationResult, TempUnit } from "../types/weather";
import { formatCityLabel, formatTemp } from "../utils/units";
import { SkycastLogo } from "./SkycastLogo";

interface LandingCoverProps {
  activeCity: LocationResult;
  forecast: ForecastResponse | null;
  tempUnit: TempUnit;
  user: AuthUser | null;
  onEnterApp: () => void;
  onAuthSuccess: (user: AuthUser) => void;
  onSignOut: () => void;
}

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

function MaskRise({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }
  return (
    <div className={`overflow-hidden ${className}`}>
      <motion.div
        initial={{ y: "110%", opacity: 0 }}
        animate={{ y: "0%", opacity: 1 }}
        transition={{ duration: 0.72, delay, ease: EASE_OUT }}
      >
        {children}
      </motion.div>
    </div>
  );
}

export function LandingCover({
  activeCity,
  forecast,
  tempUnit,
  user,
  onEnterApp,
  onAuthSuccess,
  onSignOut,
}: LandingCoverProps) {
  const prefersReducedMotion = useReducedMotion();

  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Interactive 3D extrude tilt values for the Sign In / Sign Up card
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const rotateX = useSpring(useTransform(mouseY, [-0.5, 0.5], [7, -7]), {
    stiffness: 220,
    damping: 26,
  });
  const rotateY = useSpring(useTransform(mouseX, [-0.5, 0.5], [-8, 8]), {
    stiffness: 220,
    damping: 26,
  });

  const handleCardPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const normX = (event.clientX - rect.left) / rect.width - 0.5;
    const normY = (event.clientY - rect.top) / rect.height - 0.5;
    mouseX.set(normX);
    mouseY.set(normY);
  };

  const handleCardPointerLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }
    if (mode === "signup" && !name.trim()) {
      setError("Please enter your full name.");
      return;
    }
    if (mode === "signup" && password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setIsSubmitting(true);
    const result =
      mode === "signin"
        ? await signInWithEmail(email, password)
        : await signUpWithEmail(name, email, password);
    setIsSubmitting(false);

    if (result.error) {
      setError(result.error);
      return;
    }
    if (result.user) {
      setPassword("");
      onAuthSuccess(result.user);
    }
  };

  return (
    <div className="relative z-10 mx-auto flex min-h-screen max-w-[1440px] flex-col justify-between p-4 sm:p-6 lg:p-10">
      {/* Top Minimal Brand Header */}
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <motion.div
            initial={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.9, rotateX: 18 }}
            animate={prefersReducedMotion ? undefined : { opacity: 1, scale: 1, rotateX: 0 }}
            transition={{ duration: 0.6, ease: EASE_OUT }}
            className="extrude-badge rounded-2xl"
          >
            <SkycastLogo className="h-11 w-11" />
          </motion.div>
          <div>
            <MaskRise delay={0.05}>
              <span className="font-display block text-lg font-semibold tracking-[-0.02em] text-white">
                Skycast
              </span>
            </MaskRise>
            <MaskRise delay={0.12}>
              <span className="font-mono block text-[10px] tracking-[0.14em] text-white/65 uppercase">
                WeatherCover + Skylix AI
              </span>
            </MaskRise>
          </div>
        </div>

        <motion.button
          type="button"
          onClick={onEnterApp}
          initial={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
          animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.15 }}
          className="glass-pill inline-flex h-10 items-center gap-2 rounded-full px-4 text-xs font-medium text-white transition-colors hover:bg-white/20"
        >
          <span>Open Live Forecast</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </motion.button>
      </header>

      {/* Main Split Stage: Mask-Rise Editorial Left + 3D Extruded Sign Up / Sign In Card Right */}
      <div className="my-auto grid grid-cols-1 items-center gap-10 py-10 lg:grid-cols-12 lg:gap-12">
        {/* Left: Logo Wordmark, Headline, Caption, and Live Telemetry Strip */}
        <div className="lg:col-span-7">
          <MaskRise delay={0.08}>
            <div className="glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 font-mono text-[11px] tracking-[0.12em] text-white/85 uppercase">
              <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
              <span>Live Telemetry • Neon Sync</span>
            </div>
          </MaskRise>

          <h1 className="font-display mt-6 text-5xl leading-[1.04] font-light tracking-[-0.03em] text-white sm:text-6xl lg:text-7xl">
            <MaskRise delay={0.16}>
              <span>Atmospheric clarity,</span>
            </MaskRise>
            <MaskRise delay={0.26}>
              <span className="font-medium text-white/90">before you step out.</span>
            </MaskRise>
          </h1>

          <MaskRise delay={0.36}>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-white/78 sm:text-lg">
              Skycast transforms live Open-Meteo forecasts, air quality indexes, and 7-day thermal
              curves into calm visual telemetry—paired with Skylix, your grounded weather copilot.
            </p>
          </MaskRise>

          <MaskRise delay={0.44}>
            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={onEnterApp}
                className="extrude-cta inline-flex h-12 items-center gap-2.5 rounded-full bg-white px-6 text-sm font-semibold text-slate-900 transition-transform duration-200 hover:-translate-y-0.5 hover:bg-slate-100"
              >
                <span>Explore Live Weather</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              {forecast && (
                <button
                  type="button"
                  onClick={onEnterApp}
                  className="glass-pill inline-flex h-12 items-center gap-3 rounded-full px-5 text-xs text-white/90 transition-colors hover:bg-white/20"
                >
                  <Sparkles className="h-3.5 w-3.5 text-skylix" aria-hidden="true" />
                  <span className="font-medium">{formatCityLabel(activeCity)}</span>
                  <span className="font-mono text-sm font-semibold text-white tabular-nums">
                    {formatTemp(forecast.current.temperature_2m, tempUnit)}
                  </span>
                </button>
              )}
            </div>
          </MaskRise>
        </div>

        {/* Right: 3D Extruded Sign Up & Sign In Frosted Glass Card */}
        <div
          className="perspective-stage lg:col-span-5"
          onPointerMove={handleCardPointerMove}
          onPointerLeave={handleCardPointerLeave}
        >
          <motion.div
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 28, rotateX: 12, rotateY: -8 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, y: 0, rotateX: 0, rotateY: 0 }
            }
            transition={{ duration: 0.8, delay: 0.22, ease: EASE_OUT }}
            style={
              prefersReducedMotion
                ? undefined
                : {
                    rotateX,
                    rotateY,
                    transformStyle: "preserve-3d",
                  }
            }
            className="relative"
          >
            {/* Physical 3D Extruded Depth Planes */}
            <div
              className="pointer-events-none absolute inset-0 translate-x-3 translate-y-3 rounded-3xl border border-white/12 bg-black/45"
              style={{ transform: "translateZ(-28px)" }}
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-0 translate-x-1.5 translate-y-1.5 rounded-3xl border border-white/18 bg-white/[0.04]"
              style={{ transform: "translateZ(-14px)" }}
              aria-hidden="true"
            />

            {/* Front Frosted Glass Auth Card */}
            <div className="glass-rail relative rounded-3xl p-6 sm:p-8">
              {user ? (
                <div className="space-y-5">
                  <MaskRise delay={0.28}>
                    <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 font-mono text-[11px] text-emerald-200">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Neon Cloud Sync Active</span>
                    </div>
                  </MaskRise>

                  <MaskRise delay={0.34}>
                    <h2 className="font-display text-2xl font-medium text-white">
                      Welcome back{user.name ? `, ${user.name}` : ""}
                    </h2>
                    <p className="mt-1 font-mono text-xs text-white/70">{user.email}</p>
                  </MaskRise>

                  <p className="text-sm leading-relaxed text-white/75">
                    Your pinned cities, °C/°F preferences, and Skylix history are synced to your
                    Neon account.
                  </p>

                  <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={onEnterApp}
                      className="flex flex-1 items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-200"
                    >
                      <span>Enter Weather App</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="glass-pill rounded-full px-5 py-3 text-xs font-medium text-white transition-colors hover:bg-white/20"
                    >
                      Sign Out
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <MaskRise delay={0.28}>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-[10px] tracking-[0.14em] text-sky uppercase">
                          Neon Auth • Cloud Sync
                        </span>
                        <h2 className="font-display mt-1 text-2xl font-medium text-white">
                          {mode === "signup" ? "Create your account" : "Welcome back"}
                        </h2>
                      </div>
                    </div>
                  </MaskRise>

                  <MaskRise delay={0.34}>
                    <p className="mt-1.5 text-xs leading-relaxed text-white/70">
                      Save up to 5 pinned locations and keep your Skylix AI threads synced.
                    </p>
                  </MaskRise>

                  {/* Segmented Sign Up | Sign In Tabs */}
                  <div
                    role="tablist"
                    aria-label="Authentication mode"
                    className="mt-5 grid grid-cols-2 gap-1 rounded-full border border-white/15 bg-black/35 p-1"
                  >
                    {(["signup", "signin"] as const).map((tab) => {
                      const active = mode === tab;
                      return (
                        <button
                          key={tab}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => {
                            setError(null);
                            setMode(tab);
                          }}
                          className={`relative z-10 rounded-full py-2 text-xs font-semibold transition-colors ${
                            active ? "text-slate-900" : "text-white/75 hover:text-white"
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId={prefersReducedMotion ? undefined : "landing-auth-tab"}
                              transition={{ type: "spring", stiffness: 380, damping: 32 }}
                              className="absolute inset-0 -z-10 rounded-full bg-white"
                              aria-hidden="true"
                            />
                          )}
                          {tab === "signup" ? "Sign Up" : "Sign In"}
                        </button>
                      );
                    })}
                  </div>

                  {!isNeonAuthConfigured && (
                    <p className="mt-4 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                      Neon Auth URL is not configured in `frontend/.env`.
                    </p>
                  )}

                  {error && (
                    <div
                      role="alert"
                      className="mt-4 rounded-xl border border-red-400/45 bg-red-500/15 px-3.5 py-2.5 text-xs text-red-100"
                    >
                      {error}
                    </div>
                  )}

                  <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
                    {mode === "signup" && (
                      <div>
                        <label htmlFor="landing-name" className="block text-xs font-medium text-white/80">
                          Full Name
                        </label>
                        <input
                          id="landing-name"
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Alex Rivera"
                          className="mt-1 h-10 w-full rounded-xl border border-white/20 bg-black/35 px-3.5 text-sm text-white placeholder:text-white/45 focus:border-white/50 focus:outline-none"
                        />
                      </div>
                    )}

                    <div>
                      <label htmlFor="landing-email" className="block text-xs font-medium text-white/80">
                        Email
                      </label>
                      <input
                        id="landing-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="mt-1 h-10 w-full rounded-xl border border-white/20 bg-black/35 px-3.5 text-sm text-white placeholder:text-white/45 focus:border-white/50 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="landing-password"
                        className="block text-xs font-medium text-white/80"
                      >
                        Password
                      </label>
                      <div className="relative mt-1">
                        <input
                          id="landing-password"
                          type={showPassword ? "text" : "password"}
                          required
                          minLength={mode === "signup" ? 8 : 1}
                          autoComplete={mode === "signin" ? "current-password" : "new-password"}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={mode === "signup" ? "Minimum 8 characters" : "Enter password"}
                          className="h-10 w-full rounded-xl border border-white/20 bg-black/35 pr-10 pl-3.5 text-sm text-white placeholder:text-white/45 focus:border-white/50 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          className="absolute top-1/2 right-2.5 -translate-y-1/2 p-1 text-white/60 hover:text-white"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting || !isNeonAuthConfigured}
                      aria-busy={isSubmitting}
                      className="mt-1 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-white text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-200 disabled:opacity-50"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          <span>{mode === "signup" ? "Creating Account..." : "Signing In..."}</span>
                        </>
                      ) : (
                        <>
                          <span>{mode === "signup" ? "Create Free Account" : "Sign In"}</span>
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </>
                      )}
                    </button>
                  </form>

                  <div className="mt-4 text-center">
                    <button
                      type="button"
                      onClick={onEnterApp}
                      className="text-xs text-white/70 transition-colors hover:text-white hover:underline"
                    >
                      Continue without signing in →
                    </button>
                  </div>
                </>
              )}
            </div>
          </motion.div>
        </div>
      </div>

      {/* Minimal Grounded Footer Line */}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-white/12 pt-4 font-mono text-[10px] tracking-[0.14em] text-white/55 uppercase">
        <span>SKYCAST • OPEN-METEO TELEMETRY</span>
        <span>SKYLIX AI COPILOT</span>
        <span>NEON POSTGRES + AUTH</span>
      </footer>
    </div>
  );
}
