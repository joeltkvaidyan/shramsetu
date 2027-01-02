import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import {
  IdCard,
  FileCheck2,
  Megaphone,
  Languages,
  Menu,
  X,
  ShieldCheck,
  CheckCircle2,
  Phone,
  LogIn,
  Sparkles,
} from "lucide-react";
import { Logo } from "../components/layout/Logo";
import { SUPPORTED_LANGUAGES } from "../i18n/languages";
import { setStoredLanguage } from "../i18n";
import { fadeUp, stagger } from "../lib/motion";

/**
 * Public landing page. Every link goes to a real route or an in-page section;
 * the login buttons go to the existing role picker and login pages.
 *
 * Visual language: "the labour card" — bridge teal, marigold, cement paper,
 * Fraunces headings, one arch motif (the hero photograph stands in a bridge
 * opening; the welfare band carries the drawn span). Sections are separated by
 * hairline rules rather than identical floating cards.
 */
export default function LandingPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const features = [
    { Icon: IdCard, title: t("landing.featureIdTitle"), desc: t("landing.featureIdDesc") },
    {
      Icon: FileCheck2,
      title: t("landing.featureSchemeTitle"),
      desc: t("landing.featureSchemeDesc"),
    },
    {
      Icon: Megaphone,
      title: t("landing.featureGrievanceTitle"),
      desc: t("landing.featureGrievanceDesc"),
    },
    {
      Icon: Languages,
      title: t("landing.featureLanguageTitle"),
      desc: t("landing.featureLanguageDesc"),
    },
  ];

  const navLinks = [
    { href: "#home", label: t("landing.navHome") },
    { href: "#services", label: t("landing.navServices") },
    { href: "#about", label: t("landing.navAbout") },
    { href: "#schemes", label: t("landing.navSchemes") },
    { href: "#help", label: t("landing.navHelp") },
  ];

  const quickLinks = [
    { to: "/worker/what-can-i-claim", label: t("landing.schemesShort"), Icon: FileCheck2 },
    { to: "/worker/chat", label: t("landing.sidebarAi"), Icon: Sparkles },
    { to: "/worker/grievances", label: t("landing.grievanceShort"), Icon: Megaphone },
    { to: "/worker/documents", label: t("landing.docWalletShort"), Icon: IdCard },
  ];

  const changeLanguage = (code: string) => {
    i18n.changeLanguage(code);
    setStoredLanguage(code);
  };

  return (
    <div className="min-h-screen bg-surface text-ink">
      {/* One marigold rule spans the top of the page: the garland at the door. */}
      <div className="h-1 bg-accent" aria-hidden="true" />

      {/* Top bar */}
      <header className="glass sticky top-0 z-30 border-b border-line">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3 lg:px-8">
          <Link to="/" aria-label="ShramSetu home" className="flex items-center">
            <Logo size={38} tagline />
          </Link>

          <nav aria-label="Main" className="hidden items-center gap-6 lg:flex">
            {navLinks.map((l) => (
              <a
                key={l.href}
                href={l.href}
                className="text-sm font-medium text-ink-secondary underline-offset-8 transition-colors hover:text-ink hover:underline hover:decoration-accent hover:decoration-2"
              >
                {l.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="landing-language">
              {t("landing.selectLanguage")}
            </label>
            <select
              id="landing-language"
              value={i18n.language?.slice(0, 2) || "en"}
              onChange={(e) => changeLanguage(e.target.value)}
              className="hidden min-h-tap rounded-lg border border-line-strong bg-surface-raised px-2.5 text-sm font-medium text-ink sm:block"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeName}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => navigate("/roles")}
              className="hidden min-h-tap items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 sm:inline-flex"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              {t("landing.navLogin")}
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Menu"
              aria-expanded={menuOpen}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-line-strong bg-surface-raised text-ink lg:hidden"
            >
              {menuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav aria-label="Mobile" className="border-t border-line bg-surface-raised px-5 py-3 lg:hidden">
            <div className="flex flex-col">
              {navLinks.map((l) => (
                <a
                  key={l.href}
                  href={l.href}
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-tap items-center border-b border-line text-sm font-medium text-ink-secondary last:border-b-0 hover:text-ink"
                >
                  {l.label}
                </a>
              ))}
              <div className="mt-3 flex gap-2">
                <select
                  aria-label={t("landing.selectLanguage")}
                  value={i18n.language?.slice(0, 2) || "en"}
                  onChange={(e) => changeLanguage(e.target.value)}
                  className="input-field flex-1 text-sm"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.nativeName}
                    </option>
                  ))}
                </select>
                <Link
                  to="/roles"
                  className="inline-flex min-h-tap items-center justify-center rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white"
                >
                  {t("landing.navLogin")}
                </Link>
              </div>
            </div>
          </nav>
        )}
      </header>

      {/* Hero */}
      <section id="home" className="relative overflow-hidden">
        <motion.div
          variants={stagger}
          initial="hidden"
          animate="show"
          className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:px-8 lg:py-20"
        >
          <motion.div variants={fadeUp}>
            <p className="flex items-center gap-2 text-sm font-medium text-ink-secondary">
              <ShieldCheck className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
              {t("landing.trustedBy")}
            </p>
            <h1 className="mt-4 max-w-[15ch] text-[2.65rem] font-bold leading-[1.04] tracking-[-0.02em] text-ink sm:text-6xl">
              {t("landing.heroTitle")}
            </h1>
            <p className="mt-5 max-w-[48ch] text-base leading-relaxed text-ink-secondary sm:text-lg">
              {t("landing.heroDesc")}
            </p>
            <div className="mt-8 flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:gap-6">
              <Link
                to="/roles"
                className="inline-flex min-h-tap items-center justify-center rounded-lg bg-brand-600 px-7 py-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-brand-700 active:scale-[0.98]"
              >
                {t("landing.getStarted")}
              </Link>
              <a
                href="#about"
                className="inline-flex min-h-tap items-center self-start text-base font-semibold text-brand-700 underline decoration-accent decoration-2 underline-offset-[6px] transition hover:text-brand-800 sm:self-auto"
              >
                {t("landing.learnMore")}
              </a>
            </div>
          </motion.div>

          <motion.div variants={fadeUp} className="relative pb-10 sm:pb-6">
            {/* The photograph stands inside a bridge opening. */}
            <div className="overflow-hidden rounded-t-[11rem] border border-line border-b-0 bg-surface-sunken">
              <img
                src="/images/hero-workers.jpg"
                alt="Indian construction workers at a building site"
                className="h-72 w-full object-cover sm:h-96 lg:h-[27rem]"
                width={1392}
                height={752}
              />
            </div>
            <div className="h-1.5 w-full bg-accent" aria-hidden="true" />
            <div className="mt-5 flex items-start gap-3 border-l-2 border-line pl-4 sm:mt-6">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-900/50 dark:text-brand-200">
                <IdCard className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="font-display text-base font-bold text-ink">
                  {t("landing.heroCardTitle")}
                </p>
                <p className="mt-0.5 text-sm leading-relaxed text-ink-secondary">
                  {t("landing.heroCardDesc")}
                </p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </section>

      {/* Feature index — hairline rules, no floating card boxes */}
      <section id="services" className="scroll-mt-24 border-y border-line bg-surface-raised py-16 lg:py-20">
        <div className="mx-auto max-w-6xl px-5 lg:px-8">
          <div className="h-1 w-12 bg-accent" aria-hidden="true" />
          <h2 className="mt-4 max-w-[22ch] text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            {t("landing.benefitsTitle")}
          </h2>
          <div className="mt-10 grid gap-x-14 sm:grid-cols-2">
            {features.map(({ Icon, title, desc }) => (
              <article key={title} className="border-t border-line py-7">
                <div className="flex items-center gap-3">
                  <Icon className="h-6 w-6 shrink-0 text-brand-600" aria-hidden="true" />
                  <h3 className="font-display text-lg font-bold text-ink">{title}</h3>
                </div>
                <p className="mt-2 max-w-[56ch] text-sm leading-relaxed text-ink-secondary sm:ml-9">
                  {desc}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* About */}
      <section id="about" className="scroll-mt-24 bg-surface py-16 lg:py-20">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 lg:grid-cols-2 lg:gap-16 lg:px-8">
          <div className="order-2 border-l-4 border-accent bg-surface-raised p-2 shadow-card lg:order-1">
            <img
              src="/images/worker-phone.jpg"
              alt="An Indian woman worker looks at her phone with a coworker beside her"
              className="h-72 w-full object-cover sm:h-96"
              width={1184}
              height={880}
              loading="lazy"
            />
          </div>
          <div className="order-1 lg:order-2">
            <div className="h-1 w-12 bg-accent" aria-hidden="true" />
            <h2 className="mt-4 text-3xl font-bold text-ink sm:text-4xl">
              {t("landing.aboutTitle")}
            </h2>
            <p className="mt-4 max-w-[52ch] text-base leading-relaxed text-ink-secondary">
              {t("landing.aboutDesc")}
            </p>
            <ul className="mt-7 border-b border-line">
              {[t("landing.aboutPoint1"), t("landing.aboutPoint2"), t("landing.aboutPoint3")].map(
                (point) => (
                  <li key={point} className="flex items-start gap-3 border-t border-line py-3.5 text-base text-ink">
                    <CheckCircle2
                      className="mt-0.5 h-5 w-5 shrink-0 text-brand-600"
                      aria-hidden="true"
                    />
                    <span>{point}</span>
                  </li>
                ),
              )}
            </ul>
          </div>
        </div>
      </section>

      {/* Welfare band — deep bridge teal, one drawn span along the base */}
      <section
        id="schemes"
        className="relative scroll-mt-24 overflow-hidden bg-brand-950 py-16 text-white lg:py-20"
      >
        <svg
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full text-white/10"
          viewBox="0 0 1200 160"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            className="arch-line"
            d="M0 130C160 60 380 30 600 30s440 30 600 100"
            strokeWidth="2"
          />
          <path d="M0 142h1200M150 142v18M450 142v18M750 142v18M1050 142v18" stroke="currentColor" strokeWidth="2" />
        </svg>
        <div className="relative mx-auto grid max-w-6xl gap-10 px-5 lg:grid-cols-[1.05fr_0.95fr] lg:px-8">
          <div>
            <div className="h-1 w-12 bg-accent" aria-hidden="true" />
            <h2 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
              {t("landing.schemesTitle")}
            </h2>
            <p className="mt-4 max-w-[50ch] text-base leading-relaxed text-slate-200">
              {t("landing.schemesDesc")}
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-5">
              <Link
                to="/worker/login"
                className="inline-flex min-h-tap items-center rounded-lg bg-white px-5 py-3 text-sm font-semibold text-brand-800 transition hover:bg-brand-50 active:scale-[0.98]"
              >
                {t("landing.loginWorker")}
              </Link>
              <Link
                to="/roles"
                className="inline-flex min-h-tap items-center rounded-lg border border-white/35 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10 active:scale-[0.98]"
              >
                {t("landing.getStarted")}
              </Link>
            </div>
          </div>
          <ul className="self-center border-t border-white/15">
            {quickLinks.map(({ to, label, Icon }) => (
              <li key={to} className="border-b border-white/15">
                <Link
                  to={to}
                  className="flex min-h-tap items-center gap-4 py-4 text-base font-semibold text-white transition hover:text-accent"
                >
                  <Icon className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Help */}
      <section id="help" className="scroll-mt-24 bg-surface py-16">
        <div className="mx-auto max-w-6xl px-5 lg:px-8">
          <div className="border-l-4 border-accent bg-surface-raised p-8 shadow-card sm:p-10">
            <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-2xl font-bold text-ink sm:text-3xl">
                  {t("landing.helpTitle")}
                </h2>
                <p className="mt-2 max-w-[58ch] text-base leading-relaxed text-ink-secondary">
                  {t("landing.helpDesc")}
                </p>
              </div>
              <Link
                to="/roles"
                className="inline-flex min-h-tap shrink-0 items-center gap-2 rounded-lg bg-brand-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-brand-700 active:scale-[0.98]"
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
                {t("landing.navLogin")}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-line bg-surface-raised">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 lg:grid-cols-4 lg:px-8">
          <div className="lg:col-span-2">
            <Logo size={38} tagline />
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-ink-secondary">
              {t("landing.heroDesc")}
            </p>
          </div>
          <div>
            <h3 className="text-sm font-bold text-ink">{t("landing.footerLinks")}</h3>
            <ul className="mt-3 space-y-2 text-sm text-ink-secondary">
              <li>
                <Link to="/roles" className="hover:text-brand-700 hover:underline">
                  {t("landing.navLogin")}
                </Link>
              </li>
              <li>
                <Link to="/worker/login" className="hover:text-brand-700 hover:underline">
                  {t("landing.featureIdTitle")}
                </Link>
              </li>
              <li>
                <a href="#schemes" className="hover:text-brand-700 hover:underline">
                  {t("landing.navSchemes")}
                </a>
              </li>
              <li>
                <Link to="/language" className="hover:text-brand-700 hover:underline">
                  {t("landing.selectLanguage")}
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-bold text-ink">{t("landing.footerContact")}</h3>
            <ul className="mt-3 space-y-2 text-sm text-ink-secondary">
              <li>{t("landing.loginWorker")}</li>
              <li>{t("landing.loginEmployer")}</li>
              <li>{t("landing.loginGovernment")}</li>
              <li>{t("landing.loginHousehold")}</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-line px-5 py-5 text-center text-xs text-ink-muted">
          © {new Date().getFullYear()} {t("landing.footerRights")}
        </div>
      </footer>
    </div>
  );
}
