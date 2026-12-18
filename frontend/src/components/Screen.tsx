import { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useOptionalAuth } from "../store/AuthContext";
import { AppShell } from "./layout/AppShell";

export function Screen({
  children,
  title,
  onBack,
  hideBack,
}: {
  children: ReactNode;
  title?: string;
  onBack?: (() => void) | true;
  hideBack?: boolean;
}) {
  const navigate = useNavigate();
  const auth = useOptionalAuth();
  const handleBack = hideBack
    ? undefined
    : onBack === true
      ? () => navigate(-1)
      : (onBack ?? (() => navigate(-1)));

  const header = (title || handleBack) && (
    <header className="sticky top-0 z-20 mb-4 flex items-center gap-3 rounded-2xl border border-line bg-surface-raised/95 px-4 py-3 backdrop-blur print:hidden">
      {handleBack && (
        <button
          onClick={handleBack}
          aria-label="Back"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface-raised text-ink-secondary transition hover:border-brand-300 hover:text-brand-700 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <ArrowLeft className="h-[18px] w-[18px]" strokeWidth={2.25} aria-hidden="true" />
        </button>
      )}
      {title && <h1 className="truncate text-lg font-bold text-ink">{title}</h1>}
    </header>
  );

  // Signed-in workers get the shared forest-green sidebar shell on desktop and
  // tablet; signed-out screens (login, register, role picker) keep the simple
  // centered column.
  if (auth?.worker) {
    return (
      <AppShell>
        <div className="mx-auto w-full max-w-3xl lg:max-w-6xl">
          {header}
          {children}
        </div>
      </AppShell>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      {(title || handleBack) && (
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-surface-raised px-4 py-3 print:hidden">
          {handleBack && (
            <button
              onClick={handleBack}
              aria-label="Back"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface-raised text-ink-secondary transition active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <ArrowLeft className="h-[18px] w-[18px]" strokeWidth={2.25} aria-hidden="true" />
            </button>
          )}
          {title && <h1 className="truncate text-lg font-bold text-ink">{title}</h1>}
        </header>
      )}
      {/* pb-24 reserves room for the floating bottom dock on pages that don't
          manage their own bottom padding */}
      <main className="mx-auto w-full max-w-md flex-1 px-4 pt-5 pb-28">{children}</main>
    </div>
  );
}
