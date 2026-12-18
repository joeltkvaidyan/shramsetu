import { useId } from "react";

/**
 * ShramSetu brand mark: a bridge over three supporting pillars, drawn as a
 * simple geometric SVG so it stays sharp at any size and never needs an extra
 * image request. `onDark` swaps the wordmark to white for green surfaces.
 */
export function Logo({
  size = 40,
  onDark = false,
  showText = true,
  tagline = false,
  className = "",
}: {
  size?: number;
  onDark?: boolean;
  showText?: boolean;
  tagline?: boolean;
  className?: string;
}) {
  const gid = useId().replace(/:/g, "");
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        role="img"
        aria-label="ShramSetu"
        className="shrink-0"
      >
        <defs>
          <linearGradient id={`g-${gid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#128653" />
            <stop offset="100%" stopColor="#075C3B" />
          </linearGradient>
        </defs>
        <rect width="48" height="48" rx="13" fill={`url(#g-${gid})`} />
        {/* bridge deck */}
        <path
          d="M9 25c4.5-6 10.5-9 15-9s10.5 3 15 9"
          fill="none"
          stroke="#D9A441"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        {/* bridge pillars */}
        <path
          d="M14 27v10M24 27v10M34 27v10M10 37h28"
          stroke="#ffffff"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <circle cx="24" cy="18.5" r="2.4" fill="#ffffff" />
      </svg>
      {showText && (
        <span className="flex flex-col leading-tight">
          <span
            className={`font-display text-xl font-bold tracking-tight ${
              onDark ? "text-white" : "text-brand-700 dark:text-brand-300"
            }`}
          >
            ShramSetu
          </span>
          {tagline && (
            <span
              className={`text-[11px] font-semibold tracking-wide ${
                onDark ? "text-brand-100/80" : "text-ink-muted"
              }`}
            >
              Connect • Support • Empower
            </span>
          )}
        </span>
      )}
    </span>
  );
}
