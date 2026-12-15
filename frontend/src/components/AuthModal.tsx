import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Eye, EyeOff, Loader2, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import {
  isNeonAuthConfigured,
  signInWithEmail,
  signUpWithEmail,
  type AuthUser,
} from "../lib/auth";

interface AuthModalProps {
  isOpen: boolean;
  user: AuthUser | null;
  onClose: () => void;
  onAuthSuccess: (user: AuthUser) => void;
  onSignOut: () => void;
}

export function AuthModal({
  isOpen,
  user,
  onClose,
  onAuthSuccess,
  onSignOut,
}: AuthModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }
    if (mode === "signup" && !name.trim()) {
      setError("Please enter your name.");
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
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
            aria-hidden="true"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Skycast Account Sign In and Sign Up"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.98 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 360, damping: 30, mass: 0.85 }}
            className="glass-rail relative z-10 w-full max-w-md rounded-3xl p-6 sm:p-7"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="font-mono text-[10px] tracking-[0.14em] text-sky uppercase">
                  Neon Auth + Postgres Sync
                </span>
                <h2 className="font-display mt-1 text-xl font-semibold text-white">
                  {user ? "Your Skycast Account" : mode === "signin" ? "Sign In" : "Create Account"}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close account modal"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/20"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {user ? (
              <div className="mt-6 space-y-4">
                <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-4">
                  <div className="flex items-center gap-2 font-mono text-xs text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Cloud sync active</span>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-white">
                    {user.name || "Skycast Member"}
                  </p>
                  <p className="font-mono text-xs text-white/70">{user.email}</p>
                </div>
                <p className="text-xs leading-relaxed text-white/75">
                  Your pinned cities, °C/°F preferences, and Skylix chats are saved to your Neon
                  PostgreSQL account.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onSignOut();
                    onClose();
                  }}
                  className="w-full rounded-full border border-white/20 bg-white/10 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <>
                <div
                  role="tablist"
                  aria-label="Authentication mode"
                  className="mt-5 grid grid-cols-2 gap-1.5 rounded-full border border-white/15 bg-black/30 p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === "signin"}
                    onClick={() => {
                      setError(null);
                      setMode("signin");
                    }}
                    className={`rounded-full py-1.5 text-xs font-semibold transition-colors ${
                      mode === "signin" ? "bg-white text-slate-900" : "text-white/70 hover:text-white"
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === "signup"}
                    onClick={() => {
                      setError(null);
                      setMode("signup");
                    }}
                    className={`rounded-full py-1.5 text-xs font-semibold transition-colors ${
                      mode === "signup" ? "bg-white text-slate-900" : "text-white/70 hover:text-white"
                    }`}
                  >
                    Sign Up
                  </button>
                </div>

                {!isNeonAuthConfigured && (
                  <p className="mt-4 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                    Neon Auth URL is not configured in `frontend/.env`.
                  </p>
                )}

                {error && (
                  <div
                    role="alert"
                    className="mt-4 rounded-xl border border-red-500/40 bg-red-500/15 px-3.5 py-2.5 text-xs text-red-200"
                  >
                    {error}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                  {mode === "signup" && (
                    <div>
                      <label htmlFor="modal-name" className="block text-xs font-medium text-white/80">
                        Full Name
                      </label>
                      <input
                        id="modal-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Alex Rivera"
                        className="mt-1.5 h-10 w-full rounded-xl border border-white/20 bg-black/35 px-3.5 text-sm text-white placeholder:text-white/45 focus:border-white/45 focus:outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor="modal-email" className="block text-xs font-medium text-white/80">
                      Email
                    </label>
                    <input
                      id="modal-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="mt-1.5 h-10 w-full rounded-xl border border-white/20 bg-black/35 px-3.5 text-sm text-white placeholder:text-white/45 focus:border-white/45 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="modal-password"
                      className="block text-xs font-medium text-white/80"
                    >
                      Password
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        id="modal-password"
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={mode === "signup" ? 8 : 1}
                        autoComplete={mode === "signin" ? "current-password" : "new-password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === "signup" ? "Minimum 8 characters" : "Enter password"}
                        className="h-10 w-full rounded-xl border border-white/20 bg-black/35 pr-10 pl-3.5 text-sm text-white placeholder:text-white/45 focus:border-white/45 focus:outline-none"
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
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-white text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-200 disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>{mode === "signin" ? "Signing In..." : "Creating Account..."}</span>
                      </>
                    ) : (
                      <>
                        <span>{mode === "signin" ? "Sign In" : "Create Free Account"}</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </form>
              </>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
