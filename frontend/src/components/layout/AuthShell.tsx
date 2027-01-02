import { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, CheckCircle2, ShieldCheck } from "lucide-react";
import { Logo } from "./Logo";

/**
 * Shared layout for all login screens: a deep bridge-teal story panel on
 * desktop and a single focused form on mobile. The form itself is passed as
 * children, so existing login logic and validation stay untouched.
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
      <aside className="relative hidden overflow-hidden bg-brand-950 text-white lg:flex lg:flex-col lg:p-10">
        <img
          src="/images/hero-workers.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover opacity-20"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-brand-950/95 via-brand-950/85 to-brand-950" />
        <svg
          className="pointer-events-none absolute inset-x-0 bottom-0 h-32 w-full text-white/10"
          viewBox="0 0 800 120"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            className="arch-line"
            d="M0 100C120 40 300 22 400 22s280 18 400 78"
            strokeWidth="2"
          />
          <path
            d="M0 108h800M110 108v12M300 108v12M500 108v12M690 108v12"
            stroke="currentColor"
            strokeWidth="2"
          />
        </svg>
        <div className="relative">
          <Link to="/" className="inline-flex">
            <Logo onDark showText tagline size={42} />
          </Link>
        </div>
        <div className="relative mt-auto max-w-md">
          <p className="flex items-center gap-2 text-sm font-medium text-brand-100">
            <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
            {t("landing.badgeSecure")}
          </p>
          <h2 className="mt-4 text-4xl font-bold leading-[1.1]">{t("landing.heroTitle")}</h2>
          <p className="mt-4 text-base leading-relaxed text-slate-200">
            {t("landing.heroDesc")}
          </p>
          <ul className="mt-7 border-t border-white/15 text-sm text-slate-100">
            {[
              t("landing.featureIdTitle"),
              t("landing.featureSchemeTitle"),
              t("landing.featureGrievanceTitle"),
            ].map((item) => (
              <li key={item} className="flex items-center gap-2.5 border-b border-white/15 py-3">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Form panel */}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex min-h-screen flex-col px-4 py-6 sm:px-8 lg:overflow-y-auto lg:px-12"
      >
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Back"
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-line-strong bg-surface-raised text-ink-secondary transition hover:border-brand-600 hover:text-brand-700"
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

          <div className="my-auto py-8">
            <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">{title}</h1>
            {subtitle && <p className="mt-2 text-sm text-ink-secondary">{subtitle}</p>}

            <div className="mt-6 border-l-4 border-accent bg-surface-raised p-6 shadow-card sm:p-7">
              {children}
            </div>

            {footer}

            <nav aria-label="Login types" className="mt-6 flex flex-wrap justify-center gap-2">
              {roles.map((r) => (
                <Link
                  key={r.to}
                  to={r.to}
                  className="inline-flex min-h-tap items-center rounded-lg border border-line bg-surface-raised px-3.5 py-2 text-xs font-semibold text-ink-secondary transition hover:border-brand-600 hover:text-brand-700"
                >
                  {r.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
      </main>
    </div>
  );
}
