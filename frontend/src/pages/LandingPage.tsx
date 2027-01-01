import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import {
  IdCard,
  FileCheck2,
  Megaphone,
  Languages,
  ArrowRight,
  Menu,
  X,
  ShieldCheck,
  CheckCircle2,
  Phone,
  LogIn,
  Sparkles,
  ChevronRight,
} from "lucide-react";
import { Logo } from "../components/layout/Logo";
import { SUPPORTED_LANGUAGES } from "../i18n/languages";
import { setStoredLanguage } from "../i18n";
import { fadeUp, hoverLift, stagger } from "../lib/motion";

/**
 * Public landing page. Every link goes to a real route or an in-page section;
 * the login buttons go to the existing role picker and login pages.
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

  const changeLanguage = (code: string) => {
    i18n.changeLanguage(code);
    setStoredLanguage(code);
  };

  return (
    <div className="min-h-screen bg-surface text-ink">
      {/* Top bar */}
      <header className="glass sticky top-0 z-30 border-b border-line">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 lg:px-8">
          <Link to="/" aria-label="ShramSetu home" className="flex items-center">
            <Logo size={40} tagline />
          </Link>

          <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
            {navLinks.map((l) => (
              <a
                key={l.href}
                href={l.href}
                className="rounded-lg px-3.5 py-2 text-sm font-semibold text-ink-secondary transition-colors hover:bg-brand-50 hover:text-brand-700"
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
              className="hidden min-h-tap rounded-xl border border-line bg-surface-raised px-2 text-sm font-semibold text-ink sm:block"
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
              className="hidden items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 min-h-tap sm:inline-flex"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              {t("landing.navLogin")}
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Menu"
              aria-expanded={menuOpen}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-surface-raised text-ink lg:hidden"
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
          <nav aria-label="Mobile" className="border-t border-line bg-surface-raised px-4 py-3 lg:hidden">
            <div className="flex flex-col gap-1">
              {navLinks.map((l) => (
                <a
                  key={l.href}
                  href={l.href}
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-tap items-center rounded-xl px-3 text-sm font-semibold text-ink-secondary hover:bg-brand-50"
                >
                  {l.label}
                </a>
              ))}
              <div className="mt-2 flex gap-2">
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
                  className="inline-flex min-h-tap items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white"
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
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[440px] bg-gradient-to-b from-brand-50/80 to-transparent"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -right-24 top-10 h-72 w-72 rounded-full bg-brand-100/70 blur-3xl"
          aria-hidden="true"
        />
        <motion.div
          variants={stagger}
          initial="hidden"
          animate="show"
          className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 lg:grid-cols-2 lg:gap-14 lg:px-8 lg:py-20"
        >
          <motion.div variants={fadeUp}>
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {t("landing.badgeSecure")}
            </span>
            <h1 className="mt-5 text-4xl font-bold leading-[1.08] tracking-[-0.03em] text-ink sm:text-5xl lg:text-6xl">
              {t("landing.heroTitle")}
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-secondary sm:text-lg">
              {t("landing.heroDesc")}
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                to="/roles"
                className="inline-flex min-h-tap items-center justify-center gap-2 rounded-xl bg-brand-600 px-6 py-3.5 text-base font-semibold text-white shadow-lg shadow-brand-600/25 transition hover:bg-brand-700 active:scale-[0.98]"
              >
                {t("landing.getStarted")}
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Link>
              <a
                href="#about"
                className="inline-flex min-h-tap items-center justify-center gap-2 rounded-xl border border-line bg-surface-raised px-6 py-3.5 text-base font-semibold text-ink shadow-sm transition hover:border-brand-200 hover:text-brand-700 active:scale-[0.98]"
              >
                {t("landing.learnMore")}
              </a>
            </div>
            <p className="mt-6 text-sm text-ink-muted">{t("landing.trustedBy")}</p>
          </motion.div>

          <motion.div variants={fadeUp} className="relative">
            <div className="overflow-hidden rounded-xl border border-line bg-surface-raised p-2 shadow-card-hover">
              <img
                src="/images/hero-workers.jpg"
                alt="Indian construction workers at a building site"
                className="h-64 w-full rounded-lg object-cover sm:h-80 lg:h-[26rem]"
                width={1392}
                height={752}
              />
            </div>
            <div className="absolute -bottom-5 left-4 right-4 rounded-xl border border-line bg-surface-raised p-4 shadow-lift sm:left-8 sm:right-auto sm:max-w-xs">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100">
                  <IdCard className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-bold text-ink">{t("landing.heroCardTitle")}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                    {t("landing.heroCardDesc")}
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </section>

      {/* Feature highlights */}
      <section id="services" className="scroll-mt-24 bg-surface-raised py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-brand-600">
              {t("landing.navServices")}
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-ink sm:text-4xl">
              {t("landing.benefitsTitle")}
            </h2>
          </div>
          <motion.div
            variants={stagger}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, amount: 0.2 }}
            className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4"
          >
            {features.map(({ Icon, title, desc }) => (
              <motion.article
                key={title}
                variants={fadeUp}
                {...hoverLift}
                className="group rounded-xl border border-line bg-surface p-6 transition-colors hover:border-brand-200 hover:shadow-card-hover"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100 transition-colors group-hover:bg-brand-600 group-hover:text-white">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-base font-bold text-ink">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-secondary">{desc}</p>
              </motion.article>
            ))}
          </motion.div>
        </div>
      </section>

      {/* About */}
      <section id="about" className="scroll-mt-24 bg-surface py-16 lg:py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 lg:grid-cols-2 lg:gap-16 lg:px-8">
          <div className="order-2 overflow-hidden rounded-xl border border-line bg-surface-raised p-2 shadow-card lg:order-1">
            <img
              src="/images/worker-phone.jpg"
              alt="An Indian woman worker looks at her phone with a coworker beside her"
              className="h-72 w-full rounded-lg object-cover sm:h-96"
              width={1184}
              height={880}
              loading="lazy"
            />
          </div>
          <div className="order-1 lg:order-2">
            <p className="text-xs font-bold uppercase tracking-widest text-brand-600">
              {t("landing.navAbout")}
            </p>
            <h2 className="mt-2 text-3xl font-bold text-ink sm:text-4xl">
              {t("landing.aboutTitle")}
            </h2>
            <p className="mt-4 text-base leading-relaxed text-ink-secondary">
              {t("landing.aboutDesc")}
            </p>
            <ul className="mt-6 space-y-3">
              {[t("landing.aboutPoint1"), t("landing.aboutPoint2"), t("landing.aboutPoint3")].map(
                (point) => (
                  <li key={point} className="flex items-start gap-3 text-sm text-ink">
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

      {/* Schemes + benefits */}
      <section
        id="schemes"
        className="relative scroll-mt-24 overflow-hidden bg-slate-950 py-16 text-white lg:py-20"
      >
        <div
          className="pointer-events-none absolute inset-0 bg-dot-grid opacity-20"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -left-20 top-0 h-72 w-72 rounded-full bg-brand-500/25 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative mx-auto grid max-w-7xl gap-8 px-4 lg:grid-cols-2 lg:px-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-brand-300">
              {t("landing.navSchemes")}
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight">{t("landing.schemesTitle")}</h2>
            <p className="mt-3 max-w-lg text-base leading-relaxed text-slate-300">
              {t("landing.schemesDesc")}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/worker/login"
                className="inline-flex min-h-tap items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-brand-700 transition hover:bg-brand-50 active:scale-[0.98]"
              >
                {t("landing.loginWorker")}
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/roles"
                className="inline-flex min-h-tap items-center gap-2 rounded-xl border border-white/25 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10 active:scale-[0.98]"
              >
                {t("landing.getStarted")}
              </Link>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              {
                to: "/worker/what-can-i-claim",
                label: t("landing.schemesShort"),
                Icon: FileCheck2,
              },
              { to: "/worker/chat", label: t("landing.sidebarAi"), Icon: Sparkles },
              { to: "/worker/grievances", label: t("landing.grievanceShort"), Icon: Megaphone },
              { to: "/worker/documents", label: t("landing.docWalletShort"), Icon: IdCard },
            ].map(({ to, label, Icon }) => (
              <Link
                key={to}
                to={to}
                className="flex min-h-tap items-center gap-3 rounded-xl bg-white/[0.06] p-4 text-sm font-semibold text-white ring-1 ring-white/10 transition hover:bg-white/10 active:scale-[0.98]"
              >
                <Icon className="h-5 w-5 shrink-0 text-brand-300" aria-hidden="true" />
                {label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Help */}
      <section id="help" className="scroll-mt-24 bg-surface py-16">
        <div className="mx-auto max-w-7xl px-4 lg:px-8">
          <div className="rounded-xl border border-line bg-surface-raised p-8 shadow-card sm:p-10">
            <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-2xl font-bold text-ink sm:text-3xl">
                  {t("landing.helpTitle")}
                </h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-secondary sm:text-base">
                  {t("landing.helpDesc")}
                </p>
              </div>
              <Link
                to="/roles"
                className="inline-flex min-h-tap shrink-0 items-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-bold text-white shadow-sm shadow-brand-600/25 transition hover:bg-brand-700 active:scale-[0.98]"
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
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 lg:grid-cols-4 lg:px-8">
          <div className="lg:col-span-2">
            <Logo size={40} tagline />
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-ink-secondary">
              {t("landing.heroDesc")}
            </p>
          </div>
          <div>
            <h3 className="text-sm font-bold text-ink">{t("landing.footerLinks")}</h3>
            <ul className="mt-3 space-y-2 text-sm text-ink-secondary">
              <li>
                <Link to="/roles" className="hover:text-brand-700">
                  {t("landing.navLogin")}
                </Link>
              </li>
              <li>
                <Link to="/worker/login" className="hover:text-brand-700">
                  {t("landing.featureIdTitle")}
                </Link>
              </li>
              <li>
                <a href="#schemes" className="hover:text-brand-700">
                  {t("landing.navSchemes")}
                </a>
              </li>
              <li>
                <Link to="/language" className="hover:text-brand-700">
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
        <div className="border-t border-line px-4 py-5 text-center text-xs text-ink-muted">
          © {new Date().getFullYear()} {t("landing.footerRights")}
        </div>
      </footer>
    </div>
  );
}
