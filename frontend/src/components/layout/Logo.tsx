/**
 * ShramSetu brand mark: an identity-card tile with one corner cut, carrying a
 * bridge — marigold arch, white deck and two piers. Flat fill, sharp at any
 * size, no extra image request. `onDark` swaps the wordmark to white.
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
        {/* Card tile with the top-right corner cut, like a punched ID card. */}
        <path
          d="M8 4H36L44 12V38a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4Z"
          fill="#0E7480"
        />
        {/* bridge arch */}
        <path
          d="M9 27C13 19.5 18 16 24 16s11 3.5 15 11"
          fill="none"
          stroke="#F2B441"
          strokeWidth="3"
          strokeLinecap="round"
        />
        {/* deck and two piers */}
        <path
          d="M7 29h34M15 29v8M33 29v8"
          stroke="#ffffff"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </svg>
      {showText && (
        <span className="flex flex-col leading-tight">
          <span
            className={`font-display text-xl font-bold tracking-tight ${
              onDark ? "text-white" : "text-ink"
            }`}
          >
            ShramSetu
          </span>
          {tagline && (
            <span
              className={`text-xs font-medium ${onDark ? "text-white/75" : "text-ink-muted"}`}
            >
              A bridge to welfare
            </span>
          )}
        </span>
      )}
    </span>
  );
}
