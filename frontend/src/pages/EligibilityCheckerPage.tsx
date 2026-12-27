import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { CheckCircle2, ChevronRight, ClipboardCheck, Info, Sparkles } from "lucide-react";
import { Screen } from "../components/Screen";
import SchemeQuickNav from "../components/SchemeQuickNav";
import { Badge, SkeletonList, type BadgeTone } from "../components/ui";
import { checkEligibility, type EligibilityResult } from "../api/schemesClient";
import { apiErrorMessage } from "../api/client";
import { fadeUp, stagger } from "../lib/motion";

const EMPLOYMENT_CATEGORIES = [
  "construction",
  "domestic_work",
  "textile_garment",
  "agriculture",
  "driver_transport",
  "hospitality",
  "factory_worker",
  "security_guard",
  "street_vendor",
  "gig_platform",
  "formal_salaried",
  "other",
];

const BOOLEAN_FIELDS = [
  "has_ration_card",
  "is_nfsa_beneficiary",
  "enrolled_epfo_esic",
  "has_bank_account",
  "owns_pucca_house",
  "has_children_in_school",
  "is_bpl_or_priority",
  "has_aadhaar",
  "is_indian_resident",
];

type StatusFilter = "all" | "eligible" | "possibly_eligible" | "more_info" | "not_eligible";

const STATUS_FILTERS: StatusFilter[] = [
  "all",
  "eligible",
  "possibly_eligible",
  "more_info",
  "not_eligible",
];

export default function EligibilityCheckerPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const resultsRef = useRef<HTMLDivElement>(null);
  const [age, setAge] = useState("");
  const [monthlyIncome, setMonthlyIncome] = useState("");
  const [employmentCategory, setEmploymentCategory] = useState("");
  const [residenceState, setResidenceState] = useState("");
  const [homeState, setHomeState] = useState("");
  const [bools, setBools] = useState<Record<string, boolean | "">>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<EligibilityResult[] | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const run = async () => {
    setLoading(true);
    setError(null);
    const answers: Record<string, unknown> = {};
    if (age) answers.age = Number(age);
    if (monthlyIncome) answers.monthly_income = Number(monthlyIncome);
    if (employmentCategory) answers.employment_category = employmentCategory;
    if (residenceState) answers.residence_state = residenceState;
    if (homeState) answers.home_state = homeState;
    for (const f of BOOLEAN_FIELDS) {
      if (bools[f] === true || bools[f] === false) answers[f] = bools[f];
    }
    try {
      const res = await checkEligibility(answers);
      setResults(res.results);
      setStatusFilter("all");
      const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      window.requestAnimationFrame(() => {
        resultsRef.current?.scrollIntoView?.({
          behavior: reduce ? "auto" : "smooth",
          block: "start",
        });
      });
    } catch (err) {
      setError(apiErrorMessage(err, t("schemes.checkFailed")));
    } finally {
      setLoading(false);
    }
  };

  const toneFor = (status: string): BadgeTone => {
    if (status === "eligible") return "success";
    if (status === "not_eligible") return "danger";
    if (status === "possibly_eligible") return "warning";
    return "info";
  };

  const counts: Record<Exclude<StatusFilter, "all">, number> = {
    eligible: 0,
    possibly_eligible: 0,
    more_info: 0,
    not_eligible: 0,
  };
  for (const r of results ?? []) {
    if (r.status in counts) counts[r.status as keyof typeof counts] += 1;
  }
  const visibleResults =
    results === null
      ? []
      : statusFilter === "all"
        ? results
        : results.filter((r) => r.status === statusFilter);

  return (
    <Screen title={t("schemes.checkerTitle")} onBack>
      <div className="mt-4 space-y-5 pb-10">
        <p className="max-w-2xl text-sm text-ink-secondary">{t("schemes.checkerIntro")}</p>

        <SchemeQuickNav />

        <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-4">
          <motion.section
            variants={fadeUp}
            className="rounded-xl border border-line bg-surface-raised p-6 shadow-card"
          >
            <div className="mb-5 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300">
                <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-bold tracking-tight text-ink">
                  {t("schemes.detailsTitle")}
                </h2>
                <p className="text-xs text-ink-muted">{t("schemes.privacy")}</p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="elig-age" className="mb-1.5 block text-xs font-semibold text-ink">
                  {t("schemes.age")}
                </label>
                <input
                  id="elig-age"
                  className="input-field"
                  type="number"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                />
              </div>
              <div>
                <label
                  htmlFor="elig-income"
                  className="mb-1.5 block text-xs font-semibold text-ink"
                >
                  {t("schemes.monthlyIncome")}
                </label>
                <input
                  id="elig-income"
                  className="input-field"
                  type="number"
                  value={monthlyIncome}
                  onChange={(e) => setMonthlyIncome(e.target.value)}
                />
              </div>
              <div>
                <label
                  htmlFor="elig-employment"
                  className="mb-1.5 block text-xs font-semibold text-ink"
                >
                  {t("schemes.employmentCategory")}
                </label>
                <select
                  id="elig-employment"
                  className="input-field"
                  value={employmentCategory}
                  onChange={(e) => setEmploymentCategory(e.target.value)}
                >
                  <option value="">{t("schemes.select")}</option>
                  {EMPLOYMENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {t(`schemes.occupation.${c}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="elig-residence"
                  className="mb-1.5 block text-xs font-semibold text-ink"
                >
                  {t("schemes.residenceState")}
                </label>
                <input
                  id="elig-residence"
                  className="input-field"
                  value={residenceState}
                  onChange={(e) => setResidenceState(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="elig-home" className="mb-1.5 block text-xs font-semibold text-ink">
                  {t("schemes.homeState")}
                </label>
                <input
                  id="elig-home"
                  className="input-field"
                  value={homeState}
                  onChange={(e) => setHomeState(e.target.value)}
                />
              </div>
            </div>

            <fieldset className="mt-5">
              <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                {t("schemes.householdDocs")}
              </legend>
              <div className="grid gap-1 sm:grid-cols-2">
                {BOOLEAN_FIELDS.map((f) => (
                  <label
                    key={f}
                    className="flex min-h-tap cursor-pointer items-center gap-2.5 rounded-lg px-2 text-sm text-ink-secondary transition hover:bg-surface-sunken"
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-line text-brand-600 accent-brand-600"
                      checked={bools[f] === true}
                      onChange={(e) => setBools((prev) => ({ ...prev, [f]: e.target.checked }))}
                    />
                    {t(`schemes.facts.${f}`)}
                  </label>
                ))}
              </div>
            </fieldset>

            <button
              type="button"
              onClick={run}
              className="btn-primary mt-5 inline-flex items-center justify-center gap-2"
              disabled={loading}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {loading ? t("schemes.checking") : t("schemes.check")}
            </button>
          </motion.section>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300"
            >
              {error}
            </p>
          )}

          {loading && <SkeletonList rows={4} />}

          {results && (
            <div ref={resultsRef} className="scroll-mt-24 space-y-3" aria-live="polite">
              <p className="flex items-start gap-2 rounded-xl border border-line bg-surface-sunken p-3 text-xs text-ink-secondary">
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-brand-600 dark:text-brand-300"
                  aria-hidden="true"
                />
                {t("schemes.disclaimer")}
              </p>

              {results.length > 0 && (
                <div
                  role="group"
                  aria-label={t("schemes.resultsFilterLabel")}
                  className="flex flex-wrap gap-2"
                >
                  {STATUS_FILTERS.map((key) => {
                    const count = key === "all" ? results.length : counts[key];
                    const active = statusFilter === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setStatusFilter(key)}
                        className={`inline-flex min-h-tap items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? "border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-800 dark:bg-brand-900/40 dark:text-brand-200"
                            : "border-line bg-surface-raised text-ink-secondary hover:border-brand-200 hover:text-brand-700 dark:hover:border-brand-800 dark:hover:text-brand-300"
                        }`}
                      >
                        {key === "all" ? t("schemes.resultsAll") : t(`schemes.statusShort.${key}`)}
                        <span className="tabular-nums opacity-80">{count}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-3">
                {visibleResults.map((r) => (
                  <motion.div key={r.scheme_id} variants={fadeUp}>
                    <button
                      type="button"
                      onClick={() => navigate(`/worker/schemes/${r.slug}`)}
                      className="w-full rounded-xl border border-line bg-surface-raised p-5 text-left shadow-card transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-card-hover dark:hover:border-brand-800"
                    >
                      <div className="mb-1.5 flex flex-col items-start gap-2 sm:flex-row sm:justify-between sm:gap-3">
                        <h3 className="min-w-0 flex-1 break-words text-sm font-bold tracking-tight text-ink">
                          {r.name}
                        </h3>
                        <Badge tone={toneFor(r.status)} dot className="shrink-0">
                          {t(`schemes.status.${r.status}`, r.status_label)}
                        </Badge>
                      </div>
                      {r.reasons?.length > 0 && (
                        <ul className="mb-1 list-disc pl-5 text-xs text-ink-secondary">
                          {r.reasons.map((x, i) => (
                            <li key={i}>{x}</li>
                          ))}
                        </ul>
                      )}
                      {r.warnings?.length > 0 && (
                        <ul className="list-disc pl-5 text-xs text-amber-700 dark:text-amber-300">
                          {r.warnings.map((x, i) => (
                            <li key={i}>{x}</li>
                          ))}
                        </ul>
                      )}
                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 dark:text-brand-300">
                        {t("schemes.viewScheme")}
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </button>
                  </motion.div>
                ))}
                {results.length === 0 && (
                  <div className="rounded-xl border border-dashed border-line bg-surface-raised p-8 text-center">
                    <CheckCircle2 className="mx-auto h-6 w-6 text-ink-muted" aria-hidden="true" />
                    <p className="mt-2 text-sm text-ink-muted">{t("schemes.noResults")}</p>
                  </div>
                )}
                {results.length > 0 && visibleResults.length === 0 && (
                  <div className="rounded-xl border border-dashed border-line bg-surface-raised p-8 text-center">
                    <p className="text-sm text-ink-muted">{t("schemes.filterEmpty")}</p>
                  </div>
                )}
              </motion.div>
            </div>
          )}
        </motion.div>
      </div>
    </Screen>
  );
}
