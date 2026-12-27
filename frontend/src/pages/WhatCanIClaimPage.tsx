import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ExternalLink, ShieldCheck, AlertTriangle } from "lucide-react";
import { Screen } from "../components/Screen";
import { Card, Badge, SkeletonList } from "../components/ui";
import {
  CLAIM_CARDS,
  WORK_TYPES,
  matchClaims,
  type ClaimCard,
  type RegistryEntry,
  type WorkType,
} from "../services/claimMatch";

/**
 * "What can I claim?"
 *
 * The funnel's weakest box is *informed*: a card is held, not understood. This
 * screen asks two questions and answers only from `verified-sources.json` —
 * the same registry the AI loader is gated on. Anything unverified or
 * superseded is withheld, and the count of withheld entries is shown rather
 * than silently dropped, so the answer never looks more complete than it is.
 */

interface Registry {
  entries: RegistryEntry[];
}

const statusTone = (status: string) => (status === "verified" ? "success" : "warning");

export default function WhatCanIClaimPage() {
  const { t } = useTranslation();
  const [registry, setRegistry] = useState<Registry | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [cards, setCards] = useState<ClaimCard[]>([]);
  const [workType, setWorkType] = useState<WorkType>("other");

  useEffect(() => {
    fetch("/verified-sources.json")
      .then((r) => r.json())
      .then((data: Registry) => setRegistry(data))
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, []);

  const { matches, withheld } = useMemo(
    () => matchClaims(registry?.entries ?? [], { cards, workType }),
    [registry, cards, workType],
  );

  const toggleCard = (card: ClaimCard) => {
    setCards((prev) => (prev.includes(card) ? prev.filter((c) => c !== card) : [...prev, card]));
  };

  return (
    <Screen title={t("claims.title")} onBack={true}>
      <div className="mt-4 space-y-4 pb-10">
        <p className="text-sm text-ink-muted">{t("claims.subtitle")}</p>

        {loading ? (
          <SkeletonList rows={3} />
        ) : failed || !registry ? (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {t("common.error")}
          </p>
        ) : (
          <>
            <Card className="!p-4">
              <h2 className="mb-2 text-sm font-semibold text-ink">{t("claims.stepCards")}</h2>
              <div className="flex flex-wrap gap-2">
                {CLAIM_CARDS.map((card) => {
                  const active = cards.includes(card);
                  return (
                    <button
                      key={card}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleCard(card)}
                      className={`min-h-tap rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                        active
                          ? "border-brand-500 bg-brand-50 text-brand-800 dark:bg-brand-900/30 dark:text-brand-200"
                          : "border-line bg-surface text-ink-secondary"
                      }`}
                    >
                      {t(`claims.card.${card}`)}
                    </button>
                  );
                })}
              </div>

              <h2 className="mb-2 mt-4 text-sm font-semibold text-ink">{t("claims.stepWork")}</h2>
              <label htmlFor="claim-work-type" className="sr-only">
                {t("claims.stepWork")}
              </label>
              <select
                id="claim-work-type"
                className="input-field"
                value={workType}
                onChange={(e) => setWorkType(e.target.value as WorkType)}
              >
                {WORK_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(`claims.work.${type}`)}
                  </option>
                ))}
              </select>
            </Card>

            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-ink">{t("claims.results")}</h2>
              {matches.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line p-3 text-sm text-ink-muted">
                  {t("claims.noResults")}
                </p>
              ) : (
                matches.map((entry) => (
                  <Card key={entry.id} className="!p-4">
                    <div className="mb-1.5 flex items-start justify-between gap-2">
                      <h3 className="min-w-0 flex-1 break-words text-sm font-semibold text-ink">
                        {entry.title}
                      </h3>
                      <Badge tone={statusTone(entry.status)} className="shrink-0">
                        {entry.status === "verified" ? (
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span className="ml-1">
                          {t(`claims.status.${entry.status}`, entry.status)}
                        </span>
                      </Badge>
                    </div>
                    {entry.notes && (
                      <p className="mb-2 break-words text-xs text-ink-secondary">{entry.notes}</p>
                    )}
                    <p className="mb-2 text-[11px] text-ink-muted">
                      {t("claims.lastVerified", { date: entry.verified_at })} · {entry.jurisdiction}
                    </p>
                    <a
                      href={entry.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 break-all text-sm font-medium text-brand-700 dark:text-brand-300"
                    >
                      {t("claims.openSource")}{" "}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </Card>
                ))
              )}

              {withheld > 0 && (
                <p className="text-xs text-ink-muted">
                  {t("claims.withheld", { count: withheld })}
                </p>
              )}
            </section>
          </>
        )}
      </div>
    </Screen>
  );
}
