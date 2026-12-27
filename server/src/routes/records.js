import { Router } from "express";
import mongoose from "mongoose";
import { User } from "../models/User.js";
import { Engagement, WAGE_BASES } from "../models/Engagement.js";
import { retainUntil } from "../models/WageSlip.js";
import { authenticate, requireEmployer, audit } from "../middleware/auth.js";
import { renderMusterHtml, resolveLanguage } from "../services/wageSlipRender.js";
import { parseWorkDate, recordWorkedInWageDiary } from "../services/engagementDiary.js";

const router = Router();

export const MUSTER_SOURCE_NOTE =
  "Form IX attendance-cum-muster roll, built from employer-confirmed engagements " +
  "(Wages (Central) Rules 2026). Columns we do not hold — designation, shift, place of " +
  "work, in/out times, overtime hours and tour details — are left blank rather than filled. " +
  "State rules may differ.";

/** Fields the form has and this platform does not: marked, never invented. */
const ABSENT_FIELDS = [
  "designation",
  "shift",
  "place_of_work",
  "in_out_times",
  "total_ot_hours",
  "tour_details",
  "establishment.address",
  "establishment.registration_number",
];

function monthBounds(raw) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(raw || ""));
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return {
    label: `${m[1]}-${m[2]}`,
    start: new Date(Date.UTC(year, month - 1, 1)),
    end: new Date(Date.UTC(year, month, 1)),
    days: new Date(Date.UTC(year, month, 0)).getUTCDate(),
  };
}

async function buildMusterRoll(employerId, bounds) {
  const employer = await User.findById(employerId).select(
    "business_name full_name current_district current_state"
  );

  // Only days that were actually confirmed as worked. An offer, an acceptance,
  // a no-show or a cancellation is not attendance and must never be counted as a
  // present day on a statutory register.
  const engagements = await Engagement.find({
    employer_account_id: employerId,
    work_date: { $gte: bounds.start, $lt: bounds.end },
    worked_at: { $ne: null },
  }).sort({ work_date: 1 });

  const rows = new Map();
  for (const e of engagements) {
    const key = String(e.worker_id);
    let row = rows.get(key);
    if (!row) {
      row = {
        worker_id: key,
        worker_code: e.worker_code ?? null,
        name: e.worker_name,
        occupation: e.occupation ?? null,
        day_marks: {},
        total_days: 0,
      };
      rows.set(key, row);
    }
    const day = new Date(e.work_date).getUTCDate();
    row.day_marks[String(day)] = {
      engagement_id: String(e._id),
      status: e.status,
      // Hours are held; in/out clock times are not, so the mark is "present"
      // plus whatever quantity we actually recorded.
      hours: e.hours ?? null,
      units: e.units ?? null,
    };
    row.total_days += 1;
  }

  const employees = [...rows.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((row, idx) => ({ sl_no: idx + 1, ...row }));

  return {
    establishment: {
      name: employer?.business_name || employer?.full_name || engagements[0]?.employer_name || null,
      address: null,
      registration_number: null,
    },
    employer_locality: {
      district: employer?.current_district ?? null,
      state: employer?.current_state ?? null,
    },
    month: bounds.label,
    days_in_month: bounds.days,
    employees,
    totals: {
      employees: employees.length,
      present_days: employees.reduce((sum, e) => sum + e.total_days, 0),
    },
    absent_fields: ABSENT_FIELDS,
    form_source_note: MUSTER_SOURCE_NOTE,
    retain_until: retainUntil(bounds.start),
    generated_at: new Date(),
  };
}

// ── Confirm a whole day's attendance in one pass ────────────────────
//
// The per-shift confirmation in routes/engagements.js is precise, and it is
// also the reason the employer-confirmed tier is rare in the real world: no
// payroll clerk confirms forty individual shifts one at a time. A supervisor
// keeps one attendance sheet for the day.
//
// This endpoint accepts that sheet — one work date, many workers — and writes
// the same records the individual path would: an engagement per worker in
// `worked` status, and the matching wage-diary day. It never overwrites an
// existing engagement (a duplicate is reported, not silently merged), and it
// never invents terms: every worker needs a wage basis and rate, and those are
// recorded as the employer's declaration, not as a government-verified wage.
router.post("/muster-roll/confirm", authenticate, requireEmployer, async (req, res) => {
  try {
    const workDate = parseWorkDate(req.body?.work_date);
    if (!workDate) {
      return res.status(422).json({ detail: "work_date must be YYYY-MM-DD", code: "invalid_date" });
    }
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    if (workDate > today) {
      return res.status(422).json({
        detail: "Attendance cannot be confirmed for a future date.",
        code: "future_date",
      });
    }

    const rows = Array.isArray(req.body?.workers) ? req.body.workers.slice(0, 100) : [];
    if (rows.length === 0) {
      return res.status(422).json({ detail: "workers must list at least one entry", code: "no_workers" });
    }

    const employer = await User.findById(req.userId);
    if (!employer) return res.status(401).json({ detail: "Sign in again." });
    const employerName = employer.business_name || employer.full_name;

    const results = [];
    let created = 0;
    let skipped = 0;

    for (const row of rows) {
      const workerId = String(row?.worker_id || "");
      const basis = String(row?.wage_basis || "day");
      const rate = Number(row?.agreed_wage);
      const label = workerId || "(missing worker)";

      if (!mongoose.isValidObjectId(workerId)) {
        results.push({ worker_id: label, status: "skipped", reason: "invalid_worker" });
        skipped += 1;
        continue;
      }
      if (!WAGE_BASES.includes(basis)) {
        results.push({ worker_id: workerId, status: "skipped", reason: "invalid_wage_basis" });
        skipped += 1;
        continue;
      }
      if (!Number.isFinite(rate) || rate < 0) {
        results.push({ worker_id: workerId, status: "skipped", reason: "invalid_agreed_wage" });
        skipped += 1;
        continue;
      }

      const worker = await User.findById(workerId).select("role full_name worker_id occupation is_active");
      if (!worker || worker.role !== "worker" || worker.is_active === false) {
        results.push({ worker_id: workerId, status: "skipped", reason: "not_an_active_worker" });
        skipped += 1;
        continue;
      }

      const existing = await Engagement.findOne({
        employer_account_id: employer._id,
        worker_id: worker._id,
        work_date: workDate,
      }).select("_id status");
      if (existing) {
        results.push({
          worker_id: String(worker._id),
          status: "skipped",
          reason: "already_recorded",
          engagement_id: String(existing._id),
        });
        skipped += 1;
        continue;
      }

      const engagement = await Engagement.create({
        employer_account_id: employer._id,
        employer_name: employerName,
        worker_id: worker._id,
        worker_code: worker.worker_id ?? null,
        worker_name: worker.full_name,
        occupation: worker.occupation ?? null,
        work_date: workDate,
        wage_basis: basis,
        agreed_wage: rate,
        hours: row?.hours !== undefined && row?.hours !== "" ? Number(row.hours) : null,
        units: row?.units !== undefined && row?.units !== "" ? Number(row.units) : null,
        status: "worked",
        offered_at: new Date(),
        accepted_at: null,
        worked_at: new Date(),
        employer_confirmed_at: new Date(),
        note: "Recorded on the employer's attendance sheet.",
      });

      const synced = await recordWorkedInWageDiary(engagement, new Date());
      if (synced.conflict) {
        // The worker already has that day recorded against another employer.
        // Undo this engagement so no half-recorded day is left behind.
        await engagement.deleteOne().catch(() => {});
        results.push({ worker_id: String(worker._id), status: "skipped", reason: "wage_entry_conflict" });
        skipped += 1;
        continue;
      }

      created += 1;
      results.push({
        worker_id: String(worker._id),
        status: "recorded",
        engagement_id: String(engagement._id),
      });
    }

    await audit({
      actorRole: "employer",
      actorIdentifier: String(employer._id),
      action: "muster_roll.confirmed",
      resourceType: "muster_roll",
      resourceId: workDate.toISOString().slice(0, 10),
      ip: req.ip,
      success: true,
    });

    res.status(created > 0 ? 201 : 200).json({
      work_date: workDate.toISOString().slice(0, 10),
      recorded: created,
      skipped,
      results,
      notice:
        "Each recorded day is an employer declaration written into the worker's wage diary. It is not a government verification of the wage, and a day already recorded by another employer is never overwritten.",
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({
        detail: "One of these workers already has an engagement on that date. Nothing was written for the rest; retry without them.",
        code: "engagement_exists",
      });
    }
    console.error("[records/muster-roll/confirm]", err);
    res.status(500).json({ detail: "Could not record the attendance sheet." });
  }
});

// ── JSON view ────────────────────────────────────────────────────────
router.get("/muster-roll", authenticate, requireEmployer, async (req, res) => {
  try {
    const bounds = monthBounds(req.query.month);
    if (!bounds) {
      return res.status(422).json({
        detail: "month must be YYYY-MM",
        code: "invalid_month",
      });
    }
    const roll = await buildMusterRoll(req.userId, bounds);

    await audit({
      actorRole: "employer",
      actorIdentifier: String(req.userId),
      action: "muster_roll.viewed",
      resourceType: "muster_roll",
      resourceId: bounds.label,
      ip: req.ip,
      success: true,
    });

    res.json({ muster_roll: roll });
  } catch (err) {
    console.error("[records/muster-roll]", err);
    res.status(500).json({ detail: "Could not build the muster roll." });
  }
});

// ── Printable HTML ───────────────────────────────────────────────────
router.get("/muster-roll/print", authenticate, requireEmployer, async (req, res) => {
  try {
    const bounds = monthBounds(req.query.month);
    if (!bounds) {
      return res.status(422).json({ detail: "month must be YYYY-MM", code: "invalid_month" });
    }
    const roll = await buildMusterRoll(req.userId, bounds);
    const language = resolveLanguage(req.query.language);
    res.type("html").send(renderMusterHtml(roll, language));
  } catch (err) {
    console.error("[records/muster-roll/print]", err);
    res.status(500).json({ detail: "Could not render the muster roll." });
  }
});

export default router;
