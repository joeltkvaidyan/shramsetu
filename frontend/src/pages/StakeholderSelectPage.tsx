import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Building2, ChevronRight, HardHat, House, Landmark, type LucideIcon } from "lucide-react";
import { Screen } from "../components/Screen";

const ROLES: { key: string; Icon: LucideIcon; path: string }[] = [
  { key: "worker", Icon: HardHat, path: "/worker/login" },
  { key: "employer", Icon: Building2, path: "/employer/login" },
  { key: "citizen", Icon: House, path: "/citizen/login" },
  { key: "government", Icon: Landmark, path: "/government/login" },
];

export default function StakeholderSelectPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <Screen onBack={() => navigate("/")}>
      <div className="mb-8 animate-fade-up">
        <div className="h-1 w-12 bg-accent" aria-hidden="true" />
        <h1 className="mt-4 text-2xl font-bold text-ink sm:text-3xl">{t("role.select")}</h1>
        <p className="mt-1 text-sm text-ink-secondary">Choose how you want to continue</p>
      </div>
      <div className="grid grid-cols-1 gap-3">
        {ROLES.map(({ key, Icon, path }, i) => (
          <button
            key={key}
            onClick={() => navigate(path)}
            style={{ animationDelay: `${i * 60}ms` }}
            className="flex animate-fade-up items-center gap-4 rounded-lg border border-line bg-surface-raised p-4 text-left shadow-card transition-colors hover:border-brand-600 active:scale-[0.99]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-900/50 dark:text-brand-200">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-base font-semibold text-ink sm:text-lg">{t(`role.${key}`)}</span>
            <ChevronRight className="ml-auto h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />
          </button>
        ))}
      </div>
    </Screen>
  );
}
