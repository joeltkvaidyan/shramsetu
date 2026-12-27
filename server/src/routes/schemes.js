import { Router } from "express";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import multer from "multer";
import mongoose from "mongoose";
import {
  SchemeCategory,
  GovernmentScheme,
  SchemeEligibilityRule,
  WorkerSchemeRecommendation,
  WorkerSavedScheme,
  SchemeApplication,
  SchemeStatusHistory,
  SchemeDocument,
  OfficialSchemeLink,
  SchemeInformationUpdate,
  SchemeAssistanceRequest,
  SCHEME_LEVELS,
  APPLICATION_STATUSES,
  RULE_FIELDS,
  RULE_OPERATORS,
} from "../models/Scheme.js";
import {
  normaliseAnswers,
  evaluateScheme,
  ELIGIBILITY_PRIORITY,
} from "../services/eligibility.js";
import { authenticate, requireWorker, requireGovernment, audit } from "../middleware/auth.js";
import { User } from "../models/User.js";
import { workerScopeFilter } from "../utils/scope.js";
import { config } from "../config.js";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024 },
});

const isId = (v) => mongoose.isValidObjectId(String(v || ""));
const fail = (res, err, msg) => {
  console.error("[schemes]", err);
  res.status(500).json({ detail: msg });
};

// ── Serialisers ──────────────────────────────────────────────────────
function schemeJSON(s, extra = {}) {
  return {
    id: String(s._id),
    slug: s.slug,
    name: s.name,
    short_name: s.short_name,
    level: s.level,
    department: s.department,
    category_slug: s.category_slug,
    description: s.description,
    benefits: s.benefits || [],
    eligibility_summary: s.eligibility_summary,
    age_min: s.age_min ?? null,
    age_max: s.age_max ?? null,
    income_max_monthly: s.income_max_monthly ?? null,
    required_documents: s.required_documents || [],
    application_steps: s.application_steps || [],
    official_website: s.official_website,
    helpline: s.helpline,
    last_verified_at: s.last_verified_at,
    verification_note: s.verification_note ?? null,
    integration_status: s.integration_status || "no_public_api",
    integration_note: s.integration_note ?? null,
    capped_at_possible: Boolean(s.capped_at_possible),
    is_active: s.is_active !== false,
    updated_at: s.updatedAt,
    ...extra,
  };
}

function ruleJSON(r) {
  return {
    id: String(r._id),
    field: r.field,
    operator: r.operator,
    value: r.value,
    logic: r.logic,
    required: r.required !== false,
    severity: r.severity,
    explanation: r.explanation,
    order: r.order ?? 0,
    is_active: r.is_active !== false,
  };
}

function linkJSON(l) {
  return {
    id: String(l._id),
    label: l.label,
    url: l.url,
    kind: l.kind,
    is_primary: Boolean(l.is_primary),
    order: l.order ?? 0,
  };
}

function documentJSON(d) {
  return {
    id: String(d._id),
    title: d.title,
    kind: d.kind,
    url: d.url ?? null,
    has_file: Boolean(d.stored_name),
    original_filename: d.original_filename ?? null,
    content_type: d.content_type ?? null,
    size_bytes: d.size_bytes ?? null,
    created_at: d.createdAt,
  };
}

const STATUS_ORDER = { open: 0, in_progress: 1, resolved: 2 };

// ── Public (authenticated) reads ─────────────────────────────────────

// GET /schemes/categories
router.get("/categories", authenticate, async (_req, res) => {
  try {
    const categories = await SchemeCategory.find({ is_active: true }).sort({ order: 1 }).lean();
    res.json({
      categories: categories.map((c) => ({
        slug: c.slug,
        name: c.name,
        description: c.description,
        icon: c.icon,
      })),
    });
  } catch (err) {
    fail(res, err, "Could not load scheme categories.");
  }
});

// GET /schemes/documents/:docId — download an official document uploaded by an admin
router.get("/documents/:docId", authenticate, async (req, res) => {
  try {
    if (!isId(req.params.docId)) return res.status(404).json({ detail: "Document not found." });
    const doc = await SchemeDocument.findById(req.params.docId).lean();
    if (!doc || doc.is_active === false) {
      return res.status(404).json({ detail: "Document not found." });
    }
    if (!doc.stored_name) {
      return doc.url
        ? res.json({ url: doc.url })
        : res.status(404).json({ detail: "No file is attached to this document." });
    }
    let data;
    try {
      data = await fs.promises.readFile(
        path.join(config.uploadDir, "schemes", path.basename(doc.stored_name)),
      );
    } catch {
      return res.status(404).json({ detail: "The document file is not available." });
    }
    res.set("Cache-Control", "private, max-age=300");
    res.type(doc.content_type || "application/octet-stream").send(data);
  } catch (err) {
    fail(res, err, "Could not load the document.");
  }
});

// GET /schemes — list active schemes with optional search / level / category
router.get("/", authenticate, async (req, res) => {
  try {
    const search = String(req.query.search || "").trim().slice(0, 80);
    const level = String(req.query.level || "").trim();
    const category = String(req.query.category || "").trim();
    const filter = { is_active: true };
    if (SCHEME_LEVELS.includes(level)) filter.level = level;
    if (category) filter.category_slug = category;
    if (search) {
      const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ name: rx }, { short_name: rx }, { description: rx }, { department: rx }];
    }
    const schemes = await GovernmentScheme.find(filter).sort({ level: 1, name: 1 }).lean();

    let savedIds = new Set();
    let recommendationByScheme = new Map();
    if (req.userRole === "worker") {
      const [saved, recs] = await Promise.all([
        WorkerSavedScheme.find({ worker_id: req.userId }).select("scheme_id").lean(),
        WorkerSchemeRecommendation.find({ worker_id: req.userId }).lean(),
      ]);
      savedIds = new Set(saved.map((s) => String(s.scheme_id)));
      recommendationByScheme = new Map(recs.map((r) => [String(r.scheme_id), r]));
    }

    res.json({
      schemes: schemes.map((s) => {
        const rec = recommendationByScheme.get(String(s._id));
        return schemeJSON(s, {
          saved: savedIds.has(String(s._id)),
          ...(rec
            ? {
                recommendation: {
                  status: rec.status,
                  reasons: rec.reasons || [],
                  warnings: rec.warnings || [],
                  generated_at: rec.generated_at,
                },
              }
            : {}),
        });
      }),
    });
  } catch (err) {
    fail(res, err, "Could not load schemes.");
  }
});

// ── Saved schemes ────────────────────────────────────────────────────
router.get("/saved", authenticate, requireWorker, async (req, res) => {
  try {
    const saved = await WorkerSavedScheme.find({ worker_id: req.userId }).sort({ createdAt: -1 }).lean();
    const ids = saved.map((s) => s.scheme_id);
    const schemes = await GovernmentScheme.find({ _id: { $in: ids }, is_active: true }).lean();
    const byId = new Map(schemes.map((s) => [String(s._id), s]));
    res.json({
      schemes: ids.map((id) => byId.get(String(id))).filter(Boolean).map((s) => schemeJSON(s, { saved: true })),
    });
  } catch (err) {
    fail(res, err, "Could not load saved schemes.");
  }
});

// GET /schemes/:slug — full scheme detail
router.get("/:slug", authenticate, async (req, res) => {
  try {
    const scheme = await GovernmentScheme.findOne({ slug: String(req.params.slug).toLowerCase() }).lean();
    if (!scheme) return res.status(404).json({ detail: "Scheme not found." });
    if (scheme.is_active === false && req.userRole !== "government" && req.userRole !== "superadmin") {
      return res.status(404).json({ detail: "Scheme not found." });
    }
    const [rules, links, documents] = await Promise.all([
      SchemeEligibilityRule.find({ scheme_id: scheme._id, is_active: true }).sort({ order: 1 }).lean(),
      OfficialSchemeLink.find({ scheme_id: scheme._id }).sort({ order: 1 }).lean(),
      SchemeDocument.find({ scheme_id: scheme._id, is_active: true }).sort({ createdAt: -1 }).lean(),
    ]);

    const extra = {};
    if (req.userRole === "worker") {
      const [saved, rec, app] = await Promise.all([
        WorkerSavedScheme.exists({ worker_id: req.userId, scheme_id: scheme._id }),
        WorkerSchemeRecommendation.findOne({ worker_id: req.userId, scheme_id: scheme._id }).lean(),
        SchemeApplication.findOne({ worker_id: req.userId, scheme_id: scheme._id }).lean(),
      ]);
      extra.saved = Boolean(saved);
      if (rec) {
        extra.recommendation = {
          status: rec.status,
          reasons: rec.reasons || [],
          warnings: rec.warnings || [],
          generated_at: rec.generated_at,
        };
      }
      if (app) {
        extra.application = {
          id: String(app._id),
          status: app.status,
          current_step: app.current_step,
          checklist: app.checklist,
          reference_number: app.reference_number,
          applied_on: app.applied_on,
          worker_notes: app.worker_notes,
          updated_at: app.updatedAt,
        };
      }
    }

    res.json({
      scheme: schemeJSON(scheme, extra),
      rules: rules.map(ruleJSON),
      links: links.map(linkJSON),
      documents: documents.map(documentJSON),
    });
  } catch (err) {
    fail(res, err, "Could not load the scheme.");
  }
});

// ── Save / unsave ────────────────────────────────────────────────────
router.post("/:id/save", authenticate, requireWorker, async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ detail: "Scheme not found." });
    const scheme = await GovernmentScheme.findOne({ _id: req.params.id, is_active: true }).select("_id").lean();
    if (!scheme) return res.status(404).json({ detail: "Scheme not found." });
    await WorkerSavedScheme.updateOne(
      { worker_id: req.userId, scheme_id: scheme._id },
      { $setOnInsert: { worker_id: req.userId, scheme_id: scheme._id } },
      { upsert: true },
    );
    res.json({ saved: true });
  } catch (err) {
    fail(res, err, "Could not save the scheme.");
  }
});

router.delete("/:id/save", authenticate, requireWorker, async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ detail: "Scheme not found." });
    await WorkerSavedScheme.deleteOne({ worker_id: req.userId, scheme_id: req.params.id });
    res.json({ saved: false });
  } catch (err) {
    fail(res, err, "Could not remove the saved scheme.");
  }
});

// ── Eligibility checker ──────────────────────────────────────────────
// POST /schemes/eligibility  { answers }
router.post("/eligibility", authenticate, requireWorker, async (req, res) => {
  try {
    const { ok, answers, errors } = normaliseAnswers(req.body?.answers ?? req.body);
    if (!ok) return res.status(422).json({ detail: errors.join("; ") });

    const [schemes, rules] = await Promise.all([
      GovernmentScheme.find({ is_active: true }).sort({ level: 1, name: 1 }).lean(),
      SchemeEligibilityRule.find({ is_active: true }).sort({ order: 1 }).lean(),
    ]);
    const rulesByScheme = new Map();
    for (const r of rules) {
      const key = String(r.scheme_id);
      if (!rulesByScheme.has(key)) rulesByScheme.set(key, []);
      rulesByScheme.get(key).push(r);
    }

    const now = new Date();
    const results = [];
    for (const scheme of schemes) {
      const verdict = evaluateScheme(scheme, rulesByScheme.get(String(scheme._id)) || [], answers);
      await WorkerSchemeRecommendation.updateOne(
        { worker_id: req.userId, scheme_id: scheme._id },
        {
          $set: {
            status: verdict.status,
            reasons: verdict.reasons,
            warnings: verdict.warnings,
            answers,
            generated_at: now,
          },
        },
        { upsert: true },
      );
      results.push({
        scheme_id: String(scheme._id),
        slug: scheme.slug,
        name: scheme.name,
        short_name: scheme.short_name,
        level: scheme.level,
        category_slug: scheme.category_slug,
        status: verdict.status,
        status_label: verdict.label,
        reasons: verdict.reasons,
        warnings: verdict.warnings,
        last_verified_at: scheme.last_verified_at,
      });
    }
    results.sort(
      (a, b) =>
        (ELIGIBILITY_PRIORITY[a.status] ?? 9) - (ELIGIBILITY_PRIORITY[b.status] ?? 9) ||
        a.name.localeCompare(b.name),
    );

    res.json({
      checked_at: now,
      disclaimer:
        "This is an indication based on the rules stored for each scheme. It is not a government decision and does not guarantee approval.",
      results,
    });
  } catch (err) {
    fail(res, err, "Could not check eligibility.");
  }
});

// GET /schemes/recommendations/mine — last saved eligibility results
router.get("/recommendations/mine", authenticate, requireWorker, async (req, res) => {
  try {
    const recs = await WorkerSchemeRecommendation.find({ worker_id: req.userId }).lean();
    const schemeIds = recs.map((r) => r.scheme_id);
    const schemes = await GovernmentScheme.find({ _id: { $in: schemeIds }, is_active: true }).lean();
    const byId = new Map(schemes.map((s) => [String(s._id), s]));
    const results = recs
      .map((r) => {
        const s = byId.get(String(r.scheme_id));
        if (!s) return null;
        return {
          scheme_id: String(s._id),
          slug: s.slug,
          name: s.name,
          short_name: s.short_name,
          level: s.level,
          category_slug: s.category_slug,
          status: r.status,
          reasons: r.reasons || [],
          warnings: r.warnings || [],
          generated_at: r.generated_at,
          last_verified_at: s.last_verified_at,
        };
      })
      .filter(Boolean)
      .sort(
        (a, b) =>
          (ELIGIBILITY_PRIORITY[a.status] ?? 9) - (ELIGIBILITY_PRIORITY[b.status] ?? 9) ||
          a.name.localeCompare(b.name),
      );
    res.json({ results, checked_at: results[0]?.generated_at ?? null });
  } catch (err) {
    fail(res, err, "Could not load your recommendations.");
  }
});

// ── Application assistance & tracking ────────────────────────────────
function applicationJSON(app, scheme) {
  return {
    id: String(app._id),
    scheme_id: String(app.scheme_id),
    status: app.status,
    current_step: app.current_step ?? 0,
    checklist: (app.checklist || []).map((c) => ({ item: c.item, done: Boolean(c.done) })),
    reference_number: app.reference_number ?? null,
    applied_on: app.applied_on ?? null,
    worker_notes: app.worker_notes ?? null,
    created_at: app.createdAt,
    updated_at: app.updatedAt,
    ...(scheme
      ? {
          scheme: {
            id: String(scheme._id),
            slug: scheme.slug,
            name: scheme.name,
            short_name: scheme.short_name,
            level: scheme.level,
            official_website: scheme.official_website,
            helpline: scheme.helpline,
            last_verified_at: scheme.last_verified_at,
            integration_status: scheme.integration_status,
            integration_note: scheme.integration_note,
            application_steps: scheme.application_steps || [],
            required_documents: scheme.required_documents || [],
          },
        }
      : {}),
  };
}

router.get("/applications/mine", authenticate, requireWorker, async (req, res) => {
  try {
    const apps = await SchemeApplication.find({ worker_id: req.userId }).sort({ updatedAt: -1 }).lean();
    const schemes = await GovernmentScheme.find({ _id: { $in: apps.map((a) => a.scheme_id) } }).lean();
    const byId = new Map(schemes.map((s) => [String(s._id), s]));
    res.json({
      applications: apps.map((a) => applicationJSON(a, byId.get(String(a.scheme_id)))),
    });
  } catch (err) {
    fail(res, err, "Could not load your applications.");
  }
});

// POST /schemes/applications  { scheme_id } — start (or fetch) a tracker entry
router.post("/applications", authenticate, requireWorker, async (req, res) => {
  try {
    const schemeId = req.body?.scheme_id;
    if (!isId(schemeId)) return res.status(422).json({ detail: "scheme_id is required" });
    const scheme = await GovernmentScheme.findOne({ _id: schemeId, is_active: true }).lean();
    if (!scheme) return res.status(404).json({ detail: "Scheme not found." });

    let app = await SchemeApplication.findOne({ worker_id: req.userId, scheme_id: scheme._id });
    let created = false;
    if (!app) {
      app = await SchemeApplication.create({
        worker_id: req.userId,
        scheme_id: scheme._id,
        status: "not_started",
        current_step: 0,
        checklist: (scheme.required_documents || []).map((item) => ({ item, done: false })),
      });
      await SchemeStatusHistory.create({
        application_id: app._id,
        worker_id: req.userId,
        scheme_id: scheme._id,
        status: "not_started",
        note: "Application tracker started.",
        changed_by: req.userId,
        changed_by_role: "worker",
      });
      created = true;
    }
    res.status(created ? 201 : 200).json({ application: applicationJSON(app.toObject(), scheme) });
  } catch (err) {
    fail(res, err, "Could not start the application tracker.");
  }
});

// GET /schemes/applications/:id — one application with its status history
router.get("/applications/:id", authenticate, async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ detail: "Application not found." });
    const app = await SchemeApplication.findById(req.params.id).lean();
    if (!app) return res.status(404).json({ detail: "Application not found." });
    const isOwner = String(app.worker_id) === String(req.userId);
    // Officials can view only workers inside their jurisdiction; another
    // worker never can. Out-of-scope rows answer 404 so their existence is
    // not discoverable.
    if (!isOwner) {
      if (req.userRole !== "government") {
        return res.status(404).json({ detail: "Application not found." });
      }
      const official = await User.findById(req.userId).lean();
      const inScope = await User.exists({ _id: app.worker_id, ...workerScopeFilter(official) });
      if (!inScope) return res.status(404).json({ detail: "Application not found." });
    }
    const [scheme, history] = await Promise.all([
      GovernmentScheme.findById(app.scheme_id).lean(),
      SchemeStatusHistory.find({ application_id: app._id }).sort({ createdAt: 1 }).lean(),
    ]);
    res.json({
      application: applicationJSON(app, scheme),
      history: history.map((h) => ({
        id: String(h._id),
        status: h.status,
        note: h.note,
        changed_by_role: h.changed_by_role,
        created_at: h.createdAt,
      })),
    });
  } catch (err) {
    fail(res, err, "Could not load the application.");
  }
});

// PATCH /schemes/applications/:id — worker updates their own progress
router.patch("/applications/:id", authenticate, requireWorker, async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ detail: "Application not found." });
    const app = await SchemeApplication.findOne({ _id: req.params.id, worker_id: req.userId });
    if (!app) return res.status(404).json({ detail: "Application not found." });

    const body = req.body || {};
    const updates = {};
    let statusChanged = false;
    let note = null;

    if (body.status !== undefined) {
      if (!APPLICATION_STATUSES.includes(body.status)) {
        return res.status(422).json({ detail: "status is not valid" });
      }
      if (body.status !== app.status) {
        updates.status = body.status;
        statusChanged = true;
        note =
          typeof body.note === "string" && body.note.trim()
            ? body.note.trim().slice(0, 500)
            : `Worker marked the application as ${body.status.replace(/_/g, " ")}.`;
      }
    }
    if (body.current_step !== undefined) {
      const step = Number(body.current_step);
      if (!Number.isInteger(step) || step < 0 || step > 50) {
        return res.status(422).json({ detail: "current_step must be a whole number" });
      }
      updates.current_step = step;
    }
    if (body.checklist !== undefined) {
      if (!Array.isArray(body.checklist) || body.checklist.length > 50) {
        return res.status(422).json({ detail: "checklist must be a list" });
      }
      updates.checklist = body.checklist.map((c) => ({
        item: String(c?.item ?? "").slice(0, 200),
        done: Boolean(c?.done),
      }));
    }
    if (body.reference_number !== undefined) {
      const ref = body.reference_number === null ? "" : String(body.reference_number).trim();
      if (ref.length > 80) return res.status(422).json({ detail: "reference_number is too long" });
      updates.reference_number = ref || null;
    }
    if (body.applied_on !== undefined) {
      if (body.applied_on === null || body.applied_on === "") {
        updates.applied_on = null;
      } else {
        const dt = new Date(body.applied_on);
        if (Number.isNaN(dt.getTime())) return res.status(422).json({ detail: "applied_on is not a valid date" });
        updates.applied_on = dt;
      }
    }
    if (body.worker_notes !== undefined) {
      const notes = body.worker_notes === null ? "" : String(body.worker_notes).trim();
      if (notes.length > 1000) return res.status(422).json({ detail: "worker_notes is too long" });
      updates.worker_notes = notes || null;
    }

    if (!Object.keys(updates).length) {
      return res.status(422).json({ detail: "No valid fields to update." });
    }
    Object.assign(app, updates);
    await app.save();

    if (statusChanged) {
      await SchemeStatusHistory.create({
        application_id: app._id,
        worker_id: req.userId,
        scheme_id: app.scheme_id,
        status: app.status,
        note,
        changed_by: req.userId,
        changed_by_role: "worker",
      });
    }
    const scheme = await GovernmentScheme.findById(app.scheme_id).lean();
    res.json({ application: applicationJSON(app.toObject(), scheme) });
  } catch (err) {
    fail(res, err, "Could not update the application.");
  }
});

// ── Assistance requests (worker side) ────────────────────────────────
router.get("/assistance/mine", authenticate, requireWorker, async (req, res) => {
  try {
    const rows = await SchemeAssistanceRequest.find({ worker_id: req.userId })
      .sort({ createdAt: -1 })
      .lean();
    const schemes = await GovernmentScheme.find({ _id: { $in: rows.map((r) => r.scheme_id) } }).lean();
    const byId = new Map(schemes.map((s) => [String(s._id), s]));
    res.json({
      requests: rows.map((r) => ({
        id: String(r._id),
        scheme_id: String(r.scheme_id),
        scheme_name: byId.get(String(r.scheme_id))?.name ?? "Scheme",
        scheme_slug: byId.get(String(r.scheme_id))?.slug ?? null,
        message: r.message,
        status: r.status,
        admin_note: r.admin_note ?? null,
        created_at: r.createdAt,
        handled_at: r.handled_at ?? null,
      })),
    });
  } catch (err) {
    fail(res, err, "Could not load your assistance requests.");
  }
});

router.post("/assistance", authenticate, requireWorker, async (req, res) => {
  try {
    const schemeId = req.body?.scheme_id;
    const message = String(req.body?.message || "").trim();
    const lang = String(req.body?.preferred_language || "en").slice(0, 8);
    if (!isId(schemeId)) return res.status(422).json({ detail: "scheme_id is required" });
    if (!message || message.length > 1000) {
      return res.status(422).json({ detail: "message is required (up to 1000 characters)" });
    }
    const scheme = await GovernmentScheme.findOne({ _id: schemeId, is_active: true }).select("_id").lean();
    if (!scheme) return res.status(404).json({ detail: "Scheme not found." });
    const app = await SchemeApplication.findOne({ worker_id: req.userId, scheme_id: scheme._id }).select("_id").lean();
    const created = await SchemeAssistanceRequest.create({
      worker_id: req.userId,
      scheme_id: scheme._id,
      application_id: app?._id ?? null,
      message,
      preferred_language: lang,
    });
    res.status(201).json({
      request: {
        id: String(created._id),
        scheme_id: String(created.scheme_id),
        message: created.message,
        status: created.status,
        created_at: created.createdAt,
      },
    });
  } catch (err) {
    fail(res, err, "Could not send the assistance request.");
  }
});

// ════════════════════════════════════════════════════════════════════
// ADMINISTRATIVE SCHEME MANAGEMENT (government role only)
// ════════════════════════════════════════════════════════════════════
const admin = Router();
admin.use(authenticate, requireGovernment);

const SCHEME_TEXT_FIELDS = {
  name: 160,
  short_name: 80,
  department: 200,
  category_slug: 60,
  description: 4000,
  eligibility_summary: 2000,
  official_website: 300,
  helpline: 200,
  verification_note: 1000,
  integration_note: 500,
};

function parseSchemeBody(body, { partial = false } = {}) {
  const out = {};
  const errors = [];
  const src = body && typeof body === "object" ? body : {};

  const requiredOnCreate = ["name", "level", "department", "category_slug", "description"];
  if (!partial) {
    for (const f of requiredOnCreate) {
      if (!String(src[f] ?? "").trim()) errors.push(`${f} is required`);
    }
  }
  for (const [field, max] of Object.entries(SCHEME_TEXT_FIELDS)) {
    if (src[field] === undefined) continue;
    if (src[field] === null) {
      out[field] = ["official_website", "helpline", "verification_note", "integration_note", "short_name"].includes(field)
        ? null
        : "";
      continue;
    }
    const v = String(src[field]).trim();
    if (v.length > max) errors.push(`${field} is too long (max ${max})`);
    out[field] = v || null;
  }
  if (src.level !== undefined) {
    if (!SCHEME_LEVELS.includes(src.level)) errors.push("level must be central or kerala");
    else out.level = src.level;
  }
  if (src.slug !== undefined && !partial) {
    const slug = String(src.slug || "").trim().toLowerCase();
    if (slug && !/^[a-z0-9-]{2,60}$/.test(slug)) errors.push("slug must use lowercase letters, numbers and hyphens");
    if (slug) out.slug = slug;
  }
  if (src.category_slug !== undefined && out.category_slug && !/^[a-z0-9_]{2,60}$/.test(out.category_slug)) {
    errors.push("category_slug is not valid");
  }
  for (const f of ["age_min", "age_max", "income_max_monthly"]) {
    if (src[f] === undefined) continue;
    if (src[f] === null || src[f] === "") {
      out[f] = null;
    } else {
      const n = Number(src[f]);
      if (!Number.isFinite(n) || n < 0) errors.push(`${f} must be a number`);
      else out[f] = n;
    }
  }
  for (const f of ["benefits", "required_documents", "application_steps"]) {
    if (src[f] === undefined) continue;
    if (!Array.isArray(src[f]) || src[f].length > 40) {
      errors.push(`${f} must be a list`);
      continue;
    }
    out[f] = src[f].map((v) => String(v).trim()).filter(Boolean).map((v) => v.slice(0, 600));
  }
  if (src.capped_at_possible !== undefined) out.capped_at_possible = Boolean(src.capped_at_possible);
  if (src.last_verified_at !== undefined) {
    if (src.last_verified_at === null || src.last_verified_at === "") out.last_verified_at = null;
    else {
      const d = new Date(src.last_verified_at);
      if (Number.isNaN(d.getTime())) errors.push("last_verified_at is not a valid date");
      else out.last_verified_at = d;
    }
  }
  if (src.integration_status !== undefined) {
    if (!["no_public_api", "official_portal_redirect", "api_available"].includes(src.integration_status)) {
      errors.push("integration_status is not valid");
    } else out.integration_status = src.integration_status;
  }
  return { out, errors };
}

function parseRuleList(raw) {
  if (!Array.isArray(raw)) return { errors: ["rules must be a list"] };
  if (raw.length > 40) return { errors: ["too many rules (max 40)"] };
  const errors = [];
  const rules = [];
  raw.forEach((r, i) => {
    if (!r || typeof r !== "object") {
      errors.push(`rule ${i + 1} is not valid`);
      return;
    }
    if (!RULE_FIELDS.includes(r.field)) errors.push(`rule ${i + 1}: field is not valid`);
    if (!RULE_OPERATORS.includes(r.operator)) errors.push(`rule ${i + 1}: operator is not valid`);
    const value = r.value;
    if (r.operator === "in" || r.operator === "not_in") {
      if (!Array.isArray(value) || !value.length) errors.push(`rule ${i + 1}: value must be a non-empty list`);
    } else if (value === undefined || value === null || value === "") {
      errors.push(`rule ${i + 1}: value is required`);
    }
    rules.push({
      field: r.field,
      operator: r.operator,
      value,
      logic: r.logic === "any" ? "any" : "all",
      required: r.required !== false,
      severity: r.severity === "conditional" ? "conditional" : "required",
      explanation: String(r.explanation || "").trim().slice(0, 400),
      order: i,
      is_active: r.is_active !== false,
    });
  });
  return { errors, rules };
}

async function logSchemeUpdate(req, { scheme_id = null, change_type, summary, before = null, after = null }) {
  const actor = await User.findById(req.userId).select("full_name employee_id department").lean();
  await SchemeInformationUpdate.create({
    scheme_id,
    changed_by: req.userId,
    changed_by_name: actor ? `${actor.full_name} (${actor.employee_id || ""})` : null,
    change_type,
    summary: summary.slice(0, 500),
    before,
    after,
  });
  await audit({
    actorRole: "government",
    actorIdentifier: actor?.employee_id || String(req.userId),
    action: `scheme.${change_type}`,
    resourceType: "government_scheme",
    resourceId: scheme_id ? String(scheme_id) : null,
    ip: req.ip,
    success: true,
  });
}

admin.get("/overview", async (_req, res) => {
  try {
    const [
      schemes,
      active,
      recommendations,
      applications,
      openAssistance,
      recentUpdates,
      byStatus,
    ] = await Promise.all([
      GovernmentScheme.countDocuments({}),
      GovernmentScheme.countDocuments({ is_active: true }),
      WorkerSchemeRecommendation.countDocuments({}),
      SchemeApplication.countDocuments({}),
      SchemeAssistanceRequest.countDocuments({ status: { $in: ["open", "in_progress"] } }),
      SchemeInformationUpdate.find({}).sort({ createdAt: -1 }).limit(15).lean(),
      WorkerSchemeRecommendation.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    ]);
    res.json({
      totals: {
        schemes,
        active_schemes: active,
        recommendations,
        applications,
        open_assistance: openAssistance,
      },
      recommendations_by_status: Object.fromEntries(byStatus.map((b) => [b._id, b.count])),
      recent_updates: recentUpdates.map((u) => ({
        id: String(u._id),
        scheme_id: u.scheme_id ? String(u.scheme_id) : null,
        change_type: u.change_type,
        summary: u.summary,
        changed_by_name: u.changed_by_name,
        created_at: u.createdAt,
      })),
    });
  } catch (err) {
    fail(res, err, "Could not load the scheme overview.");
  }
});

admin.get("/schemes", async (_req, res) => {
  try {
    const schemes = await GovernmentScheme.find({}).sort({ is_active: -1, name: 1 }).lean();
    const [ruleCounts, linkCounts, docCounts] = await Promise.all([
      SchemeEligibilityRule.aggregate([{ $match: { is_active: true } }, { $group: { _id: "$scheme_id", n: { $sum: 1 } } }]),
      OfficialSchemeLink.aggregate([{ $group: { _id: "$scheme_id", n: { $sum: 1 } } }]),
      SchemeDocument.aggregate([{ $match: { is_active: true } }, { $group: { _id: "$scheme_id", n: { $sum: 1 } } }]),
    ]);
    const toMap = (arr) => new Map(arr.map((x) => [String(x._id), x.n]));
    const rc = toMap(ruleCounts);
    const lc = toMap(linkCounts);
    const dc = toMap(docCounts);
    const categories = await SchemeCategory.find({}).sort({ order: 1 }).lean();
    res.json({
      categories: categories.map((c) => ({ slug: c.slug, name: c.name })),
      schemes: schemes.map((s) =>
        schemeJSON(s, {
          rule_count: rc.get(String(s._id)) || 0,
          link_count: lc.get(String(s._id)) || 0,
          document_count: dc.get(String(s._id)) || 0,
        }),
      ),
    });
  } catch (err) {
    fail(res, err, "Could not load schemes.");
  }
});

admin.get("/schemes/:id", async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ detail: "Scheme not found." });
    const scheme = await GovernmentScheme.findById(req.params.id).lean();
    if (!scheme) return res.status(404).json({ detail: "Scheme not found." });
    const [rules, links, documents] = await Promise.all([
      SchemeEligibilityRule.find({ scheme_id: scheme._id }).sort({ order: 1 }).lean(),
      OfficialSchemeLink.find({ scheme_id: scheme._id }).sort({ order: 1 }).lean(),
      SchemeDocument.find({ scheme_id: scheme._id }).sort({ createdAt: -1 }).lean(),
    ]);
    res.json({
      scheme: schemeJSON(scheme),
      rules: rules.map(ruleJSON),
      links: links.map(linkJSON),
      documents: documents.map((d) => ({ ...documentJSON(d), is_active: d.is_active !== false })),
    });
  } catch (err) {
    fail(res, err, "Could not load the scheme.");
  }
});

admin.post("/schemes", async (req, res) => {
  try {
    const { out, errors } = parseSchemeBody(req.body, { partial: false });
    if (errors.length) return res.status(422).json({ detail: errors.join("; ") });
    if (!out.slug) {
      out.slug = String(out.name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60);
    }
    if (await GovernmentScheme.exists({ slug: out.slug })) {
      return res.status(409).json({ detail: "A scheme with this slug already exists." });
    }
    if (out.last_verified_at === undefined) out.last_verified_at = new Date();
    const scheme = await GovernmentScheme.create({
      ...out,
      short_name: out.short_name || out.name.slice(0, 60),
      created_by: req.userId,
      updated_by: req.userId,
    });

    if (Array.isArray(req.body?.rules)) {
      const parsed = parseRuleList(req.body.rules);
      if (parsed.errors.length) {
        await GovernmentScheme.deleteOne({ _id: scheme._id });
        return res.status(422).json({ detail: parsed.errors.join("; ") });
      }
      if (parsed.rules.length) {
        await SchemeEligibilityRule.insertMany(parsed.rules.map((r) => ({ ...r, scheme_id: scheme._id })));
      }
    }
    if (Array.isArray(req.body?.links)) {
      const links = req.body.links
        .filter((l) => l && l.label && /^https?:\/\//.test(String(l.url || "")))
        .slice(0, 20)
        .map((l, i) => ({
          scheme_id: scheme._id,
          label: String(l.label).slice(0, 120),
          url: String(l.url).slice(0, 500),
          kind: ["portal", "guideline", "helpline", "document"].includes(l.kind) ? l.kind : "portal",
          is_primary: Boolean(l.is_primary),
          order: i,
        }));
      if (links.length) await OfficialSchemeLink.insertMany(links);
    }

    await logSchemeUpdate(req, {
      scheme_id: scheme._id,
      change_type: "created",
      summary: `Scheme created: ${scheme.name}`,
      after: { slug: scheme.slug, level: scheme.level, is_active: scheme.is_active },
    });
    res.status(201).json({ scheme: schemeJSON(scheme.toObject()) });
  } catch (err) {
    fail(res, err, "Could not create the scheme.");
  }
});

admin.patch("/schemes/:id", async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ detail: "Scheme not found." });
    const scheme = await GovernmentScheme.findById(req.params.id);
    if (!scheme) return res.status(404).json({ detail: "Scheme not found." });
    const { out, errors } = parseSchemeBody(req.body, { partial: true });
    if (errors.length) return res.status(422).json({ detail: errors.join("; ") });

    const before = {};
    for (const key of Object.keys(out)) before[key] = scheme[key] ?? null;

    let isActiveChange = null;
    if (req.body?.is_active !== undefined) {
      isActiveChange = Boolean(req.body.is_active);
      out.is_active = isActiveChange;
      before.is_active = scheme.is_active;
    }
    if (!Object.keys(out).length) {
      return res.status(422).json({ detail: "No valid fields to update." });
    }
    Object.assign(scheme, out, { updated_by: req.userId });
    await scheme.save();

    const changedKeys = Object.keys(out).filter((k) => String(before[k]) !== String(out[k]));
    let changeType = "updated";
    if (changedKeys.length === 1 && changedKeys[0] === "last_verified_at") changeType = "verification_updated";
    else if (changedKeys.length === 1 && changedKeys[0] === "is_active") changeType = "status_changed";

    await logSchemeUpdate(req, {
      scheme_id: scheme._id,
      change_type: changeType,
      summary: `${scheme.name}: updated ${changedKeys.join(", ") || "details"}`,
      before,
      after: Object.fromEntries(changedKeys.map((k) => [k, out[k]])),
    });
    res.json({ scheme: schemeJSON(scheme.toObject()) });
  } catch (err) {
    fail(res, err, "Could not update the scheme.");
  }
});

admin.put("/schemes/:id/rules", async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ detail: "Scheme not found." });
    const scheme = await GovernmentScheme.findById(req.params.id).lean();
    if (!scheme) return res.status(404).json({ detail: "Scheme not found." });
    const parsed = parseRuleList(req.body?.rules);
    if (parsed.errors.length) return res.status(422).json({ detail: parsed.errors.join("; ") });
    const before = await SchemeEligibilityRule.find({ scheme_id: scheme._id, is_active: true }).lean();
    await SchemeEligibilityRule.deleteMany({ scheme_id: scheme._id });
    if (parsed.rules.length) {
      await SchemeEligibilityRule.insertMany(parsed.rules.map((r) => ({ ...r, scheme_id: scheme._id })));
    }
    await logSchemeUpdate(req, {
      scheme_id: scheme._id,
      change_type: "eligibility_updated",
      summary: `${scheme.name}: eligibility rules updated (${parsed.rules.length} rules)`,
      before: before.map(ruleJSON),
      after: parsed.rules,
    });
    res.json({ rules: parsed.rules.map((r, i) => ({ ...r, id: `new-${i}` })) });
  } catch (err) {
    fail(res, err, "Could not update the eligibility rules.");
  }
});

const ALLOWED_DOC_TYPES = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

admin.post("/schemes/:id/documents", upload.single("file"), async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ detail: "Scheme not found." });
    const scheme = await GovernmentScheme.findById(req.params.id).lean();
    if (!scheme) return res.status(404).json({ detail: "Scheme not found." });
    const title = String(req.body?.title || req.file?.originalname || "").trim();
    if (!title || title.length > 200) {
      return res.status(422).json({ detail: "title is required (up to 200 characters)" });
    }
    const kind = ["guideline", "notification", "form", "other"].includes(req.body?.kind)
      ? req.body.kind
      : "guideline";
    let url = String(req.body?.url || "").trim();
    if (url && !/^https?:\/\//i.test(url)) {
      return res.status(422).json({ detail: "url must start with http:// or https://" });
    }
    if (!req.file && !url) {
      return res.status(422).json({ detail: "Attach a file or give an official URL." });
    }

    const doc = {
      scheme_id: scheme._id,
      title,
      kind,
      url: url || null,
      uploaded_by: req.userId,
    };
    if (req.file) {
      const ext = ALLOWED_DOC_TYPES[req.file.mimetype];
      if (!ext) {
        return res.status(422).json({ detail: "Only PDF, PNG, JPEG or WEBP documents are allowed." });
      }
      const dir = path.join(config.uploadDir, "schemes");
      await fs.promises.mkdir(dir, { recursive: true });
      const stored = `${scheme._id}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
      await fs.promises.writeFile(path.join(dir, stored), req.file.buffer);
      Object.assign(doc, {
        stored_name: stored,
        original_filename: String(req.file.originalname || `document.${ext}`).slice(0, 200),
        content_type: req.file.mimetype,
        size_bytes: req.file.size,
      });
    }
    const created = await SchemeDocument.create(doc);
    await logSchemeUpdate(req, {
      scheme_id: scheme._id,
      change_type: "document_added",
      summary: `${scheme.name}: document added — ${title}`,
      after: { title, kind, url: doc.url, has_file: Boolean(doc.stored_name) },
    });
    res.status(201).json({ document: documentJSON(created.toObject()) });
  } catch (err) {
    if (err?.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ detail: `File is larger than ${config.maxUploadMb} MB.` });
    }
    fail(res, err, "Could not add the document.");
  }
});

admin.delete("/schemes/:id/documents/:docId", async (req, res) => {
  try {
    if (!isId(req.params.id) || !isId(req.params.docId)) {
      return res.status(404).json({ detail: "Document not found." });
    }
    const doc = await SchemeDocument.findOne({ _id: req.params.docId, scheme_id: req.params.id });
    if (!doc) return res.status(404).json({ detail: "Document not found." });
    doc.is_active = false;
    await doc.save();
    await logSchemeUpdate(req, {
      scheme_id: doc.scheme_id,
      change_type: "document_removed",
      summary: `Document removed: ${doc.title}`,
    });
    res.json({ deleted: true });
  } catch (err) {
    fail(res, err, "Could not remove the document.");
  }
});

admin.post("/schemes/:id/links", async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ detail: "Scheme not found." });
    const scheme = await GovernmentScheme.findById(req.params.id).lean();
    if (!scheme) return res.status(404).json({ detail: "Scheme not found." });
    const label = String(req.body?.label || "").trim().slice(0, 120);
    const url = String(req.body?.url || "").trim().slice(0, 500);
    if (!label || !/^https?:\/\//i.test(url)) {
      return res.status(422).json({ detail: "label and an http(s) URL are required." });
    }
    const kind = ["portal", "guideline", "helpline", "document"].includes(req.body?.kind)
      ? req.body.kind
      : "portal";
    const count = await OfficialSchemeLink.countDocuments({ scheme_id: scheme._id });
    if (count >= 20) return res.status(422).json({ detail: "Too many links for this scheme." });
    const link = await OfficialSchemeLink.create({
      scheme_id: scheme._id,
      label,
      url,
      kind,
      is_primary: Boolean(req.body?.is_primary),
      order: count,
    });
    await logSchemeUpdate(req, {
      scheme_id: scheme._id,
      change_type: "link_added",
      summary: `${scheme.name}: official link added — ${label}`,
      after: { label, url, kind },
    });
    res.status(201).json({ link: linkJSON(link.toObject()) });
  } catch (err) {
    fail(res, err, "Could not add the link.");
  }
});

admin.delete("/schemes/:id/links/:linkId", async (req, res) => {
  try {
    if (!isId(req.params.id) || !isId(req.params.linkId)) {
      return res.status(404).json({ detail: "Link not found." });
    }
    const link = await OfficialSchemeLink.findOneAndDelete({
      _id: req.params.linkId,
      scheme_id: req.params.id,
    });
    if (!link) return res.status(404).json({ detail: "Link not found." });
    await logSchemeUpdate(req, {
      scheme_id: req.params.id,
      change_type: "link_removed",
      summary: `Official link removed: ${link.label}`,
    });
    res.json({ deleted: true });
  } catch (err) {
    fail(res, err, "Could not remove the link.");
  }
});

admin.patch("/schemes/:id/verification", async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ detail: "Scheme not found." });
    const scheme = await GovernmentScheme.findById(req.params.id);
    if (!scheme) return res.status(404).json({ detail: "Scheme not found." });
    const when = req.body?.verification_date ? new Date(req.body.verification_date) : new Date();
    if (Number.isNaN(when.getTime())) {
      return res.status(422).json({ detail: "verification_date is not a valid date." });
    }
    const before = { last_verified_at: scheme.last_verified_at, verification_note: scheme.verification_note };
    scheme.last_verified_at = when;
    if (req.body?.verification_note !== undefined) {
      const note = String(req.body.verification_note || "").trim().slice(0, 1000);
      scheme.verification_note = note || null;
    }
    scheme.updated_by = req.userId;
    await scheme.save();
    await logSchemeUpdate(req, {
      scheme_id: scheme._id,
      change_type: "verification_updated",
      summary: `${scheme.name}: information verified on ${when.toISOString().slice(0, 10)}`,
      before,
      after: { last_verified_at: scheme.last_verified_at, verification_note: scheme.verification_note },
    });
    res.json({ scheme: schemeJSON(scheme.toObject()) });
  } catch (err) {
    fail(res, err, "Could not update the verification date.");
  }
});

// Worker data under the admin routes is jurisdiction-scoped, fail-closed:
// a district official sees only workers in their district, a state official
// only workers in their state, a superadmin everyone, and an official with
// no jurisdiction sees nothing.
async function scopedWorkerIds(req) {
  const official = await User.findById(req.userId).lean();
  const workers = await User.find(workerScopeFilter(official)).select("_id").lean();
  return { official, ids: workers.map((w) => w._id) };
}

admin.get("/assistance", async (req, res) => {
  try {
    const { ids } = await scopedWorkerIds(req);
    const filter = { worker_id: { $in: ids } };
    if (["open", "in_progress", "resolved"].includes(req.query.status)) filter.status = req.query.status;
    const rows = await SchemeAssistanceRequest.find(filter).sort({ createdAt: -1 }).limit(200).lean();
    const [workers, schemes] = await Promise.all([
      User.find({ _id: { $in: rows.map((r) => r.worker_id) } }).select("full_name worker_id").lean(),
      GovernmentScheme.find({ _id: { $in: rows.map((r) => r.scheme_id) } }).select("name slug").lean(),
    ]);
    const wMap = new Map(workers.map((w) => [String(w._id), w]));
    const sMap = new Map(schemes.map((s) => [String(s._id), s]));
    res.json({
      requests: rows.map((r) => ({
        id: String(r._id),
        worker: {
          full_name: wMap.get(String(r.worker_id))?.full_name ?? "Worker",
          worker_id: wMap.get(String(r.worker_id))?.worker_id ?? null,
        },
        scheme_name: sMap.get(String(r.scheme_id))?.name ?? "Scheme",
        message: r.message,
        preferred_language: r.preferred_language,
        status: r.status,
        admin_note: r.admin_note ?? null,
        created_at: r.createdAt,
        handled_at: r.handled_at ?? null,
      })),
    });
  } catch (err) {
    fail(res, err, "Could not load assistance requests.");
  }
});

admin.patch("/assistance/:id", async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ detail: "Request not found." });
    const { ids } = await scopedWorkerIds(req);
    const row = await SchemeAssistanceRequest.findOne({
      _id: req.params.id,
      worker_id: { $in: ids },
    });
    if (!row) return res.status(404).json({ detail: "Request not found." });
    if (req.body?.status !== undefined) {
      if (!["open", "in_progress", "resolved"].includes(req.body.status)) {
        return res.status(422).json({ detail: "status is not valid" });
      }
      row.status = req.body.status;
    }
    if (req.body?.admin_note !== undefined) {
      const note = String(req.body.admin_note || "").trim();
      if (note.length > 1000) return res.status(422).json({ detail: "admin_note is too long" });
      row.admin_note = note || null;
    }
    row.handled_by = req.userId;
    row.handled_at = new Date();
    await row.save();
    await logSchemeUpdate(req, {
      scheme_id: row.scheme_id,
      change_type: "updated",
      summary: `Assistance request marked ${row.status}`,
      after: { status: row.status },
    });
    res.json({ request: { id: String(row._id), status: row.status, admin_note: row.admin_note } });
  } catch (err) {
    fail(res, err, "Could not update the assistance request.");
  }
});

admin.get("/applications", async (req, res) => {
  try {
    const { ids } = await scopedWorkerIds(req);
    const apps = await SchemeApplication.find({ worker_id: { $in: ids } })
      .sort({ updatedAt: -1 })
      .limit(300)
      .lean();
    const [workers, schemes] = await Promise.all([
      User.find({ _id: { $in: apps.map((a) => a.worker_id) } }).select("full_name worker_id").lean(),
      GovernmentScheme.find({ _id: { $in: apps.map((a) => a.scheme_id) } }).select("name slug").lean(),
    ]);
    const wMap = new Map(workers.map((w) => [String(w._id), w]));
    const sMap = new Map(schemes.map((s) => [String(s._id), s]));
    res.json({
      applications: apps.map((a) => ({
        id: String(a._id),
        worker: {
          full_name: wMap.get(String(a.worker_id))?.full_name ?? "Worker",
          worker_id: wMap.get(String(a.worker_id))?.worker_id ?? null,
        },
        scheme_name: sMap.get(String(a.scheme_id))?.name ?? "Scheme",
        scheme_slug: sMap.get(String(a.scheme_id))?.slug ?? null,
        status: a.status,
        reference_number: a.reference_number ?? null,
        applied_on: a.applied_on ?? null,
        updated_at: a.updatedAt,
      })),
    });
  } catch (err) {
    fail(res, err, "Could not load reported applications.");
  }
});

admin.get("/recommendations", async (_req, res) => {
  try {
    const rows = await WorkerSchemeRecommendation.aggregate([
      {
        $group: {
          _id: { scheme_id: "$scheme_id", status: "$status" },
          count: { $sum: 1 },
        },
      },
    ]);
    const schemes = await GovernmentScheme.find({}).select("name slug").lean();
    const byScheme = new Map();
    for (const r of rows) {
      const key = String(r._id.scheme_id);
      if (!byScheme.has(key)) byScheme.set(key, { eligible: 0, possibly_eligible: 0, not_eligible: 0, more_info: 0 });
      const bucket = byScheme.get(key);
      if (r._id.status in bucket) bucket[r._id.status] = r.count;
    }
    res.json({
      schemes: schemes.map((s) => ({
        scheme_id: String(s._id),
        name: s.name,
        slug: s.slug,
        ...(byScheme.get(String(s._id)) || { eligible: 0, possibly_eligible: 0, not_eligible: 0, more_info: 0 }),
      })),
    });
  } catch (err) {
    fail(res, err, "Could not load recommendation statistics.");
  }
});

router.use("/admin", admin);

export default router;
