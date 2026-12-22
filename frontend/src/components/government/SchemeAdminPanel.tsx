import { useEffect, useState } from "react";
import {
  adminOverview,
  adminListSchemes,
  adminListAssistance,
  adminUpdateAssistance,
  adminListApplications,
} from "../../api/schemesClient";
import type { Scheme } from "../../api/schemesClient";
import { apiErrorMessage } from "../../api/client";
import { SkeletonList } from "../ui";

interface SchemeOverview {
  totals?: {
    schemes: number;
    active_schemes: number;
    applications: number;
    open_assistance: number;
  };
}

interface AdminScheme extends Scheme {
  rule_count?: number;
}

interface AssistanceRow {
  id: string;
  scheme_name: string;
  message: string;
  status: "open" | "in_progress" | "resolved";
  worker?: { full_name: string; worker_id: string | null };
}

interface AdminApplication {
  id: string;
  scheme_name: string;
  status: string;
  worker?: { full_name: string; worker_id: string | null };
}

const ASSISTANCE_STATUSES: AssistanceRow["status"][] = ["open", "in_progress", "resolved"];

const STATUS_LABELS: Record<string, string> = {
  open: "Open",
  in_progress: "In progress",
  resolved: "Resolved",
  not_started: "Not started",
  preparing_documents: "Preparing documents",
  ready_to_apply: "Ready to apply",
  applied_on_portal: "Applied on portal",
  under_verification: "Under verification",
  approved: "Approved",
  rejected: "Rejected",
  on_hold: "On hold",
};

export default function SchemeAdminPanel() {
  const [overview, setOverview] = useState<SchemeOverview | null>(null);
  const [schemes, setSchemes] = useState<AdminScheme[]>([]);
  const [assistance, setAssistance] = useState<AssistanceRow[]>([]);
  const [applications, setApplications] = useState<AdminApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [o, s, a, apps] = await Promise.all([
        adminOverview(),
        adminListSchemes(),
        adminListAssistance(),
        adminListApplications(),
      ]);
      setOverview(o as SchemeOverview);
      setSchemes((s.schemes || []) as AdminScheme[]);
      setAssistance((a.requests || []) as AssistanceRow[]);
      setApplications((apps.applications || []) as AdminApplication[]);
    } catch (err) {
      setError(apiErrorMessage(err, "Could not load scheme admin data."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const updateAssistance = async (id: string, status: AssistanceRow["status"]) => {
    setActionError(null);
    try {
      await adminUpdateAssistance(id, { status });
      setAssistance((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    } catch (err) {
      setActionError(apiErrorMessage(err, "Could not update the assistance request."));
    }
  };

  if (loading) return <SkeletonList rows={4} />;
  if (error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300"
      >
        <p>{error}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="mt-2 text-sm font-semibold underline"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {actionError && (
        <p
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300"
        >
          {actionError}
        </p>
      )}

      {overview?.totals && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Stat label="Schemes" value={overview.totals.schemes} />
          <Stat label="Active" value={overview.totals.active_schemes} />
          <Stat label="Applications" value={overview.totals.applications} />
          <Stat label="Open assistance" value={overview.totals.open_assistance} />
        </div>
      )}

      <div>
        <h3 className="mb-2 text-lg font-bold">Schemes</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-ink-muted">
                <th scope="col" className="text-left py-2 px-2">
                  Name
                </th>
                <th scope="col" className="text-left py-2 px-2">
                  Level
                </th>
                <th scope="col" className="text-left py-2 px-2">
                  Active
                </th>
                <th scope="col" className="text-left py-2 px-2">
                  Rules
                </th>
              </tr>
            </thead>
            <tbody>
              {schemes.map((s) => (
                <tr key={s.id} className="border-b border-line">
                  <td className="py-2 px-2">{s.name}</td>
                  <td className="py-2 px-2">{s.level}</td>
                  <td className="py-2 px-2">{s.is_active ? "Yes" : "No"}</td>
                  <td className="py-2 px-2">{s.rule_count ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {schemes.length === 0 && <p className="py-3 text-ink-muted">No schemes.</p>}
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-lg font-bold">Assistance requests</h3>
        <div className="space-y-2">
          {assistance.map((r) => (
            <div key={r.id} className="rounded-xl border border-line bg-surface p-3">
              <p className="font-medium">{r.scheme_name}</p>
              <p className="text-sm text-ink-secondary">{r.message}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <select
                  aria-label={`Status for assistance request from ${r.worker?.full_name ?? "worker"}`}
                  value={r.status}
                  onChange={(e) =>
                    void updateAssistance(r.id, e.target.value as AssistanceRow["status"])
                  }
                  className="input-field w-auto px-2 py-1 text-xs"
                >
                  {ASSISTANCE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-ink-muted">{r.worker?.full_name}</span>
              </div>
            </div>
          ))}
          {assistance.length === 0 && <p className="text-ink-muted">No requests.</p>}
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-lg font-bold">Applications</h3>
        <div className="space-y-1 text-sm">
          {applications.map((a) => (
            <div key={a.id} className="flex justify-between gap-3 border-b border-line py-2">
              <span>
                {a.worker?.full_name} — {a.scheme_name}
              </span>
              <span className="text-ink-muted">{STATUS_LABELS[a.status] ?? a.status}</span>
            </div>
          ))}
          {applications.length === 0 && <p className="text-ink-muted">No applications.</p>}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <p className="text-2xl font-bold text-ink">{value ?? 0}</p>
      <p className="text-xs text-ink-muted">{label}</p>
    </div>
  );
}
