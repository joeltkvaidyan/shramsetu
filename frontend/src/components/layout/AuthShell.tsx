import { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, CheckCircle2, Headphones } from "lucide-react";
import { Logo } from "./Logo";

/**
 * Shared premium layout for all login screens: a deep-green story panel on
 * desktop and a single focused card on mobile. The form itself is passed as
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
      <aside className="relative hidden overflow-hidden bg-brand-700 text-white lg:flex lg:flex-col lg:justify-between lg:p-10">
        <img
          src="/images/hero-workers.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover opacity-20"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-brand-800/80 via-brand-700/85 to-brand-900/95" />
        <div className="relative">
          <Link to="/" className="inline-flex">
            <Logo onDark showText tagline size={42} />
          </Link>
        </div>
        <div className="relative max-w-md">
          <h2 className="text-4xl font-bold leading-tight">{t("landing.heroTitle")}</h2>
          <p className="mt-4 text-base leading-relaxed text-brand-50/85">
            {t("landing.heroDesc")}
          </p>
          <ul className="mt-6 space-y-3 text-sm text-brand-50/90">
            {[
              t("landing.featureIdTitle"),
              t("landing.featureSchemeTitle"),
              t("landing.featureGrievanceTitle"),
            ].map((item) => (
              <li key={item} className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-gold-300" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative flex items-center gap-2 text-xs text-brand-50/70">
          <Headphones className="h-4 w-4" aria-hidden="true" />
          {t("landing.badgeSecure")}
        </p>
      </aside>

      {/* Form panel */}
      <main className="flex min-h-screen flex-col px-4 py-6 sm:px-8 lg:overflow-y-auto lg:px-12">
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Back"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-white text-ink-secondary transition hover:text-brand-700"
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
            <h1 className="text-2xl font-bold text-ink sm:text-3xl">{title}</h1>
            {subtitle && <p className="mt-2 text-sm text-ink-secondary">{subtitle}</p>}

            <div className="mt-6 rounded-3xl border border-line bg-white p-6 shadow-card sm:p-7">
              {children}
            </div>

            {footer}

            <nav aria-label="Login types" className="mt-6 flex flex-wrap justify-center gap-2">
              {roles.map((r) => (
                <Link
                  key={r.to}
                  to={r.to}
                  className="inline-flex min-h-tap items-center rounded-full border border-line bg-white px-3.5 py-2 text-xs font-semibold text-ink-secondary transition hover:border-brand-300 hover:text-brand-700"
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
