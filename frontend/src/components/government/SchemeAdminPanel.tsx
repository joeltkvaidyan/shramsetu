import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2, ClipboardList, Landmark, LifeBuoy, Search, ShieldCheck } from "lucide-react";
import {
  adminOverview,
  adminListSchemes,
  adminListAssistance,
  adminUpdateAssistance,
  adminListApplications,
  adminUpdateVerification,
} from "../../api/schemesClient";
import type { Scheme } from "../../api/schemesClient";
import { apiErrorMessage } from "../../api/client";
import { Badge, KpiCard, SkeletonList } from "../ui";

interface SchemeOverview {
  totals?: {
    schemes: number;
    active_schemes: number;
    applications: number;
    open_assistance: number;
  };
}

interface AdminScheme extends Scheme {
  rule_count?: number;
  link_count?: number;
  document_count?: number;
}

interface AssistanceRow {
  id: string;
  scheme_name: string;
  message: string;
  preferred_language?: string;
  status: "open" | "in_progress" | "resolved";
  admin_note?: string | null;
  created_at?: string;
  worker?: { full_name: string; worker_id: string | null };
}

interface AdminApplication {
  id: string;
  scheme_name: string;
  scheme_slug?: string | null;
  status: string;
  reference_number?: string | null;
  updated_at?: string;
  worker?: { full_name: string; worker_id: string | null };
}

const ASSISTANCE_STATUSES: AssistanceRow["status"][] = ["open", "in_progress", "resolved"];
type AssistanceFilter = "all" | AssistanceRow["status"];
const ASSISTANCE_FILTERS: AssistanceFilter[] = ["all", ...ASSISTANCE_STATUSES];

export default function SchemeAdminPanel() {
  const { t, i18n } = useTranslation();
  const [overview, setOverview] = useState<SchemeOverview | null>(null);
  const [schemes, setSchemes] = useState<AdminScheme[]>([]);
  const [assistance, setAssistance] = useState<AssistanceRow[]>([]);
  const [applications, setApplications] = useState<AdminApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionOk, setActionOk] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("");
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingAssistanceId, setSavingAssistanceId] = useState<string | null>(null);
  const [assistanceFilter, setAssistanceFilter] = useState<AssistanceFilter>("all");

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [o, s, a, apps] = await Promise.all([
        adminOverview(),
        adminListSchemes(),
        adminListAssistance(),
        adminListApplications(),
      ]);
      setOverview(o as SchemeOverview);
      setSchemes((s.schemes || []) as AdminScheme[]);
      setAssistance((a.requests || []) as AssistanceRow[]);
      setApplications((apps.applications || []) as AdminApplication[]);
      setNoteDrafts(
        Object.fromEntries(
          ((a.requests || []) as AssistanceRow[]).map((r) => [r.id, r.admin_note ?? ""]),
        ),
      );
    } catch (err) {
      setError(apiErrorMessage(err, t("schemes.admin.loadFailed")));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const verifyScheme = async (id: string) => {
    setActionError(null);
    setActionOk(null);
    setVerifyingId(id);
    try {
      const res = (await adminUpdateVerification(id, {})) as {
        scheme?: { last_verified_at?: string | null; verification_note?: string | null };
      };
      if (res.scheme) {
        setSchemes((prev) =>
          prev.map((s) =>
            s.id === id
              ? {
                  ...s,
                  last_verified_at: res.scheme?.last_verified_at ?? s.last_verified_at,
                  verification_note:
                    res.scheme?.verification_note !== undefined
                      ? res.scheme.verification_note
                      : s.verification_note,
                }
              : s,
          ),
        );
      }
      setActionOk(t("schemes.admin.verifySuccess"));
    } catch (err) {
      setActionError(apiErrorMessage(err, t("schemes.admin.verifyFailed")));
    } finally {
      setVerifyingId(null);
    }
  };

  const updateAssistance = async (
    id: string,
    patch: { status?: AssistanceRow["status"]; admin_note?: string },
  ) => {
    setActionError(null);
    setActionOk(null);
    setSavingAssistanceId(id);
    try {
      const res = (await adminUpdateAssistance(id, patch)) as {
        request?: { status?: AssistanceRow["status"]; admin_note?: string | null };
      };
      setAssistance((prev) =>
        prev.map((r) =>
          r.id === id
            ? {
                ...r,
                status: res.request?.status ?? patch.status ?? r.status,
                admin_note:
                  res.request?.admin_note !== undefined
                    ? res.request.admin_note
                    : patch.admin_note !== undefined
                      ? patch.admin_note || null
                      : r.admin_note,
              }
            : r,
        ),
      );
      if (patch.admin_note !== undefined) {
        setNoteDrafts((prev) => ({
          ...prev,
          [id]: res.request?.admin_note ?? patch.admin_note ?? "",
        }));
      }
      setActionOk(t("schemes.admin.assistanceUpdated"));
    } catch (err) {
      setActionError(apiErrorMessage(err, t("schemes.admin.assistanceUpdateFailed")));
    } finally {
      setSavingAssistanceId(null);
    }
  };

  const filteredSchemes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return schemes.filter((s) => {
      if (level && s.level !== level) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        (s.department || "").toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q)
      );
    });
  }, [schemes, search, level]);

  const assistanceCounts = useMemo(() => {
    const base: Record<AssistanceRow["status"], number> = {
      open: 0,
      in_progress: 0,
      resolved: 0,
    };
    for (const r of assistance) {
      if (r.status in base) base[r.status] += 1;
    }
    return base;
  }, [assistance]);
  const visibleAssistance =
    assistanceFilter === "all"
      ? assistance
      : assistance.filter((r) => r.status === assistanceFilter);

  const locale = i18n.language || undefined;
  const formatDate = (iso?: string | null) =>
    iso ? new Date(iso).toLocaleDateString(locale) : "—";

  if (loading) return <SkeletonList rows={4} />;
  if (error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300"
      >
        <p>{error}</p>
        <button type="button" onClick={() => void load()} className="mt-2 font-semibold underline">
          {t("common.retry")}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold tracking-tight text-ink">{t("schemes.admin.title")}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink-muted">{t("schemes.admin.intro")}</p>
      </div>

      {actionError && (
        <p
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300"
        >
          {actionError}
        </p>
      )}
      {actionOk && (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-200"
        >
          {actionOk}
        </p>
      )}

      {overview?.totals && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <KpiCard
            icon={Landmark}
            label={t("schemes.admin.statSchemes")}
            value={overview.totals.schemes}
            tone="brand"
          />
          <KpiCard
            icon={CheckCircle2}
            label={t("schemes.admin.statActive")}
            value={overview.totals.active_schemes}
            tone="success"
          />
          <KpiCard
            icon={ClipboardList}
            label={t("schemes.admin.statApplications")}
            value={overview.totals.applications}
            tone="brand"
          />
          <KpiCard
            icon={LifeBuoy}
            label={t("schemes.admin.statOpenAssistance")}
            value={overview.totals.open_assistance}
            tone="warning"
          />
        </div>
      )}

      <section className="rounded-xl border border-line bg-surface-raised p-5 shadow-card">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-base font-bold tracking-tight text-ink">
              {t("schemes.admin.schemesTitle")}
            </h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              {filteredSchemes.length === 1
                ? t("schemes.showingOne")
                : t("schemes.showingMany", { count: filteredSchemes.length })}
            </p>
          </div>
          <div className="flex w-full flex-wrap items-end gap-2 sm:w-auto">
            <div className="relative min-w-[200px] flex-1 sm:w-80 sm:flex-none">
              <label htmlFor="admin-scheme-search" className="sr-only">
                {t("schemes.admin.searchSchemesLabel")}
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                id="admin-scheme-search"
                className="input-field py-2 pl-9 text-sm"
                placeholder={t("schemes.admin.searchSchemesPlaceholder")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="admin-scheme-level" className="sr-only">
                {t("schemes.admin.levelFilterLabel")}
              </label>
              <select
                id="admin-scheme-level"
                className="input-field w-auto py-2 text-sm"
                value={level}
                onChange={(e) => setLevel(e.target.value)}
              >
                <option value="">{t("schemes.allLevels")}</option>
                <option value="central">{t("schemes.central")}</option>
                <option value="kerala">{t("schemes.kerala")}</option>
              </select>
            </div>
          </div>
        </div>

        <div className="relative mt-4 overflow-x-auto">
          <table className="table-exec min-w-[720px]">
            <thead>
              <tr>
                <th scope="col" className="min-w-[220px]">
                  {t("schemes.admin.nameCol")}
                </th>
                <th scope="col">{t("schemes.admin.levelCol")}</th>
                <th scope="col">{t("schemes.admin.activeCol")}</th>
                <th scope="col">{t("schemes.admin.rulesCol")}</th>
                <th scope="col">{t("schemes.admin.verifiedCol")}</th>
                <th scope="col">
                  <span className="sr-only">{t("schemes.admin.markVerified")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredSchemes.map((s) => (
                <tr key={s.id}>
                  <td>
                    <p className="font-medium text-ink">{s.name}</p>
                    <p className="text-xs text-ink-muted">{s.department}</p>
                  </td>
                  <td>
                    <Badge tone={s.level === "central" ? "brand" : "info"}>
                      {s.level === "central" ? t("schemes.central") : t("schemes.kerala")}
                    </Badge>
                  </td>
                  <td>
                    <Badge tone={s.is_active ? "success" : "neutral"} dot>
                      {s.is_active ? t("schemes.admin.activeYes") : t("schemes.admin.activeNo")}
                    </Badge>
                  </td>
                  <td className="tabular-nums">{s.rule_count ?? 0}</td>
                  <td className="whitespace-nowrap">{formatDate(s.last_verified_at)}</td>
                  <td className="text-right">
                    <button
                      type="button"
                      onClick={() => void verifyScheme(s.id)}
                      disabled={verifyingId === s.id}
                      className="inline-flex min-h-tap items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-surface-raised px-2.5 text-xs font-semibold text-ink-secondary transition hover:border-brand-200 hover:text-brand-700 disabled:opacity-50 dark:hover:border-brand-800 dark:hover:text-brand-300"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      {verifyingId === s.id
                        ? t("schemes.admin.verifying")
                        : t("schemes.admin.markVerified")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredSchemes.length === 0 && (
            <p className="py-6 text-center text-sm text-ink-muted">
              {t("schemes.admin.noSchemes")}
            </p>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-line bg-surface-raised p-5 shadow-card">
        <h3 className="text-base font-bold tracking-tight text-ink">
          {t("schemes.admin.assistanceTitle")}
        </h3>
        {assistance.length > 0 && (
          <div
            role="group"
            aria-label={t("schemes.resultsFilterLabel")}
            className="mt-3 flex flex-wrap gap-2"
          >
            {ASSISTANCE_FILTERS.map((key) => {
              const active = assistanceFilter === key;
              const count = key === "all" ? assistance.length : assistanceCounts[key];
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setAssistanceFilter(key)}
                  className={`inline-flex min-h-tap items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-800 dark:bg-brand-900/40 dark:text-brand-200"
                      : "border-line bg-surface-raised text-ink-secondary hover:border-brand-200 hover:text-brand-700 dark:hover:border-brand-800 dark:hover:text-brand-300"
                  }`}
                >
                  {key === "all" ? t("schemes.resultsAll") : t(`schemes.assistanceStatus.${key}`)}
                  <span className="tabular-nums opacity-80">{count}</span>
                </button>
              );
            })}
          </div>
        )}
        <div className="mt-3 space-y-3">
          {visibleAssistance.map((r) => {
            const draft = noteDrafts[r.id] ?? "";
            const workerName = r.worker?.full_name ?? t("schemes.admin.worker");
            const noteChanged = draft.trim() !== (r.admin_note ?? "").trim();
            return (
              <article key={r.id} className="rounded-xl border border-line bg-surface p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-semibold text-ink">{r.scheme_name}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {workerName}
                      {r.worker?.worker_id ? ` · ${r.worker.worker_id}` : ""}
                      {r.created_at
                        ? ` · ${t("schemes.admin.requestDate", { date: formatDate(r.created_at) })}`
                        : ""}
                      {r.preferred_language
                        ? ` · ${t("schemes.admin.preferredLanguage", {
                            lang: r.preferred_language.toUpperCase(),
                          })}`
                        : ""}
                    </p>
                  </div>
                  <select
                    aria-label={t("schemes.admin.statusAria", { name: workerName })}
                    value={r.status}
                    onChange={(e) =>
                      void updateAssistance(r.id, {
                        status: e.target.value as AssistanceRow["status"],
                      })
                    }
                    disabled={savingAssistanceId === r.id}
                    className="input-field w-auto px-2 py-1 text-xs"
                  >
                    {ASSISTANCE_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {t(`schemes.assistanceStatus.${s}`)}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="mt-3 whitespace-pre-line break-words text-sm text-ink-secondary">
                  {r.message}
                </p>
                <div className="mt-3">
                  <label
                    htmlFor={`assistance-note-${r.id}`}
                    className="mb-1 block text-xs font-semibold text-ink-secondary"
                  >
                    {t("schemes.admin.noteLabel")}
                  </label>
                  <textarea
                    id={`assistance-note-${r.id}`}
                    rows={2}
                    maxLength={1000}
                    className="input-field text-sm"
                    placeholder={t("schemes.admin.notePlaceholder")}
                    value={draft}
                    onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))}
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void updateAssistance(r.id, { admin_note: draft.trim() })}
                      disabled={!noteChanged || savingAssistanceId === r.id}
                      className="inline-flex min-h-tap items-center rounded-lg bg-brand-600 px-3 text-xs font-semibold text-white transition hover:bg-brand-700 disabled:pointer-events-none disabled:opacity-50"
                    >
                      {savingAssistanceId === r.id
                        ? t("schemes.admin.saving")
                        : t("schemes.admin.saveUpdate")}
                    </button>
                    {r.admin_note && !noteChanged && (
                      <span className="text-xs text-ink-muted">{t("schemes.officialNote")}</span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
          {assistance.length === 0 && (
            <p className="text-sm text-ink-muted">{t("schemes.admin.noAssistance")}</p>
          )}
          {assistance.length > 0 && visibleAssistance.length === 0 && (
            <p className="py-4 text-center text-sm text-ink-muted">
              {t("schemes.admin.noAssistanceMatch")}
            </p>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-line bg-surface-raised p-5 shadow-card">
        <h3 className="text-base font-bold tracking-tight text-ink">
          {t("schemes.admin.applicationsTitle")}
        </h3>
        <div className="relative mt-3 overflow-x-auto">
          <table className="table-exec min-w-[640px]">
            <thead>
              <tr>
                <th scope="col">{t("schemes.admin.workerCol")}</th>
                <th scope="col" className="min-w-[180px]">
                  {t("schemes.admin.schemeCol")}
                </th>
                <th scope="col">{t("schemes.admin.statusCol")}</th>
                <th scope="col">{t("schemes.admin.referenceCol")}</th>
                <th scope="col">{t("schemes.admin.updatedCol")}</th>
              </tr>
            </thead>
            <tbody>
              {applications.map((a) => (
                <tr key={a.id}>
                  <td>
                    <p className="font-medium text-ink">{a.worker?.full_name ?? "—"}</p>
                    {a.worker?.worker_id && (
                      <p className="font-mono text-xs text-ink-muted">{a.worker.worker_id}</p>
                    )}
                  </td>
                  <td>{a.scheme_name}</td>
                  <td className="whitespace-nowrap">
                    {t(`schemes.applicationStatus.${a.status}`, a.status.replace(/_/g, " "))}
                  </td>
                  <td className="font-mono text-xs">{a.reference_number || "—"}</td>
                  <td className="whitespace-nowrap">{formatDate(a.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {applications.length === 0 && (
            <p className="py-6 text-center text-sm text-ink-muted">
              {t("schemes.admin.noApplications")}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
