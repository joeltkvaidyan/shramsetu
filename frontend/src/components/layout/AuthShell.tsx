import { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { ArrowLeft, CheckCircle2, Headphones, ShieldCheck } from "lucide-react";
import { Logo } from "./Logo";
import { fadeUp, stagger } from "../../lib/motion";

/**
 * Shared layout for all login screens: a deep slate story panel on desktop and
 * a single focused card on mobile. The form itself is passed as children, so
 * existing login logic and validation stay untouched.
 */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const roles = [
    { to: "/worker/login", label: t("landing.loginWorker") },
    { to: "/employer/login", label: t("landing.loginEmployer") },
    { to: "/government/login", label: t("landing.loginGovernment") },
    { to: "/citizen/login", label: t("landing.loginHousehold") },
  ];

  return (
    <div className="min-h-screen bg-surface lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      {/* Story panel */}
      <aside className="relative hidden overflow-hidden bg-slate-950 text-white lg:flex lg:flex-col lg:justify-between lg:p-10">
        <img
          src="/images/hero-workers.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover opacity-25"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-slate-950 via-slate-950/90 to-brand-900/80" />
        <div
          className="pointer-events-none absolute inset-0 bg-dot-grid opacity-20"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -left-24 top-1/3 h-80 w-80 rounded-full bg-brand-500/25 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative">
          <Link to="/" className="inline-flex">
            <Logo onDark showText tagline size={42} />
          </Link>
        </div>
        <motion.div
          variants={stagger}
          initial="hidden"
          animate="show"
          className="relative max-w-md"
        >
          <motion.span
            variants={fadeUp}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-brand-300" aria-hidden="true" />
            {t("landing.badgeSecure")}
          </motion.span>
          <motion.h2 variants={fadeUp} className="mt-5 text-4xl font-bold leading-tight">
            {t("landing.heroTitle")}
          </motion.h2>
          <motion.p variants={fadeUp} className="mt-4 text-base leading-relaxed text-slate-300">
            {t("landing.heroDesc")}
          </motion.p>
          <motion.ul variants={fadeUp} className="mt-6 space-y-3 text-sm text-slate-200">
            {[
              t("landing.featureIdTitle"),
              t("landing.featureSchemeTitle"),
              t("landing.featureGrievanceTitle"),
            ].map((item) => (
              <li key={item} className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-300" aria-hidden="true" />
                {item}
              </li>
            ))}
          </motion.ul>
        </motion.div>
        <p className="relative flex items-center gap-2 text-xs text-slate-400">
          <Headphones className="h-4 w-4" aria-hidden="true" />
          {t("landing.badgeSecure")}
        </p>
      </aside>

      {/* Form panel */}
      <main id="main-content" tabIndex={-1} className="flex min-h-screen flex-col px-4 py-6 sm:px-8 lg:overflow-y-auto lg:px-12">
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Back"
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface-raised text-ink-secondary shadow-sm transition hover:border-brand-200 hover:text-brand-700"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <Link to="/" className="lg:hidden">
              <Logo size={34} showText />
            </Link>
            <Link
              to="/"
              className="hidden text-sm font-semibold text-ink-secondary hover:text-brand-700 lg:block"
            >
              {t("landing.navHome")}
            </Link>
          </div>

          <motion.div variants={stagger} initial="hidden" animate="show" className="my-auto py-8">
            <motion.div variants={fadeUp}>
              <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">{title}</h1>
              {subtitle && <p className="mt-2 text-sm text-ink-secondary">{subtitle}</p>}
            </motion.div>

            <motion.div
              variants={fadeUp}
              className="mt-6 rounded-xl border border-line bg-surface-raised p-6 shadow-card sm:p-7"
            >
              {children}
            </motion.div>

            {footer}

            <nav aria-label="Login types" className="mt-6 flex flex-wrap justify-center gap-2">
              {roles.map((r) => (
                <Link
                  key={r.to}
                  to={r.to}
                  className="inline-flex min-h-tap items-center rounded-full border border-line bg-surface-raised px-3.5 py-2 text-xs font-semibold text-ink-secondary shadow-sm transition hover:border-brand-200 hover:text-brand-700"
                >
                  {r.label}
                </Link>
              ))}
            </nav>
          </motion.div>
        </div>
      </main>
    </div>
  );
}
