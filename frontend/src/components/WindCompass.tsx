import type { WindUnit } from "../types/weather";
import { convertWind, formatCardinalDirection } from "../utils/units";

interface WindCompassProps {
  windSpeedKmh: number;
  windDirectionDeg: number | null;
  windUnit: WindUnit;
}

export function WindCompass({
  windSpeedKmh,
  windDirectionDeg,
  windUnit,
}: WindCompassProps) {
  const rotation = windDirectionDeg ?? 0;
  const speedValue = convertWind(windSpeedKmh, windUnit);
  const unitLabel = windUnit === "mph" ? "mph" : "km/h";
  const cardinal = formatCardinalDirection(windDirectionDeg);

  return (
    <div className="flex flex-col justify-between rounded-2xl border border-white/15 bg-surface-elevated p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-mono text-[11px] tracking-[0.14em] text-text-secondary uppercase">
          Wind Vector
        </h2>
        <span className="font-mono text-[10px] tracking-[0.1em] text-sky uppercase tabular-nums">
          {cardinal} {windDirectionDeg !== null ? `${windDirectionDeg}°` : ""}
        </span>
      </div>

      <div className="my-2 flex items-center justify-between gap-4">
        <svg
          viewBox="0 0 120 120"
          className="h-24 w-24 shrink-0"
          role="img"
          aria-label={`Wind compass pointing ${cardinal} at ${speedValue} ${unitLabel}`}
        >
          {/* Outer ring */}
          <circle
            cx="60"
            cy="60"
            r="46"
            fill="none"
            stroke="rgba(255,255,255,0.10)"
            strokeWidth="1.25"
          />
          <circle
            cx="60"
            cy="60"
            r="34"
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="1"
            strokeDasharray="2 4"
          />

          {/* Cardinal ticks */}
          <text
            x="60"
            y="10"
            textAnchor="middle"
            fill="#94A3B8"
            fontSize="9"
            fontFamily="JetBrains Mono, monospace"
          >
            N
          </text>
          <text
            x="112"
            y="63"
            textAnchor="middle"
            fill="#64748B"
            fontSize="9"
            fontFamily="JetBrains Mono, monospace"
          >
            E
          </text>
          <text
            x="60"
            y="116"
            textAnchor="middle"
            fill="#64748B"
            fontSize="9"
            fontFamily="JetBrains Mono, monospace"
          >
            S
          </text>
          <text
            x="8"
            y="63"
            textAnchor="middle"
            fill="#64748B"
            fontSize="9"
            fontFamily="JetBrains Mono, monospace"
          >
            W
          </text>

          {/* Rotated directional needle */}
          <g
            transform={`rotate(${rotation} 60 60)`}
            style={{ transition: "transform 450ms cubic-bezier(0.22, 1, 0.36, 1)" }}
          >
            <line
              x1="60"
              y1="88"
              x2="60"
              y2="26"
              stroke="#38BDF8"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <polygon points="60,20 55,32 65,32" fill="#38BDF8" />
            <circle cx="60" cy="60" r="4" fill="#181B22" stroke="#38BDF8" strokeWidth="1.5" />
          </g>
        </svg>

        <div className="text-right">
          <div className="font-mono text-3xl font-light tracking-tight text-text-primary tabular-nums">
            {speedValue}
          </div>
          <div className="font-mono text-xs text-text-secondary uppercase">{unitLabel}</div>
          <p className="mt-1.5 text-xs text-text-muted">10m surface flow</p>
        </div>
      </div>
    </div>
  );
}
