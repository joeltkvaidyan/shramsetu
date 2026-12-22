import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { Home, FileText, Megaphone, Bell, IndianRupee } from "lucide-react";
import { api } from "../api/client";
import { EASE } from "../lib/motion";

/**
 * Five destinations, not six.
 *
 * Six tabs at 48px each do not fit a 320px phone once the labels are in Tamil or
 * Malayalam, and a sixth tab made every one of them smaller without making any
 * of them easier to reach.
 */
const items = [
  { to: "/worker/dashboard", Icon: Home, key: "nav.home" as const, short: "Home" },
  { to: "/worker/wages", Icon: IndianRupee, key: "nav.wages" as const, short: "Wages" },
  { to: "/worker/documents", Icon: FileText, key: "nav.documents" as const, short: "Docs" },
  { to: "/worker/grievances", Icon: Megaphone, key: "nav.grievances" as const, short: "Grievance" },
  {
    to: "/worker/notifications",
    Icon: Bell,
    key: "nav.alerts" as const,
    short: "Alerts",
    badge: true,
  },
];

export function BottomNav() {
  const { t } = useTranslation();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let active = true;
    api
      .get<{ unread_count: number }>("/notifications/unread-count")
      .then((res) => {
        if (active) setUnread(res.data.unread_count ?? 0);
      })
      .catch(() => {
        /* badge stays at 0 — non-critical */
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <nav
      aria-label={t("nav.primary", "Primary")}
      data-testid="bottom-nav"
      /* A dock flush with the bottom edge, not a floating pill: the pill covered
         the last row of every list, and a sticky summary bar had nowhere to sit. */
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface-raised backdrop-blur safe-area-bottom lg:hidden"
    >
      <div className="mx-auto max-w-md">
        <div className="flex justify-around">
          {items.map(({ to, Icon, key, short, badge }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `relative flex min-h-tap min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-xs font-semibold transition-colors ${
                  isActive
                    ? "text-brand-700 dark:text-brand-300"
                    : "text-ink-muted hover:text-ink-secondary"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="relative flex items-center justify-center px-3.5 py-1">
                    {isActive && (
                      <motion.span
                        layoutId="bottomnav-active-pill"
                        className="absolute inset-0 rounded-xl bg-brand-50 dark:bg-brand-900/40"
                        transition={{ duration: 0.22, ease: EASE }}
                        aria-hidden="true"
                      />
                    )}
                    <Icon
                      className="relative z-10 h-[21px] w-[21px]"
                      strokeWidth={isActive ? 2.25 : 1.75}
                      aria-hidden="true"
                    />
                    {badge && unread > 0 && (
                      <span className="absolute -right-1 -top-1 z-10 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white dark:ring-gray-900">
                        {unread > 9 ? "9+" : unread}
                      </span>
                    )}
                  </span>
                  <span className="w-full max-w-[68px] truncate text-center leading-tight">
                    {t(key, short)}
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </div>
    </nav>
  );
}
