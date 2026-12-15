import { formatClockTime } from "../utils/units";

interface SolarArcProps {
  currentTime: string;
  sunrise: string;
  sunset: string;
  isDay: number;
}

function toMinutes(isoTime: string): number | null {
  const match = isoTime.match(/T(\d{2}):(\d{2})/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function bezierPoint(t: number): { x: number; y: number } {
  const clamped = Math.max(0, Math.min(1, t));
  const u = 1 - clamped;
  const x = u * u * 16 + 2 * u * clamped * 100 + clamped * clamped * 184;
  const y = u * u * 72 + 2 * u * clamped * 8 + clamped * clamped * 72;
  return { x, y };
}

export function SolarArc({ currentTime, sunrise, sunset, isDay }: SolarArcProps) {
  const nowMin = toMinutes(currentTime);
  const riseMin = toMinutes(sunrise);
  const setMin = toMinutes(sunset);

  let progress = 0.5;
  if (nowMin !== null && riseMin !== null && setMin !== null && setMin > riseMin) {
    progress = Math.max(0, Math.min(1, (nowMin - riseMin) / (setMin - riseMin)));
  } else if (isDay === 0) {
    progress = 0;
  }

  const sunPos = bezierPoint(progress);
  const isSunUp = isDay === 1 && progress > 0 && progress < 1;

  return (
    <div className="flex flex-col justify-between rounded-2xl border border-white/15 bg-surface-elevated p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-mono text-[11px] tracking-[0.14em] text-text-secondary uppercase">
          Solar Trajectory
        </h2>
        <span className="font-mono text-[10px] tracking-[0.1em] text-solar uppercase">
          {isSunUp ? `${Math.round(progress * 100)}% DAYLIGHT` : "NIGHT"}
        </span>
      </div>

      <div className="my-2 flex items-center justify-center">
        <svg
          viewBox="0 0 200 88"
          className="h-24 w-full max-w-[260px]"
          role="img"
          aria-label={`Solar arc between sunrise ${formatClockTime(sunrise)} and sunset ${formatClockTime(sunset)}`}
        >
          <defs>
            <linearGradient id="solarArcStroke" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="rgba(255, 94, 26, 0.35)" />
              <stop offset="50%" stopColor="#FF5E1A" />
              <stop offset="100%" stopColor="rgba(129, 140, 248, 0.45)" />
            </linearGradient>
          </defs>

          {/* Horizon line */}
          <line
            x1="10"
            y1="72"
            x2="190"
            y2="72"
            stroke="rgba(255,255,255,0.10)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          {/* Trajectory arc */}
          <path
            d="M 16 72 Q 100 8 184 72"
            fill="none"
            stroke="url(#solarArcStroke)"
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Endpoint markers */}
          <circle cx="16" cy="72" r="2.5" fill="rgba(255,255,255,0.35)" />
          <circle cx="184" cy="72" r="2.5" fill="rgba(255,255,255,0.35)" />

          {/* Sun marker */}
          {isSunUp ? (
            <g>
              <circle cx={sunPos.x} cy={sunPos.y} r="10" fill="rgba(255, 94, 26, 0.22)" />
              <circle cx={sunPos.x} cy={sunPos.y} r="4.5" fill="#FF5E1A" />
            </g>
          ) : (
            <circle
              cx={progress >= 1 ? 184 : 16}
              cy={72}
              r="4"
              fill="#818CF8"
            />
          )}
        </svg>
      </div>

      <div className="flex items-center justify-between border-t border-white/6 pt-3 font-mono text-xs tabular-nums">
        <div>
          <span className="block text-[10px] text-text-muted uppercase">Sunrise</span>
          <span className="text-text-primary">{formatClockTime(sunrise)}</span>
        </div>
        <div className="text-right">
          <span className="block text-[10px] text-text-muted uppercase">Sunset</span>
          <span className="text-text-primary">{formatClockTime(sunset)}</span>
        </div>
      </div>
    </div>
  );
}
