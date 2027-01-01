import { motion } from "framer-motion";
import { RefreshCw, type LucideIcon } from "lucide-react";
import { fadeUp, hoverLift } from "../../lib/motion";

export interface KpiCardProps {
  label: string;
  value: string | number | null;
  icon: LucideIcon;
  tone?: "brand" | "success" | "warning" | "neutral";
  /** Short factual caption shown under the value (never a trend claim). */
  hint?: string;
  loading?: boolean;
  failed?: boolean;
  retryLabel?: string;
  onClick?: () => void;
}

const iconTones: Record<NonNullable<KpiCardProps["tone"]>, string> = {
  brand: "bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300",
  success: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  warning: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  neutral: "bg-surface-sunken text-ink-secondary",
};

/**
 * Executive KPI metric card: icon, big tabular value, label and an optional
 * factual hint. Rises with the staggered grid on mount and lifts 2px on hover.
 */
export function KpiCard({
  label,
  value,
  icon: Icon,
  tone = "brand",
  hint,
  loading = false,
  failed = false,
  retryLabel = "Retry",
  onClick,
}: KpiCardProps) {
  const Wrapper = onClick ? motion.button : motion.div;
  const wrapperProps = onClick ? { type: "button" as const, onClick, "aria-label": label } : {};

  return (
    <Wrapper
      variants={fadeUp}
      {...hoverLift}
      {...wrapperProps}
      className={`group flex w-full min-w-0 flex-col rounded-xl border border-line bg-surface-raised p-4 text-left shadow-card sm:p-5 ${
        onClick ? "cursor-pointer transition-colors hover:border-brand-200" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${iconTones[tone]}`}
        >
          <Icon className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
        </span>
      </div>

      <div className="mt-3 sm:mt-4">
        {failed ? (
          <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-700 dark:text-amber-300">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            {retryLabel}
          </p>
        ) : loading ? (
          <>
            <span
              className="block h-7 w-20 animate-pulse rounded-md bg-gray-200 dark:bg-gray-700"
              aria-hidden="true"
            />
            <span className="sr-only">Loading</span>
          </>
        ) : (
          <p className="text-2xl font-bold tracking-tight text-ink tabular-nums">{value ?? 0}</p>
        )}
        <p className="mt-0.5 text-sm font-medium text-ink-muted">{label}</p>
      </div>

      {hint && <span className="mt-3 text-xs leading-snug text-ink-muted sm:mt-4">{hint}</span>}
    </Wrapper>
  );
}
