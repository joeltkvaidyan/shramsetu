import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Copy, Printer, Volume2 } from "lucide-react";
import { Screen } from "../components/Screen";
import { Card, Badge, SkeletonList } from "../components/ui";
import { Button } from "../components/ui/Button";
import { api, apiErrorMessage } from "../api/client";
import { useAuth } from "../store/AuthContext";
import { cacheEvidencePack, getCachedEvidencePack } from "../services/offlineStorage";
import { speak, speechSupported, stopSpeaking } from "../services/speak";
import type { WageEvidenceDay, WageEvidencePack } from "../types";

/**
 * Wage evidence sheet.
 *
 * The diary records days; a labour office asks for dates, amounts and something
 * that backs them. This page is the same record as one printable page — grouped
 * by employer, each day labelled employer-confirmed or worker-reported, with the
 * Form V slip number where one exists — plus a plain-text copy for WhatsApp.
 *
 * Printing is the browser's job (there is no PDF library and no server-side
 * binary), so the page is styled to survive `window.print()`: the app chrome is
 * already hidden by Screen/`print:hidden`, and only the sheet remains.
 */

const DAY_MS = 86_400_000;

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

function daysAgo(n: number): string {
  return isoDay(new Date(Date.now() - n * DAY_MS));
}

function todayISO(): string {
  return isoDay(new Date());
}

function rupees(n: number): string {
  return `₹${Number(n || 0).toLocaleString("en-IN")}`;
}

export default function WageEvidencePage() {
  const { t, i18n } = useTranslation();
  const { worker } = useAuth();
  const userId = String(worker?.id ?? "anonymous");

  const [from, setFrom] = useState(daysAgo(90));
  const [to, setTo] = useState(todayISO());
  const [pack, setPack] = useState<WageEvidencePack | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [offlineAt, setOfflineAt] = useState<number | null>(null);
  const [speaking, setSpeaking] = useState(false);
  // Slip-request outcomes for rows the worker has just acted on.
  const [requestState, setRequestState] = useState<Record<string, string>>({});
  const [requesting, setRequesting] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setCopied(false);
    try {
      const res = await api.get<{ evidence_pack: WageEvidencePack }>("/wages/evidence-pack", {
        params: { from, to },
      });
      setPack(res.data.evidence_pack);
      setOfflineAt(null);
      void cacheEvidencePack(userId, res.data.evidence_pack).catch(() => {
        /* no IndexedDB (private mode): the live copy still works */
      });
    } catch (err) {
      // Standing at a labour-office counter with no signal is the case this
      // page exists for, so a dead network falls back to the last copy saved
      // on this phone — clearly labelled, never passed off as live.
      const cached = await getCachedEvidencePack(userId).catch(() => null);
      if (cached) {
        setPack(cached.data as WageEvidencePack);
        setOfflineAt(cached.cachedAt);
        setError(null);
      } else {
        setPack(null);
        setError(apiErrorMessage(err, t("common.error")));
      }
    } finally {
      setLoading(false);
    }
  }, [from, to, t, userId]);

  useEffect(() => {
    load();
  }, [load]);

  /** Plain text for WhatsApp/SMS: same facts, no printing required. */
  const buildText = (data: WageEvidencePack): string => {
    const lines: string[] = [];
    lines.push(t("wages.evidence.title"));
    if (data.worker?.name) {
      lines.push(
        t("wages.evidence.workerLine", {
          name: data.worker.name,
          code: data.worker.code ?? "—",
        }),
      );
    }
    lines.push(`${data.period.from} — ${data.period.to}`);
    lines.push("");
    lines.push(
      `${t("wages.evidence.owed")}: ${rupees(data.totals.owed)} (${data.totals.days_claimed} ${t("wages.evidence.days")})`,
    );
    for (const group of data.by_employer) {
      lines.push("");
      lines.push(`${group.name ?? t("wages.evidence.employerNotNamed")} — ${rupees(group.owed)}`);
      for (const day of group.entries) {
        const evidence = day.confirmed
          ? t("wages.evidence.confirmedYes")
          : t("wages.evidence.confirmedNo");
        const slip = day.wage_slip_number
          ? ` · ${t("wages.evidence.slip")} ${day.wage_slip_number}`
          : "";
        lines.push(
          `${day.date} · ${rupees(day.agreed)} · ${rupees(day.owed)} · ${evidence}${slip}`,
        );
      }
    }
    lines.push("");
    lines.push(t("wages.evidence.limitationsTitle"));
    for (const code of data.limitations) {
      lines.push(`- ${t(`wages.evidence.limitation.${code}`, "")}`);
    }
    return lines.join("\n");
  };

  const copyText = async () => {
    if (!pack) return;
    try {
      await navigator.clipboard.writeText(buildText(pack));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  /** Read the sheet aloud in the app's language — for a worker who cannot read it. */
  const readAloud = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    if (!pack) return;
    const parts: string[] = [t("wages.evidence.title")];
    if (pack.worker?.name) {
      parts.push(
        t("wages.evidence.workerLine", {
          name: pack.worker.name,
          code: pack.worker.code ?? "",
        }),
      );
    }
    parts.push(`${t("wages.evidence.total")}: ${rupees(pack.totals.owed)}`);
    parts.push(`${t("wages.evidence.daysClaimed")}: ${pack.totals.days_claimed}`);
    parts.push(`${t("wages.evidence.confirmedDays")}: ${pack.totals.confirmed_days}`);
    parts.push(`${t("wages.evidence.selfReportedDays")}: ${pack.totals.self_reported_days}`);
    for (const code of pack.limitations) {
      parts.push(t(`wages.evidence.limitation.${code}`, ""));
    }
    const ok = speak(parts.join(". "), i18n.language || "en");
    setSpeaking(ok);
    // speechSynthesis has no reliable end event on every device; clear the
    // button label after a generous reading time rather than leaving it stuck.
    if (ok)
      window.setTimeout(() => setSpeaking(false), Math.max(4000, parts.join(" ").length * 90));
  };

  /** Ask the employer for the missing Form V slip. The route re-checks ownership. */
  const requestSlip = async (engagementId: string) => {
    setRequesting(engagementId);
    try {
      const res = await api.post<{ request: { status: string } }>("/wage-slips/requests", {
        engagement_id: engagementId,
      });
      setRequestState((prev) => ({ ...prev, [engagementId]: res.data.request.status }));
    } catch (err) {
      setError(apiErrorMessage(err, t("wages.evidence.requestFailed")));
    } finally {
      setRequesting(null);
    }
  };

  /** The one action a row without a slip can offer. */
  const slipAction = (day: WageEvidenceDay) => {
    if (day.wage_slip_number || !day.engagement_id) return null;
    const status = requestState[day.engagement_id] ?? day.slip_request_status;
    if (status === "pending") {
      return <span className="text-ink-muted">{t("wages.evidence.requested")}</span>;
    }
    const label =
      status === "declined" ? t("wages.evidence.askAgain") : t("wages.evidence.requestSlip");
    return (
      <button
        type="button"
        onClick={() => void requestSlip(day.engagement_id as string)}
        disabled={requesting === day.engagement_id}
        className="font-semibold text-brand-700 underline underline-offset-2 disabled:opacity-60 dark:text-brand-300 print:hidden"
      >
        {requesting === day.engagement_id ? t("common.loading") : label}
      </button>
    );
  };

  return (
    <Screen title={t("wages.evidence.title")} onBack={true}>
      <div className="mt-4 space-y-4 pb-10">
        <div className="print:hidden">
          <p className="text-sm text-ink-muted">{t("wages.evidence.subtitle")}</p>
          <p className="mt-1 text-xs text-ink-muted">{t("wages.evidence.intro")}</p>

          <Card className="!p-4 mt-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="evidence-from"
                  className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
                >
                  {t("wages.evidence.from")}
                </label>
                <input
                  id="evidence-from"
                  type="date"
                  className="input-field"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </div>
              <div>
                <label
                  htmlFor="evidence-to"
                  className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
                >
                  {t("wages.evidence.to")}
                </label>
                <input
                  id="evidence-to"
                  type="date"
                  className="input-field"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={copyText}
                className="flex-1"
                disabled={!pack}
              >
                <Copy className="mr-1.5 h-4 w-4" aria-hidden="true" />
                {copied ? t("wages.evidence.copied") : t("wages.evidence.copyText")}
              </Button>
            </div>
          </Card>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}

        {offlineAt !== null && pack && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
            {t("wages.evidence.offlineCopy", {
              date: new Date(offlineAt).toLocaleString(i18n.language || "en"),
            })}
          </div>
        )}

        {loading && !pack ? (
          <SkeletonList rows={3} />
        ) : !pack ? null : (
          <div className="space-y-4">
            {/* The sheet itself. Everything below survives printing. */}
            <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900 print:border-0 print:p-0">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-ink">{t("wages.evidence.title")}</h2>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {pack.period.from} — {pack.period.to}
                  </p>
                  {pack.worker?.name && (
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {t("wages.evidence.workerLine", {
                        name: pack.worker.name,
                        code: pack.worker.code ?? "—",
                      })}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-xs text-ink-muted">{t("wages.evidence.total")}</p>
                  <p className="text-lg font-bold tabular-nums text-red-700 dark:text-red-300">
                    {rupees(pack.totals.owed)}
                  </p>
                </div>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-2.5">
                {[
                  {
                    label: t("wages.evidence.daysClaimed"),
                    value: String(pack.totals.days_claimed),
                  },
                  { label: t("wages.evidence.agreed"), value: rupees(pack.totals.agreed) },
                  { label: t("wages.evidence.paid"), value: rupees(pack.totals.paid) },
                  {
                    label: t("wages.evidence.confirmedDays"),
                    value: String(pack.totals.confirmed_days),
                  },
                  {
                    label: t("wages.evidence.selfReportedDays"),
                    value: String(pack.totals.self_reported_days),
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl bg-gray-50 px-3 py-2 dark:bg-gray-900/60 print:bg-white"
                  >
                    <dt className="text-xs text-ink-muted">{item.label}</dt>
                    <dd className="text-sm font-semibold tabular-nums text-ink">{item.value}</dd>
                  </div>
                ))}
              </dl>

              {pack.by_employer.length === 0 ? (
                <p className="mt-4 rounded-xl border border-dashed border-line p-3 text-sm text-ink-muted">
                  {t("wages.evidence.empty")}
                </p>
              ) : (
                <div className="mt-4 space-y-4">
                  <h3 className="text-sm font-semibold text-ink">
                    {t("wages.evidence.byEmployer")}
                  </h3>
                  {pack.by_employer.map((group) => (
                    <section key={group.name ?? "unnamed"}>
                      <div className="flex items-baseline justify-between gap-3">
                        <h4 className="text-sm font-semibold text-ink">
                          {group.name ?? t("wages.evidence.employerNotNamed")}
                        </h4>
                        <span className="text-sm font-bold tabular-nums text-red-700 dark:text-red-300">
                          {rupees(group.owed)}
                        </span>
                      </div>
                      <div className="mt-2 overflow-x-auto">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-line text-ink-muted">
                              <th scope="col" className="py-1.5 pr-2 font-medium">
                                {t("wages.evidence.date")}
                              </th>
                              <th scope="col" className="px-2 py-1.5 text-right font-medium">
                                {t("wages.evidence.agreed")}
                              </th>
                              <th scope="col" className="px-2 py-1.5 text-right font-medium">
                                {t("wages.evidence.paid")}
                              </th>
                              <th scope="col" className="px-2 py-1.5 text-right font-medium">
                                {t("wages.evidence.owed")}
                              </th>
                              <th scope="col" className="py-1.5 pl-2 font-medium">
                                {t("wages.evidence.evidence")}
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {group.entries.map((day) => (
                              <tr
                                key={`${day.date}-${day.employer_name ?? ""}`}
                                className="border-b border-line"
                              >
                                <td className="py-1.5 pr-2 tabular-nums">{day.date}</td>
                                <td className="px-2 py-1.5 text-right tabular-nums">
                                  {rupees(day.agreed)}
                                </td>
                                <td className="px-2 py-1.5 text-right tabular-nums">
                                  {rupees(day.paid)}
                                </td>
                                <td className="px-2 py-1.5 text-right font-semibold tabular-nums">
                                  {rupees(day.owed)}
                                </td>
                                <td className="py-1.5 pl-2">
                                  <span className="inline-flex flex-wrap items-center gap-1">
                                    <Badge tone={day.confirmed ? "success" : "neutral"}>
                                      {day.confirmed
                                        ? t("wages.evidence.confirmedYes")
                                        : t("wages.evidence.confirmedNo")}
                                    </Badge>
                                    {day.wage_slip_number && (
                                      <span className="text-ink-muted">
                                        {t("wages.evidence.slip")} {day.wage_slip_number}
                                      </span>
                                    )}
                                    {slipAction(day)}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  ))}
                </div>
              )}

              {pack.paid_without_slip.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-sm font-semibold text-ink">
                    {t("wages.evidence.paidWithoutSlip")}
                  </h3>
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-line text-ink-muted">
                          <th scope="col" className="py-1.5 pr-2 font-medium">
                            {t("wages.evidence.date")}
                          </th>
                          <th scope="col" className="px-2 py-1.5 font-medium">
                            {t("wages.evidence.status")}
                          </th>
                          <th scope="col" className="px-2 py-1.5 text-right font-medium">
                            {t("wages.evidence.paid")}
                          </th>
                          <th scope="col" className="py-1.5 pl-2 font-medium print:hidden">
                            {t("wages.evidence.slip")}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {pack.paid_without_slip.map((day) => (
                          <tr key={day.engagement_id ?? day.date} className="border-b border-line">
                            <td className="py-1.5 pr-2 tabular-nums">{day.date}</td>
                            <td className="px-2 py-1.5">
                              {day.employer_name ?? t("wages.evidence.employerNotNamed")}
                            </td>
                            <td className="px-2 py-1.5 text-right tabular-nums">
                              {rupees(day.paid)}
                            </td>
                            <td className="py-1.5 pl-2">
                              {slipAction(day) ?? t("wages.evidence.notRecorded")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="mt-4 border-t border-line pt-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  {t("wages.evidence.limitationsTitle")}
                </h3>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-ink-muted">
                  {pack.limitations.map((code) => (
                    <li key={code}>{t(`wages.evidence.limitation.${code}`, "")}</li>
                  ))}
                </ul>
                <p className="mt-2 text-[11px] text-ink-muted">
                  {t("wages.evidence.generatedOn", {
                    date: new Date(pack.generated_at).toLocaleDateString(i18n.language || "en"),
                  })}
                </p>
              </div>
            </div>

            <div className="print:hidden">
              <Button onClick={() => window.print()} className="w-full">
                <Printer className="mr-1.5 h-4 w-4" aria-hidden="true" />
                {t("wages.evidence.print")}
              </Button>
              <p className="mt-2 text-center text-xs text-ink-muted">
                {t("wages.evidence.printHint")}
              </p>
              {speechSupported() && (
                <Button variant="secondary" onClick={readAloud} className="mt-2 w-full">
                  <Volume2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  {speaking ? t("wages.evidence.stopReading") : t("wages.evidence.readAloud")}
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </Screen>
  );
}
