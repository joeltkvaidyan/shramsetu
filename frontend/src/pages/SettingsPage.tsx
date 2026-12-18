import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Screen } from "../components/Screen";
import { BottomNav } from "../components/BottomNav";
import { SUPPORTED_LANGUAGES } from "../i18n/languages";
import { setStoredLanguage } from "../i18n/index";
import { useTheme } from "../store/ThemeContext";
import { useAuth } from "../store/AuthContext";
import { Avatar } from "../components/ui";
import { TextSizeControl } from "../components/ui/TextSizeControl";
import { TextScale, readTextScale } from "../design/textScale";
import { Sun, Moon, Contrast, LogOut, Download, ShieldCheck, Trash2 } from "lucide-react";
import { api } from "../api/client";

/** One setting row: heading plus a two-or-three way choice. */
function SettingsRow({ label, children }: { label: string; children: React.ReactNode }) {
  const id = label.replace(/\s+/g, "-");
  return (
    <section className="mb-8">
      <h2
        id={`settings-${id}`}
        className="text-sm font-semibold text-gray-500 dark:text-gray-400 mb-2 uppercase tracking-wide"
      >
        {label}
      </h2>
      <div aria-labelledby={`settings-${id}`}>{children}</div>
    </section>
  );
}

export default function SettingsPage() {
  const { t, i18n } = useTranslation();
  const { theme, setTheme, contrast, setContrast } = useTheme();
  const [textScale, setTextScale] = useState<TextScale>(readTextScale);
  const { worker, logout } = useAuth();
  const navigate = useNavigate();

  // ── Privacy controls (DPDP): copy, consent, erasure ─────────────────
  const [aiConsent, setAiConsent] = useState<boolean | null>(null);
  const [consentBusy, setConsentBusy] = useState(false);
  const [privacyBusy, setPrivacyBusy] = useState<null | "download">(null);
  const [privacyMsg, setPrivacyMsg] = useState<string | null>(null);
  const [privacyErr, setPrivacyErr] = useState<string | null>(null);
  const [eraseOpen, setEraseOpen] = useState(false);
  const [eraseWord, setEraseWord] = useState("");
  const [eraseBusy, setEraseBusy] = useState(false);

  useEffect(() => {
    if (!worker) return;
    api
      .get<{ ai_processing: boolean }>("/account/consent")
      .then((res) => setAiConsent(res.data.ai_processing))
      .catch(() => setAiConsent(null));
  }, [worker]);

  const clearPrivacyMessages = () => {
    setPrivacyMsg(null);
    setPrivacyErr(null);
  };

  const downloadMyData = async () => {
    clearPrivacyMessages();
    setPrivacyBusy("download");
    try {
      const res = await api.get("/account/export", { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = "shramsetu-my-data.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setPrivacyMsg(t("settings.dataDownloaded"));
    } catch {
      setPrivacyErr(t("common.error"));
    } finally {
      setPrivacyBusy(null);
    }
  };

  const updateAiConsent = async (grant: boolean) => {
    clearPrivacyMessages();
    setConsentBusy(true);
    try {
      const res = await api.post<{ ai_processing: boolean }>(
        `/account/consent/ai/${grant ? "grant" : "withdraw"}`,
      );
      setAiConsent(res.data.ai_processing);
      setPrivacyMsg(t("settings.consentUpdated"));
    } catch {
      setPrivacyErr(t("common.error"));
    } finally {
      setConsentBusy(false);
    }
  };

  const eraseAccount = async () => {
    if (eraseWord.trim() !== "ERASE") return;
    clearPrivacyMessages();
    setEraseBusy(true);
    try {
      await api.post("/account/erasure", { confirm: "ERASE" });
      logout();
      navigate("/", { replace: true });
    } catch {
      // The server reports that nothing was removed when it fails; say the same.
      setPrivacyErr(t("settings.eraseFailed"));
      setEraseBusy(false);
    }
  };

  const handleLanguageChange = async (code: string) => {
    i18n.changeLanguage(code);
    setStoredLanguage(code);
    try {
      await api.put("/settings/language", { language: code });
    } catch {
      /* non-fatal: UI already switched locally */
    }
  };

  const handleLogout = () => {
    // Clear local auth state immediately — don't let API failure block logout
    logout();
    // Try server-side logout in background (non-blocking, fire-and-forget)
    api.post("/auth/worker/logout").catch(() => {});
    navigate("/");
  };

  return (
    <>
      <Screen title={t("settings.title")}>
        {worker && (
          <div className="card flex items-center gap-4 mb-6 animate-fade-up">
            <Avatar name={worker.full_name} size="lg" />
            <div className="min-w-0">
              <p className="font-semibold text-gray-900 dark:text-gray-100 truncate">
                {worker.full_name}
              </p>
              <p className="text-sm text-gray-500 dark:text-gray-400">{worker.mobile_number}</p>
              <p className="text-xs font-mono text-brand-600 dark:text-brand-400 mt-0.5">
                {worker.worker_id}
              </p>
            </div>
          </div>
        )}

        <SettingsRow label={t("settings.language")}>
          <div className="grid grid-cols-2 gap-2 mb-2">
            {SUPPORTED_LANGUAGES.map((lang) => (
              <button
                key={lang.code}
                onClick={() => handleLanguageChange(lang.code)}
                className={`rounded-xl px-3 py-3 text-sm text-left transition-all duration-150 ${
                  i18n.language === lang.code
                    ? "bg-brand-600 text-white font-semibold shadow-glow-brand"
                    : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 hover:border-brand-300 dark:hover:border-brand-700"
                }`}
              >
                {lang.nativeName}
              </button>
            ))}
          </div>
        </SettingsRow>

        <SettingsRow label={t("settings.theme")}>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setTheme("light")}
              className={`rounded-xl px-3 py-3 text-sm font-medium flex items-center justify-center gap-1.5 transition-all duration-150 ${
                theme === "light"
                  ? "bg-brand-600 text-white shadow-glow-brand"
                  : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 hover:border-brand-300 dark:hover:border-brand-700"
              }`}
            >
              <Sun className="h-4 w-4" aria-hidden="true" /> {t("settings.light")}
            </button>
            <button
              onClick={() => setTheme("dark")}
              className={`rounded-xl px-3 py-3 text-sm font-medium flex items-center justify-center gap-1.5 transition-all duration-150 ${
                theme === "dark"
                  ? "bg-brand-600 text-white shadow-glow-brand"
                  : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 hover:border-brand-300 dark:hover:border-brand-700"
              }`}
            >
              <Moon className="h-4 w-4" aria-hidden="true" /> {t("settings.dark")}
            </button>
          </div>
        </SettingsRow>

        <SettingsRow label={t("settings.textSize")}>
          <TextSizeControl value={textScale} onChange={setTextScale} />
        </SettingsRow>

        <SettingsRow label={t("settings.contrast")}>
          <div className="grid grid-cols-2 gap-2">
            {(["normal", "high"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={contrast === option}
                onClick={() => setContrast(option)}
                className={`rounded-xl px-3 py-3 text-sm font-medium flex items-center justify-center gap-1.5 transition-all duration-150 ${
                  contrast === option
                    ? "bg-brand-600 text-white shadow-glow-brand"
                    : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 hover:border-brand-300 dark:hover:border-brand-700"
                }`}
              >
                <Contrast className="h-4 w-4" aria-hidden="true" />
                {option === "normal" ? t("settings.contrastNormal") : t("settings.contrastHigh")}
              </button>
            ))}
          </div>
        </SettingsRow>

        {worker && (
          <SettingsRow label={t("settings.privacy")}>
            <div className="card space-y-4">
              <p className="text-sm text-gray-600 dark:text-gray-300">
                {t("settings.privacyIntro")}
              </p>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={downloadMyData}
                  disabled={privacyBusy === "download"}
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-4 py-3 text-sm font-medium text-gray-800 dark:text-gray-100 flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {t("settings.downloadData")}
                </button>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {t("settings.downloadHint")}
                </p>
              </div>

              <div className="rounded-xl bg-gray-50 dark:bg-gray-900/50 p-4 space-y-2">
                <p className="text-sm font-semibold text-gray-800 dark:text-gray-100 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  {t("settings.aiConsent")}
                </p>
                <p className="text-sm text-gray-600 dark:text-gray-300">
                  {aiConsent === null
                    ? "—"
                    : aiConsent
                      ? t("settings.aiOn")
                      : t("settings.aiOff")}
                </p>
                <button
                  type="button"
                  onClick={() => updateAiConsent(!aiConsent)}
                  disabled={consentBusy || aiConsent === null}
                  className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {aiConsent ? t("settings.withdrawAi") : t("settings.grantAi")}
                </button>
              </div>

              {privacyMsg && <p className="text-sm text-green-700 dark:text-green-400">{privacyMsg}</p>}
              {privacyErr && (
                <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                  {privacyErr}
                </p>
              )}

              {!eraseOpen ? (
                <button
                  type="button"
                  onClick={() => setEraseOpen(true)}
                  className="text-sm font-semibold text-red-600 dark:text-red-400 underline underline-offset-2"
                >
                  {t("settings.eraseAccount")}
                </button>
              ) : (
                <div className="rounded-xl border-2 border-red-200 dark:border-red-900 p-4 space-y-3">
                  <p className="text-sm text-red-700 dark:text-red-300">
                    {t("settings.eraseWarning")}
                  </p>
                  <label
                    htmlFor="erase-confirm"
                    className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                  >
                    {t("settings.eraseConfirmLabel")}
                  </label>
                  <input
                    id="erase-confirm"
                    className="input-field"
                    value={eraseWord}
                    onChange={(e) => setEraseWord(e.target.value)}
                    autoComplete="off"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={eraseAccount}
                      disabled={eraseBusy || eraseWord.trim() !== "ERASE"}
                      className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white flex items-center gap-2 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      {eraseBusy ? t("settings.erasing") : t("settings.eraseButton")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEraseOpen(false);
                        setEraseWord("");
                      }}
                      className="rounded-xl border border-gray-300 dark:border-gray-600 px-4 py-2.5 text-sm font-medium"
                    >
                      {t("common.cancel")}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </SettingsRow>
        )}

        <button
          onClick={handleLogout}
          className="w-full rounded-2xl border-2 border-red-200 dark:border-red-900 px-6 py-3.5 text-base font-semibold text-red-600 dark:text-red-400
            flex items-center justify-center gap-2 transition-all duration-150 hover:bg-red-50 dark:hover:bg-red-900/20 hover:border-red-400 dark:hover:border-red-700 active:scale-[0.98]
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" /> {t("settings.logout")}
        </button>
      </Screen>
      <BottomNav />
    </>
  );
}
