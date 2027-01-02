import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { AnimatePresence, motion } from "framer-motion";
import {
  LayoutDashboard,
  FileText,
  IndianRupee,
  Megaphone,
  BookOpen,
  Landmark,
  CheckCircle2,
  MessageCircle,
  Sparkles,
  Settings,
  LogOut,
  Bell,
  Menu,
  X,
  Search,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
  IdCard,
  ShieldCheck,
  Briefcase,
  Building2,
  Handshake,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "./Logo";
import { useAuth } from "../../store/AuthContext";
import { api } from "../../api/client";
import { DURATION, EASE } from "../../lib/motion";

type NavItem = { to: string; Icon: LucideIcon; label: string };
type NavGroup = { heading: string; items: NavItem[] };

type Crumb = {
  group: string;
  title: string;
  parent?: { to: string; label: string };
};

const SIDEBAR_KEY = "shramsetu_sidebar_collapsed";

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === "1";
  } catch {
    return false;
  }
}

/** Map the current path to a group + page title for the header breadcrumb. */
function crumbFor(pathname: string, t: TFunction): Crumb {
  const work = t("schemes.shellWorkspace");
  const welfare = t("schemes.shellWelfare");
  if (pathname.startsWith("/worker/schemes/")) {
    return {
      group: welfare,
      title: t("schemes.detailTitle"),
      parent: { to: "/worker/schemes", label: t("landing.schemesShort") },
    };
  }
  if (/^\/worker\/grievances\/[^/]+$/.test(pathname)) {
    return {
      group: work,
      title: t("schemes.crumbGrievanceDetails"),
      parent: { to: "/worker/grievances", label: t("landing.sidebarGrievances") },
    };
  }
  const map: {
    prefix: string;
    group: string;
    title: string;
    parent?: { to: string; label: string };
  }[] = [
    { prefix: "/worker/dashboard", group: work, title: t("landing.sidebarDashboard") },
    { prefix: "/worker/documents", group: work, title: t("landing.sidebarDocs") },
    {
      prefix: "/worker/wages/evidence",
      group: work,
      title: t("schemes.crumbWageEvidence"),
      parent: { to: "/worker/wages", label: t("landing.sidebarWages") },
    },
    { prefix: "/worker/wages", group: work, title: t("landing.sidebarWages") },
    {
      prefix: "/worker/grievances/new",
      group: work,
      title: t("grievance.fileNew"),
      parent: { to: "/worker/grievances", label: t("landing.sidebarGrievances") },
    },
    { prefix: "/worker/grievances", group: work, title: t("landing.sidebarGrievances") },
    { prefix: "/worker/what-can-i-claim", group: work, title: t("landing.sidebarGuide") },
    { prefix: "/worker/schemes", group: welfare, title: t("landing.schemesShort") },
    { prefix: "/worker/eligibility", group: welfare, title: t("schemes.navEligibility") },
    { prefix: "/worker/scheme-assistance", group: welfare, title: t("schemes.navAssistance") },
    { prefix: "/worker/chat", group: welfare, title: t("landing.sidebarAi") },
    {
      prefix: "/worker/settings",
      group: t("schemes.shellAccount"),
      title: t("landing.sidebarSettings"),
    },
    { prefix: "/worker/id-card", group: work, title: t("idCard.title") },
    { prefix: "/worker/services", group: work, title: t("schemes.crumbServices") },
    { prefix: "/worker/jobs", group: work, title: t("jobs.title") },
    { prefix: "/worker/employers", group: work, title: t("employers.title") },
    { prefix: "/worker/requests", group: work, title: t("requests.title") },
    { prefix: "/worker/scam-checker", group: work, title: t("scamChecker.title") },
    { prefix: "/worker/notifications", group: work, title: t("notifications.title") },
  ];
  const hit = map.find((m) => pathname === m.prefix || pathname.startsWith(m.prefix + "/"));
  return hit ?? { group: work, title: t("landing.sidebarDashboard") };
}

function initials(name: string | undefined): string {
  if (!name) return "W";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * Shared worker shell: a collapsible white sidebar with grouped navigation and
 * an active pill indicator on desktop, a slide-over drawer on mobile, and a
 * sticky glass header with breadcrumbs, Cmd+K search, alerts and a primary
 * action.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { worker, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [unread, setUnread] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);

  const groups: NavGroup[] = useMemo(
    () => [
      {
        heading: t("schemes.shellWorkspace"),
        items: [
          { to: "/worker/dashboard", Icon: LayoutDashboard, label: t("landing.sidebarDashboard") },
          { to: "/worker/documents", Icon: FileText, label: t("landing.sidebarDocs") },
          { to: "/worker/wages", Icon: IndianRupee, label: t("landing.sidebarWages") },
          { to: "/worker/grievances", Icon: Megaphone, label: t("landing.sidebarGrievances") },
          { to: "/worker/what-can-i-claim", Icon: BookOpen, label: t("landing.sidebarGuide") },
        ],
      },
      {
        heading: t("schemes.shellWelfare"),
        items: [
          { to: "/worker/schemes", Icon: Landmark, label: t("landing.schemesShort") },
          { to: "/worker/eligibility", Icon: CheckCircle2, label: t("schemes.navEligibility") },
          {
            to: "/worker/scheme-assistance",
            Icon: MessageCircle,
            label: t("schemes.sidebarAssistance"),
          },
          { to: "/worker/chat", Icon: Sparkles, label: t("landing.sidebarAi") },
        ],
      },
      {
        heading: t("schemes.shellAccount"),
        items: [{ to: "/worker/settings", Icon: Settings, label: t("landing.sidebarSettings") }],
      },
    ],
    [t],
  );

  const paletteItems = useMemo(() => {
    const action = t("schemes.actionHint");
    return [
      ...groups.flatMap((g) => g.items.map((item) => ({ ...item, hint: g.heading }))),
      { to: "/worker/grievances/new", Icon: Plus, label: t("grievance.fileNew"), hint: action },
      { to: "/worker/id-card", Icon: IdCard, label: t("idCard.title"), hint: action },
      { to: "/worker/jobs", Icon: Briefcase, label: t("jobs.title"), hint: action },
      { to: "/worker/employers", Icon: Building2, label: t("employers.title"), hint: action },
      { to: "/worker/requests", Icon: Handshake, label: t("requests.title"), hint: action },
      {
        to: "/worker/scam-checker",
        Icon: ShieldCheck,
        label: t("scamChecker.title"),
        hint: action,
      },
      { to: "/worker/notifications", Icon: Bell, label: t("notifications.title"), hint: action },
    ];
  }, [groups, t]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return paletteItems;
    return paletteItems.filter(
      (item) => item.label.toLowerCase().includes(q) || item.hint.toLowerCase().includes(q),
    );
  }, [paletteItems, query]);

  const crumb = useMemo(() => crumbFor(location.pathname, t), [location.pathname, t]);

  useEffect(() => {
    setOpen(false);
    setPaletteOpen(false);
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

  /* Cmd/Ctrl+K opens quick search from anywhere in the worker shell. */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!paletteOpen) return;
    setQuery("");
    setSelected(0);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => searchRef.current?.focus(), 20);
    return () => {
      document.body.style.overflow = overflow;
      window.clearTimeout(focusTimer);
    };
  }, [paletteOpen]);

  useEffect(() => {
    setSelected(0);
  }, [query]);

  /* Publish the sidebar width so fixed children (chat composer) follow the
     collapsed rail and the full sidebar. */
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--app-sidebar-width", collapsed ? "84px" : "16rem");
    return () => {
      root.style.removeProperty("--app-sidebar-width");
    };
  }, [collapsed]);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_KEY, next ? "1" : "0");
      } catch {
        /* storage unavailable — keep the in-memory state */
      }
      return next;
    });
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const goTo = useCallback(
    (to: string) => {
      setPaletteOpen(false);
      setOpen(false);
      navigate(to);
    },
    [navigate],
  );

  const renderNav = (layoutId: string, compact: boolean) => (
    <nav
      aria-label={t("nav.primary", "Primary")}
      className="scrollbar-thin flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4"
    >
      {groups.map((group) => (
        <div key={group.heading}>
          <p
            className={`mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-ink-muted ${
              compact ? "sr-only" : ""
            }`}
          >
            {group.heading}
          </p>
          <div className="flex flex-col gap-0.5">
            {group.items.map(({ to, Icon, label }) => (
              <NavLink
                key={to}
                to={to}
                title={compact ? label : undefined}
                aria-label={compact ? label : undefined}
                className={({ isActive }) =>
                  `relative flex min-h-tap items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${
                    compact ? "justify-center" : ""
                  } ${
                    isActive
                      ? "text-brand-700 dark:text-brand-200"
                      : "text-ink-secondary hover:bg-surface-sunken hover:text-ink"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <>
                        <motion.span
                          layoutId={layoutId}
                          className="absolute inset-0 rounded-md bg-brand-50 dark:bg-brand-900/40"
                          transition={{ duration: DURATION.base, ease: EASE }}
                          aria-hidden="true"
                        />
                        <span
                          className="absolute left-0 top-1/2 z-10 h-6 w-[3px] -translate-y-1/2 rounded-full bg-accent"
                          aria-hidden="true"
                        />
                      </>
                    )}
                    <Icon
                      className="relative z-10 h-[18px] w-[18px] shrink-0"
                      strokeWidth={isActive ? 2.2 : 1.8}
                      aria-hidden="true"
                    />
                    {!compact && <span className="relative z-10 truncate">{label}</span>}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </div>
      ))}
      <div className="mt-auto border-t border-line pt-3">
        <button
          type="button"
          onClick={handleLogout}
          title={compact ? t("auth.logout") : undefined}
          aria-label={compact ? t("auth.logout") : undefined}
          className={`flex min-h-tap w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-ink-secondary transition-colors hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-900/20 dark:hover:text-rose-300 ${
            compact ? "justify-center" : ""
          }`}
        >
          <LogOut className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
          {!compact && t("auth.logout")}
        </button>
      </div>
    </nav>
  );

  const profileFooter = (compact: boolean) => (
    <div
      className={`flex items-center gap-3 border-t border-line px-4 py-4 ${
        compact ? "flex-col px-2" : ""
      }`}
    >
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-700 font-display text-sm font-bold text-white"
        aria-hidden="true"
      >
        {initials(worker?.full_name)}
      </span>
      {!compact && (
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-ink">{worker?.full_name}</p>
          <p className="truncate font-mono text-xs text-ink-muted">{worker?.worker_id}</p>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-surface">
      {/* Desktop sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-surface-raised lg:flex print:hidden ${
          collapsed ? "w-[84px]" : "w-64"
        }`}
        style={{ transition: `width ${DURATION.base}s cubic-bezier(0.16, 1, 0.3, 1)` }}
      >
        <div
          className={`flex items-center border-b border-line px-4 py-4 ${
            collapsed ? "justify-center" : "justify-between"
          }`}
        >
          <Logo showText={!collapsed} tagline={false} size={34} />
          {!collapsed && (
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={t("schemes.shellCollapse")}
              title={t("schemes.shellCollapse")}
              className="flex h-9 min-h-0 w-9 items-center justify-center rounded-lg text-ink-muted transition hover:bg-surface-sunken hover:text-ink"
            >
              <PanelLeftClose className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          )}
        </div>
        {collapsed && (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={t("schemes.shellExpand")}
            title={t("schemes.shellExpand")}
            className="mx-auto mt-3 flex h-9 min-h-0 w-9 items-center justify-center rounded-lg text-ink-muted transition hover:bg-surface-sunken hover:text-ink"
          >
            <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        )}
        {renderNav("sidebar-active-pill", collapsed)}
        {profileFooter(collapsed)}
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {open && (
          <div
            className="fixed inset-0 z-40 lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label={t("schemes.shellMenu")}
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: DURATION.fast, ease: EASE }}
              className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: DURATION.slow, ease: EASE }}
              className="relative flex h-full w-[300px] max-w-[85vw] flex-col border-r border-line bg-surface-raised shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-line px-4 py-4">
                <Logo showText size={32} />
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={t("common.cancel", "Close")}
                  className="flex h-10 min-h-0 w-10 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-sunken hover:text-ink"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              {renderNav("sidebar-active-pill-mobile", false)}
              {profileFooter(false)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div
        className={`min-w-0 print:pl-0 ${collapsed ? "lg:pl-[84px]" : "lg:pl-64"}`}
        style={{ transition: `padding ${DURATION.base}s cubic-bezier(0.16, 1, 0.3, 1)` }}
      >
        {/* Sticky glass header */}
        <header className="glass sticky top-0 z-20 border-b border-line print:hidden">
          <div className="flex h-16 items-center justify-between gap-3 px-3 sm:px-4 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setOpen(true)}
                aria-label={t("schemes.shellMenu")}
                className="flex h-10 min-h-0 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-raised text-ink-secondary lg:hidden"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>

              {/* Breadcrumbs */}
              <nav aria-label={t("schemes.shellBreadcrumb")} className="min-w-0">
                <ol className="flex min-w-0 items-center gap-1.5 text-sm">
                  <li className="hidden shrink-0 items-center gap-1.5 sm:flex">
                    <span className="text-ink-muted">{crumb.group}</span>
                    <span className="text-ink-muted" aria-hidden="true">
                      /
                    </span>
                  </li>
                  {crumb.parent && (
                    <li className="hidden shrink-0 items-center gap-1.5 sm:flex">
                      <button
                        type="button"
                        onClick={() => navigate(crumb.parent!.to)}
                        className="truncate rounded px-0.5 text-ink-secondary transition hover:text-brand-700 dark:hover:text-brand-300"
                      >
                        {crumb.parent.label}
                      </button>
                      <span className="text-ink-muted" aria-hidden="true">
                        /
                      </span>
                    </li>
                  )}
                  <li className="min-w-0">
                    <span
                      aria-current="page"
                      className="block truncate font-semibold tracking-tight text-ink"
                    >
                      {crumb.title}
                    </span>
                  </li>
                </ol>
              </nav>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {/* Cmd+K search trigger */}
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                aria-label={t("schemes.shellSearchPages")}
                className="hidden h-10 min-h-0 items-center gap-2 rounded-lg border border-line bg-surface-raised px-3 text-sm text-ink-muted shadow-sm transition hover:border-brand-200 hover:text-ink md:flex md:w-60 lg:w-64"
              >
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="flex-1 truncate text-left">{t("schemes.shellSearchShort")}</span>
                <kbd className="rounded border border-line bg-surface-sunken px-1.5 py-0.5 font-sans text-[10px] font-semibold text-ink-secondary">
                  ⌘K
                </kbd>
              </button>
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                aria-label={t("schemes.shellSearchPages")}
                className="flex h-10 min-h-0 w-10 items-center justify-center rounded-lg border border-line bg-surface-raised text-ink-secondary md:hidden"
              >
                <Search className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => navigate("/worker/notifications")}
                aria-label={t("nav.alerts", "Alerts")}
                className="relative flex h-10 min-h-0 w-10 items-center justify-center rounded-lg border border-line bg-surface-raised text-ink-secondary shadow-sm transition hover:border-brand-200 hover:text-brand-700 dark:hover:border-brand-800 dark:hover:text-brand-300"
              >
                <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
                {unread > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white ring-2 ring-white dark:ring-gray-900">
                    {unread > 9 ? "9+" : unread}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => navigate("/worker/grievances/new")}
                className="inline-flex h-10 min-h-0 items-center gap-1.5 rounded-lg bg-brand-600 px-3 text-sm font-semibold text-white transition hover:bg-brand-700 active:scale-[0.98]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">{t("schemes.shellNewGrievance")}</span>
                <span className="sr-only sm:hidden">{t("schemes.shellNewGrievance")}</span>
              </button>
            </div>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="px-4 py-6 pb-32 lg:px-8 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Cmd+K command palette */}
      <AnimatePresence>
        {paletteOpen && (
          <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: DURATION.fast, ease: EASE }}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"
              onClick={() => setPaletteOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={t("schemes.shellQuickSearch")}
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: DURATION.base, ease: EASE }}
              className="relative w-full max-w-lg overflow-hidden rounded-xl border border-line bg-surface-raised shadow-2xl"
            >
              <div className="flex items-center gap-3 border-b border-line px-4">
                <Search className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                <input
                  ref={searchRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setSelected((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)));
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setSelected((i) => Math.max(i - 1, 0));
                    } else if (e.key === "Enter" && filtered[selected]) {
                      e.preventDefault();
                      goTo(filtered[selected].to);
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      setPaletteOpen(false);
                    }
                  }}
                  placeholder={t("schemes.shellSearchPages")}
                  aria-label={t("schemes.shellSearchPages")}
                  className="h-14 w-full min-w-0 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setPaletteOpen(false)}
                  aria-label={t("schemes.shellCloseSearch")}
                  className="flex h-8 min-h-0 items-center rounded-md border border-line px-2 text-[10px] font-semibold text-ink-muted hover:bg-surface-sunken"
                >
                  ESC
                </button>
              </div>
              <ul className="scrollbar-thin max-h-80 overflow-y-auto p-2">
                {filtered.length === 0 ? (
                  <li className="px-3 py-6 text-center text-sm text-ink-muted">
                    {t("schemes.shellNoPagesMatch", { query })}
                  </li>
                ) : (
                  filtered.map((item, index) => {
                    const Icon = item.Icon;
                    const active = index === selected;
                    return (
                      <li key={`${item.to}-${item.label}`}>
                        <button
                          type="button"
                          onMouseEnter={() => setSelected(index)}
                          onClick={() => goTo(item.to)}
                          className={`flex min-h-tap w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                            active
                              ? "bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200"
                              : "text-ink-secondary hover:bg-surface-sunken"
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
                          <span className="flex-1 truncate font-medium">{item.label}</span>
                          <span className="shrink-0 text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                            {item.hint}
                          </span>
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
