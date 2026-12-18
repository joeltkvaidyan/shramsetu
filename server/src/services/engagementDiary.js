import { WageEntry } from "../models/WageEntry.js";

/**
 * The wage-diary write that an employer's "this shift was worked" confirmation
 * performs. Extracted from routes/engagements.js so the batch muster-roll
 * confirmation writes the diary through exactly the same rules — one shared
 * path means the two ways of confirming a day cannot drift apart.
 */

/** UTC calendar day → [start, end), the same convention WageEntry uses. */
export function dayBounds(workDate) {
  const start = new Date(workDate);
  return { start, end: new Date(start.getTime() + 86_400_000) };
}

export function parseWorkDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return null;
  const t = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isNaN(t) ? null : new Date(t);
}

/** paid / partial / unpaid from money alone — never from a client field. */
export function paymentStatusFor(paidAmount, agreedAmount) {
  const paid = Number(paidAmount) || 0;
  const agreed = Number(agreedAmount) || 0;
  if (paid <= 0) return "unpaid";
  return paid >= agreed ? "paid" : "partial";
}

/**
 * Write the employer's confirmation into the worker's wage diary.
 *
 *  1. No entry for that day → create one, already employer-confirmed.
 *  2. An entry the worker self-reported → upgrade it in place. The employer's
 *     agreed figure replaces the self-reported amount because it is the figure
 *     both sides confirmed; money already recorded as RECEIVED is never
 *     reduced. Provenance becomes "mutual".
 *  3. An entry already marked fully paid → the paid-day lock wins. Provenance is
 *     attached and nothing else is touched.
 *
 * Returns { conflict: true } when the day already belongs to a DIFFERENT
 * engagement, so a second employer cannot silently hijack another's record.
 */
export async function recordWorkedInWageDiary(engagement, now) {
  const expected = engagement.expectedAmount();
  const { start, end } = dayBounds(engagement.work_date);

  const existing = await WageEntry.findOne({
    worker_id: engagement.worker_id,
    work_date: { $gte: start, $lt: end },
  });

  if (
    existing &&
    existing.engagement_id &&
    String(existing.engagement_id) !== String(engagement._id)
  ) {
    return { conflict: true };
  }

  if (existing) {
    const wasPaid = existing.payment_status === "paid";

    existing.engagement_id = engagement._id;
    existing.employer_account_id = engagement.employer_account_id;
    existing.confirmed_at = now;
    existing.source = "mutual";

    if (!wasPaid) {
      existing.employer_name = engagement.employer_name;
      existing.agreed_amount = expected;
      existing.payment_status = paymentStatusFor(existing.paid_amount, existing.agreed_amount);
    }

    await existing.save();
    return { entry: existing, locked: wasPaid };
  }

  const created = await WageEntry.create({
    worker_id: engagement.worker_id,
    work_date: engagement.work_date,
    employer_name: engagement.employer_name,
    agreed_amount: expected,
    paid_amount: 0,
    payment_status: "unpaid",
    engagement_id: engagement._id,
    employer_account_id: engagement.employer_account_id,
    source: "employer_confirmed",
    confirmed_at: now,
  });

  return { entry: created, created: true };
}
