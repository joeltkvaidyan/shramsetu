import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { EASE } from "../../lib/motion";

export interface SegmentedTabOption<T extends string> {
  value: T;
  label: string;
  count?: number;
  icon?: LucideIcon;
}

/**
 * Filter tabs with a shared-layout sliding indicator. The active pill glides
 * between tabs with Framer Motion `layoutId`, so switching feels physical.
 */
export function SegmentedTabs<T extends string>({
  tabs,
  value,
  onChange,
  ariaLabel,
  layoutId,
  className = "",
}: {
  tabs: SegmentedTabOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  layoutId: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex flex-wrap items-center gap-1 rounded-xl border border-line bg-surface-sunken p-1 ${className}`}
    >
      {tabs.map((tab) => {
        const active = tab.value === value;
        const Icon = tab.icon;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.value)}
            className={`relative inline-flex items-center justify-center rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
              active ? "text-brand-700 dark:text-brand-200" : "text-ink-secondary hover:text-ink"
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-lg bg-surface-raised shadow-sm ring-1 ring-line"
                transition={{ duration: 0.22, ease: EASE }}
                aria-hidden="true"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {Icon && <Icon className="h-4 w-4" aria-hidden="true" />}
              {tab.label}
              {tab.count !== undefined && (
                <span className="rounded-full bg-surface-sunken px-1.5 text-[11px] font-semibold text-ink-muted">
                  {tab.count}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
