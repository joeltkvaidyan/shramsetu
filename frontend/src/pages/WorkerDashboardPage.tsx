import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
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
  ArrowRight,
  Bell,
  type LucideIcon,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useAuth } from "../store/AuthContext";
import { BottomNav } from "../components/BottomNav";
import { AppShell } from "../components/layout/AppShell";
import { SkeletonList } from "../components/ui";
import { api } from "../api/client";
import type { Employer, Grievance, JobMatch } from "../types";

/** One card of the work snapshot: loaded, still loading, or failed on its own. */
type SnapshotMetric = { value: number | null; failed: boolean };

const PENDING: SnapshotMetric = { value: null, failed: false };

function metricFrom(result: PromiseSettledResult<number>): SnapshotMetric {
  return result.status === "fulfilled"
    ? { value: result.value, failed: false }
    : { value: null, failed: true };
}

function SnapshotCell({
  metric,
  label,
  retryLabel,
  onActivate,
  prefix = "",
}: {
  metric: SnapshotMetric;
  label: string;
  retryLabel: string;
  onActivate: () => void;
  prefix?: string;
}) {
  const loading = metric.value === null && !metric.failed;
  return (
    <button
      type="button"
      onClick={onActivate}
      className="min-h-tap rounded-xl px-2 py-2 transition hover:bg-surface-sunken active:scale-95"
    >
      <p className="text-lg font-bold text-brand-700 dark:text-brand-300">
        {metric.failed ? (
          <span className="text-base font-semibold text-amber-600 dark:text-amber-400">—</span>
        ) : loading ? (
          <span
            className="inline-block h-5 w-8 animate-pulse rounded bg-gray-200 align-middle dark:bg-gray-700"
            aria-hidden="true"
          />
        ) : (
          `${prefix}${metric.value}`
        )}
      </p>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
        {metric.failed ? retryLabel : label}
      </p>
    </button>
  );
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
      tint: "bg-brand-50 text-brand-700",
    },
    {
      Icon: IndianRupee,
      label: t("landing.wageDiaryShort"),
      to: "/worker/wages",
      tint: "bg-gold-100 text-gold-600",
    },
    {
      Icon: Megaphone,
      label: t("landing.grievanceShort"),
      to: "/worker/grievances/new",
      tint: "bg-amber-50 text-amber-700",
    },
    {
      Icon: BookOpen,
      label: t("landing.schemesShort"),
      to: "/worker/what-can-i-claim",
      tint: "bg-blue-50 text-blue-700",
    },
  ];

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6">
        {/* A. Welcome */}
        <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-ink-secondary">{t(greetingKey, "Welcome,")}</p>
            <h1 className="mt-0.5 text-2xl font-bold text-ink sm:text-3xl">{worker.full_name}</h1>
            <p className="mt-1 text-sm text-ink-muted">{t("landing.trustedBy")}</p>
          </div>
          <button
            type="button"
            onClick={() => navigate("/worker/notifications")}
            className="inline-flex min-h-tap items-center gap-2 self-start rounded-xl border border-line bg-surface-raised px-4 py-2.5 text-sm font-semibold text-ink-secondary shadow-sm transition hover:border-brand-300 hover:text-brand-700 sm:self-auto"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            {t("nav.alerts")}
          </button>
        </section>

        {govStatus !== "accepted" && (
          <div
            className={`flex items-start gap-3 rounded-2xl border p-4 ${
              govStatus === "rejected"
                ? "border-red-200 bg-red-50"
                : "border-amber-300 bg-amber-50"
            }`}
            role="status"
          >
            <span className="shrink-0 text-xl" aria-hidden="true">
              {govStatus === "rejected" ? "❌" : "⏳"}
            </span>
            <div>
              <p
                className={`text-sm font-semibold ${
                  govStatus === "rejected" ? "text-red-700" : "text-amber-900"
                }`}
              >
                {govStatus === "rejected"
                  ? "Registration not accepted"
                  : "Waiting for government approval"}
              </p>
              <p
                className={`mt-0.5 text-xs ${
                  govStatus === "rejected" ? "text-red-600" : "text-amber-800"
                }`}
              >
                {govStatus === "rejected"
                  ? "A labour-office official did not verify this registration. Please visit your nearest labour office."
                  : "A labour-office official must accept your registration before you can apply to jobs or appear in the directory employers use to call workers."}
              </p>
            </div>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          {/* B. Digital Worker ID */}
          <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 via-brand-600 to-brand-800 p-6 text-white shadow-lift lg:col-span-2">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-brand-100/80">
                  {t("dashboard.yourWorkerId")}
                </p>
                <p className="mt-1 truncate text-2xl font-bold">{worker.full_name}</p>
                <p className="mt-1 font-mono text-sm text-brand-100">{worker.worker_id}</p>
              </div>
              <span className="inline-flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-white p-2 shadow-sm">
                <QRCodeSVG
                  value={worker.worker_id}
                  size={80}
                  level="M"
                  aria-label={t("dashboard.qrCode", "QR Code")}
                  role="img"
                />
              </span>
            </div>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => navigate("/worker/id-card")}
                className="inline-flex min-h-tap items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-brand-700 transition hover:bg-brand-50"
              >
                <IdCard className="h-4 w-4" aria-hidden="true" />
                {t("landing.viewId")}
              </button>
              <button
                type="button"
                onClick={copyWorkerId}
                className="inline-flex min-h-tap items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-gold-300" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
                )}
                {copied ? t("common.copied", "Copied") : t("dashboard.copyWorkerId")}
              </button>
            </div>
          </section>

          {/* Snapshot */}
          <section className="rounded-3xl border border-line bg-surface-raised p-5 shadow-card">
            <h2 className="text-sm font-bold uppercase tracking-wide text-ink-muted">
              {t("dashboard.profile")}
            </h2>
            <div className="mt-3 grid grid-cols-3 gap-1 text-center">
              <SnapshotCell
                metric={snapshot.jobs}
                label={t("dashboard.jobMatches", "Job matches")}
                retryLabel={t("common.retry", "Retry")}
                onActivate={() =>
                  snapshot.jobs.failed ? loadMetric("jobs") : navigate("/worker/jobs")
                }
              />
              <SnapshotCell
                metric={snapshot.employers}
                label={t("dashboard.employers", "Employers")}
                retryLabel={t("common.retry", "Retry")}
                onActivate={() =>
                  snapshot.employers.failed ? loadMetric("employers") : navigate("/worker/employers")
                }
              />
              <SnapshotCell
                metric={snapshot.unpaid}
                label={t("dashboard.unpaid", "Unpaid")}
                retryLabel={t("common.retry", "Retry")}
                prefix="₹"
                onActivate={() =>
                  snapshot.unpaid.failed ? loadMetric("unpaid") : navigate("/worker/wages")
                }
              />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {[
                { to: "/worker/jobs", Icon: Briefcase, label: t("jobs.title", "Job matches") },
                { to: "/worker/employers", Icon: Building2, label: t("employers.title", "Employers") },
                { to: "/worker/requests", Icon: Handshake, label: t("requests.tile", "House requests") },
                { to: "/worker/scam-checker", Icon: ShieldCheck, label: t("scamChecker.title", "Scam checker") },
              ].map(({ to, Icon, label }) => (
                <button
                  key={to}
                  type="button"
                  onClick={() => navigate(to)}
                  className="flex min-h-tap items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-left text-xs font-semibold text-ink transition hover:border-brand-300"
                >
                  <Icon className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* C. Quick Services */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold text-ink">{t("landing.quickServices")}</h2>
            <button
              type="button"
              onClick={() => navigate("/worker/services")}
              className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline"
            >
              {t("landing.navServices")}
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {quickServices.map(({ Icon, label, to, tint }) => (
              <button
                key={to}
                type="button"
                onClick={() => navigate(to)}
                className="flex min-h-tap flex-col items-start gap-3 rounded-2xl border border-line bg-surface-raised p-4 text-left shadow-card transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-card-hover sm:p-5"
              >
                <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${tint}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-sm font-semibold text-ink">{label}</span>
              </button>
            ))}
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* D. Recent Activity */}
          <section className="rounded-3xl border border-line bg-surface-raised p-5 shadow-card lg:col-span-2">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold text-ink">{t("landing.recentActivity")}</h2>
              <button
                type="button"
                onClick={() => navigate("/worker/grievances")}
                className="inline-flex items-center gap-0.5 text-sm font-semibold text-brand-700 hover:underline"
              >
                {t("common.viewAll", "View all")}
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {recent === null ? (
              <SkeletonList rows={2} />
            ) : recent.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line bg-surface p-6 text-center">
                <p className="text-sm text-ink-muted">{t("landing.activityEmpty")}</p>
                <button
                  type="button"
                  onClick={() => navigate("/worker/grievances/new")}
                  className="mt-3 inline-flex min-h-tap items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  <Megaphone className="h-4 w-4" aria-hidden="true" />
                  {t("grievance.fileNew")}
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {recent.map((g) => (
                  <li key={g.id}>
                    <button
                      type="button"
                      onClick={() => navigate(`/worker/grievances/${g.id}`)}
                      className="flex min-h-tap w-full items-center justify-between gap-3 py-3 text-left transition hover:bg-surface-sunken"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-ink">
                          {g.subject}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1 text-xs text-ink-muted">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {g.created_at ? new Date(g.created_at).toLocaleDateString() : ""}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
                        {t(`grievance.status.${g.status}`, g.status)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* E. AI Welfare Assistant */}
          <section className="flex flex-col justify-between overflow-hidden rounded-3xl bg-brand-700 p-6 text-white shadow-lift">
            <div>
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15">
                <Sparkles className="h-6 w-6 text-gold-300" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-xl font-bold">{t("dashboard.aiChatbot")}</h2>
              <p className="mt-2 text-sm leading-relaxed text-brand-50/85">
                {t("landing.featureLanguageDesc")}
              </p>
            </div>
            <div className="mt-6 space-y-2">
              <button
                type="button"
                onClick={() => navigate("/worker/chat")}
                className="inline-flex min-h-tap w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold text-brand-700 transition hover:bg-brand-50"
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
                className="inline-flex min-h-tap w-full items-center justify-center gap-2 rounded-xl border border-white/25 px-4 py-2.5 text-xs font-semibold text-white/90 transition hover:bg-white/10"
              >
                <ThermometerSun className="h-4 w-4" aria-hidden="true" />
                {t("dashboard.heatSafety", "Heat safety")}
              </button>
            </div>
          </section>
        </div>
      </div>
      <BottomNav />
    </AppShell>
  );
}
