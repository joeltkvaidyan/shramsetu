import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Check, Globe2 } from "lucide-react";
import { SUPPORTED_LANGUAGES } from "../i18n/languages";
import { setStoredLanguage } from "../i18n/index";

export default function LanguageSelectPage() {
  const { i18n } = useTranslation();
  const navigate = useNavigate();
  // Default to English if no language is selected yet
  const [selected, setSelected] = useState(() => {
    const stored = localStorage.getItem("shramsetu.language");
    return stored || "en";
  });

  const handleContinue = () => {
    i18n.changeLanguage(selected);
    setStoredLanguage(selected);
    localStorage.setItem("shramsetu.onboarded_language", "true");
    navigate("/roles");
  };

  // Language selection screen always displays in English
  return (
    <div className="relative min-h-screen overflow-hidden bg-brand-950">
      <img
        src="/images/hero-workers.jpg"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover object-center opacity-35"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-brand-950/95 via-brand-950/85 to-brand-950"
      />

      <main
        id="main-content"
        tabIndex={-1}
        className="relative z-10 flex min-h-screen flex-col items-center justify-center px-4 py-10 sm:px-6"
      >
        <header className="mb-7 text-center">
          <span
            className="inline-flex h-14 w-14 items-center justify-center rounded-lg bg-brand-600 text-white"
            aria-hidden="true"
          >
            <Globe2 className="h-7 w-7" />
          </span>
          <h1 className="mt-4 text-4xl font-bold tracking-tight text-white sm:text-5xl">
            ShramSetu
          </h1>
          <p className="mt-2 text-base font-medium text-brand-100 sm:text-lg">
            Your welfare journey, in your language
          </p>
        </header>

        <section
          aria-labelledby="language-heading"
          className="w-full max-w-xl rounded-lg border border-line bg-surface-raised p-5 shadow-2xl sm:p-7"
        >
          <h2 id="language-heading" className="text-lg font-bold text-ink sm:text-xl">
            Choose your language
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Select the language you read best. You can change it later in Settings.
          </p>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {SUPPORTED_LANGUAGES.map((lang) => {
              const active = selected === lang.code;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setSelected(lang.code)}
                  aria-pressed={active}
                  className={`flex min-h-tap items-center justify-between gap-3 rounded-lg border-2 px-4 py-3.5 text-left transition-colors active:scale-[0.99] ${
                    active
                      ? "border-brand-600 bg-brand-600 text-white"
                      : "border-line-strong bg-surface-raised text-ink hover:border-brand-600"
                  }`}
                >
                  <span>
                    <span className="block text-xl font-bold leading-snug">{lang.nativeName}</span>
                    <span
                      className={`block text-sm font-medium ${
                        active ? "text-brand-50" : "text-ink-secondary"
                      }`}
                    >
                      {lang.englishName}
                    </span>
                  </span>
                  {active && (
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white text-brand-700"
                      aria-hidden="true"
                    >
                      <Check className="h-4 w-4" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleContinue}
            className="mt-6 inline-flex min-h-tap w-full items-center justify-center rounded-lg bg-brand-600 px-6 py-4 text-lg font-bold text-white transition hover:bg-brand-700 active:scale-[0.98]"
          >
            Continue
          </button>
        </section>
      </main>
    </div>
  );
}
