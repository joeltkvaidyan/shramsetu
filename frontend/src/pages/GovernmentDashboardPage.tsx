import { useState, useEffect, useCallback } from "react";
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
} from "lucide-react";
import { Logo } from "../components/layout/Logo";
import { httpStatus } from "../api/client";
import { readJson } from "../utils/storage";
import { signOut } from "../api/session";
import NotificationsPanel from "../components/government/NotificationsPanel";
import ReviewQueue from "../components/government/ReviewQueue";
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
  | "notifications"
  | "officials"
  | "audit";

export default function GovernmentDashboardPage() {
  const navigate = useNavigate();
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
          setPatternNotice("Could not load the establishment patterns. The grievance list below is not affected.");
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
    { key: "notifications", icon: "🔔", label: "Notifications" },
    // Officials monitoring is superadmin-only — hidden here and 403-guarded
    // server-side, so ordinary state/district officials never see the tab.
    ...(govUser.is_superadmin ? [{ key: "officials" as Tab, icon: "👥", label: "Officials" }] : []),
    { key: "audit", icon: "📋", label: "Audit Logs" },
  ];

  const tabIcon: Record<Exclude<Tab, "officials">, typeof LayoutDashboard> = {
    overview: LayoutDashboard,
    review: ClipboardList,
    grievances: Megaphone,
    escalations: Clock,
    workers: Users,
    insurance: Shield,
    notifications: Bell,
    audit: ScrollText,
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-white/10 bg-slate-900 lg:flex print:hidden">
        <div className="px-5 pb-3 pt-6">
          <Logo onDark showText size={36} />
          <p className="mt-2 text-[11px] font-semibold uppercase tracking-widest text-brand-300">
            Government Portal
          </p>
        </div>
        <nav aria-label="Government sections" className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-3">
          {tabs.map((tab) => {
            const Icon = tab.key === "officials" ? UserCheck : tabIcon[tab.key];
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                aria-current={activeTab === tab.key ? "page" : undefined}
                className={`flex min-h-tap items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${
                  activeTab === tab.key
                    ? "bg-brand-600 text-white shadow-sm"
                    : "text-slate-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </nav>
        <button
          onClick={handleLogout}
          className="m-3 flex min-h-tap items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-300 transition hover:bg-white/5 hover:text-white"
        >
          <LogOut className="h-5 w-5" aria-hidden="true" /> Logout
        </button>
      </aside>

      <div className="lg:pl-64">
        {/* Header */}
        <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-900 px-4 py-3">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-600 lg:hidden">
                <Shield className="h-5 w-5 text-white" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h1 className="break-words text-base font-bold sm:text-lg">
                  ShramSetu Government Portal
                </h1>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400 sm:text-sm">
                  <span>
                    {govUser.is_superadmin ? "Super Admin" : govUser.department || "Official"}
                  </span>
                  <span>•</span>
                  <span>{govUser.employee_id}</span>
                  {govUser.state && (
                    <>
                      <span>•</span>
                      <span>{govUser.state}</span>
                    </>
                  )}
                </div>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 rounded-lg p-2 text-sm font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white lg:hidden"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" /> Sign Out
            </button>
          </div>
        </header>

        {/* Mobile tab navigation */}
        <nav className="overflow-x-auto border-b border-slate-800 bg-slate-900/50 lg:hidden">
          <div className="mx-auto flex max-w-7xl gap-1 px-4">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium transition ${
                  activeTab === tab.key
                    ? "border-brand-400 text-brand-300"
                    : "border-transparent text-slate-400 hover:text-white"
                }`}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        </nav>

        {/* Content */}
        <main className="mx-auto max-w-7xl p-4">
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
              <StatCard
                icon={Users}
                label="Total Workers"
                value={stats.total_workers}
                color="blue"
              />
              <StatCard
                icon={UserCheck}
                label="Active Workers"
                value={stats.active_workers}
                color="green"
              />
              <StatCard
                icon={Building2}
                label="Employers"
                value={stats.total_employers ?? 0}
                color="emerald"
              />
              <StatCard
                icon={Clock}
                label="Employers Pending"
                value={stats.pending_employers ?? 0}
                color="amber"
              />
              <StatCard
                icon={Megaphone}
                label="Open Grievances"
                value={stats.open_grievances}
                color="amber"
              />
              <StatCard
                icon={Flag}
                label="Resolved"
                value={stats.resolved_grievances}
                color="emerald"
              />
            </div>

            {/* Access funnel — the platform's own outcome claim, not a
                registration count. Worker-confirmed is the last box; a
                complaint the office closed but the worker has not confirmed is
                shown separately so it can never look like a fix. */}
            {stats.funnel && (
              <div className="bg-slate-800/50 border border-slate-700 rounded-2xl p-6">
                <h3 className="font-bold mb-1">🚻 Access funnel</h3>
                <p className="text-slate-400 text-sm mb-4">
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
                      tone: "text-green-400",
                    },
                  ].map((step, i) => (
                    <div key={step.label} className="bg-slate-900/50 rounded-xl p-3">
                      <p className="text-xs text-slate-500">Step {i + 1}</p>
                      <p className={`text-2xl font-bold ${step.tone ?? "text-blue-400"}`}>
                        {step.value}
                      </p>
                      <p className="text-slate-400 text-sm">{step.label}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-400">
                  <span>
                    Awaiting the worker's answer:{" "}
                    <span className="font-semibold text-amber-400">
                      {stats.funnel.resolved_awaiting_worker}
                    </span>
                  </span>
                  <span>
                    Sent back by workers:{" "}
                    <span className="font-semibold text-red-400">
                      {stats.funnel.reopened_by_worker}
                    </span>
                  </span>
                  <span>
                    Median days to close:{" "}
                    <span className="font-semibold text-white">
                      {stats.funnel.median_resolution_days ?? "—"}
                    </span>
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-2">
                  "Closed by office" is an officer's decision; "Confirmed by worker" is the
                  worker's. A complaint waiting for the worker's answer is not counted as fixed.
                </p>
              </div>
            )}

            {/* Monthly worker registrations — real createdAt counts */}
            {stats.monthly_registrations && stats.monthly_registrations.length > 0 && (
              <div className="rounded-2xl border border-slate-700 bg-slate-800/50 p-6">
                <h3 className="mb-1 flex items-center gap-2 font-bold">
                  <Users className="h-4 w-4 text-brand-300" aria-hidden="true" /> Monthly worker registrations
                </h3>
                <p className="mb-4 text-sm text-slate-400">
                  New workers registered in your jurisdiction over the last six months.
                </p>
                {(() => {
                  const max = Math.max(1, ...stats.monthly_registrations.map((m) => m.count));
                  return (
                    <div className="flex h-44 items-end gap-3 sm:gap-6">
                      {stats.monthly_registrations.map((m) => (
                        <div key={m.month} className="flex flex-1 flex-col items-center gap-2">
                          <span className="text-sm font-bold text-brand-200">{m.count}</span>
                          <div
                            className="w-full max-w-14 rounded-t-lg bg-gradient-to-t from-brand-600 to-brand-400"
                            style={{ height: `${Math.max(4, Math.round((m.count / max) * 120))}px` }}
                            role="img"
                            aria-label={`${m.month}: ${m.count} workers`}
                          />
                          <span className="text-xs text-slate-400">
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
                <div className="bg-slate-800/50 border border-slate-700 rounded-2xl p-6">
                  <h3 className="font-bold mb-4">📊 Grievances by Category</h3>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    {Object.entries(stats.grievances_by_category).map(([cat, count]) => (
                      <div key={cat} className="bg-slate-900/50 rounded-xl p-3">
                        <p className="text-2xl font-bold text-blue-400">{count}</p>
                        <p className="text-slate-400 text-sm capitalize">
                          {cat.replace(/_/g, " ")}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {/* Workers by State */}
            {stats.workers_by_state && Object.keys(stats.workers_by_state).length > 0 && (
              <div className="bg-slate-800/50 border border-slate-700 rounded-2xl p-6">
                <h3 className="font-bold mb-4">🗺️ Workers by State</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {Object.entries(stats.workers_by_state).map(([state, count]) => (
                    <div key={state} className="bg-slate-900/50 rounded-xl p-3">
                      <p className="text-2xl font-bold text-emerald-400">{count}</p>
                      <p className="text-slate-400 text-sm">{state}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recent Filings */}
            {stats.recent_filings && stats.recent_filings.length > 0 && (
              <div className="bg-slate-800/50 border border-slate-700 rounded-2xl p-6">
                <h3 className="font-bold mb-4">📋 Recent Grievance Filings</h3>
                <div className="space-y-2">
                  {stats.recent_filings.map((f) => (
                    <div
                      key={f.id}
                      className="flex items-center justify-between bg-slate-900/50 rounded-lg p-3"
                    >
                      <div>
                        <span className="font-mono text-blue-400 text-sm">
                          {f.complaint_number}
                        </span>
                        <span className="mx-2 text-slate-600">•</span>
                        <span className="text-white text-sm">{f.subject}</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          f.status === "submitted"
                            ? "bg-blue-500/20 text-blue-400"
                            : f.status === "under_review"
                              ? "bg-amber-500/20 text-amber-400"
                              : f.status === "resolved"
                                ? "bg-green-500/20 text-green-400"
                                : "bg-slate-500/20 text-slate-400"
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
                className="flex-1 min-w-0 bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              <button
                onClick={loadTabData}
                className="bg-brand-600 hover:bg-brand-700 px-4 py-2.5 rounded-xl font-medium transition active:scale-[0.98] flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                <Search className="h-4 w-4" aria-hidden="true" /> Search
              </button>
              <button
                onClick={() => runExport("workers", { search: searchQuery })}
                disabled={exporting !== null}
                title="Download these rows as a CSV file (opens in Excel)"
                className="bg-slate-700 hover:bg-slate-600 px-4 py-2.5 rounded-xl font-medium transition flex items-center gap-1.5 disabled:opacity-60"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {exporting === "workers" ? "Preparing…" : "CSV"}
              </button>
            </div>
            {exportError && <p className="text-sm text-red-400">{exportError}</p>}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-700 text-slate-400">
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
                      className="border-b border-slate-800 hover:bg-slate-800/50 transition"
                    >
                      <td className="py-3 px-3 font-mono text-blue-400">{w.worker_id}</td>
                      <td className="py-3 px-3">{w.full_name}</td>
                      <td className="py-3 px-3 text-slate-300">{w.occupation || "-"}</td>
                      <td className="py-3 px-3 text-slate-300">{w.current_state || "-"}</td>
                      <td className="py-3 px-3 text-slate-300">{w.current_district || "-"}</td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-1 rounded-full text-xs font-medium ${
                            w.is_active
                              ? "bg-green-500/20 text-green-400"
                              : "bg-slate-500/20 text-slate-400"
                          }`}
                        >
                          {w.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {workers.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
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
              <p className="text-slate-400 text-sm mt-1">
                Every complaint here has passed the deadline its priority promised. The ladder is
                automatic: the deadline passing tells the district office, and seven more days
                without an answer tells the state office. Oldest breach first — it is the one a
                worker has been waiting on longest.
              </p>
            </div>

            {escalations.length === 0 ? (
              <p className="text-center py-8 text-slate-500">
                No complaint is past its deadline in your jurisdiction
              </p>
            ) : (
              <>
                <p className="text-sm text-slate-300">
                  <span className="font-semibold text-red-400">{escalations.length}</span> past
                  their deadline ·{" "}
                  <span className="font-semibold text-amber-400">
                    {escalations.filter((e) => e.escalation_level === 1).length}
                  </span>{" "}
                  with the district office ·{" "}
                  <span className="font-semibold text-red-400">
                    {escalations.filter((e) => e.escalation_level >= 2).length}
                  </span>{" "}
                  with the state office
                </p>

                <div className="space-y-3">
                  {escalations.map((e) => (
                    <div
                      key={e.id}
                      className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold break-words">{e.subject}</p>
                          <p className="mt-1 font-mono text-xs text-slate-400">
                            {e.complaint_number} · {e.priority} priority
                          </p>
                          <p className="mt-1 text-sm text-slate-300 break-words">
                            {e.worker?.full_name ?? "Unknown worker"}{" "}
                            <span className="font-mono text-xs text-slate-400">
                              {e.worker?.worker_id ?? ""}
                            </span>
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {e.district ?? "—"}, {e.state ?? "—"} · deadline{" "}
                            {e.sla_deadline ? new Date(e.sla_deadline).toLocaleDateString() : "—"}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <span className="rounded bg-red-500/20 px-2 py-0.5 text-xs font-semibold text-red-300">
                            {e.days_overdue === null
                              ? "overdue"
                              : e.days_overdue === 1
                                ? "1 day late"
                                : `${e.days_overdue} days late`}
                          </span>
                          {e.escalation_level >= 2 ? (
                            <span className="rounded bg-red-500/20 px-2 py-0.5 text-xs text-red-300">
                              State office notified
                            </span>
                          ) : e.escalation_level === 1 ? (
                            <span className="rounded bg-amber-500/20 px-2 py-0.5 text-xs text-amber-300">
                              District office notified
                            </span>
                          ) : (
                            <span className="rounded bg-slate-500/20 px-2 py-0.5 text-xs text-slate-300">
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
            <div className="bg-slate-800/50 border border-slate-700 rounded-2xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold">🏢 Establishment patterns</h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Complaints grouped by the employer name workers typed. Not a finding and not
                    a risk score.
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-400">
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
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white"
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
                <p className="text-sm text-slate-500 mt-3">
                  No employer name appears on {patternMin} or more complaints in your scope.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {patterns.map((p) => (
                    <div
                      key={p.establishment}
                      className="bg-slate-900/50 rounded-xl p-3 flex flex-wrap items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-medium break-words">{p.establishment}</p>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {p.categories &&
                            Object.entries(p.categories)
                              .map(([c, n]) => `${c.replace(/_/g, " ")} ${n}`)
                              .join(" · ")}
                          {p.districts.length ? ` · ${p.districts.join(", ")}` : ""}
                        </p>
                        {p.spellings_merged.length > 1 && (
                          <p className="text-xs text-slate-500 mt-1 break-words">
                            Merged spellings: {p.spellings_merged.join(" / ")}
                          </p>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-lg font-bold text-amber-400">{p.complaints}</p>
                        <p className="text-xs text-slate-500">
                          {p.open} still open
                        </p>
                        {p.last_filed_at && (
                          <p className="text-xs text-slate-500">
                            Last {new Date(p.last_filed_at).toLocaleDateString()}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {patternNotice && (
                <p className="text-xs text-slate-500 mt-3">{patternNotice}</p>
              )}
            </div>

            <div className="flex gap-3 flex-wrap">
              <select
                value={grievanceStatusFilter}
                onChange={(e) => setGrievanceStatusFilter(e.target.value)}
                className="bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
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
                className="bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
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
                className="bg-blue-600 hover:bg-blue-700 px-4 py-2.5 rounded-xl font-medium transition"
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
                className="bg-slate-700 hover:bg-slate-600 px-4 py-2.5 rounded-xl font-medium transition flex items-center gap-1.5 disabled:opacity-60"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {exporting === "grievances" ? "Preparing…" : "CSV"}
              </button>
            </div>
            {exportError && <p className="text-sm text-red-400">{exportError}</p>}
            {grievances.length === 0 ? (
              <p className="text-slate-500 text-center py-8">No grievances found</p>
            ) : (
              <div className="space-y-3">
                {grievances.map((g) => (
                  <div
                    key={g.id}
                    className="bg-slate-800/50 border border-slate-700 rounded-xl p-4"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                              g.status === "submitted"
                                ? "bg-blue-500/20 text-blue-400"
                                : g.status === "under_review"
                                  ? "bg-amber-500/20 text-amber-400"
                                  : g.status === "resolved"
                                    ? "bg-green-500/20 text-green-400"
                                    : "bg-red-500/20 text-red-400"
                            }`}
                          >
                            {g.status.replace(/_/g, " ")}
                          </span>
                          <span className="font-mono text-slate-500 text-xs">
                            {g.complaint_number || `#${g.id}`}
                          </span>
                          <span className="text-slate-600 text-xs">
                            • {g.category?.replace(/_/g, " ")}
                          </span>
                        </div>{" "}
                        <h3 className="font-medium text-white break-words">{g.subject}</h3>
                        <p className="text-slate-400 text-sm mt-1 line-clamp-2 break-words">
                          {g.description}
                        </p>
                        {g.employer_name && (
                          <p className="text-slate-500 text-xs mt-1">Employer: {g.employer_name}</p>
                        )}
                        <p className="text-slate-500 text-xs mt-1">
                          Filed: {g.created_at ? new Date(g.created_at).toLocaleDateString() : "-"}
                        </p>
                      </div>
                      <div className="ml-4 flex shrink-0 flex-col gap-2">
                        {g.status === "submitted" && (
                          <button
                            onClick={() => handleUpdateGrievanceStatus(g.id, "under_review")}
                            className="bg-amber-600 hover:bg-amber-700 text-white text-sm px-3 py-1.5 rounded-lg transition"
                          >
                            Review
                          </button>
                        )}
                        {g.status === "under_review" && (
                          <button
                            onClick={() => handleUpdateGrievanceStatus(g.id, "resolved")}
                            className="bg-green-600 hover:bg-green-700 text-white text-sm px-3 py-1.5 rounded-lg transition"
                          >
                            Resolve
                          </button>
                        )}
                        {g.status === "submitted" && (
                          <button
                            onClick={() => handleUpdateGrievanceStatus(g.id, "rejected")}
                            className="bg-red-600/50 hover:bg-red-700 text-white text-sm px-3 py-1.5 rounded-lg transition"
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
                  <tr className="border-b border-slate-700 text-slate-400">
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
                      className="border-b border-slate-800 hover:bg-slate-800/50 transition"
                    >
                      <td className="py-3 px-3 font-mono text-blue-400">{o.employee_id || "-"}</td>
                      <td className="py-3 px-3">{o.full_name}</td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-1 rounded-full text-xs font-medium ${
                            o.is_superadmin
                              ? "bg-amber-500/20 text-amber-400"
                              : "bg-slate-500/20 text-slate-300"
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
                      <td className="py-3 px-3 text-slate-300">
                        {o.is_superadmin
                          ? "All states"
                          : o.state
                            ? `${o.state}${o.district ? ` / ${o.district}` : ""}`
                            : "No jurisdiction"}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">{o.workers_in_scope}</td>
                      <td className="py-3 px-3 text-right tabular-nums">{o.grievances_in_scope}</td>
                    </tr>
                  ))}
                  {officials.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        No officials found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-slate-500">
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
                <p className="text-slate-400 text-sm mt-1">
                  Policies workers entered themselves. Check the number against the insurer or the
                  scheme enrolment list, then verify — only a verified policy is shown to a
                  household as checked. Policies for workers outside your jurisdiction never appear
                  here.
                </p>
              </div>
              <button
                onClick={() => runExport("insurance", {})}
                disabled={exporting !== null}
                title="Download this register as a CSV file (opens in Excel)"
                className="bg-slate-700 hover:bg-slate-600 px-4 py-2.5 rounded-xl font-medium transition flex items-center gap-1.5 disabled:opacity-60 shrink-0"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {exporting === "insurance" ? "Preparing…" : "CSV"}
              </button>
            </div>
            {exportError && <p className="text-sm text-red-400">{exportError}</p>}

            {insurancePolicies.length === 0 ? (
              <p className="text-slate-500 text-center py-8">No insurance records in your area</p>
            ) : (
              <div className="space-y-3">
                {insurancePolicies.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold break-words">
                          {p.worker?.full_name ?? "Unknown worker"}{" "}
                          <span className="font-mono text-xs text-slate-400">
                            {p.worker?.worker_id ?? ""}
                          </span>
                        </p>
                        <p className="text-sm text-slate-300 mt-1 break-words">
                          {p.provider} · {p.coverage} · ₹{p.sum_insured?.toLocaleString("en-IN")}
                        </p>
                        <p className="font-mono text-xs text-slate-400 mt-1 break-all">
                          {p.policy_number}
                        </p>
                        <p className="text-xs text-slate-500 mt-1">
                          Valid {p.valid_from?.slice(0, 10) ?? "—"} to{" "}
                          {p.valid_to?.slice(0, 10) ?? "—"} · {p.worker?.district ?? "—"},{" "}
                          {p.worker?.state ?? "—"}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded text-xs ${
                            p.status === "active"
                              ? "bg-green-500/20 text-green-400"
                              : p.status === "upcoming"
                                ? "bg-amber-500/20 text-amber-400"
                                : "bg-red-500/20 text-red-400"
                          }`}
                        >
                          {p.status}
                        </span>
                        {p.verification === "office_verified" ? (
                          <span className="px-2 py-0.5 rounded text-xs bg-blue-500/20 text-blue-300">
                            verified
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              await govVerifyInsurance(p.id);
                              setInsurancePolicies(await govListInsurance());
                            }}
                            className="px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-xs font-semibold"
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

        {/* ── Audit Logs Tab ─────────────────────────────────── */}
        {!loading && activeTab === "audit" && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              🔒 Audit Logs (Superadmin Only)
            </h2>
            {auditLogs.length === 0 ? (
              <p className="text-slate-500 text-center py-8">No audit logs found</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-700 text-slate-400">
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
                      <tr key={log.id} className="border-b border-slate-800 hover:bg-slate-800/50">
                        <td className="py-3 px-3 text-slate-300">
                          {log.timestamp ? new Date(log.timestamp).toLocaleString() : "-"}
                        </td>
                        <td className="py-3 px-3 font-mono text-blue-400">
                          {log.actor_identifier}
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 bg-blue-500/10 text-blue-400 rounded text-xs">
                            {log.action}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-300">
                          {log.resource_type || "-"} #{log.resource_id || "-"}
                        </td>
                        <td className="py-3 px-3 text-slate-500 font-mono text-xs">
                          {log.ip_address || "-"}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-xs ${
                              log.success
                                ? "bg-green-500/20 text-green-400"
                                : "bg-red-500/20 text-red-400"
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
        </main>
      </div>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  color,
}: {
  icon: typeof Users;
  label: string;
  value: number;
  color: string;
}) {
  const colors: Record<string, string> = {
    blue: "from-blue-500/20 to-blue-600/10 border-blue-500/30 text-blue-300",
    green: "from-green-500/20 to-green-600/10 border-green-500/30 text-green-300",
    amber: "from-amber-500/20 to-amber-600/10 border-amber-500/30 text-amber-300",
    emerald: "from-emerald-500/20 to-emerald-600/10 border-emerald-500/30 text-emerald-300",
  };
  return (
    <div className={`bg-gradient-to-br ${colors[color]} border rounded-2xl p-5 shadow-card`}>
      <div className="flex items-center justify-between mb-3">
        <span
          className={`w-9 h-9 rounded-xl bg-white/5 ring-1 ring-white/10 flex items-center justify-center ${colors[color].split(" ").pop()}`}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      </div>
      <p className="text-3xl font-bold font-display tabular-nums tracking-tight">{value}</p>
      <p className="text-slate-400 text-sm mt-1">{label}</p>
    </div>
  );
}
