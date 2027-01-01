/**
 * Notifications tab of the government dashboard: the send form and the
 * list of sent notifications. Extracted verbatim from
 * GovernmentDashboardPage (behaviour unchanged) — the panel owns the form
 * state; data loading stays with the page.
 */
import { useState } from "react";
import { apiErrorMessage } from "../../api/client";
import { govSendNotification, type GovNotification } from "../../api/governmentClient";

interface NotificationsPanelProps {
  notifications: GovNotification[];
  onSent: () => void;
}

export default function NotificationsPanel({ notifications, onSent }: NotificationsPanelProps) {
  // Notification form
  const [notifTitle, setNotifTitle] = useState("");
  const [notifMessage, setNotifMessage] = useState("");
  const [notifPriority, setNotifPriority] = useState("medium");
  const [notifTarget, setNotifTarget] = useState("all");
  const [notifTargetValue, setNotifTargetValue] = useState("");
  const [notifSending, setNotifSending] = useState(false);
  const [notifSent, setNotifSent] = useState(false);
  const [notifResult, setNotifResult] = useState("");
  const [notifError, setNotifError] = useState("");

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifTitle || !notifMessage) return;
    setNotifSending(true);
    setNotifError("");
    try {
      const result = await govSendNotification({
        title: notifTitle,
        body: notifMessage,
        priority: notifPriority,
        target: notifTarget,
        // Backend clamps a missing/empty target_value for non-"all" targets
        // back to plain "all" — always send what the officer picked.
        target_value: notifTarget !== "all" ? notifTargetValue : undefined,
      });
      setNotifTitle("");
      setNotifMessage("");
      setNotifTargetValue("");
      setNotifResult(result.detail);
      setNotifSent(true);
      setTimeout(() => setNotifSent(false), 5000);
      onSent();
    } catch (err) {
      console.error(err);
      // Never swallow failures: an officer who sees nothing happen must be
      // told why (validation, session expiry, rate limit, server error).
      setNotifError(apiErrorMessage(err, "Failed to send notification. Please try again."));
    } finally {
      setNotifSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Send Form */}
      <div className="bg-surface-raised border border-line rounded-2xl p-6">
        <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
          📤 Send Push Notification to Workers
        </h2>
        {notifSent && (
          <div className="border border-emerald-200 bg-emerald-50 rounded-xl px-4 py-3 text-emerald-700 dark:text-emerald-300 text-sm mb-4">
            ✅ {notifResult || "Notification sent successfully!"}
          </div>
        )}
        {notifError && (
          <div
            className="border border-rose-200 bg-rose-50 rounded-xl px-4 py-3 text-rose-700 dark:text-rose-300 text-sm mb-4"
            role="alert"
          >
            ⚠️ {notifError}
          </div>
        )}
        <form onSubmit={handleSendNotification} className="space-y-4">
          <div>
            <label htmlFor="notif-title" className="block text-sm text-ink-secondary mb-1">
              Title
            </label>
            <input
              id="notif-title"
              type="text"
              value={notifTitle}
              onChange={(e) => setNotifTitle(e.target.value)}
              placeholder="e.g. Important Labour Policy Update"
              required
              minLength={5}
              maxLength={200}
              className="w-full input-field"
            />
          </div>
          <div>
            <label htmlFor="notif-message" className="block text-sm text-ink-secondary mb-1">
              Message
            </label>
            <textarea
              id="notif-message"
              value={notifMessage}
              onChange={(e) => setNotifMessage(e.target.value)}
              placeholder="Detailed notification message for workers..."
              required
              minLength={10}
              maxLength={2000}
              rows={3}
              className="w-full input-field"
            />
            <p className="text-xs text-ink-muted mt-1">
              Minimum 5 characters for the title and 10 for the message.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="notif-priority" className="block text-sm text-ink-secondary mb-1">
                Priority
              </label>
              <select
                id="notif-priority"
                value={notifPriority}
                onChange={(e) => setNotifPriority(e.target.value)}
                className="w-full input-field"
              >
                <option value="low">🟢 Low</option>
                <option value="medium">🟡 Medium</option>
                <option value="high">🟠 High</option>
                <option value="urgent">🔴 Urgent</option>
              </select>
            </div>
            <div>
              <label htmlFor="notif-target" className="block text-sm text-ink-secondary mb-1">
                Target
              </label>
              <select
                id="notif-target"
                value={notifTarget}
                onChange={(e) => setNotifTarget(e.target.value)}
                className="w-full input-field"
              >
                <option value="all">All Workers</option>
                <option value="by_state">By State</option>
                <option value="by_district">By District</option>
                <option value="by_occupation">By Occupation</option>
                <option value="specific_workers">Specific Workers</option>
              </select>
            </div>
          </div>
          {notifTarget !== "all" && (
            <div>
              <label className="block text-sm text-ink-secondary mb-1">
                {notifTarget === "specific_workers"
                  ? "Worker IDs (comma-separated)"
                  : notifTarget === "by_state"
                    ? "State name"
                    : notifTarget === "by_district"
                      ? "District name"
                      : "Occupation"}
              </label>
              <input
                type="text"
                value={notifTargetValue}
                onChange={(e) => setNotifTargetValue(e.target.value)}
                placeholder={
                  notifTarget === "specific_workers"
                    ? "e.g. 3, 7, 12"
                    : notifTarget === "by_state"
                      ? "e.g. Kerala"
                      : notifTarget === "by_district"
                        ? "e.g. Ernakulam"
                        : "e.g. construction"
                }
                required
                className="w-full input-field"
              />
            </div>
          )}
          <button
            type="submit"
            disabled={notifSending || !notifTitle || !notifMessage}
            className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold px-6 py-3 rounded-xl shadow-lg hover:shadow-xl transition disabled:opacity-50 active:scale-[0.98]"
          >
            {notifSending ? "Sending..." : "📤 Send Notification"}
          </button>
        </form>
      </div>

      {/* Sent Notifications */}
      <div>
        <h3 className="text-lg font-bold mb-3">📋 Sent Notifications</h3>
        {notifications.length === 0 ? (
          <p className="text-ink-muted text-center py-4">No notifications sent yet</p>
        ) : (
          <div className="space-y-3">
            {notifications.map((n) => (
              <div key={n.id} className="bg-surface-raised border border-line rounded-xl p-4">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <h4 className="font-medium">{n.title}</h4>
                    <p className="text-ink-muted text-sm mt-1">{n.body}</p>
                    <p className="text-ink-muted text-xs mt-2">
                      By {n.sender_name} ({n.department}) •{" "}
                      {n.created_at ? new Date(n.created_at).toLocaleString() : "-"} • Target:{" "}
                      {n.target}
                      {n.target_value && ` (${n.target_value})`}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-1 rounded-full text-xs font-medium ${
                      n.priority === "urgent"
                        ? "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-200"
                        : n.priority === "high"
                          ? "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-200"
                          : n.priority === "medium"
                            ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-200"
                            : "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200"
                    }`}
                  >
                    {n.priority}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
