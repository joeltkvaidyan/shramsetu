import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { Landmark, CheckCircle2, MessageCircle } from "lucide-react";
import { EASE } from "../lib/motion";

const ITEMS = [
  { to: "/worker/schemes", Icon: Landmark, key: "schemes.navAll" },
  { to: "/worker/eligibility", Icon: CheckCircle2, key: "schemes.navEligibility" },
  { to: "/worker/scheme-assistance", Icon: MessageCircle, key: "schemes.navAssistance" },
];

/** Shared pill navigation that links the four scheme pages together. */
export default function SchemeQuickNav() {
  const { t } = useTranslation();
  const location = useLocation();
  return (
    <nav
      aria-label={t("schemes.navAria")}
      className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-line bg-surface-raised p-1 shadow-sm"
    >
      {ITEMS.map(({ to, Icon, key }) => {
        const active = location.pathname === to || location.pathname.startsWith(to + "/");
        return (
          <Link
            key={to}
            to={to}
            aria-current={active ? "page" : undefined}
            className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              active
                ? "text-brand-700 dark:text-brand-200"
                : "text-ink-secondary hover:bg-surface-sunken hover:text-ink"
            }`}
          >
            {active && (
              <motion.span
                layoutId="scheme-quicknav-pill"
                className="absolute inset-0 rounded-lg bg-brand-50 ring-1 ring-inset ring-brand-100 dark:bg-brand-900/40 dark:ring-brand-800"
                transition={{ duration: 0.22, ease: EASE }}
                aria-hidden="true"
              />
            )}
            <Icon className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
            <span className="relative z-10">{t(key)}</span>
          </Link>
        );
      })}
    </nav>
  );
}
