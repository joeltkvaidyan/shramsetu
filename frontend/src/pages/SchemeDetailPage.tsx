import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import {
  ExternalLink,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Circle,
  Landmark,
  Gift,
  FileText,
  ListOrdered,
  Scale,
  Link2,
  FolderOpen,
  ClipboardList,
  LifeBuoy,
  ShieldAlert,
  Phone,
  Printer,
  Volume2,
} from "lucide-react";
import { Screen } from "../components/Screen";
import SchemeQuickNav from "../components/SchemeQuickNav";
import { Badge, SkeletonList, type BadgeTone } from "../components/ui";
import {
  getScheme,
  saveScheme,
  unsaveScheme,
  startApplication,
  updateApplication,
  createAssistance,
  type Scheme,
  type SchemeRule,
  type SchemeLink,
  type SchemeDocument,
  type Application,
} from "../api/schemesClient";
import { apiErrorMessage } from "../api/client";
import { fadeUp, stagger } from "../lib/motion";
import { speak, speechSupported, stopSpeaking } from "../services/speak";

const APPLICATION_STATUSES = [
  "not_started",
  "preparing_documents",
  "ready_to_apply",
  "applied_on_portal",
  "under_verification",
  "approved",
  "rejected",
  "on_hold",
];

type TrackedApplication = Pick<Application, "id" | "status" | "checklist" | "reference_number">;

const HELPLINE_NUMBER = /\+?\d[\d\s-]{3,}\d/g;
const TEL_CHIP =
  "inline-flex min-h-tap items-center whitespace-nowrap rounded-lg border border-line bg-surface-raised px-2.5 font-semibold text-brand-700 transition hover:border-brand-200 hover:underline dark:text-brand-300 dark:hover:border-brand-800";

function telHref(raw: string): string {
  return `tel:${raw.replace(/[^\d+]/g, "")}`;
}

/** Helpline line where every phone number is its own `tel:` link. */
function HelplineValue({ text }: { text: string }) {
  const matches = Array.from(text.matchAll(HELPLINE_NUMBER));
  if (matches.length === 0) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const match of matches) {
    const start = match.index ?? 0;
    const before = text.slice(last, start).trim();
    // A bare separator between two numbers is just noise once both are chips.
    const bareSeparator = last > 0 && /^[·/|•,;-]+$/.test(before);
    if (before && !bareSeparator) parts.push(<span key={`t-${start}`}>{before}</span>);
    const raw = match[0];
    parts.push(
      <a key={start} href={telHref(raw)} className={TEL_CHIP}>
        {raw}
      </a>,
    );
    last = start + raw.length;
  }
  const after = text.slice(last).trim();
  if (after) parts.push(<span key="tail">{after}</span>);
  return <>{parts}</>;
}

function statusTone(status: string): BadgeTone {
  if (status === "eligible") return "success";
  if (status === "not_eligible") return "danger";
  if (status === "possibly_eligible") return "warning";
  return "info";
}

function SectionCard({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Gift;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-line bg-surface-raised p-5 shadow-card">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-bold tracking-tight text-ink">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        {title}
      </h3>
      {children}
    </section>
  );
}

export default function SchemeDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { t, i18n } = useTranslation();
  const [data, setData] = useState<{
    scheme: Scheme;
    rules: SchemeRule[];
    links: SchemeLink[];
    documents: SchemeDocument[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [application, setApplication] = useState<TrackedApplication | null>(null);
  const [saving, setSaving] = useState(false);
  const [assistanceMsg, setAssistanceMsg] = useState("");
  const [assistanceSent, setAssistanceSent] = useState(false);
  const [assistanceBusy, setAssistanceBusy] = useState(false);

  const load = async () => {
    if (!slug) return;
    setLoading(true);
    setError(null);
    try {
      const d = await getScheme(slug);
      setData(d);
      // The scheme payload already includes this worker's tracker entry.
      setApplication(d.scheme.application ?? null);
    } catch (err) {
      setError(apiErrorMessage(err, t("schemes.detailLoadFailed")));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  const toggleSave = async () => {
    if (!data) return;
    setSaving(true);
    setActionError(null);
    try {
      if (data.scheme.saved) {
        await unsaveScheme(data.scheme.id);
        setData({ ...data, scheme: { ...data.scheme, saved: false } });
      } else {
        await saveScheme(data.scheme.id);
        setData({ ...data, scheme: { ...data.scheme, saved: true } });
      }
    } catch {
      setActionError(t("schemes.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const patchApplication = async (patch: Parameters<typeof updateApplication>[1]) => {
    if (!application) return;
    setActionError(null);
    try {
      const updated = await updateApplication(application.id, patch);
      setApplication(updated);
    } catch {
      setActionError(t("schemes.trackerSaveFailed"));
    }
  };

  const startTracker = async () => {
    if (!data) return;
    setActionError(null);
    try {
      const app = await startApplication(data.scheme.id);
      setApplication(app);
    } catch {
      setActionError(t("schemes.trackerSaveFailed"));
    }
  };

  const toggleChecklist = async (idx: number) => {
    if (!application) return;
    const next = application.checklist.map((c, i) => (i === idx ? { ...c, done: !c.done } : c));
    await patchApplication({ checklist: next });
  };

  const sendAssistance = async () => {
    if (!data || !assistanceMsg.trim()) return;
    setActionError(null);
    setAssistanceBusy(true);
    try {
      await createAssistance(data.scheme.id, assistanceMsg.trim(), i18n.language || "en");
      setAssistanceSent(true);
      setAssistanceMsg("");
    } catch {
      setActionError(t("schemes.assistanceFailed"));
    } finally {
      setAssistanceBusy(false);
    }
  };

  const readAloud = () => {
    if (!data) return;
    const { scheme } = data;
    const parts = [
      scheme.name,
      scheme.department,
      scheme.description,
      scheme.eligibility_summary,
      ...(scheme.recommendation
        ? [
            t("schemes.yourEligibility"),
            t(
              `schemes.status.${scheme.recommendation.status}`,
              scheme.recommendation.status.replace(/_/g, " "),
            ),
            ...(scheme.recommendation.reasons || []),
            ...(scheme.recommendation.warnings || []),
          ]
        : []),
      scheme.verification_note
        ? `${t("schemes.verificationNote")} ${scheme.verification_note}`
        : "",
      scheme.helpline ? `${t("schemes.helpline")}: ${scheme.helpline}` : "",
      t("schemes.benefits"),
      ...(scheme.benefits || []),
      t("schemes.requiredDocs"),
      ...(scheme.required_documents || []),
      t("schemes.howToApply"),
      ...(scheme.application_steps || []),
    ].filter(Boolean);
    speak(parts.join(". "), i18n.language || "en");
  };

  if (loading) {
    return (
      <Screen title={t("schemes.detailTitle")} onBack>
        <div className="mt-4">
          <SkeletonList rows={4} />
        </div>
      </Screen>
    );
  }
  if (error || !data) {
    return (
      <Screen title={t("schemes.detailTitle")} onBack>
        <p role="alert" className="mt-4 text-sm text-rose-700 dark:text-rose-300">
          {error || t("schemes.notFound")}
        </p>
      </Screen>
    );
  }

  const { scheme, rules, links, documents } = data;
  const locale = i18n.language || undefined;

  return (
    <Screen title={t("schemes.detailTitle")} onBack>
      <motion.div
        variants={stagger}
        initial="hidden"
        animate="show"
        className="mt-4 space-y-4 pb-10"
      >
        <SchemeQuickNav />

        {actionError && (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300"
          >
            {actionError}
          </p>
        )}

        <motion.section
          variants={fadeUp}
          className="relative overflow-hidden rounded-xl border border-line bg-surface-raised p-6 shadow-card"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-4">
              <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300 sm:flex">
                <Landmark className="h-6 w-6" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={scheme.level === "central" ? "brand" : "info"} dot>
                    {scheme.level === "central" ? t("schemes.central") : t("schemes.kerala")}
                  </Badge>
                  <span className="text-xs text-ink-muted">{scheme.department}</span>
                </div>
                <h2 className="mt-2 text-xl font-bold tracking-tight text-ink sm:text-2xl">
                  {scheme.name}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleSave}
              disabled={saving}
              aria-label={scheme.saved ? t("schemes.unsave") : t("schemes.save")}
              aria-pressed={scheme.saved}
              className={`flex h-10 min-h-0 w-10 shrink-0 items-center justify-center rounded-lg border transition ${
                scheme.saved
                  ? "border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-800 dark:bg-brand-900/40 dark:text-brand-300"
                  : "border-line text-ink-muted hover:border-brand-200 hover:text-brand-700 dark:hover:border-brand-800 dark:hover:text-brand-300"
              }`}
            >
              {scheme.saved ? (
                <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Bookmark className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-ink-secondary">{scheme.description}</p>
          {scheme.eligibility_summary && (
            <p className="mt-2 text-xs leading-relaxed text-ink-muted">
              {scheme.eligibility_summary}
            </p>
          )}

          {scheme.helpline && (
            <div className="mt-3 flex items-start gap-2 text-sm text-ink-secondary">
              <Phone
                className="mt-0.5 h-4 w-4 shrink-0 text-brand-600 dark:text-brand-300"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="font-semibold text-ink">{t("schemes.helpline")}:</p>
                <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1">
                  <HelplineValue text={scheme.helpline} />
                </div>
              </div>
            </div>
          )}

          {scheme.verification_note && (
            <p className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                <span className="font-semibold">{t("schemes.verificationNote")}</span>{" "}
                {scheme.verification_note}
              </span>
            </p>
          )}

          {scheme.integration_status === "no_public_api" && (
            <p className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {t("schemes.noPublicApi")}
            </p>
          )}

          <p className="mt-4 text-[11px] text-ink-muted">
            {t("schemes.infoVerified", {
              date: scheme.last_verified_at
                ? new Date(scheme.last_verified_at).toLocaleDateString(locale)
                : "—",
            })}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {speechSupported() && (
              <button
                type="button"
                onClick={readAloud}
                className="inline-flex min-h-tap items-center gap-1.5 rounded-lg border border-line bg-surface-raised px-3 py-2 text-sm font-semibold text-ink-secondary transition hover:border-brand-200 hover:text-brand-700 dark:hover:border-brand-800 dark:hover:text-brand-300"
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                {t("schemes.readAloud")}
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-tap items-center gap-1.5 rounded-lg border border-line bg-surface-raised px-3 py-2 text-sm font-semibold text-ink-secondary transition hover:border-brand-200 hover:text-brand-700 dark:hover:border-brand-800 dark:hover:text-brand-300"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              {t("schemes.print")}
            </button>
          </div>
        </motion.section>

        {scheme.recommendation && (
          <motion.section
            variants={fadeUp}
            className="rounded-xl border border-line bg-surface-raised p-5 shadow-card"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold tracking-tight text-ink">
                {t("schemes.yourEligibility")}
              </h3>
              <Badge tone={statusTone(scheme.recommendation.status)} dot>
                {t(
                  `schemes.status.${scheme.recommendation.status}`,
                  scheme.recommendation.status.replace(/_/g, " "),
                )}
              </Badge>
            </div>
            {scheme.recommendation.reasons?.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-ink-secondary">
                {scheme.recommendation.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            )}
            {scheme.recommendation.warnings?.length > 0 && (
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-amber-700 dark:text-amber-300">
                {scheme.recommendation.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
            <Link
              to="/worker/eligibility"
              className="mt-3 inline-flex min-h-tap items-center gap-1 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300"
            >
              {t("schemes.navEligibility")}
            </Link>
          </motion.section>
        )}

        <div className="grid gap-4 lg:grid-cols-3">
          <motion.div variants={fadeUp} className="space-y-4 lg:col-span-2">
            {scheme.benefits?.length > 0 && (
              <SectionCard icon={Gift} title={t("schemes.benefits")}>
                <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-secondary">
                  {scheme.benefits.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </SectionCard>
            )}

            {scheme.required_documents?.length > 0 && (
              <SectionCard icon={FileText} title={t("schemes.requiredDocs")}>
                <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-secondary">
                  {scheme.required_documents.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              </SectionCard>
            )}

            {scheme.application_steps?.length > 0 && (
              <SectionCard icon={ListOrdered} title={t("schemes.howToApply")}>
                <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-secondary">
                  {scheme.application_steps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
              </SectionCard>
            )}

            {rules.length > 0 && (
              <SectionCard icon={Scale} title={t("schemes.rulesTitle")}>
                <ul className="space-y-1.5 text-xs text-ink-secondary">
                  {rules.map((r) => (
                    <li key={r.id}>{r.explanation || `${r.field} ${r.operator} ${r.value}`}</li>
                  ))}
                </ul>
              </SectionCard>
            )}

            {links.length > 0 && (
              <SectionCard icon={Link2} title={t("schemes.officialLinks")}>
                <div className="space-y-2">
                  {links.map((l) => (
                    <a
                      key={l.id}
                      href={l.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 text-sm font-medium text-brand-700 hover:text-brand-800 hover:underline dark:text-brand-300 dark:hover:text-brand-200"
                    >
                      {l.label}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </SectionCard>
            )}

            {documents.length > 0 && (
              <SectionCard icon={FolderOpen} title={t("schemes.officialDocs")}>
                <div className="space-y-2">
                  {documents.map((d) => (
                    <div key={d.id} className="flex items-center justify-between text-sm">
                      <span className="text-ink-secondary">{d.title}</span>
                      {d.url && (
                        <a
                          href={d.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-brand-700 hover:underline dark:text-brand-300"
                        >
                          {t("schemes.open")}
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </SectionCard>
            )}
          </motion.div>

          <motion.div variants={fadeUp} className="space-y-4">
            {/* Application tracker */}
            <section className="rounded-xl border border-line bg-surface-raised p-5 shadow-card">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-bold tracking-tight text-ink">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300">
                  <ClipboardList className="h-4 w-4" aria-hidden="true" />
                </span>
                {t("schemes.trackerTitle")}
              </h3>
              {!application ? (
                <button type="button" onClick={() => void startTracker()} className="btn-primary">
                  {t("schemes.startTracking")}
                </button>
              ) : (
                <div className="space-y-3">
                  <p className="flex items-center gap-2 text-sm text-ink-secondary">
                    {t("schemes.statusLabel")}
                    <Badge tone="neutral">
                      {t(
                        `schemes.applicationStatus.${application.status}`,
                        application.status.replace(/_/g, " "),
                      )}
                    </Badge>
                  </p>
                  {application.checklist?.length > 0 && (
                    <div className="space-y-1">
                      {application.checklist.map((c, i) => (
                        <button
                          key={i}
                          type="button"
                          role="checkbox"
                          aria-checked={c.done}
                          onClick={() => void toggleChecklist(i)}
                          className="flex w-full items-center gap-2 rounded-lg px-1 py-1 text-left text-sm text-ink-secondary transition hover:bg-surface-sunken"
                        >
                          {c.done ? (
                            <CheckCircle2
                              className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                              aria-hidden="true"
                            />
                          ) : (
                            <Circle
                              className="h-4 w-4 shrink-0 text-ink-muted"
                              aria-hidden="true"
                            />
                          )}
                          <span className={c.done ? "line-through opacity-70" : ""}>{c.item}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <div>
                    <label htmlFor="application-ref" className="sr-only">
                      {t("schemes.referenceLabel")}
                    </label>
                    <input
                      id="application-ref"
                      className="input-field"
                      placeholder={t("schemes.referenceLabel")}
                      value={application.reference_number || ""}
                      onChange={(e) =>
                        setApplication({ ...application, reference_number: e.target.value })
                      }
                      onBlur={() => {
                        if (application)
                          void patchApplication({
                            reference_number: application.reference_number,
                          });
                      }}
                    />
                  </div>
                  <div>
                    <label htmlFor="application-status" className="sr-only">
                      {t("schemes.applicationStatusLabel")}
                    </label>
                    <select
                      id="application-status"
                      className="input-field"
                      value={application.status}
                      onChange={(e) => void patchApplication({ status: e.target.value })}
                    >
                      {APPLICATION_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {t(`schemes.applicationStatus.${status}`, status.replace(/_/g, " "))}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </section>

            {/* Assistance request */}
            <section className="rounded-xl border border-line bg-surface-raised p-5 shadow-card">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-bold tracking-tight text-ink">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300">
                  <LifeBuoy className="h-4 w-4" aria-hidden="true" />
                </span>
                {t("schemes.helpTitle")}
              </h3>
              {assistanceSent ? (
                <div className="space-y-2">
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-200">
                    {t("schemes.assistanceSent")}
                  </p>
                  <Link
                    to="/worker/scheme-assistance"
                    className="inline-flex min-h-tap items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300"
                  >
                    {t("schemes.navAssistance")}
                  </Link>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <label htmlFor="assistance-message" className="sr-only">
                    {t("schemes.assistanceLabel")}
                  </label>
                  <textarea
                    id="assistance-message"
                    className="input-field"
                    rows={3}
                    placeholder={t("schemes.assistancePlaceholder")}
                    value={assistanceMsg}
                    onChange={(e) => setAssistanceMsg(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => void sendAssistance()}
                    className="btn-primary"
                    disabled={!assistanceMsg.trim() || assistanceBusy}
                  >
                    {t("schemes.sendAssistance")}
                  </button>
                </div>
              )}
            </section>
          </motion.div>
        </div>
      </motion.div>
    </Screen>
  );
}
