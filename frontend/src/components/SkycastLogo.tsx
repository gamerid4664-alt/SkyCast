interface SkycastLogoProps {
  className?: string;
}

export function SkycastLogo({ className = "h-10 w-10" }: SkycastLogoProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="skycastSunGrad" x1="12" y1="8" x2="34" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFB074" />
          <stop offset="100%" stopColor="#FF6B2C" />
        </linearGradient>
        <linearGradient id="skycastArcGrad" x1="8" y1="34" x2="40" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#F8FAFC" />
        </linearGradient>
      </defs>

      {/* Outer architectural ring */}
      <rect
        x="2"
        y="2"
        width="44"
        height="44"
        rx="14"
        fill="rgba(255,255,255,0.08)"
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="1.5"
      />

      {/* Solar orb */}
      <circle cx="29" cy="18" r="6.5" fill="url(#skycastSunGrad)" />

      {/* Atmospheric cloud / horizon arc */}
      <path
        d="M 10 30 Q 20 18 30 27 T 39 24"
        stroke="url(#skycastArcGrad)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M 11 35.5 H 37"
        stroke="rgba(255,255,255,0.38)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
