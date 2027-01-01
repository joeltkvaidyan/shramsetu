import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import {
  FileText,
  Sparkles,
  Megaphone,
  ChevronRight,
  Copy,
  Check,
  IdCard,
  Clock,
  IndianRupee,
  Briefcase,
  Building2,
  ThermometerSun,
  Handshake,
  ShieldCheck,
  BookOpen,
  Landmark,
  ArrowRight,
  Bell,
  FilePlus2,
  BriefcaseBusiness,
  Users,
  Wallet,
  CheckCircle2,
  XCircle,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
  type LucideIcon,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useAuth } from "../store/AuthContext";
import { BottomNav } from "../components/BottomNav";
import { AppShell } from "../components/layout/AppShell";
import {
  Button,
  KpiCard,
  SegmentedTabs,
  SkeletonList,
  SlideOver,
  StatusChip,
  type SegmentedTabOption,
  type StatusTone,
} from "../components/ui";
import { api } from "../api/client";
import { fadeUp, hoverLift, press, stagger } from "../lib/motion";
import type { Employer, Grievance, JobMatch } from "../types";

/** One card of the work snapshot: loaded, still loading, or failed on its own. */
type SnapshotMetric = { value: number | null; failed: boolean };

const PENDING: SnapshotMetric = { value: null, failed: false };

function metricFrom(result: PromiseSettledResult<number>): SnapshotMetric {
  return result.status === "fulfilled"
    ? { value: result.value, failed: false }
    : { value: null, failed: true };
}

type GrievanceFilter = "all" | "open" | "resolved";
type SortKey = "created_at" | "subject" | "status";

const isClosedStatus = (status: string) => status === "resolved" || status === "closed";

function statusTone(status: string): StatusTone {
  if (isClosedStatus(status)) return "success";
  if (status === "rejected") return "danger";
  if (status === "under_review" || status === "in_progress") return "warning";
  return "info";
}

export default function WorkerDashboardPage() {
  const { t } = useTranslation();
  const { worker } = useAuth();
  const navigate = useNavigate();
  const govStatus = worker?.gov_approve_status ?? "accepted";
  const [copied, setCopied] = useState(false);
  const [recent, setRecent] = useState<Grievance[] | null>(null);
  const [snapshot, setSnapshot] = useState({
    jobs: PENDING,
    employers: PENDING,
    unpaid: PENDING,
  });
  const [grievanceFilter, setGrievanceFilter] = useState<GrievanceFilter>("all");
  const [grievanceSearch, setGrievanceSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("created_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [selectedGrievance, setSelectedGrievance] = useState<Grievance | null>(null);

  const loadMetric = useCallback(async (key: "jobs" | "employers" | "unpaid") => {
    setSnapshot((s) => ({ ...s, [key]: PENDING }));
    try {
      const value =
        key === "jobs"
          ? (await api.get<{ jobs: JobMatch[] }>("/jobs")).data.jobs.length
          : key === "employers"
            ? (await api.get<{ employers: Employer[] }>("/employers")).data.employers.length
            : (await api.get<{ total_unpaid: number }>("/wages/summary")).data.total_unpaid;
      setSnapshot((s) => ({ ...s, [key]: { value, failed: false } }));
    } catch {
      setSnapshot((s) => ({ ...s, [key]: { value: null, failed: true } }));
    }
  }, []);

  useEffect(() => {
    let active = true;
    api
      .get<Grievance[]>("/grievances", { params: { limit: 3 } })
      .then((res) => active && setRecent(res.data))
      .catch(() => active && setRecent([]));

    Promise.allSettled([
      api.get<{ jobs: JobMatch[] }>("/jobs").then((res) => res.data.jobs.length),
      api.get<{ employers: Employer[] }>("/employers").then((res) => res.data.employers.length),
      api.get<{ total_unpaid: number }>("/wages/summary").then((res) => res.data.total_unpaid),
    ]).then(([jobs, employers, wages]) => {
      if (!active) return;
      setSnapshot({
        jobs: metricFrom(jobs),
        employers: metricFrom(employers),
        unpaid: metricFrom(wages),
      });
    });

    return () => {
      active = false;
    };
  }, []);

  const grievanceTabs: SegmentedTabOption<GrievanceFilter>[] = useMemo(() => {
    const list = recent ?? [];
    const closed = list.filter((g) => isClosedStatus(g.status)).length;
    return [
      { value: "all", label: "All", count: list.length },
      { value: "open", label: "Open", count: list.length - closed },
      { value: "resolved", label: "Resolved", count: closed },
    ];
  }, [recent]);

  const visibleGrievances = useMemo(() => {
    if (!recent) return [];
    const q = grievanceSearch.trim().toLowerCase();
    return [...recent]
      .filter((g) => {
        const closed = isClosedStatus(g.status);
        if (grievanceFilter === "open" && closed) return false;
        if (grievanceFilter === "resolved" && !closed) return false;
        if (
          q &&
          !g.subject.toLowerCase().includes(q) &&
          !(g.complaint_number ?? "").toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortKey === "subject") cmp = a.subject.localeCompare(b.subject);
        else if (sortKey === "status") cmp = a.status.localeCompare(b.status);
        else cmp = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        return sortDir === "asc" ? cmp : -cmp;
      });
  }, [recent, grievanceFilter, grievanceSearch, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  if (!worker) return null;

  const copyWorkerId = async () => {
    try {
      await navigator.clipboard.writeText(worker.worker_id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable — non-critical */
    }
  };

  const greetingKey =
    new Date().getHours() < 12
      ? "dashboard.greetingMorning"
      : new Date().getHours() < 17
        ? "dashboard.greetingAfternoon"
        : "dashboard.greetingEvening";

  const quickServices: { Icon: LucideIcon; label: string; to: string; tint: string }[] = [
    {
      Icon: FileText,
      label: t("landing.docWalletShort"),
      to: "/worker/documents",
      tint: "bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300",
    },
    {
      Icon: IndianRupee,
      label: t("landing.wageDiaryShort"),
      to: "/worker/wages",
      tint: "bg-amber-50 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
    },
    {
      Icon: Megaphone,
      label: t("landing.grievanceShort"),
      to: "/worker/grievances/new",
      tint: "bg-rose-50 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
    },
    {
      Icon: BookOpen,
      label: t("landing.schemesShort"),
      to: "/worker/what-can-i-claim",
      tint: "bg-sky-50 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300",
    },
    {
      Icon: Landmark,
      label: t("landing.schemesShort"),
      to: "/worker/schemes",
      tint: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
    },
  ];

  const quickActions: { to: string; Icon: LucideIcon; label: string }[] = [
    { to: "/worker/jobs", Icon: Briefcase, label: t("jobs.title", "Job matches") },
    { to: "/worker/employers", Icon: Building2, label: t("employers.title", "Employers") },
    { to: "/worker/requests", Icon: Handshake, label: t("requests.tile", "House requests") },
    {
      to: "/worker/scam-checker",
      Icon: ShieldCheck,
      label: t("scamChecker.title", "Scam checker"),
    },
  ];

  return (
    <AppShell>
      <motion.div
        variants={stagger}
        initial="hidden"
        animate="show"
        className="mx-auto max-w-6xl space-y-6"
      >
        {/* Greeting */}
        <motion.section
          variants={fadeUp}
          className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p className="text-sm font-medium text-ink-muted">{t(greetingKey, "Welcome,")}</p>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              {worker.full_name}
            </h1>
            <p className="mt-1 text-sm text-ink-muted">{t("landing.trustedBy")}</p>
          </div>
          <button
            type="button"
            onClick={() => navigate("/worker/notifications")}
            className="inline-flex min-h-tap items-center gap-2 self-start rounded-xl border border-line bg-surface-raised px-4 py-2.5 text-sm font-semibold text-ink-secondary shadow-sm transition hover:border-brand-200 hover:text-brand-700 active:scale-[0.98] sm:self-auto"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            {t("nav.alerts")}
          </button>
        </motion.section>

        {govStatus !== "accepted" && (
          <motion.div
            variants={fadeUp}
            className={`flex items-start gap-3 rounded-xl border p-4 ${
              govStatus === "rejected"
                ? "border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-900/20"
                : "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-900/20"
            }`}
            role="status"
          >
            <span className="shrink-0 text-xl" aria-hidden="true">
              {govStatus === "rejected" ? "❌" : "⏳"}
            </span>
            <div>
              <p
                className={`text-sm font-semibold ${
                  govStatus === "rejected"
                    ? "text-rose-700 dark:text-rose-300"
                    : "text-amber-900 dark:text-amber-200"
                }`}
              >
                {govStatus === "rejected"
                  ? "Registration not accepted"
                  : "Waiting for government approval"}
              </p>
              <p
                className={`mt-0.5 text-xs ${
                  govStatus === "rejected"
                    ? "text-rose-600 dark:text-rose-300"
                    : "text-amber-800 dark:text-amber-200"
                }`}
              >
                {govStatus === "rejected"
                  ? "A labour-office official did not verify this registration. Please visit your nearest labour office."
                  : "A labour-office official must accept your registration before you can apply to jobs or appear in the directory employers use to call workers."}
              </p>
            </div>
          </motion.div>
        )}

        {/* Row 1 — KPI metrics */}
        <motion.div
          variants={stagger}
          className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
          aria-label="Your work snapshot"
        >
          <KpiCard
            label={t("dashboard.jobMatches", "Job matches")}
            value={snapshot.jobs.value}
            icon={BriefcaseBusiness}
            tone="brand"
            hint="Open matches"
            loading={snapshot.jobs.value === null && !snapshot.jobs.failed}
            failed={snapshot.jobs.failed}
            retryLabel={t("common.retry", "Retry")}
            onClick={() => (snapshot.jobs.failed ? loadMetric("jobs") : navigate("/worker/jobs"))}
          />
          <KpiCard
            label={t("dashboard.employers", "Employers")}
            value={snapshot.employers.value}
            icon={Users}
            tone="success"
            hint="In the directory"
            loading={snapshot.employers.value === null && !snapshot.employers.failed}
            failed={snapshot.employers.failed}
            retryLabel={t("common.retry", "Retry")}
            onClick={() =>
              snapshot.employers.failed ? loadMetric("employers") : navigate("/worker/employers")
            }
          />
          <KpiCard
            label={t("dashboard.unpaid", "Unpaid wages")}
            value={
              snapshot.unpaid.value === null ? null : `₹${snapshot.unpaid.value.toLocaleString()}`
            }
            icon={Wallet}
            tone="warning"
            hint="Total unpaid"
            loading={snapshot.unpaid.value === null && !snapshot.unpaid.failed}
            failed={snapshot.unpaid.failed}
            retryLabel={t("common.retry", "Retry")}
            onClick={() =>
              snapshot.unpaid.failed ? loadMetric("unpaid") : navigate("/worker/wages")
            }
          />
          <KpiCard
            label="Recent grievances"
            value={recent === null ? null : recent.length}
            icon={Megaphone}
            tone="neutral"
            hint="Latest 3"
            loading={recent === null}
            onClick={() => navigate("/worker/grievances")}
          />
        </motion.div>

        {/* Row 2 — Worker ID + quick actions */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <motion.section
            variants={fadeUp}
            {...hoverLift}
            className="relative min-w-0 overflow-hidden rounded-xl bg-gradient-to-br from-brand-700 via-brand-600 to-brand-800 p-6 text-white shadow-lift lg:col-span-2"
          >
            <div
              className="pointer-events-none absolute inset-0 bg-dot-grid opacity-25"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl"
              aria-hidden="true"
            />
            <div className="relative flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-widest text-white ring-1 ring-inset ring-white/20">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("dashboard.yourWorkerId")}
                </span>
                <p className="mt-4 truncate text-2xl font-bold tracking-tight sm:text-3xl">
                  {worker.full_name}
                </p>
                <p className="mt-1 font-mono text-sm text-brand-100">{worker.worker_id}</p>
                <div className="mt-6 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => navigate("/worker/id-card")}
                    className="inline-flex min-h-tap items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-brand-700 shadow-sm transition hover:bg-brand-50 active:scale-[0.98]"
                  >
                    <IdCard className="h-4 w-4" aria-hidden="true" />
                    {t("landing.viewId")}
                  </button>
                  <button
                    type="button"
                    onClick={copyWorkerId}
                    className="inline-flex min-h-tap items-center gap-2 rounded-lg border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20 active:scale-[0.98]"
                  >
                    {copied ? (
                      <Check className="h-4 w-4 text-amber-300" aria-hidden="true" />
                    ) : (
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    )}
                    {copied ? t("common.copied", "Copied") : t("dashboard.copyWorkerId")}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate("/worker/grievances/new")}
                    className="inline-flex min-h-tap items-center gap-2 rounded-lg border border-white/30 bg-transparent px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10 active:scale-[0.98]"
                  >
                    <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                    {t("schemes.shellNewGrievance")}
                  </button>
                </div>
              </div>
              <span className="inline-flex h-28 w-28 shrink-0 items-center justify-center self-start rounded-xl bg-white p-3 shadow-lg ring-4 ring-white/15">
                <QRCodeSVG
                  value={worker.worker_id}
                  size={92}
                  level="M"
                  aria-label={t("dashboard.qrCode", "QR Code")}
                  role="img"
                />
              </span>
            </div>
          </motion.section>

          {/* Quick actions */}
          <motion.section
            variants={fadeUp}
            className="min-w-0 rounded-xl border border-line bg-surface-raised p-5 shadow-card"
            aria-label="Quick actions"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold tracking-tight text-ink">Quick actions</h2>
              <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700 dark:bg-brand-900/40 dark:text-brand-200">
                Shortcuts
              </span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {quickActions.map(({ to, Icon, label }) => (
                <motion.button
                  key={to}
                  type="button"
                  {...press}
                  onClick={() => navigate(to)}
                  className="flex min-h-tap flex-col items-start gap-2.5 rounded-lg border border-line bg-surface p-3 text-left transition-colors hover:border-brand-200 hover:bg-brand-50/60"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-raised text-brand-600 shadow-sm ring-1 ring-line">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-semibold leading-snug text-ink">{label}</span>
                </motion.button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => navigate("/worker/services")}
              className="mt-4 inline-flex w-full items-center justify-between rounded-lg px-1 text-sm font-semibold text-brand-700 transition hover:text-brand-800"
            >
              {t("landing.navServices")}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </motion.section>
        </div>

        {/* Row 3 — Grievances table + AI assistant */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <motion.section
            variants={fadeUp}
            className="min-w-0 rounded-xl border border-line bg-surface-raised shadow-card lg:col-span-2"
            aria-label="Recent grievances"
          >
            <div className="flex flex-col gap-3 border-b border-line p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold tracking-tight text-ink">
                  {t("landing.recentActivity")}
                </h2>
                <p className="mt-0.5 text-sm text-ink-muted">
                  Your latest complaints and their status.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate("/worker/grievances")}
                className="inline-flex items-center gap-0.5 self-start text-sm font-semibold text-brand-700 hover:text-brand-800 sm:self-auto"
              >
                {t("common.viewAll", "View all")}
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
              <SegmentedTabs
                tabs={grievanceTabs}
                value={grievanceFilter}
                onChange={setGrievanceFilter}
                ariaLabel="Filter grievances"
                layoutId="dashboard-grievance-tab"
              />
              <input
                value={grievanceSearch}
                onChange={(e) => setGrievanceSearch(e.target.value)}
                placeholder="Search by subject or ID…"
                aria-label="Search grievances"
                className="input-field h-10 min-h-0 w-full py-2 text-sm sm:w-52"
              />
            </div>

            {recent === null ? (
              <div className="p-5">
                <SkeletonList rows={3} rowClass="h-12" />
              </div>
            ) : recent.length === 0 ? (
              <div className="p-6">
                <div className="rounded-xl border border-dashed border-line bg-surface p-8 text-center">
                  <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300">
                    <Megaphone className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <p className="mt-3 text-sm text-ink-muted">{t("landing.activityEmpty")}</p>
                  <Button
                    size="sm"
                    className="mt-4 w-auto"
                    onClick={() => navigate("/worker/grievances/new")}
                    icon={<Megaphone className="h-4 w-4" aria-hidden="true" />}
                  >
                    {t("grievance.fileNew")}
                  </Button>
                </div>
              </div>
            ) : visibleGrievances.length === 0 ? (
              <div className="p-8 text-center text-sm text-ink-muted">
                No grievances match these filters.
              </div>
            ) : (
              <div className="relative overflow-x-auto">
                <table className="table-exec">
                  <thead>
                    <tr>
                      <th scope="col">
                        <button
                          type="button"
                          onClick={() => toggleSort("subject")}
                          className="inline-flex min-h-0 items-center gap-1 uppercase tracking-wider hover:text-ink"
                        >
                          Grievance
                          {sortKey === "subject" &&
                            (sortDir === "asc" ? (
                              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                            ))}
                        </button>
                      </th>
                      <th scope="col" className="hidden sm:table-cell">
                        <button
                          type="button"
                          onClick={() => toggleSort("created_at")}
                          className="inline-flex min-h-0 items-center gap-1 uppercase tracking-wider hover:text-ink"
                        >
                          Filed
                          {sortKey === "created_at" &&
                            (sortDir === "asc" ? (
                              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                            ))}
                        </button>
                      </th>
                      <th scope="col" className="hidden sm:table-cell">
                        <button
                          type="button"
                          onClick={() => toggleSort("status")}
                          className="inline-flex min-h-0 items-center gap-1 uppercase tracking-wider hover:text-ink"
                        >
                          Status
                          {sortKey === "status" &&
                            (sortDir === "asc" ? (
                              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                            ))}
                        </button>
                      </th>
                      <th scope="col" className="hidden text-right sm:table-cell">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleGrievances.map((g) => {
                      const tone = statusTone(g.status);
                      const Icon =
                        tone === "success" ? CheckCircle2 : tone === "danger" ? XCircle : Clock;
                      return (
                        <tr key={g.id}>
                          <td>
                            <button
                              type="button"
                              onClick={() => setSelectedGrievance(g)}
                              className="min-h-0 text-left"
                            >
                              <span className="block font-semibold text-ink hover:text-brand-700">
                                {g.subject}
                              </span>
                              <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-xs text-ink-muted">
                                {g.complaint_number || `#${g.id}`}
                                {g.created_at && (
                                  <span className="font-sans sm:hidden">
                                    · {new Date(g.created_at).toLocaleDateString()}
                                  </span>
                                )}
                              </span>
                              <span className="mt-1.5 flex sm:hidden">
                                <StatusChip tone={tone} icon={Icon}>
                                  {t(`grievance.status.${g.status}`, g.status.replace(/_/g, " "))}
                                </StatusChip>
                              </span>
                            </button>
                          </td>
                          <td className="hidden whitespace-nowrap text-sm text-ink-muted sm:table-cell">
                            {g.created_at ? new Date(g.created_at).toLocaleDateString() : "—"}
                          </td>
                          <td className="hidden sm:table-cell">
                            <StatusChip tone={tone} icon={Icon}>
                              {t(`grievance.status.${g.status}`, g.status.replace(/_/g, " "))}
                            </StatusChip>
                          </td>
                          <td className="hidden text-right sm:table-cell">
                            <button
                              type="button"
                              onClick={() => setSelectedGrievance(g)}
                              aria-label={`Open details for ${g.subject}`}
                              className="inline-flex h-9 min-h-0 w-9 items-center justify-center rounded-lg text-ink-muted transition hover:bg-brand-50 hover:text-brand-700"
                            >
                              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </motion.section>

          {/* AI Welfare Assistant */}
          <motion.section
            variants={fadeUp}
            className="relative flex min-w-0 flex-col justify-between overflow-hidden rounded-xl bg-slate-900 p-6 text-white shadow-lift"
          >
            <div
              className="pointer-events-none absolute inset-0 bg-dot-grid opacity-20"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-brand-500/30 blur-3xl"
              aria-hidden="true"
            />
            <div className="relative">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 ring-1 ring-inset ring-white/15">
                <Sparkles className="h-5 w-5 text-amber-300" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-lg font-bold tracking-tight">{t("dashboard.aiChatbot")}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                {t("landing.featureLanguageDesc")}
              </p>
            </div>
            <div className="relative mt-6 space-y-2">
              <button
                type="button"
                onClick={() => navigate("/worker/chat")}
                className="inline-flex min-h-tap w-full items-center justify-center gap-2 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-brand-400 active:scale-[0.98]"
              >
                {t("landing.chatNow")}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() =>
                  navigate("/worker/chat", {
                    state: {
                      initialQuestion: t(
                        "chat.heatPrefillQuestion",
                        "What should I do to stay safe during extreme heat?",
                      ),
                    },
                  })
                }
                className="inline-flex min-h-tap w-full items-center justify-center gap-2 rounded-lg border border-white/20 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10 active:scale-[0.98]"
              >
                <ThermometerSun className="h-4 w-4" aria-hidden="true" />
                {t("dashboard.heatSafety", "Heat safety")}
              </button>
            </div>
          </motion.section>
        </div>

        {/* Row 4 — Quick services */}
        <motion.section variants={fadeUp} aria-label={t("landing.quickServices")}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold tracking-tight text-ink">
              {t("landing.quickServices")}
            </h2>
            <button
              type="button"
              onClick={() => navigate("/worker/services")}
              className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800"
            >
              {t("landing.navServices")}
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {quickServices.map(({ Icon, label, to, tint }) => (
              <motion.button
                key={to}
                type="button"
                {...hoverLift}
                onClick={() => navigate(to)}
                className="flex min-h-tap flex-col items-start gap-3 rounded-xl border border-line bg-surface-raised p-4 text-left shadow-card transition-colors hover:border-brand-200"
              >
                <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${tint}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-sm font-semibold text-ink">{label}</span>
              </motion.button>
            ))}
          </div>
        </motion.section>
      </motion.div>

      {/* Row detail slide-over */}
      <SlideOver
        open={selectedGrievance !== null}
        onClose={() => setSelectedGrievance(null)}
        title={selectedGrievance?.subject ?? "Grievance"}
        subtitle={selectedGrievance?.complaint_number || undefined}
        footer={
          selectedGrievance && (
            <div className="flex gap-2">
              <Button
                size="sm"
                className="flex-1"
                onClick={() => {
                  const id = selectedGrievance.id;
                  setSelectedGrievance(null);
                  navigate(`/worker/grievances/${id}`);
                }}
              >
                Open full grievance
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelectedGrievance(null)}>
                Close
              </Button>
            </div>
          )
        }
      >
        {selectedGrievance && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip
                tone={statusTone(selectedGrievance.status)}
                icon={
                  isClosedStatus(selectedGrievance.status)
                    ? CheckCircle2
                    : selectedGrievance.status === "rejected"
                      ? XCircle
                      : Clock
                }
              >
                {t(
                  `grievance.status.${selectedGrievance.status}`,
                  selectedGrievance.status.replace(/_/g, " "),
                )}
              </StatusChip>
              {selectedGrievance.category && (
                <span className="rounded-full bg-surface-sunken px-2.5 py-1 text-xs font-semibold capitalize text-ink-secondary">
                  {String(selectedGrievance.category).replace(/_/g, " ")}
                </span>
              )}
            </div>

            <dl className="grid grid-cols-2 gap-4 rounded-xl border border-line bg-surface p-4 text-sm">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                  Filed on
                </dt>
                <dd className="mt-1 font-semibold text-ink">
                  {selectedGrievance.created_at
                    ? new Date(selectedGrievance.created_at).toLocaleDateString()
                    : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                  Last update
                </dt>
                <dd className="mt-1 font-semibold text-ink">
                  {selectedGrievance.updated_at
                    ? new Date(selectedGrievance.updated_at).toLocaleDateString()
                    : "—"}
                </dd>
              </div>
              {selectedGrievance.employer_name && (
                <div className="col-span-2">
                  <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                    Employer
                  </dt>
                  <dd className="mt-1 font-semibold text-ink">{selectedGrievance.employer_name}</dd>
                </div>
              )}
            </dl>

            <div>
              <h3 className="text-sm font-semibold text-ink">Description</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                {selectedGrievance.description || "No description provided."}
              </p>
            </div>
          </div>
        )}
      </SlideOver>

      <BottomNav />
    </AppShell>
  );
}
