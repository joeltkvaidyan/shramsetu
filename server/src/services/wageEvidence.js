/**
 * Wage evidence sheet.
 *
 * The wage-theft evidence problem is not "workers file nothing"; it is that a
 * worker arrives at the labour office with a story and no dates, amounts or
 * corroboration. The diary already holds those facts, so this module turns them
 * into one page a worker can print or send, grouped by employer, with each day
 * labelled by what actually backs it:
 *
 *   - `employer_confirmed` / `mutual` → the employer's own record corroborates
 *     the day, and the slip number is cited when a Form V slip exists;
 *   - `worker_reported` → only the worker's account, said plainly.
 *
 * It never computes a legal entitlement, never says a claim will succeed, and
 * never fills a field the platform does not hold. The `limitations` codes exist
 * so the UI can say that in the worker's language instead of hoping the reader
 * infers it from a footnote.
 *
 * Pure functions only: the route does the querying, these do the arithmetic, so
 * the grouping and totals are unit-testable without a database.
 */
const DEFAULT_EVIDENCE_DAYS = 90;
const MAX_EVIDENCE_DAYS = 366;

const DAY_MS = 86_400_000;

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const dayISO = (value) => (value ? new Date(value).toISOString().slice(0, 10) : null);

function parseDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return null;
  const t = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isNaN(t) ? null : new Date(t);
}

/**
 * Resolve ?from / ?to into a UTC day range. Defaults to the last 90 days — the
 * same window the diary summary uses, so the sheet and the dashboard agree.
 * Returns `{ error }` for anything a worker could not read back as a period.
 */
export function resolveEvidenceRange(query = {}, now = new Date()) {
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  const fromInput = query.from;
  const toInput = query.to;

  const parsedTo = toInput ? parseDay(toInput) : null;
  if (toInput && !parsedTo) return { error: "to must be YYYY-MM-DD" };

  const parsedFrom = fromInput ? parseDay(fromInput) : null;
  if (fromInput && !parsedFrom) return { error: "from must be YYYY-MM-DD" };

  const to = parsedTo ?? today;
  const from = parsedFrom ?? new Date(to.getTime() - DEFAULT_EVIDENCE_DAYS * DAY_MS);

  if (from.getTime() > to.getTime()) {
    return { error: "from must be on or before to" };
  }

  const days = Math.round((to.getTime() - from.getTime()) / DAY_MS) + 1;
  if (days > MAX_EVIDENCE_DAYS) {
    return { error: `the range cannot be longer than ${MAX_EVIDENCE_DAYS} days` };
  }

  return {
    from,
    // The query uses a half-open window, so a day's own timestamp is included.
    toExclusive: new Date(to.getTime() + DAY_MS),
    to,
    days,
  };
}

/**
 * Build the sheet from the worker's own entries.
 *
 * `entries` are plain rows (WageEntry.toJSON()); `slips` are issued slips on any
 * of those days. Days that are fully paid are not claims and are left out — the
 * sheet is a list of money still owed, not a work history.
 */
export function buildWageEvidence({
  entries = [],
  slips = [],
  slipRequests = [],
  worker = {},
  range,
  now = new Date(),
}) {
  const slipByEngagement = new Map();
  for (const slip of slips) {
    if (slip?.engagement_id) slipByEngagement.set(String(slip.engagement_id), slip.slip_number);
  }
  const requestByEngagement = new Map();
  for (const request of slipRequests) {
    if (request?.engagement_id) {
      requestByEngagement.set(String(request.engagement_id), request.status);
    }
  }

  const claims = [];
  // Paid days are not money owed, so they never enter the claim. But a paid,
  // employer-confirmed day with no Form V slip is an evidence gap the worker
  // can close — and it is the only state in which a slip can be requested at
  // all, since the slip route requires a payment to evidence.
  const paidWithoutSlip = [];

  for (const entry of entries) {
    const agreed = round2(entry.agreed_amount);
    const paid = round2(entry.paid_amount);
    const owed = round2(Math.max(0, agreed - paid));
    const confirmed = (entry.source ?? "worker_reported") !== "worker_reported";

    if (owed <= 0) {
      const slipNumber = entry.engagement_id
        ? slipByEngagement.get(String(entry.engagement_id)) ?? null
        : null;
      if (entry.engagement_id && !slipNumber && entry.payment_status === "paid") {
        paidWithoutSlip.push({
          date: dayISO(entry.work_date),
          employer_name: entry.employer_name ?? null,
          agreed,
          paid,
          owed: 0,
          confirmed,
          engagement_id: entry.engagement_id,
          wage_slip_number: null,
          slip_request_status:
            requestByEngagement.get(String(entry.engagement_id)) ?? null,
        });
      }
      continue;
    }

    claims.push({
      date: dayISO(entry.work_date),
      employer_name: entry.employer_name ?? null,
      agreed,
      paid,
      owed,
      confirmed,
      // The id is needed for the one action a row can offer: ask the employer
      // for the missing slip. Ownership is re-checked on that route.
      engagement_id: entry.engagement_id ?? null,
      wage_slip_number: entry.engagement_id
        ? slipByEngagement.get(String(entry.engagement_id)) ?? null
        : null,
      slip_request_status: entry.engagement_id
        ? requestByEngagement.get(String(entry.engagement_id)) ?? null
        : null,
    });
  }

  // Oldest first: a claim reads as a chronology, and the earliest unpaid day is
  // usually the one the limitation clock is running on.
  claims.sort(
    (a, b) => a.date.localeCompare(b.date) || String(a.employer_name ?? "").localeCompare(String(b.employer_name ?? ""))
  );

  const groups = new Map();
  for (const claim of claims) {
    const key = claim.employer_name ?? "";
    let group = groups.get(key);
    if (!group) {
      group = {
        name: claim.employer_name,
        days: 0,
        agreed: 0,
        paid: 0,
        owed: 0,
        confirmed_days: 0,
        self_reported_days: 0,
        entries: [],
      };
      groups.set(key, group);
    }
    group.days += 1;
    group.agreed = round2(group.agreed + claim.agreed);
    group.paid = round2(group.paid + claim.paid);
    group.owed = round2(group.owed + claim.owed);
    if (claim.confirmed) group.confirmed_days += 1;
    else group.self_reported_days += 1;
    group.entries.push(claim);
  }

  const by_employer = [...groups.values()].sort((a, b) =>
    String(a.name ?? "").localeCompare(String(b.name ?? ""))
  );

  const total = (key) => round2(by_employer.reduce((sum, g) => sum + g[key], 0));
  const confirmedDays = by_employer.reduce((n, g) => n + g.confirmed_days, 0);
  const selfDays = by_employer.reduce((n, g) => n + g.self_reported_days, 0);
  const slipNumbers = new Set(claims.map((c) => c.wage_slip_number).filter(Boolean));

  const limitations = [];
  if (selfDays > 0) limitations.push("self_reported_days");
  if (claims.some((c) => !c.employer_name)) limitations.push("employer_name_missing");
  if (slipNumbers.size === 0) limitations.push("no_wage_slips");
  limitations.push("not_a_legal_finding", "authority_decides");

  return {
    generated_at: now,
    worker: { name: worker.full_name ?? null, code: worker.worker_id ?? null },
    period: {
      from: dayISO(range.from),
      to: dayISO(range.to),
      days: range.days,
    },
    totals: {
      days_claimed: claims.length,
      agreed: total("agreed"),
      paid: total("paid"),
      owed: total("owed"),
      confirmed_days: confirmedDays,
      self_reported_days: selfDays,
    },
    by_employer,
    paid_without_slip: paidWithoutSlip.sort((a, b) => a.date.localeCompare(b.date)),
    limitations,
  };
}
