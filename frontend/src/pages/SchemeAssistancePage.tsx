import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { ArrowRight, Landmark, LifeBuoy, MessageCircle, Clock } from "lucide-react";
import { Screen } from "../components/Screen";
import SchemeQuickNav from "../components/SchemeQuickNav";
import { Badge, SkeletonList, type BadgeTone } from "../components/ui";
import { listAssistance, type AssistanceRequest } from "../api/schemesClient";
import { apiErrorMessage } from "../api/client";
import { fadeUp, stagger } from "../lib/motion";

function statusTone(status: string): BadgeTone {
  if (status === "resolved" || status === "closed") return "success";
  if (status === "in_progress") return "warning";
  return "info";
}

export default function SchemeAssistancePage() {
  const { t, i18n } = useTranslation();
  const [requests, setRequests] = useState<AssistanceRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        setRequests(await listAssistance());
      } catch (err) {
        setError(apiErrorMessage(err, t("schemes.assistanceLoadFailed")));
      } finally {
        setLoading(false);
      }
    })();
  }, [t]);

  const locale = i18n.language || undefined;

  return (
    <Screen title={t("schemes.assistanceTitle")} onBack>
      <div className="mt-4 space-y-5 pb-10">
        <p className="max-w-2xl text-sm text-ink-secondary">{t("schemes.assistanceIntro")}</p>

        <SchemeQuickNav />

        {loading ? (
          <SkeletonList rows={3} />
        ) : error ? (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
          >
            {error}
          </p>
        ) : requests.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-surface-raised p-10 text-center shadow-card">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <MessageCircle className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-semibold text-ink">
              {t("schemes.assistanceEmptyTitle")}
            </p>
            <p className="mt-1 text-sm text-ink-muted">{t("schemes.assistanceEmptyDesc")}</p>
            <Link
              to="/worker/schemes"
              className="mt-4 inline-flex min-h-tap items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700"
            >
              {t("schemes.browseSchemes")}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-3">
            {requests.map((r) => (
              <motion.article
                key={r.id}
                variants={fadeUp}
                className="rounded-xl border border-line bg-surface-raised p-5 shadow-card"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                      <LifeBuoy className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      {r.scheme_slug ? (
                        <Link
                          to={`/worker/schemes/${r.scheme_slug}`}
                          className="text-sm font-bold tracking-tight text-brand-700 hover:underline"
                        >
                          {r.scheme_name || t("schemes.scheme")}
                        </Link>
                      ) : (
                        <p className="text-sm font-bold tracking-tight text-ink">
                          {r.scheme_name || t("schemes.scheme")}
                        </p>
                      )}
                      <p className="mt-1 text-xs text-ink-muted">
                        {new Date(r.created_at).toLocaleDateString(locale)}
                      </p>
                    </div>
                  </div>
                  <Badge tone={statusTone(r.status)} dot className="shrink-0">
                    {t(`schemes.assistanceStatus.${r.status}`, r.status.replace(/_/g, " "))}
                  </Badge>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-ink-secondary">{r.message}</p>
                {r.admin_note && (
                  <p className="mt-3 flex items-start gap-2 rounded-lg border border-line bg-surface-sunken p-3 text-xs text-ink-secondary">
                    <Clock
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted"
                      aria-hidden="true"
                    />
                    <span>
                      <span className="font-semibold text-ink">{t("schemes.officialNote")}</span>{" "}
                      {r.admin_note}
                    </span>
                  </p>
                )}
              </motion.article>
            ))}
            <div className="pt-1">
              <Link
                to="/worker/schemes"
                className="inline-flex min-h-tap items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
              >
                <Landmark className="h-4 w-4" aria-hidden="true" />
                {t("schemes.browseAll")}
              </Link>
            </div>
          </motion.div>
        )}
      </div>
    </Screen>
  );
}
