import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Send, Sparkles, Trash2, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import type { BriefingResponse, LocationResult } from "../types/weather";
import { formatCityLabel } from "../utils/units";

export interface DrawerItem {
  id: string;
  kind: "message" | "divider";
  role?: "user" | "assistant";
  content: string;
  timestamp?: string;
  fallbackUsed?: boolean;
}

interface SkylixDrawerProps {
  isOpen: boolean;
  city: LocationResult;
  briefing: BriefingResponse | null;
  items: DrawerItem[];
  isSending: boolean;
  onClose: () => void;
  onSendMessage: (message: string) => void;
  onClearChat: () => void;
}

const SPRING = { type: "spring" as const, stiffness: 380, damping: 32, mass: 0.8 };
const DEFAULT_CHIPS = [
  "Best time for an evening walk?",
  "Do I need sun protection today?",
  "Will it rain later tonight?",
];

export function SkylixDrawer({
  isOpen,
  city,
  briefing,
  items,
  isSending,
  onClose,
  onSendMessage,
  onClearChat,
}: SkylixDrawerProps) {
  const prefersReducedMotion = useReducedMotion();
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const cityLabel = formatCityLabel(city);
  const chips =
    briefing?.suggested_prompts && briefing.suggested_prompts.length > 0
      ? briefing.suggested_prompts
      : DEFAULT_CHIPS;

  // Focus input when drawer opens
  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 80);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  // Close on Escape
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

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    if (!isOpen) return;
    endRef.current?.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth" });
  }, [items.length, isSending, isOpen, prefersReducedMotion]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isSending) return;
    setDraft("");
    onSendMessage(trimmed);
  };

  const hasMessages = items.some((item) => item.kind === "message");

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            aria-hidden="true"
          />

          {/* Slide-over Desktop / Bottom Sheet Mobile */}
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="skylix-drawer-title"
            initial={prefersReducedMotion ? { opacity: 0 } : { x: 40, opacity: 0 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { x: 0, opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { x: 40, opacity: 0 }}
            transition={SPRING}
            className="glass-rail relative z-10 mt-auto flex h-[86vh] w-full flex-col rounded-t-3xl sm:mt-0 sm:h-full sm:max-w-[440px] sm:rounded-none sm:rounded-l-3xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-white/8 px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-skylix/40 bg-skylix/15 text-skylix">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="skylix-drawer-title"
                    className="text-sm font-semibold tracking-[-0.02em] text-text-primary"
                  >
                    Skylix
                  </h2>
                  <p className="truncate font-mono text-[10px] tracking-[0.12em] text-sky uppercase">
                    Synced with {cityLabel}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {hasMessages && (
                  <button
                    type="button"
                    onClick={onClearChat}
                    aria-label="Clear chat history"
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-elevated px-2.5 py-1.5 font-mono text-[10px] text-text-secondary transition-colors hover:border-white/25 hover:text-text-primary"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    <span>Clear Chat</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close Skylix drawer"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-surface-elevated text-text-secondary transition-colors hover:border-white/25 hover:text-text-primary"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Scrollable Messages */}
            <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4">
              {!hasMessages && (
                <div className="rounded-xl border border-skylix/25 bg-surface-elevated/80 p-4">
                  <p className="font-mono text-[10px] tracking-[0.14em] text-skylix uppercase">
                    Live Telemetry Grounded
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-text-primary/95">
                    {briefing?.briefing ||
                      `Ask me anything about ${cityLabel}'s current conditions, hourly rain risk, UV exposure, or outdoor timing.`}
                  </p>
                </div>
              )}

              {items.map((item) => {
                if (item.kind === "divider") {
                  return (
                    <div
                      key={item.id}
                      className="flex items-center gap-2 py-1"
                      role="separator"
                      aria-label={item.content}
                    >
                      <span className="h-px flex-1 bg-white/10" />
                      <span className="font-mono text-[10px] tracking-[0.1em] text-text-muted uppercase">
                        {item.content}
                      </span>
                      <span className="h-px flex-1 bg-white/10" />
                    </div>
                  );
                }

                const isUser = item.role === "user";
                return (
                  <div
                    key={item.id}
                    className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl border px-4 py-2.5 text-sm leading-relaxed ${
                        isUser
                          ? "rounded-br-md border-white/14 bg-surface-elevated text-text-primary"
                          : "rounded-bl-md border-skylix/25 bg-skylix/10 text-text-primary/95"
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{item.content}</p>
                    </div>
                    <div className="mt-1 flex items-center gap-2 px-1 font-mono text-[10px] text-text-muted tabular-nums">
                      <span>{isUser ? "You" : "Skylix"}</span>
                      {item.timestamp && <span>• {item.timestamp}</span>}
                      {!isUser && item.fallbackUsed && <span>• Telemetry fallback</span>}
                    </div>
                  </div>
                );
              })}

              {isSending && (
                <div className="flex items-start" aria-live="polite" aria-label="Skylix is typing">
                  <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-skylix/25 bg-skylix/10 px-4 py-3">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-skylix [animation-delay:0ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-skylix [animation-delay:150ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-skylix [animation-delay:300ms]" />
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </div>

            {/* Quick-Prompt Chips + Input Bar */}
            <div className="border-t border-white/8 bg-canvas/70 px-5 py-4">
              <div className="mb-3 flex flex-wrap gap-1.5">
                {chips.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isSending}
                    onClick={() => onSendMessage(prompt)}
                    className="group inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#181B22] px-2.5 py-1.5 text-[11px] font-medium text-text-secondary transition-colors hover:border-white/25 hover:text-text-primary disabled:opacity-50"
                  >
                    <span>{prompt}</span>
                    <ArrowUpRight
                      className="h-3 w-3 shrink-0 text-text-muted transition-transform duration-150 group-hover:translate-x-[2px] group-hover:-translate-y-[2px] group-hover:text-sky"
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmit} className="flex items-center gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={draft}
                  maxLength={500}
                  disabled={isSending}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={`Ask Skylix about ${city.name}...`}
                  aria-label={`Message Skylix about ${city.name}`}
                  className="flex-1 rounded-xl border border-white/12 bg-surface px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:border-skylix/60 focus:outline-none disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={!draft.trim() || isSending}
                  aria-label="Send message to Skylix"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-skylix/45 bg-skylix/20 text-text-primary transition-colors hover:border-sky/60 hover:bg-skylix/30 disabled:opacity-40"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
