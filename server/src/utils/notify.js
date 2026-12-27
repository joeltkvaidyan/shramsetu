/**
 * Notify a worker that something happened to their own record.
 *
 * Until this existed, the only notifications a worker could receive were a
 * labour office's broadcast and the insurance-expiry sweep. Everything else —
 * a complaint moving to `resolved`, an SLA breach escalating to the district or
 * state office, a wage slip being issued or declined, a policy being verified,
 * an application being shortlisted, an employer offering a shift — was written
 * to MongoDB and never announced. The worker had to log in and go looking, which
 * is exactly the "registered but never reached" failure this platform exists to
 * reverse.
 *
 * Design rules:
 *  - The in-app row is written first and is the source of truth; an SMS is a
 *    best-effort copy on top of it. A gateway failure never rolls back the
 *    notification and never fails the request that caused it.
 *  - SMS is opt-in per deployment (SMS_NOTIFY_EVENTS) because every message
 *    costs money, and per event (the caller passes `sms: true` only for things
 *    a worker must not miss: an SLA breach, a resolved complaint, money).
 *  - Nothing here throws. A notification is important; it is not important
 *    enough to break the action it describes.
 */
import { PushNotification, WorkerNotification } from "../models/Notification.js";
import { User } from "../models/User.js";
import { config } from "../config.js";
import { canSendText, sendText } from "../services/smsAdapter.js";

function smsBody(title, body) {
  const text = `${title} — ${body}`.replace(/\s+/g, " ").trim();
  return `${text.slice(0, 300)}${text.length > 300 ? "…" : ""} (ShramSetu)`;
}

/**
 * @param {object} input
 * @param {string|import("mongoose").Types.ObjectId} input.workerId
 * @param {string} input.title
 * @param {string} input.body
 * @param {"low"|"medium"|"high"|"urgent"} [input.priority]
 * @param {string} [input.event] machine-readable kind, for the ops view
 * @param {boolean} [input.sms] additionally text it (subject to deployment opt-in)
 * @returns {Promise<{id: string, sms: Promise<string>} | null>}
 */
export async function notifyWorker({
  workerId,
  title,
  body,
  priority = "medium",
  department = "general",
  senderName = "ShramSetu",
  event = null,
  sms = false,
}) {
  try {
    if (!workerId || !title || !body) return null;

    const pn = await PushNotification.create({
      title: String(title).slice(0, 200),
      body: String(body).slice(0, 2000),
      priority,
      department,
      sender_name: senderName,
      target: "direct",
      is_broadcast: false,
      sent_count: 1,
      event,
    });
    await WorkerNotification.create({ notification_id: pn._id, worker_id: workerId });

    // Fire-and-forget the SMS copy. Returning the promise lets a test (or a
    // script) await the real delivery outcome without holding up a request.
    const smsResult = (async () => {
      if (!sms) return "skipped";
      if (!config.sms.notifyEvents) return "disabled";
      if (!canSendText()) return "unsupported";
      try {
        const worker = await User.findById(workerId).select("mobile_number is_active").lean();
        if (!worker?.mobile_number || worker.is_active === false) return "no_recipient";
        await sendText(worker.mobile_number, smsBody(title, body));
        return "sent";
      } catch (err) {
        console.warn("[notify] SMS copy failed:", err.message);
        return "failed";
      }
    })();

    return { id: String(pn._id), sms: smsResult };
  } catch (err) {
    console.warn("[notify] in-app notification failed:", err.message);
    return null;
  }
}

/** Convenience for the grievance lifecycle: the wording lives with the event. */
export async function notifyGrievanceEvent(grievance, { title, body, priority, sms = false, event }) {
  if (!grievance?.owner_id) return null;
  const ref = grievance.complaint_number ? `Complaint ${grievance.complaint_number}: ` : "";
  return notifyWorker({
    workerId: grievance.owner_id,
    title,
    body: `${ref}${body}`,
    priority,
    department: "labour",
    event,
    sms,
  });
}
