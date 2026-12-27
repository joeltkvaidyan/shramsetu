import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import {
  Search,
  Bookmark,
  BookmarkCheck,
  ExternalLink,
  ShieldCheck,
  Landmark,
  ArrowRight,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Screen } from "../components/Screen";
import SchemeQuickNav from "../components/SchemeQuickNav";
import { Badge, Button, SkeletonList, type BadgeTone } from "../components/ui";
import {
  listSchemes,
  saveScheme,
  unsaveScheme,
  getCategories,
  type Scheme,
  type SchemeCategory,
} from "../api/schemesClient";
import { apiErrorMessage } from "../api/client";
import { fadeUp, hoverLift, stagger } from "../lib/motion";

export default function GovernmentSchemesPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [categories, setCategories] = useState<SchemeCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("");
  const [category, setCategory] = useState("");
  const [savedOnly, setSavedOnly] = useState(false);

  const load = async (overrides?: { search?: string; level?: string; category?: string }) => {
    const nextSearch = overrides?.search ?? search;
    const nextLevel = overrides?.level ?? level;
    const nextCategory = overrides?.category ?? category;
    setLoading(true);
    setError(null);
    try {
      const s = await listSchemes({
        search: nextSearch.trim() || undefined,
        level: nextLevel || undefined,
        category: nextCategory || undefined,
      });
      setSchemes(s);
    } catch (err) {
      setError(apiErrorMessage(err, t("schemes.loadFailed")));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    getCategories()
      .then(setCategories)
      .catch(() => {
        /* categories are optional; keep the list usable */
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleSave = async (s: Scheme) => {
    setActionError(null);
    try {
      if (s.saved) {
        await unsaveScheme(s.id);
        setSchemes((prev) => prev.map((x) => (x.id === s.id ? { ...x, saved: false } : x)));
      } else {
        await saveScheme(s.id);
        setSchemes((prev) => prev.map((x) => (x.id === s.id ? { ...x, saved: true } : x)));
      }
    } catch {
      setActionError(t("schemes.saveFailed"));
    }
  };

  const hasFilters = Boolean(search.trim() || level || category || savedOnly);
  const clearFilters = () => {
    setSearch("");
    setLevel("");
    setCategory("");
    setSavedOnly(false);
    void load({ search: "", level: "", category: "" });
  };

  const recommendationTone = (status: string): BadgeTone =>
    status === "eligible"
      ? "success"
      : status === "possibly_eligible"
        ? "warning"
        : status === "not_eligible"
          ? "danger"
          : "neutral";

  const locale = i18n.language || undefined;
  const visibleSchemes = savedOnly ? schemes.filter((s) => s.saved) : schemes;

  return (
    <Screen title={t("schemes.title")} onBack>
      <div className="mt-4 space-y-5 pb-10">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-2xl text-sm text-ink-secondary">{t("schemes.intro")}</p>
          <p className="inline-flex items-center gap-1.5 self-start rounded-full border border-line bg-surface-raised px-3 py-1.5 text-xs font-semibold text-ink-secondary shadow-sm sm:self-auto">
            <ShieldCheck
              className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            {t("schemes.verified")}
          </p>
        </div>

        <SchemeQuickNav />

        {/* Search & filters */}
        <div className="rounded-xl border border-line bg-surface-raised p-4 shadow-card">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            {t("schemes.filterTitle")}
          </div>
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="relative min-w-[200px] flex-1">
              <label htmlFor="scheme-search" className="sr-only">
                {t("schemes.searchLabel")}
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                id="scheme-search"
                className="input-field pl-9"
                placeholder={t("schemes.searchPlaceholder")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && void load()}
              />
            </div>
            <div>
              <label htmlFor="scheme-level" className="sr-only">
                {t("schemes.levelLabel")}
              </label>
              <select
                id="scheme-level"
                className="input-field w-auto"
                value={level}
                onChange={(e) => {
                  setLevel(e.target.value);
                  void load({ level: e.target.value });
                }}
              >
                <option value="">{t("schemes.allLevels")}</option>
                <option value="central">{t("schemes.central")}</option>
                <option value="kerala">{t("schemes.kerala")}</option>
              </select>
            </div>
            <div>
              <label htmlFor="scheme-category" className="sr-only">
                {t("schemes.categoryLabel")}
              </label>
              <select
                id="scheme-category"
                className="input-field w-auto"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  void load({ category: e.target.value });
                }}
              >
                <option value="">{t("schemes.allCategories")}</option>
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              aria-pressed={savedOnly}
              onClick={() => setSavedOnly((v) => !v)}
              className={`inline-flex min-h-tap items-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                savedOnly
                  ? "border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-800 dark:bg-brand-900/40 dark:text-brand-300"
                  : "border-line bg-surface-raised text-ink-secondary hover:border-brand-200 hover:text-brand-700 dark:hover:border-brand-800 dark:hover:text-brand-300"
              }`}
            >
              {savedOnly ? (
                <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Bookmark className="h-4 w-4" aria-hidden="true" />
              )}
              {t("schemes.savedOnly")}
            </button>
            <Button
              size="sm"
              onClick={() => void load()}
              icon={<Search className="h-4 w-4" aria-hidden="true" />}
            >
              {t("schemes.search")}
            </Button>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex min-h-tap items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-ink-secondary transition hover:text-brand-700 dark:hover:text-brand-300"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                {t("schemes.clearFilters")}
              </button>
            )}
          </div>
        </div>

        {actionError && (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300"
          >
            {actionError}
          </p>
        )}

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2">
            <SkeletonList rows={2} rowClass="h-40" />
            <SkeletonList rows={2} rowClass="h-40" />
          </div>
        ) : error ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300"
          >
            <p>{error}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-2 font-semibold underline"
            >
              {t("common.retry")}
            </button>
          </div>
        ) : visibleSchemes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-surface-raised p-10 text-center">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300">
              <Landmark className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-semibold text-ink">{t("schemes.emptyTitle")}</p>
            <p className="mt-1 text-sm text-ink-muted">{t("schemes.emptyDesc")}</p>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-3 text-sm font-semibold text-brand-700 underline dark:text-brand-300"
              >
                {t("schemes.clearFilters")}
              </button>
            )}
          </div>
        ) : (
          <>
            <p className="text-xs font-medium text-ink-muted">
              {visibleSchemes.length === 1
                ? t("schemes.showingOne")
                : t("schemes.showingMany", { count: visibleSchemes.length })}
            </p>
            <motion.div
              variants={stagger}
              initial="hidden"
              animate="show"
              className="grid gap-4 md:grid-cols-2"
            >
              {visibleSchemes.map((s) => (
                <motion.article
                  key={s.id}
                  variants={fadeUp}
                  {...hoverLift}
                  className="flex flex-col rounded-xl border border-line bg-surface-raised p-5 shadow-card transition-colors hover:border-brand-200 dark:hover:border-brand-800"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300">
                        <Landmark className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate(`/worker/schemes/${s.slug}`)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <h3 className="break-words text-sm font-bold tracking-tight text-ink hover:text-brand-700 dark:hover:text-brand-300">
                          {s.name}
                        </h3>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          {s.department} ·{" "}
                          {s.level === "central" ? t("schemes.central") : t("schemes.kerala")}
                        </p>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleSave(s)}
                      aria-label={s.saved ? t("schemes.unsave") : t("schemes.save")}
                      aria-pressed={s.saved}
                      className={`flex h-9 min-h-0 w-9 shrink-0 items-center justify-center rounded-lg border transition ${
                        s.saved
                          ? "border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-800 dark:bg-brand-900/40 dark:text-brand-300"
                          : "border-line text-ink-muted hover:border-brand-200 hover:text-brand-700 dark:hover:border-brand-800 dark:hover:text-brand-300"
                      }`}
                    >
                      {s.saved ? (
                        <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Bookmark className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  <p className="mt-3 line-clamp-2 flex-1 text-sm leading-relaxed text-ink-secondary">
                    {s.description}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Badge tone={s.level === "central" ? "brand" : "info"} dot>
                      {s.level === "central" ? t("schemes.central") : t("schemes.kerala")}
                    </Badge>
                    {s.recommendation && (
                      <Badge tone={recommendationTone(s.recommendation.status)} dot>
                        {t(
                          `schemes.status.${s.recommendation.status}`,
                          s.recommendation.status.replace(/_/g, " "),
                        )}
                      </Badge>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                    <button
                      type="button"
                      onClick={() => navigate(`/worker/schemes/${s.slug}`)}
                      className="inline-flex min-h-tap items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800 dark:text-brand-300 dark:hover:text-brand-200"
                    >
                      {t("schemes.viewDetails")}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    {s.official_website && (
                      <a
                        href={s.official_website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-tap items-center gap-1 text-xs font-medium text-ink-muted hover:text-brand-700 dark:hover:text-brand-300"
                      >
                        {t("schemes.officialPortal")}
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>

                  <p className="mt-2 flex items-center gap-1 text-[11px] text-ink-muted">
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                    {t("schemes.infoVerified", {
                      date: s.last_verified_at
                        ? new Date(s.last_verified_at).toLocaleDateString(locale)
                        : "—",
                    })}
                  </p>
                </motion.article>
              ))}
            </motion.div>
          </>
        )}
      </div>
    </Screen>
  );
}
