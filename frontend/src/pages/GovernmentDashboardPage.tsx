import { useState, useEffect, useCallback, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  LogOut,
  Search,
  Users,
  UserCheck,
  Megaphone,
  Flag,
  Building2,
  Clock,
  Download,
  LayoutDashboard,
  ClipboardList,
  Shield,
  Bell,
  FileCheck,
  ScrollText,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
} from "lucide-react";
import { EASE } from "../lib/motion";
import { useTheme } from "../store/ThemeContext";
import { KpiCard } from "../components/ui";
import { Logo } from "../components/layout/Logo";
import { httpStatus } from "../api/client";
import { readJson } from "../utils/storage";
import { signOut } from "../api/session";
import NotificationsPanel from "../components/government/NotificationsPanel";
import ReviewQueue from "../components/government/ReviewQueue";
import SchemeAdminPanel from "../components/government/SchemeAdminPanel";
import {
  govGetStats,
  govGetWorkers,
  govGetGrievances,
  govGetEstablishmentPatterns,
  govGetEscalations,
  govUpdateGrievanceStatus,
  govGetNotifications,
  govGetOfficials,
  govGetAuditLogs,
  govDownloadCsv,
  type GovernmentOfficial,
  type GovernmentUser,
  type DashboardStats,
  type WorkerRecord,
  type GovGrievance,
  type EstablishmentPattern,
  type GovEscalation,
  type GovNotification,
  type AuditLog,
} from "../api/governmentClient";
import { govListInsurance, govVerifyInsurance, type OfficePolicy } from "../api/insuranceClient";

type Tab =
  | "overview"
  | "review"
  | "grievances"
  | "escalations"
  | "workers"
  | "insurance"
  | "schemes"
  | "notifications"
  | "officials"
  | "audit";

export default function GovernmentDashboardPage() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  // A corrupt cache entry must not take the dashboard down with it.
  const govUser = readJson<Partial<GovernmentUser>>("gov_user", {});

  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [workers, setWorkers] = useState<WorkerRecord[]>([]);
  const [grievances, setGrievances] = useState<GovGrievance[]>([]);
  const [patterns, setPatterns] = useState<EstablishmentPattern[]>([]);
  const [patternNotice, setPatternNotice] = useState("");
  const [patternMin, setPatternMin] = useState(2);
  const [escalations, setEscalations] = useState<GovEscalation[]>([]);
  const [notifications, setNotifications] = useState<GovNotification[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [officials, setOfficials] = useState<GovernmentOfficial[]>([]);
  const [insurancePolicies, setInsurancePolicies] = useState<OfficePolicy[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [grievanceStatusFilter, setGrievanceStatusFilter] = useState("");
  const [grievanceCategoryFilter, setGrievanceCategoryFilter] = useState("");
  // Which export is in flight (the browser blocks while the blob downloads) and
  // a one-line failure note — a silently dead download button is worse than
  // the clutter of an error message.
  const [exporting, setExporting] = useState<null | "workers" | "grievances" | "insurance">(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [jumpOpen, setJumpOpen] = useState(false);
  const jumpInputRef = useRef<HTMLInputElement>(null);
  const [jumpQuery, setJumpQuery] = useState("");

  /**
   * Export the current view as CSV. The server re-applies the official's
   * jurisdiction scope (the same filter as the list on screen), so passing the
   * on-screen search/filters here can only narrow the file, never widen it.
   */
  const runExport = useCallback(
    async (
      kind: "workers" | "grievances" | "insurance",
      params: {
        search?: string;
        status_filter?: string;
        category?: string;
        status?: string;
        verification?: string;
      },
    ) => {
      setExportError(null);
      setExporting(kind);
      try {
        await govDownloadCsv(kind, params);
      } catch {
        setExportError(
          "Could not build the export. Nothing was downloaded — check your connection and try again.",
        );
      } finally {
        setExporting(null);
      }
    },
    [],
  );
  const [loading, setLoading] = useState(true);

  const loadTabData = useCallback(async () => {
    setLoading(true);
    try {
      if (activeTab === "overview") {
        setStats(await govGetStats());
      } else if (activeTab === "workers") {
        const res = await govGetWorkers(searchQuery || undefined);
        setWorkers(res.workers || []);
      } else if (activeTab === "insurance") {
        setInsurancePolicies(await govListInsurance());
      } else if (activeTab === "escalations") {
        const res = await govGetEscalations();
        setEscalations(res.escalations || []);
      } else if (activeTab === "grievances") {
        const res = await govGetGrievances(
          grievanceStatusFilter || undefined,
          grievanceCategoryFilter || undefined,
        );
        setGrievances(res.grievances || []);
        // The patterns panel is a second, separate read. If it fails the
        // grievance list must still show — an empty panel is not an empty
        // complaint list.
        try {
          const p = await govGetEstablishmentPatterns(2);
          setPatterns(p.patterns || []);
          setPatternNotice(p.notice || "");
          setPatternMin(p.min_complaints || 2);
        } catch {
          setPatterns([]);
          setPatternNotice(
            "Could not load the establishment patterns. The grievance list below is not affected.",
          );
        }
      } else if (activeTab === "notifications") {
        const res = await govGetNotifications();
        setNotifications(res.notifications || []);
      } else if (activeTab === "officials") {
        const res = await govGetOfficials();
        setOfficials(res.officials || []);
      } else if (activeTab === "audit") {
        const res = await govGetAuditLogs();
        setAuditLogs(res.logs || []);
      }
    } catch (err) {
      console.error("Failed to load:", err);
      if (httpStatus(err) === 401) {
        void signOut();
        localStorage.removeItem("gov_user");
        navigate("/government/login");
      }
    } finally {
      setLoading(false);
    }
  }, [activeTab, searchQuery, grievanceStatusFilter, grievanceCategoryFilter, navigate]);

  useEffect(() => {
    void loadTabData();
  }, [loadTabData]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setJumpOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (jumpOpen) setJumpQuery("");
  }, [jumpOpen]);

  // Move focus into the search box when the jump dialog opens. A timer rather
  // than the autoFocus attribute keeps the a11y lint rule (and screen-reader
  // users) happy while giving the dialog a moment to mount.
  useEffect(() => {
    if (!jumpOpen) return;
    const id = window.setTimeout(() => jumpInputRef.current?.focus(), 0);
    return () => window.clearTimeout(id);
  }, [jumpOpen]);

  const handleUpdateGrievanceStatus = async (id: number, newStatus: string) => {
    try {
      await govUpdateGrievanceStatus(id, newStatus);
      loadTabData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleLogout = async () => {
    await signOut();
    localStorage.removeItem("gov_user");
    navigate("/government/login");
  };

  const tabs: { key: Tab; icon: string; label: string }[] = [
    { key: "overview", icon: "📊", label: "Dashboard" },
    { key: "review", icon: "✅", label: "Review" },
    { key: "grievances", icon: "📢", label: "Grievance Monitor" },
    { key: "escalations", icon: "⏰", label: "Overdue" },
    { key: "workers", icon: "👷", label: "Worker Records" },
    { key: "insurance", icon: "🛡️", label: "Insurance & Welfare" },
    { key: "schemes", icon: "📜", label: "Welfare Schemes" },
    { key: "notifications", icon: "🔔", label: "Notifications" },
    // Officials monitoring is superadmin-only — hidden here and 403-guarded
    // server-side, so ordinary state/district officials never see the tab.
    ...(govUser.is_superadmin ? [{ key: "officials" as Tab, icon: "👥", label: "Officials" }] : []),
    { key: "audit", icon: "📋", label: "Audit Logs" },
  ];

  const filteredTabs = tabs.filter((tab) =>
    tab.label.toLowerCase().includes(jumpQuery.trim().toLowerCase()),
  );

  const tabIcon: Record<Exclude<Tab, "officials">, typeof LayoutDashboard> = {
    overview: LayoutDashboard,
    review: ClipboardList,
    grievances: Megaphone,
    escalations: Clock,
    workers: Users,
    insurance: Shield,
    schemes: FileCheck,
    notifications: Bell,
    audit: ScrollText,
  };

  return (
    <div className="min-h-screen bg-surface text-ink">
      {/* Desktop sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-surface-raised lg:flex print:hidden ${
          sidebarCollapsed ? "w-[84px]" : "w-64"
        }`}
        style={{ transition: "width 220ms cubic-bezier(0.16, 1, 0.3, 1)" }}
      >
        <div
          className={`flex items-center border-b border-line px-4 py-4 ${
            sidebarCollapsed ? "justify-center" : "justify-between"
          }`}
        >
          <Logo showText={!sidebarCollapsed} size={34} />
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="flex h-9 min-h-0 w-9 items-center justify-center rounded-lg text-ink-muted transition hover:bg-surface-sunken hover:text-ink"
            >
              <PanelLeftClose className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          )}
        </div>
        {sidebarCollapsed && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="mx-auto mt-3 flex h-9 min-h-0 w-9 items-center justify-center rounded-lg text-ink-muted transition hover:bg-surface-sunken hover:text-ink"
          >
            <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        )}
        <div className="px-4 pt-4">
          {!sidebarCollapsed && (
            <p className="text-[11px] font-semibold uppercase tracking-widest text-brand-600 dark:text-brand-300">
              Government Portal
            </p>
          )}
        </div>
        <nav
          aria-label="Government sections"
          className="scrollbar-thin flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-3"
        >
          {tabs.map((tab) => {
            const Icon = tab.key === "officials" ? UserCheck : tabIcon[tab.key];
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                aria-current={active ? "page" : undefined}
                title={sidebarCollapsed ? tab.label : undefined}
                aria-label={sidebarCollapsed ? tab.label : undefined}
                className={`relative flex min-h-tap items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                  sidebarCollapsed ? "justify-center" : ""
                } ${
                  active
                    ? "text-brand-700 dark:text-brand-200"
                    : "text-ink-secondary hover:bg-surface-sunken hover:text-ink"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="gov-sidebar-pill"
                    className="absolute inset-0 rounded-lg bg-brand-50 ring-1 ring-inset ring-brand-100 dark:bg-brand-900/40 dark:ring-brand-800"
                    transition={{ duration: 0.22, ease: EASE }}
                    aria-hidden="true"
                  />
                )}
                <Icon
                  className="relative z-10 h-[18px] w-[18px] shrink-0"
                  strokeWidth={active ? 2.2 : 1.8}
                  aria-hidden="true"
                />
                {!sidebarCollapsed && <span className="relative z-10 truncate">{tab.label}</span>}
              </button>
            );
          })}
        </nav>
        <div
          className={`border-t border-line p-3 ${sidebarCollapsed ? "flex flex-col items-center gap-2" : ""}`}
        >
          {!sidebarCollapsed && (
            <div className="mb-2 flex items-center gap-2.5 px-2">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white"
                aria-hidden="true"
              >
                {(govUser.employee_id || "GO").slice(0, 2).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">
                  {govUser.is_superadmin ? "Super Admin" : govUser.department || "Official"}
                </p>
                <p className="truncate text-xs text-ink-muted">{govUser.employee_id}</p>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            title={sidebarCollapsed ? "Logout" : undefined}
            aria-label={sidebarCollapsed ? "Logout" : undefined}
            className={`flex min-h-tap w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-ink-secondary transition-colors hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-900/20 dark:hover:text-rose-300 ${
              sidebarCollapsed ? "justify-center" : ""
            }`}
          >
            <LogOut className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            {!sidebarCollapsed && "Logout"}
          </button>
        </div>
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <div
            className="fixed inset-0 z-40 lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Government sections menu"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15, ease: EASE }}
              className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]"
              onClick={() => setDrawerOpen(false)}
              aria-hidden="true"
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.3, ease: EASE }}
              className="relative flex h-full w-[300px] max-w-[85vw] flex-col border-r border-line bg-surface-raised shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-line px-4 py-4">
                <Logo showText size={32} />
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close menu"
                  className="flex h-10 min-h-0 w-10 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-sunken hover:text-ink"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <nav
                aria-label="Government sections"
                className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4"
              >
                {tabs.map((tab) => {
                  const Icon = tab.key === "officials" ? UserCheck : tabIcon[tab.key];
                  const active = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab.key);
                        setDrawerOpen(false);
                      }}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-tap items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                        active
                          ? "bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200"
                          : "text-ink-secondary hover:bg-surface-sunken hover:text-ink"
                      }`}
                    >
                      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                      <span className="truncate">{tab.label}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="border-t border-line px-4 py-3">
                <p className="truncate text-sm font-semibold text-ink">
                  {govUser.is_superadmin ? "Super Admin" : govUser.department || "Official"}
                </p>
                <p className="truncate text-xs text-ink-muted">{govUser.employee_id}</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="m-3 flex min-h-tap items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-ink-secondary transition-colors hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-900/20 dark:hover:text-rose-300"
              >
                <LogOut className="h-[18px] w-[18px]" aria-hidden="true" /> Logout
              </button>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div
        className={`min-w-0 ${sidebarCollapsed ? "lg:pl-[84px]" : "lg:pl-64"}`}
        style={{ transition: "padding 220ms cubic-bezier(0.16, 1, 0.3, 1)" }}
      >
        {/* Sticky glass header */}
        <header className="glass sticky top-0 z-20 border-b border-line print:hidden">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Menu"
                className="flex h-10 min-h-0 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-raised text-ink-secondary lg:hidden"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
              <nav aria-label="Breadcrumb" className="min-w-0">
                <ol className="flex min-w-0 items-center gap-1.5 text-sm">
                  <li className="hidden shrink-0 items-center gap-1.5 sm:flex">
                    <span className="text-ink-muted">Government Portal</span>
                    <span className="text-ink-muted" aria-hidden="true">
                      /
                    </span>
                  </li>
                  <li className="min-w-0">
                    <span
                      aria-current="page"
                      className="block truncate font-semibold tracking-tight text-ink"
                    >
                      {tabs.find((t) => t.key === activeTab)?.label ?? "Dashboard"}
                    </span>
                  </li>
                </ol>
              </nav>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
                title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
                className="flex h-10 min-h-0 w-10 items-center justify-center rounded-lg border border-line bg-surface-raised text-ink-secondary shadow-sm transition hover:border-brand-200 hover:text-brand-700 dark:hover:border-brand-800 dark:hover:text-brand-300"
              >
                {theme === "dark" ? (
                  <Sun className="h-[18px] w-[18px]" aria-hidden="true" />
                ) : (
                  <Moon className="h-[18px] w-[18px]" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setJumpOpen(true)}
                aria-label="Search sections"
                className="hidden h-10 min-h-0 items-center gap-2 rounded-lg border border-line bg-surface-raised px-3 text-sm text-ink-muted shadow-sm transition hover:border-brand-200 hover:text-ink md:flex md:w-60"
              >
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="flex-1 truncate text-left">Search sections…</span>
                <kbd className="rounded border border-line bg-surface-sunken px-1.5 py-0.5 font-sans text-[10px] font-semibold text-ink-secondary">
                  ⌘K
                </kbd>
              </button>
              <button
                type="button"
                onClick={() => setJumpOpen(true)}
                aria-label="Search sections"
                className="flex h-10 min-h-0 w-10 items-center justify-center rounded-lg border border-line bg-surface-raised text-ink-secondary md:hidden"
              >
                <Search className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("notifications")}
                aria-label="Notifications"
                className="relative flex h-10 min-h-0 w-10 items-center justify-center rounded-lg border border-line bg-surface-raised text-ink-secondary shadow-sm transition hover:border-brand-200 hover:text-brand-700 dark:hover:border-brand-800 dark:hover:text-brand-300"
              >
                <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
                {notifications.length > 0 && (
                  <span
                    className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-gray-900"
                    aria-hidden="true"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("review")}
                className="inline-flex h-10 min-h-0 items-center gap-1.5 rounded-lg bg-brand-600 px-3 text-sm font-semibold text-white shadow-sm shadow-brand-600/25 transition hover:bg-brand-700 active:scale-[0.98]"
              >
                <ClipboardList className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Review queue</span>
                <span className="sr-only sm:hidden">Review queue</span>
              </button>
            </div>
          </div>
        </header>

        {/* Mobile tab strip */}
        <nav
          aria-label="Government sections"
          className="overflow-x-auto border-b border-line bg-surface-raised lg:hidden"
        >
          <div className="mx-auto flex max-w-7xl gap-1 px-3">
            {tabs.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex items-center gap-1.5 whitespace-nowrap px-3 py-3 text-sm font-medium transition-colors ${
                    active ? "text-brand-700 dark:text-brand-200" : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="gov-mobile-tab"
                      className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-brand-600"
                      transition={{ duration: 0.22, ease: EASE }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Content */}
        <main id="main-content" tabIndex={-1} className="mx-auto max-w-7xl p-4 lg:px-8 lg:py-6">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: EASE }}
          >
            {loading && (
              <div className="flex items-center justify-center py-16">
                <div
                  className="w-8 h-8 border-2 border-brand-500/30 border-t-brand-400 rounded-full animate-spin"
                  aria-label="Loading"
                />
              </div>
            )}

            {!loading && activeTab === "overview" && stats && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <KpiCard
                    icon={Users}
                    label="Total Workers"
                    value={stats.total_workers}
                    tone="brand"
                  />
                  <KpiCard
                    icon={UserCheck}
                    label="Active Workers"
                    value={stats.active_workers}
                    tone="success"
                  />
                  <KpiCard
                    icon={Building2}
                    label="Employers"
                    value={stats.total_employers ?? 0}
                    tone="success"
                  />
                  <KpiCard
                    icon={Clock}
                    label="Employers Pending"
                    value={stats.pending_employers ?? 0}
                    tone="warning"
                  />
                  <KpiCard
                    icon={Megaphone}
                    label="Open Grievances"
                    value={stats.open_grievances}
                    tone="warning"
                  />
                  <KpiCard
                    icon={Flag}
                    label="Resolved"
                    value={stats.resolved_grievances}
                    tone="success"
                  />
                </div>

                {/* Access funnel — the platform's own outcome claim, not a
                registration count. Worker-confirmed is the last box; a
                complaint the office closed but the worker has not confirmed is
                shown separately so it can never look like a fix. */}
                {stats.funnel && (
                  <div className="rounded-xl border border-line bg-surface-raised p-6 shadow-card">
                    <h3 className="font-bold mb-1">🚻 Access funnel</h3>
                    <p className="text-ink-muted text-sm mb-4">
                      Registration is not welfare. This is how far workers in your jurisdiction got:
                      registered, informed by the assistant, filed, closed by the office — and
                      confirmed fixed by the worker themselves.
                    </p>
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                      {[
                        { label: "Registered", value: stats.funnel.registered_workers },
                        {
                          label: "Asked the assistant",
                          value: stats.funnel.workers_asked_assistant,
                        },
                        { label: "Filed a complaint", value: stats.funnel.grievances_filed },
                        { label: "Closed by office", value: stats.funnel.resolved_by_office },
                        {
                          label: "Confirmed by worker",
                          value: stats.funnel.worker_confirmed,
                          tone: "text-emerald-700 dark:text-emerald-300",
                        },
                      ].map((step, i) => (
                        <div key={step.label} className="bg-surface rounded-xl p-3">
                          <p className="text-xs text-ink-muted">Step {i + 1}</p>
                          <p
                            className={`text-2xl font-bold ${step.tone ?? "text-brand-700 dark:text-brand-300"}`}
                          >
                            {step.value}
                          </p>
                          <p className="text-ink-muted text-sm">{step.label}</p>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-ink-muted">
                      <span>
                        Awaiting the worker's answer:{" "}
                        <span className="font-semibold text-amber-700 dark:text-amber-300">
                          {stats.funnel.resolved_awaiting_worker}
                        </span>
                      </span>
                      <span>
                        Sent back by workers:{" "}
                        <span className="font-semibold text-rose-700 dark:text-rose-300">
                          {stats.funnel.reopened_by_worker}
                        </span>
                      </span>
                      <span>
                        Median days to close:{" "}
                        <span className="font-semibold text-ink">
                          {stats.funnel.median_resolution_days ?? "—"}
                        </span>
                      </span>
                    </div>
                    <p className="text-xs text-ink-muted mt-2">
                      "Closed by office" is an officer's decision; "Confirmed by worker" is the
                      worker's. A complaint waiting for the worker's answer is not counted as fixed.
                    </p>
                  </div>
                )}

                {/* Monthly worker registrations — real createdAt counts */}
                {stats.monthly_registrations && stats.monthly_registrations.length > 0 && (
                  <div className="rounded-2xl border border-line bg-surface-raised p-6">
                    <h3 className="mb-1 flex items-center gap-2 font-bold">
                      <Users
                        className="h-4 w-4 text-brand-700 dark:text-brand-300"
                        aria-hidden="true"
                      />{" "}
                      Monthly worker registrations
                    </h3>
                    <p className="mb-4 text-sm text-ink-muted">
                      New workers registered in your jurisdiction over the last six months.
                    </p>
                    {(() => {
                      const max = Math.max(1, ...stats.monthly_registrations.map((m) => m.count));
                      return (
                        <div className="flex h-44 items-end gap-3 sm:gap-6">
                          {stats.monthly_registrations.map((m) => (
                            <div key={m.month} className="flex flex-1 flex-col items-center gap-2">
                              <span className="text-sm font-bold text-brand-700 dark:text-brand-300">
                                {m.count}
                              </span>
                              <div
                                className="w-full max-w-14 rounded-t-lg bg-gradient-to-t from-brand-600 to-brand-400"
                                style={{
                                  height: `${Math.max(4, Math.round((m.count / max) * 120))}px`,
                                }}
                                role="img"
                                aria-label={`${m.month}: ${m.count} workers`}
                              />
                              <span className="text-xs text-ink-muted">
                                {new Date(`${m.month}-01T00:00:00`).toLocaleDateString(undefined, {
                                  month: "short",
                                })}
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* Grievances by Category */}
                {stats.grievances_by_category &&
                  Object.keys(stats.grievances_by_category).length > 0 && (
                    <div className="rounded-xl border border-line bg-surface-raised p-6 shadow-card">
                      <h3 className="font-bold mb-4">📊 Grievances by Category</h3>
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                        {Object.entries(stats.grievances_by_category).map(([cat, count]) => (
                          <div key={cat} className="bg-surface rounded-xl p-3">
                            <p className="text-2xl font-bold text-brand-700 dark:text-brand-300">
                              {count}
                            </p>
                            <p className="text-ink-muted text-sm capitalize">
                              {cat.replace(/_/g, " ")}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {/* Workers by State */}
                {stats.workers_by_state && Object.keys(stats.workers_by_state).length > 0 && (
                  <div className="rounded-xl border border-line bg-surface-raised p-6 shadow-card">
                    <h3 className="font-bold mb-4">🗺️ Workers by State</h3>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      {Object.entries(stats.workers_by_state).map(([state, count]) => (
                        <div key={state} className="bg-surface rounded-xl p-3">
                          <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-700">
                            {count}
                          </p>
                          <p className="text-ink-muted text-sm">{state}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Recent Filings */}
                {stats.recent_filings && stats.recent_filings.length > 0 && (
                  <div className="rounded-xl border border-line bg-surface-raised p-6 shadow-card">
                    <h3 className="font-bold mb-4">📋 Recent Grievance Filings</h3>
                    <div className="space-y-2">
                      {stats.recent_filings.map((f) => (
                        <div
                          key={f.id}
                          className="flex items-center justify-between bg-surface rounded-lg p-3"
                        >
                          <div>
                            <span className="font-mono text-brand-700 dark:text-brand-300 text-sm">
                              {f.complaint_number}
                            </span>
                            <span className="mx-2 text-ink-muted">•</span>
                            <span className="text-ink text-sm">{f.subject}</span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                              f.status === "submitted"
                                ? "bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300"
                                : f.status === "under_review"
                                  ? "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300"
                                  : f.status === "resolved"
                                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                                    : "bg-surface-sunken text-ink-muted"
                            }`}
                          >
                            {f.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── Review Tab (workers, employers, job listings) ────── */}
            {!loading && activeTab === "review" && <ReviewQueue />}

            {!loading && activeTab === "workers" && (
              <div className="space-y-4">
                <div className="flex gap-3">
                  <input
                    type="text"
                    placeholder="Search workers by name..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && loadTabData()}
                    className="flex-1 min-w-0 border border-line bg-surface-raised rounded-xl px-4 py-2.5 text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                  <button
                    onClick={loadTabData}
                    className="bg-brand-600 hover:bg-brand-700 px-4 py-2.5 rounded-xl font-medium text-white transition active:scale-[0.98] flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                  >
                    <Search className="h-4 w-4" aria-hidden="true" /> Search
                  </button>
                  <button
                    onClick={() => runExport("workers", { search: searchQuery })}
                    disabled={exporting !== null}
                    title="Download these rows as a CSV file (opens in Excel)"
                    className="border border-line bg-surface-raised hover:bg-surface-sunken px-4 py-2.5 rounded-xl font-medium transition flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {exporting === "workers" ? "Preparing…" : "CSV"}
                  </button>
                </div>
                {exportError && (
                  <p className="text-sm text-rose-700 dark:text-rose-300">{exportError}</p>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-line text-ink-muted">
                        <th className="text-left py-3 px-3">Worker ID</th>
                        <th className="text-left py-3 px-3">Name</th>
                        <th className="text-left py-3 px-3">Occupation</th>
                        <th className="text-left py-3 px-3">State</th>
                        <th className="text-left py-3 px-3">District</th>
                        <th className="text-left py-3 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {workers.map((w) => (
                        <tr
                          key={w.id}
                          className="border-b border-line hover:bg-surface-raised transition"
                        >
                          <td className="py-3 px-3 font-mono text-brand-700 dark:text-brand-300">
                            {w.worker_id}
                          </td>
                          <td className="py-3 px-3">{w.full_name}</td>
                          <td className="py-3 px-3 text-ink-secondary">{w.occupation || "-"}</td>
                          <td className="py-3 px-3 text-ink-secondary">{w.current_state || "-"}</td>
                          <td className="py-3 px-3 text-ink-secondary">
                            {w.current_district || "-"}
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`px-2 py-1 rounded-full text-xs font-medium ${
                                w.is_active
                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                                  : "bg-surface-sunken text-ink-muted"
                              }`}
                            >
                              {w.is_active ? "Active" : "Inactive"}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {workers.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-ink-muted">
                            No workers found
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ── Overdue Tab (SLA escalations) ─────────────────── */}
            {!loading && activeTab === "escalations" && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-bold">⏰ Overdue complaints</h2>
                  <p className="text-ink-muted text-sm mt-1">
                    Every complaint here has passed the deadline its priority promised. The ladder
                    is automatic: the deadline passing tells the district office, and seven more
                    days without an answer tells the state office. Oldest breach first — it is the
                    one a worker has been waiting on longest.
                  </p>
                </div>

                {escalations.length === 0 ? (
                  <p className="text-center py-8 text-ink-muted">
                    No complaint is past its deadline in your jurisdiction
                  </p>
                ) : (
                  <>
                    <p className="text-sm text-ink-secondary">
                      <span className="font-semibold text-rose-700 dark:text-rose-300">
                        {escalations.length}
                      </span>{" "}
                      past their deadline ·{" "}
                      <span className="font-semibold text-amber-700 dark:text-amber-300">
                        {escalations.filter((e) => e.escalation_level === 1).length}
                      </span>{" "}
                      with the district office ·{" "}
                      <span className="font-semibold text-rose-700 dark:text-rose-300">
                        {escalations.filter((e) => e.escalation_level >= 2).length}
                      </span>{" "}
                      with the state office
                    </p>

                    <div className="space-y-3">
                      {escalations.map((e) => (
                        <div
                          key={e.id}
                          className="rounded-2xl border border-line bg-surface-raised p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-semibold break-words">{e.subject}</p>
                              <p className="mt-1 font-mono text-xs text-ink-muted">
                                {e.complaint_number} · {e.priority} priority
                              </p>
                              <p className="mt-1 text-sm text-ink-secondary break-words">
                                {e.worker?.full_name ?? "Unknown worker"}{" "}
                                <span className="font-mono text-xs text-ink-muted">
                                  {e.worker?.worker_id ?? ""}
                                </span>
                              </p>
                              <p className="mt-1 text-xs text-ink-muted">
                                {e.district ?? "—"}, {e.state ?? "—"} · deadline{" "}
                                {e.sla_deadline
                                  ? new Date(e.sla_deadline).toLocaleDateString()
                                  : "—"}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <span className="rounded bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-500/20 dark:text-red-300">
                                {e.days_overdue === null
                                  ? "overdue"
                                  : e.days_overdue === 1
                                    ? "1 day late"
                                    : `${e.days_overdue} days late`}
                              </span>
                              {e.escalation_level >= 2 ? (
                                <span className="rounded bg-red-50 px-2 py-0.5 text-xs text-red-700 dark:bg-red-500/20 dark:text-red-300">
                                  State office notified
                                </span>
                              ) : e.escalation_level === 1 ? (
                                <span className="rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                                  District office notified
                                </span>
                              ) : (
                                <span className="rounded bg-surface-sunken px-2 py-0.5 text-xs text-ink-secondary">
                                  Awaiting escalation
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* ── Grievances Tab ────────────────────────────────── */}
            {!loading && activeTab === "grievances" && (
              <div className="space-y-4">
                {/* Establishment patterns — complaints grouped by the employer
                name workers typed. Never a score, never a finding. */}
                <div className="border border-line bg-surface-raised shadow-card rounded-2xl p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-bold">🏢 Establishment patterns</h3>
                      <p className="text-xs text-ink-muted mt-0.5">
                        Complaints grouped by the employer name workers typed. Not a finding and not
                        a risk score.
                      </p>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-ink-muted">
                      At least
                      <select
                        value={patternMin}
                        onChange={(e) => {
                          const min = Number(e.target.value);
                          setPatternMin(min);
                          govGetEstablishmentPatterns(min)
                            .then((p) => {
                              setPatterns(p.patterns || []);
                              setPatternNotice(p.notice || "");
                            })
                            .catch(() =>
                              setPatternNotice("Could not load the establishment patterns."),
                            );
                        }}
                        className="border border-line bg-surface-raised rounded-lg px-2 py-1 text-ink"
                      >
                        {[2, 3, 5, 10].map((n) => (
                          <option key={n} value={n}>
                            {n} complaints
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {patterns.length === 0 ? (
                    <p className="text-sm text-ink-muted mt-3">
                      No employer name appears on {patternMin} or more complaints in your scope.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {patterns.map((p) => (
                        <div
                          key={p.establishment}
                          className="bg-surface rounded-xl p-3 flex flex-wrap items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="font-medium break-words">{p.establishment}</p>
                            <p className="text-xs text-ink-muted mt-0.5">
                              {p.categories &&
                                Object.entries(p.categories)
                                  .map(([c, n]) => `${c.replace(/_/g, " ")} ${n}`)
                                  .join(" · ")}
                              {p.districts.length ? ` · ${p.districts.join(", ")}` : ""}
                            </p>
                            {p.spellings_merged.length > 1 && (
                              <p className="text-xs text-ink-muted mt-1 break-words">
                                Merged spellings: {p.spellings_merged.join(" / ")}
                              </p>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-lg font-bold text-amber-700 dark:text-amber-300">
                              {p.complaints}
                            </p>
                            <p className="text-xs text-ink-muted">{p.open} still open</p>
                            {p.last_filed_at && (
                              <p className="text-xs text-ink-muted">
                                Last {new Date(p.last_filed_at).toLocaleDateString()}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {patternNotice && <p className="text-xs text-ink-muted mt-3">{patternNotice}</p>}
                </div>

                <div className="flex gap-3 flex-wrap">
                  <select
                    value={grievanceStatusFilter}
                    onChange={(e) => setGrievanceStatusFilter(e.target.value)}
                    className="border border-line bg-surface-raised rounded-xl px-4 py-2.5 text-ink focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    <option value="">All Statuses</option>
                    <option value="submitted">Submitted</option>
                    <option value="under_review">Under Review</option>
                    <option value="resolved">Resolved</option>
                    <option value="rejected">Rejected</option>
                  </select>
                  <select
                    value={grievanceCategoryFilter}
                    onChange={(e) => setGrievanceCategoryFilter(e.target.value)}
                    className="border border-line bg-surface-raised rounded-xl px-4 py-2.5 text-ink focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    <option value="">All Categories</option>
                    <option value="unpaid_wages">Unpaid Wages</option>
                    <option value="workplace_safety">Workplace Safety</option>
                    <option value="harassment_abuse">Harassment</option>
                    <option value="illegal_termination">Illegal Termination</option>
                    <option value="document_issue">Document Issue</option>
                    <option value="employer_dispute">Employer Dispute</option>
                    <option value="insurance_claim">Insurance Claim</option>
                    <option value="accommodation">Accommodation</option>
                    <option value="other">Other</option>
                  </select>
                  <button
                    onClick={loadTabData}
                    className="bg-blue-700 hover:bg-blue-800 px-4 py-2.5 rounded-xl font-medium text-white transition"
                  >
                    Apply Filters
                  </button>
                  <button
                    onClick={() =>
                      runExport("grievances", {
                        status_filter: grievanceStatusFilter,
                        category: grievanceCategoryFilter,
                      })
                    }
                    disabled={exporting !== null}
                    title="Download these rows as a CSV file (opens in Excel)"
                    className="border border-line bg-surface-raised hover:bg-surface-sunken px-4 py-2.5 rounded-xl font-medium transition flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {exporting === "grievances" ? "Preparing…" : "CSV"}
                  </button>
                </div>
                {exportError && (
                  <p className="text-sm text-rose-700 dark:text-rose-300">{exportError}</p>
                )}
                {grievances.length === 0 ? (
                  <p className="text-ink-muted text-center py-8">No grievances found</p>
                ) : (
                  <div className="space-y-3">
                    {grievances.map((g) => (
                      <div
                        key={g.id}
                        className="border border-line bg-surface-raised shadow-card rounded-xl p-4"
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 mb-1">
                              <span
                                className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                                  g.status === "submitted"
                                    ? "bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300"
                                    : g.status === "under_review"
                                      ? "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300"
                                      : g.status === "resolved"
                                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                                        : "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"
                                }`}
                              >
                                {g.status.replace(/_/g, " ")}
                              </span>
                              <span className="font-mono text-ink-muted text-xs">
                                {g.complaint_number || `#${g.id}`}
                              </span>
                              <span className="text-ink-muted text-xs">
                                • {g.category?.replace(/_/g, " ")}
                              </span>
                            </div>{" "}
                            <h3 className="font-medium text-ink break-words">{g.subject}</h3>
                            <p className="text-ink-muted text-sm mt-1 line-clamp-2 break-words">
                              {g.description}
                            </p>
                            {g.employer_name && (
                              <p className="text-ink-muted text-xs mt-1">
                                Employer: {g.employer_name}
                              </p>
                            )}
                            <p className="text-ink-muted text-xs mt-1">
                              Filed:{" "}
                              {g.created_at ? new Date(g.created_at).toLocaleDateString() : "-"}
                            </p>
                          </div>
                          <div className="ml-4 flex shrink-0 flex-col gap-2">
                            {g.status === "submitted" && (
                              <button
                                onClick={() => handleUpdateGrievanceStatus(g.id, "under_review")}
                                className="bg-amber-700 hover:bg-amber-800 text-white text-sm px-3 py-1.5 rounded-lg transition"
                              >
                                Review
                              </button>
                            )}
                            {g.status === "under_review" && (
                              <button
                                onClick={() => handleUpdateGrievanceStatus(g.id, "resolved")}
                                className="bg-green-700 hover:bg-green-800 text-white text-sm px-3 py-1.5 rounded-lg transition"
                              >
                                Resolve
                              </button>
                            )}
                            {g.status === "submitted" && (
                              <button
                                onClick={() => handleUpdateGrievanceStatus(g.id, "rejected")}
                                className="bg-red-600 hover:bg-red-700 text-white text-sm px-3 py-1.5 rounded-lg transition"
                              >
                                Reject
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ── Notifications Tab ──────────────────────────────── */}
            {!loading && activeTab === "notifications" && (
              <NotificationsPanel notifications={notifications} onSent={loadTabData} />
            )}

            {/* ── Officials Tab (superadmin monitoring) ──────── */}
            {!loading && activeTab === "officials" && govUser.is_superadmin && (
              <div className="space-y-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-line text-ink-muted">
                        <th className="text-left py-3 px-3">Employee ID</th>
                        <th className="text-left py-3 px-3">Name</th>
                        <th className="text-left py-3 px-3">Role</th>
                        <th className="text-left py-3 px-3">Jurisdiction</th>
                        <th className="text-right py-3 px-3">Workers</th>
                        <th className="text-right py-3 px-3">Grievances</th>
                      </tr>
                    </thead>
                    <tbody>
                      {officials.map((o) => (
                        <tr
                          key={o.id}
                          className="border-b border-line hover:bg-surface-raised transition"
                        >
                          <td className="py-3 px-3 font-mono text-brand-700 dark:text-brand-300">
                            {o.employee_id || "-"}
                          </td>
                          <td className="py-3 px-3">{o.full_name}</td>
                          <td className="py-3 px-3">
                            <span
                              className={`px-2 py-1 rounded-full text-xs font-medium ${
                                o.is_superadmin
                                  ? "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300"
                                  : "bg-surface-sunken text-ink-secondary"
                              }`}
                            >
                              {o.is_superadmin
                                ? "Super Admin"
                                : o.district
                                  ? "District Official"
                                  : o.state
                                    ? "State Official"
                                    : "Official"}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-ink-secondary">
                            {o.is_superadmin
                              ? "All states"
                              : o.state
                                ? `${o.state}${o.district ? ` / ${o.district}` : ""}`
                                : "No jurisdiction"}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums">
                            {o.workers_in_scope}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums">
                            {o.grievances_in_scope}
                          </td>
                        </tr>
                      ))}
                      {officials.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-ink-muted">
                            No officials found
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-ink-muted">
                  Every official logs in with their own employee ID and sees only the jurisdiction
                  above. Counts are live totals for that scope — the same numbers they see when they
                  sign in.
                </p>
              </div>
            )}

            {/* ── Insurance Tab ──────────────────────────────────── */}
            {!loading && activeTab === "insurance" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold">🛡️ Worker insurance</h2>
                    <p className="text-ink-muted text-sm mt-1">
                      Policies workers entered themselves. Check the number against the insurer or
                      the scheme enrolment list, then verify — only a verified policy is shown to a
                      household as checked. Policies for workers outside your jurisdiction never
                      appear here.
                    </p>
                  </div>
                  <button
                    onClick={() => runExport("insurance", {})}
                    disabled={exporting !== null}
                    title="Download this register as a CSV file (opens in Excel)"
                    className="border border-line bg-surface-raised hover:bg-surface-sunken px-4 py-2.5 rounded-xl font-medium transition flex items-center gap-1.5 disabled:opacity-60 shrink-0"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {exporting === "insurance" ? "Preparing…" : "CSV"}
                  </button>
                </div>
                {exportError && (
                  <p className="text-sm text-rose-700 dark:text-rose-300">{exportError}</p>
                )}

                {insurancePolicies.length === 0 ? (
                  <p className="text-ink-muted text-center py-8">
                    No insurance records in your area
                  </p>
                ) : (
                  <div className="space-y-3">
                    {insurancePolicies.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-2xl border border-line bg-surface-raised p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold break-words">
                              {p.worker?.full_name ?? "Unknown worker"}{" "}
                              <span className="font-mono text-xs text-ink-muted">
                                {p.worker?.worker_id ?? ""}
                              </span>
                            </p>
                            <p className="text-sm text-ink-secondary mt-1 break-words">
                              {p.provider} · {p.coverage} · ₹
                              {p.sum_insured?.toLocaleString("en-IN")}
                            </p>
                            <p className="font-mono text-xs text-ink-muted mt-1 break-all">
                              {p.policy_number}
                            </p>
                            <p className="text-xs text-ink-muted mt-1">
                              Valid {p.valid_from?.slice(0, 10) ?? "—"} to{" "}
                              {p.valid_to?.slice(0, 10) ?? "—"} · {p.worker?.district ?? "—"},{" "}
                              {p.worker?.state ?? "—"}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <span
                              className={`px-2 py-0.5 rounded text-xs ${
                                p.status === "active"
                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                                  : p.status === "upcoming"
                                    ? "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300"
                                    : "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"
                              }`}
                            >
                              {p.status}
                            </span>
                            {p.verification === "office_verified" ? (
                              <span className="px-2 py-0.5 rounded text-xs bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
                                verified
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={async () => {
                                  await govVerifyInsurance(p.id);
                                  setInsurancePolicies(await govListInsurance());
                                }}
                                className="px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-xs font-semibold text-white"
                              >
                                Mark verified
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ── Schemes Tab ─────────────────────────────────── */}
            {!loading && activeTab === "schemes" && <SchemeAdminPanel />}

            {/* ── Audit Logs Tab ─────────────────────────────────── */}
            {!loading && activeTab === "audit" && (
              <div className="space-y-4">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  🔒 Audit Logs (Superadmin Only)
                </h2>
                {auditLogs.length === 0 ? (
                  <p className="text-ink-muted text-center py-8">No audit logs found</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-line text-ink-muted">
                          <th className="text-left py-3 px-3">Time</th>
                          <th className="text-left py-3 px-3">Actor</th>
                          <th className="text-left py-3 px-3">Action</th>
                          <th className="text-left py-3 px-3">Resource</th>
                          <th className="text-left py-3 px-3">IP</th>
                          <th className="text-left py-3 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {auditLogs.map((log) => (
                          <tr key={log.id} className="border-b border-line hover:bg-surface-raised">
                            <td className="py-3 px-3 text-ink-secondary">
                              {log.timestamp ? new Date(log.timestamp).toLocaleString() : "-"}
                            </td>
                            <td className="py-3 px-3 font-mono text-brand-700 dark:text-brand-300">
                              {log.actor_identifier}
                            </td>
                            <td className="py-3 px-3">
                              <span className="px-2 py-0.5 bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300 rounded text-xs">
                                {log.action}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-ink-secondary">
                              {log.resource_type || "-"} #{log.resource_id || "-"}
                            </td>
                            <td className="py-3 px-3 text-ink-muted font-mono text-xs">
                              {log.ip_address || "-"}
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`px-2 py-0.5 rounded text-xs ${
                                  log.success
                                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                                    : "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"
                                }`}
                              >
                                {log.success ? "OK" : "FAILED"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        </main>
      </div>

      {/* Cmd+K section search */}
      <AnimatePresence>
        {jumpOpen && (
          <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15, ease: EASE }}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"
              onClick={() => setJumpOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Search sections"
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.22, ease: EASE }}
              className="relative w-full max-w-lg overflow-hidden rounded-xl border border-line bg-surface-raised shadow-2xl"
            >
              <div className="flex items-center gap-3 border-b border-line px-4">
                <Search className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                <input
                  ref={jumpInputRef}
                  value={jumpQuery}
                  onChange={(e) => setJumpQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.preventDefault();
                      setJumpOpen(false);
                    } else if (e.key === "Enter" && filteredTabs[0]) {
                      e.preventDefault();
                      setActiveTab(filteredTabs[0].key);
                      setJumpOpen(false);
                    }
                  }}
                  placeholder="Search sections…"
                  aria-label="Search sections"
                  className="h-14 w-full min-w-0 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setJumpOpen(false)}
                  aria-label="Close search"
                  className="flex h-8 min-h-0 items-center rounded-md border border-line px-2 text-[10px] font-semibold text-ink-muted hover:bg-surface-sunken"
                >
                  ESC
                </button>
              </div>
              <ul className="scrollbar-thin max-h-80 overflow-y-auto p-2">
                {filteredTabs.length === 0 ? (
                  <li className="px-3 py-6 text-center text-sm text-ink-muted">
                    No sections match “{jumpQuery}”.
                  </li>
                ) : (
                  filteredTabs.map((tab) => {
                    const Icon = tab.key === "officials" ? UserCheck : tabIcon[tab.key];
                    return (
                      <li key={tab.key}>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab(tab.key);
                            setJumpOpen(false);
                          }}
                          className="flex min-h-tap w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink-secondary transition-colors hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-brand-900/30 dark:hover:text-brand-300"
                        >
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span className="flex-1 truncate">{tab.label}</span>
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
