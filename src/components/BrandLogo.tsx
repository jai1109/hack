interface BrandLogoProps {
  size?: number;
}

export function BrandLogo({ size = 36 }: BrandLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0 drop-shadow-xs transition-transform duration-200 group-hover:scale-105"
    >
      <defs>
        <linearGradient id="rl-route-accent" x1="4" y1="35" x2="36" y2="35" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="55%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#FFFF1A" />
        </linearGradient>
        <linearGradient id="rl-surface" x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#090D16" />
        </linearGradient>
      </defs>

      {/* Chamfered ledger badge */}
      <path
        d="M 9 2 H 29.5 L 38 10.5 V 31 C 38 34.866 34.866 38 31 38 H 9 C 5.134 38 2 34.866 2 31 V 9 C 2 5.134 5.134 2 9 2 Z"
        fill="url(#rl-surface)"
      />
      <path
        d="M 9 2.6 H 29.25 L 37.4 10.75 V 31 C 37.4 34.535 34.535 37.4 31 37.4 H 9 C 5.465 37.4 2.6 34.535 2.6 31 V 9 C 2.6 5.465 5.465 2.6 9 2.6 Z"
        stroke="#FFFFFF"
        strokeOpacity="0.14"
        strokeWidth="1.2"
      />

      {/* Folded ledger corner in signature electric yellow */}
      <path
        d="M 29.5 2 L 38 10.5 H 32 C 30.619 10.5 29.5 9.381 29.5 8 V 2 Z"
        fill="#FFFF1A"
      />

      {/* Monogram "R" in crisp white */}
      <path
        d="M 9.2 27.5 V 11.5 H 15.6 C 18.6 11.5 20.4 13.15 20.4 15.7 C 20.4 18.25 18.6 19.85 15.6 19.85 H 9.2"
        stroke="#FFFFFF"
        strokeWidth="3.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 14.8 19.85 L 20.1 27.5"
        stroke="#FFFFFF"
        strokeWidth="3.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Monogram "L" in signature #ffff1a */}
      <path
        d="M 24.4 11.5 V 27.5 H 31.6"
        stroke="#FFFF1A"
        strokeWidth="3.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Route underline accent */}
      <rect
        x="8"
        y="32"
        width="24"
        height="2.4"
        rx="1.2"
        fill="url(#rl-route-accent)"
      />
    </svg>
  );
}
