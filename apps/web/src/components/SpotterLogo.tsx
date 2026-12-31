export interface SpotterLogoProps {
  className?: string;
}

/**
 * Matching inline SVG brand mark paired with /favicon.svg.
 */
export function SpotterLogo({ className = "h-9 w-9" }: SpotterLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="spotter-logo-bg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#115267" />
          <stop offset="100%" stopColor="#072733" />
        </linearGradient>
        <linearGradient id="spotter-logo-route" x1="16" y1="44" x2="48" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="55%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#f8fafc" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#spotter-logo-bg)" />
      <rect
        x="2.75"
        y="2.75"
        width="58.5"
        height="58.5"
        rx="15.25"
        stroke="white"
        strokeOpacity="0.16"
        strokeWidth="1.5"
      />
      <path
        d="M16 42C22 39 25 27 33 25C40 23.25 43 27.5 48 20"
        stroke="url(#spotter-logo-route)"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="42" r="5" fill="#10b981" stroke="#072733" strokeWidth="2" />
      <circle cx="33" cy="25" r="4" fill="#f8fafc" />
      <circle cx="48" cy="20" r="5.5" fill="#f43f5e" stroke="#f8fafc" strokeWidth="2" />
    </svg>
  );
}
