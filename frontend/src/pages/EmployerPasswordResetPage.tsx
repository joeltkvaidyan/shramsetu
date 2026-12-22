import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, CheckCircle, KeyRound, Loader2, Phone, ShieldCheck } from "lucide-react";
import { Screen } from "../components/Screen";
import { api, apiErrorDetail } from "../api/client";
import { Card } from "../components/ui/Card";

/**
 * Employer password reset — the way back in for an employer who forgot the
 * password on their own account.
 *
 * The code goes to the mobile number registered on the account, so the phone
 * is the proof of ownership: no recovery key is required (the one printed at
 * registration is exactly what people lose). OTP login would start a session,
 * but it never lets them choose a new password, which is why this exists.
 */
export default function EmployerPasswordResetPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<"request" | "confirm">("request");
  const [mobileNumber, setMobileNumber] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const digitsOnly = (v: string) => v.replace(/\D/g, "").slice(0, 10);
  const mobile = digitsOnly(mobileNumber);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mobile.length !== 10) return setError("Enter your 10-digit mobile number.");
    if (step === "confirm" && newPassword.trim().length < 6) {
      return setError("Use a password of at least 6 characters.");
    }

    setBusy(true);
    try {
      if (step === "request") {
        await api.post("/auth/employer/password-reset/request", { mobile_number: mobile });
        setStep("confirm");
        return;
      }
      await api.post("/auth/employer/password-reset/confirm", {
        mobile_number: mobile,
        otp: otp.replace(/\D/g, ""),
        new_password: newPassword.trim(),
      });
      setDone(true);
    } catch (err) {
      const detail = apiErrorDetail(err);
      setError(
        typeof detail === "string"
          ? detail
          : step === "request"
            ? "Could not send the OTP. Try again."
            : "Could not reset the password. Check the code and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Reset password" onBack={() => navigate("/employer/login")}>
      <div className="max-w-md mx-auto">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-500 to-blue-600 flex items-center justify-center shadow-lg shadow-brand-600/25 mb-4">
            <KeyRound className="h-7 w-7 text-white" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
            Forgot your password?
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Enter the mobile number on your employer account. We send a one-time code to that number
            — whoever holds the phone can set a new password.
          </p>
        </div>

        {done ? (
          <Card className="p-6 space-y-4">
            <p
              className="text-sm text-emerald-700 dark:text-emerald-300 flex items-start gap-2"
              role="status"
            >
              <ShieldCheck className="h-5 w-5 mt-0.5 shrink-0" aria-hidden="true" />
              Password updated. Log in with your new password.
            </p>
            <button
              type="button"
              onClick={() => navigate("/employer/login", { replace: true })}
              className="btn-primary w-full shadow-glow-brand"
            >
              Go to login
            </button>
          </Card>
        ) : (
          <Card className="p-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="reset-mobile"
                  className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                >
                  Mobile number
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                    +91
                  </span>
                  <input
                    id="reset-mobile"
                    type="text"
                    inputMode="numeric"
                    className="input-field w-full pl-12"
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(digitsOnly(e.target.value))}
                    placeholder="9876543210"
                    required
                    maxLength={10}
                    autoComplete="tel"
                    disabled={step === "confirm"}
                  />
                </div>
              </div>

              {step === "confirm" && (
                <>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    If +91 {mobile} has an employer account, the code is on its way.
                  </p>
                  <div>
                    <label
                      htmlFor="reset-otp"
                      className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                    >
                      OTP sent to your mobile
                    </label>
                    <input
                      id="reset-otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      className="input-field w-full text-center text-lg tracking-[0.4em]"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="••••••"
                      maxLength={6}
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reset-password"
                      className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                    >
                      New password
                    </label>
                    <input
                      id="reset-password"
                      type="password"
                      className="input-field w-full"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      required
                      minLength={6}
                      autoComplete="new-password"
                    />
                  </div>
                </>
              )}

              {error && (
                <div
                  className="rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-900/30 p-3"
                  role="alert"
                >
                  <p className="text-sm text-red-700 dark:text-red-400 flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" /> {error}
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="btn-primary w-full shadow-glow-brand"
              >
                {busy ? (
                  <span className="flex items-center justify-center gap-2">
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> Working…
                  </span>
                ) : step === "request" ? (
                  <span className="flex items-center justify-center gap-2">
                    <Phone className="h-4 w-4" aria-hidden="true" /> Send OTP
                  </span>
                ) : (
                  <span className="flex items-center justify-center gap-2">
                    <CheckCircle className="h-4 w-4" aria-hidden="true" /> Set new password
                  </span>
                )}
              </button>

              {step === "confirm" && (
                <button
                  type="button"
                  onClick={() => {
                    setStep("request");
                    setOtp("");
                    setError(null);
                  }}
                  className="w-full text-sm text-gray-500 dark:text-gray-400 underline"
                >
                  Use a different number
                </button>
              )}
            </form>
          </Card>
        )}
      </div>
    </Screen>
  );
}
