import { ReactNode, useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  LayoutDashboard,
  FileText,
  IndianRupee,
  Megaphone,
  BookOpen,
  Sparkles,
  Settings,
  LogOut,
  Bell,
  Menu,
  X,
} from "lucide-react";
import { Logo } from "./Logo";
import { useAuth } from "../../store/AuthContext";
import { api } from "../../api/client";

/**
 * Shared worker shell: a deep forest-green sidebar on desktop/laptop and a
 * slide-in drawer on mobile. All worker pages rendered through `<Screen>`
 * (when a worker session exists) or directly use this same navigation, so a
 * worker never lands on a screen with no way back.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { worker, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let active = true;
    api
      .get<{ unread_count: number }>("/notifications/unread-count")
      .then((res) => active && setUnread(res.data.unread_count ?? 0))
      .catch(() => {
        /* badge stays at 0 — non-critical */
      });
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const items = [
    { to: "/worker/dashboard", Icon: LayoutDashboard, label: t("landing.sidebarDashboard") },
    { to: "/worker/documents", Icon: FileText, label: t("landing.sidebarDocs") },
    { to: "/worker/wages", Icon: IndianRupee, label: t("landing.sidebarWages") },
    { to: "/worker/grievances", Icon: Megaphone, label: t("landing.sidebarGrievances") },
    { to: "/worker/what-can-i-claim", Icon: BookOpen, label: t("landing.sidebarGuide") },
    { to: "/worker/chat", Icon: Sparkles, label: t("landing.sidebarAi") },
    { to: "/worker/settings", Icon: Settings, label: t("landing.sidebarSettings") },
  ];

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const nav = (
    <nav aria-label={t("nav.primary", "Primary")} className="flex flex-1 flex-col gap-1 px-3 py-4">
      {items.map(({ to, Icon, label }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            `flex min-h-tap items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${
              isActive
                ? "bg-white text-brand-700 shadow-sm"
                : "text-brand-50/80 hover:bg-white/10 hover:text-white"
            }`
          }
        >
          <Icon className="h-5 w-5 shrink-0" strokeWidth={1.9} aria-hidden="true" />
          <span className="truncate">{label}</span>
        </NavLink>
      ))}
      <button
        type="button"
        onClick={handleLogout}
        className="mt-2 flex min-h-tap items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-brand-50/80 transition-colors hover:bg-white/10 hover:text-white"
      >
        <LogOut className="h-5 w-5 shrink-0" strokeWidth={1.9} aria-hidden="true" />
        {t("auth.logout")}
      </button>
    </nav>
  );

  return (
    <div className="min-h-screen bg-surface">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-brand-700 text-white lg:flex print:hidden">
        <div className="px-5 pb-2 pt-6">
          <Logo onDark showText tagline={false} size={38} />
        </div>
        {nav}
        <div className="border-t border-white/10 px-5 py-4 text-xs text-brand-50/70">
          {worker?.worker_id}
        </div>
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <button
            type="button"
            aria-label={t("common.cancel", "Close")}
            className="absolute inset-0 bg-black/50"
            onClick={() => setOpen(false)}
          />
          <aside className="relative flex h-full w-72 max-w-[85vw] flex-col bg-brand-700 text-white shadow-2xl">
            <div className="flex items-center justify-between px-5 pb-2 pt-5">
              <Logo onDark showText size={34} />
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t("common.cancel", "Close")}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            {nav}
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-line bg-surface/90 px-4 py-3 backdrop-blur lg:px-8 print:hidden">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Menu"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface-raised text-ink lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="truncate text-sm font-semibold text-ink-secondary">
              {worker?.full_name}
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate("/worker/notifications")}
            aria-label={t("nav.alerts", "Alerts")}
            className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-surface-raised text-ink-secondary transition hover:text-brand-700"
          >
            <Bell className="h-5 w-5" aria-hidden="true" />
            {unread > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </button>
        </header>
        <main className="px-4 py-6 pb-32 lg:px-8 lg:pb-10">{children}</main>
      </div>
    </div>
  );
}
