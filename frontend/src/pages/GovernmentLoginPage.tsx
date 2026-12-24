import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, Loader2, Lock, ShieldCheck } from "lucide-react";
import { govLogin } from "../api/governmentClient";
import { apiErrorMessage } from "../api/client";
import { declareSession } from "../api/session";
import { AuthShell } from "../components/layout/AuthShell";

export default function GovernmentLoginPage() {
  const navigate = useNavigate();
  const [employeeId, setEmployeeId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await govLogin(employeeId, password.trim());
      declareSession("government");
      localStorage.setItem("gov_user", JSON.stringify(res.government));
      navigate("/government/dashboard");
    } catch (err) {
      setError(apiErrorMessage(err, "Invalid credentials"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Government Official Portal"
      subtitle="Secure access for labour department officials"
    >
      <div className="mb-5 flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2.5 text-xs font-semibold text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
        <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
        Authorized personnel only. All access is logged.
      </div>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-900/20 dark:text-red-300"
            role="alert"
          >
            {error}
          </div>
        )}
        <div>
          <label htmlFor="gov-employee-id" className="mb-1 block text-sm font-medium text-ink">
            Employee ID
          </label>
          <input
            id="gov-employee-id"
            type="text"
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
            placeholder="Employee ID"
            required
            className="input-field"
          />
        </div>
        <div>
          <label htmlFor="gov-password" className="mb-1 block text-sm font-medium text-ink">
            Password
          </label>
          <div className="relative">
            <input
              id="gov-password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              required
              className="input-field pr-12"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2 top-1/2 flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center text-ink-muted transition hover:text-brand-700 dark:hover:text-brand-300"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
        <button
          type="submit"
          disabled={loading || !employeeId || !password}
          className="inline-flex min-h-tap w-full items-center justify-center gap-2 rounded-xl bg-brand-600 py-3.5 text-base font-semibold text-white shadow-md shadow-brand-600/20 transition hover:bg-brand-700 disabled:pointer-events-none disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              Signing in...
            </>
          ) : (
            <>
              <Lock className="h-4 w-4" aria-hidden="true" />
              Sign In
            </>
          )}
        </button>
      </form>
      <p className="mt-5 border-t border-line pt-4 text-xs leading-relaxed text-ink-muted">
        Admin accounts are provisioned via BOOTSTRAP_ADMIN_EMPLOYEE_ID / BOOTSTRAP_ADMIN_PASSWORD on
        the server (see .env.example), or by a superadmin through /auth/government/register.
      </p>
    </AuthShell>
  );
}
