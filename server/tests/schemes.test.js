/**
 * Welfare schemes hub: the eligibility engine, the worker's saved schemes and
 * application tracker, and the official-only management routes.
 *
 * The rules this file protects:
 *   - the checker never promises approval ("Appears eligible", plus a
 *     disclaimer that says the result is not a government decision);
 *   - answers store only the small known set of fields (no identifiers);
 *   - a worker can read and change only their own application and requests;
 *   - an official sees worker applications and assistance requests only
 *     inside their jurisdiction, fail-closed when no jurisdiction is set.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import mongoose from "mongoose";
import supertest from "supertest";
import crypto from "node:crypto";
import { MongoMemoryServer } from "mongodb-memory-server";

import app from "../src/app.js";
import { User } from "../src/models/User.js";
import {
  SchemeCategory,
  GovernmentScheme,
  SchemeEligibilityRule,
  WorkerSchemeRecommendation,
  SchemeApplication,
  SchemeAssistanceRequest,
  SchemeInformationUpdate,
} from "../src/models/Scheme.js";
import { normaliseAnswers, evaluateRule, evaluateScheme } from "../src/services/eligibility.js";
import { hashPassword, signToken } from "../src/utils/crypto.js";

const api = supertest(app);
let mongod;
const t = {};

async function makeUser(over = {}) {
  return User.create({
    role: over.role || "worker",
    full_name: over.full_name || "Test Worker",
    mobile_number: over.mobile_number || `8${crypto.randomInt(100000000, 999999999)}`,
    password_hash: await hashPassword("Test@123"),
    is_phone_verified: true,
    is_active: true,
    ...over.fields,
  });
}

const auth = (token) => ({ Authorization: `Bearer ${token}` });

function schemeFields(over = {}) {
  return {
    slug: "test-health-scheme",
    name: "Test Health Scheme",
    short_name: "Test Health",
    level: "central",
    department: "Test Department",
    category_slug: "health",
    description: "A scheme created only for the test suite.",
    eligibility_summary: "Worker aged 18 or older with a ration card.",
    required_documents: ["Aadhaar card", "Ration card"],
    application_steps: ["Open the official portal", "Fill the form"],
    last_verified_at: new Date("2026-12-01T00:00:00.000Z"),
    is_active: true,
    ...over,
  };
}

beforeAll(async () => {
  mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  await mongoose.connect(mongod.getUri("shramsetu-schemes"));

  await SchemeCategory.create({ slug: "health", name: "Health", order: 1 });

  t.workerA = await makeUser({
    full_name: "Anitha Worker",
    fields: {
      worker_id: "SS-910001",
      current_state: "Kerala",
      current_district: "Ernakulam",
      gov_approve_status: "accepted",
    },
  });
  t.workerB = await makeUser({
    full_name: "Binu Worker",
    fields: {
      worker_id: "SS-910002",
      current_state: "Kerala",
      current_district: "Thrissur",
      gov_approve_status: "accepted",
    },
  });
  t.workerC = await makeUser({
    full_name: "Chandra Worker",
    fields: {
      worker_id: "SS-910003",
      current_state: "Karnataka",
      current_district: "Bengaluru Urban",
      gov_approve_status: "accepted",
    },
  });
  t.districtOfficial = await makeUser({
    role: "government",
    full_name: "District Official",
    fields: { employee_id: "SCH001", state: "Kerala", district: "Ernakulam" },
  });
  t.stateOfficial = await makeUser({
    role: "government",
    full_name: "State Official",
    fields: { employee_id: "SCH002", state: "Kerala", district: null },
  });
  t.superadmin = await makeUser({
    role: "government",
    full_name: "Super Admin",
    fields: { employee_id: "SCH003", state: null, district: null, is_superadmin: true },
  });
  t.noScopeOfficial = await makeUser({
    role: "government",
    full_name: "No Scope Official",
    fields: { employee_id: "SCH004", state: null, district: null },
  });
  t.employer = await makeUser({ role: "employer", full_name: "Site Owner" });

  t.tok = {
    workerA: signToken({ _id: t.workerA._id, role: "worker" }),
    workerB: signToken({ _id: t.workerB._id, role: "worker" }),
    workerC: signToken({ _id: t.workerC._id, role: "worker" }),
    district: signToken({ _id: t.districtOfficial._id, role: "government" }),
    state: signToken({ _id: t.stateOfficial._id, role: "government" }),
    superadmin: signToken({ _id: t.superadmin._id, role: "government" }),
    noScope: signToken({ _id: t.noScopeOfficial._id, role: "government" }),
    employer: signToken({ _id: t.employer._id, role: "employer" }),
  };

  t.scheme = await GovernmentScheme.create(schemeFields());
  await SchemeEligibilityRule.insertMany([
    {
      scheme_id: t.scheme._id,
      field: "age",
      operator: "gte",
      value: 18,
      logic: "all",
      required: true,
      severity: "required",
      explanation: "Worker must be 18 or older",
      order: 0,
    },
    {
      scheme_id: t.scheme._id,
      field: "has_ration_card",
      operator: "eq",
      value: true,
      logic: "all",
      required: true,
      severity: "conditional",
      explanation: "Ration card is needed for the food component",
      order: 1,
    },
  ]);

  t.uncertain = await GovernmentScheme.create(
    schemeFields({
      slug: "test-uncertain-scheme",
      name: "Test Uncertain Scheme",
      capped_at_possible: true,
      verification_note: "Enrolment status is being checked with the department.",
    }),
  );
  await GovernmentScheme.create(
    schemeFields({ slug: "test-inactive-scheme", name: "Old Closed Scheme", is_active: false }),
  );
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

// ── Eligibility engine (pure functions) ──────────────────────────────

describe("normaliseAnswers()", () => {
  it("keeps only known fields and drops identifiers", () => {
    const { ok, answers } = normaliseAnswers({
      age: 32,
      has_ration_card: true,
      aadhaar_number: "1234 5678 9012",
      bank_account: "999988887777",
      unknown_flag: true,
    });
    expect(ok).toBe(true);
    expect(answers).toEqual({ age: 32, has_ration_card: true });
    expect(JSON.stringify(answers)).not.toContain("1234");
  });

  it("rejects an age that is not a whole number between 0 and 120", () => {
    expect(normaliseAnswers({ age: -1 }).ok).toBe(false);
    expect(normaliseAnswers({ age: 24.5 }).ok).toBe(false);
    expect(normaliseAnswers({ age: "thirty" }).ok).toBe(false);
  });

  it("rejects an unknown employment category and non-boolean flags", () => {
    expect(normaliseAnswers({ employment_category: "astronaut" }).ok).toBe(false);
    expect(normaliseAnswers({ has_ration_card: "yes" }).ok).toBe(false);
  });
});

describe("evaluateRule()", () => {
  it("supports comparison, equality and list operators", () => {
    expect(evaluateRule({ field: "age", operator: "gte", value: 18 }, { age: 18 })).toBe("pass");
    expect(evaluateRule({ field: "age", operator: "lt", value: 18 }, { age: 18 })).toBe("fail");
    expect(evaluateRule({ field: "has_ration_card", operator: "eq", value: true }, { has_ration_card: false })).toBe("fail");
    expect(
      evaluateRule(
        { field: "employment_category", operator: "in", value: ["construction", "driver_transport"] },
        { employment_category: "construction" },
      ),
    ).toBe("pass");
    expect(
      evaluateRule({ field: "employment_category", operator: "not_in", value: ["formal_salaried"] }, { employment_category: "formal_salaried" }),
    ).toBe("fail");
  });

  it("answers unknown when the field was not provided", () => {
    expect(evaluateRule({ field: "age", operator: "gte", value: 18 }, {})).toBe("unknown");
  });
});

const rulesFor = (rules) => rules.map((r, order) => ({ ...r, order }));

describe("evaluateScheme()", () => {
  const baseRules = rulesFor([
    { field: "age", operator: "gte", value: 18, severity: "required", explanation: "Age 18 or older" },
    {
      field: "has_ration_card",
      operator: "eq",
      value: true,
      severity: "conditional",
      explanation: "Ration card for the food component",
    },
  ]);

  it("returns eligible only as 'Appears eligible' when every rule passes", () => {
    const verdict = evaluateScheme(t.scheme.toObject(), baseRules, { age: 30, has_ration_card: true });
    expect(verdict.status).toBe("eligible");
    expect(verdict.label).toBe("Appears eligible");
    expect(verdict.label.toLowerCase()).not.toContain("guarantee");
  });

  it("returns more_info when a required answer is missing", () => {
    const verdict = evaluateScheme(t.scheme.toObject(), baseRules, { has_ration_card: true });
    expect(verdict.status).toBe("more_info");
  });

  it("returns not_eligible when a required rule clearly fails", () => {
    const verdict = evaluateScheme(t.scheme.toObject(), baseRules, { age: 15, has_ration_card: true });
    expect(verdict.status).toBe("not_eligible");
    expect(verdict.reasons).toContain("Age 18 or older");
  });

  it("returns possibly_eligible when only a conditional rule fails", () => {
    const verdict = evaluateScheme(t.scheme.toObject(), baseRules, { age: 30, has_ration_card: false });
    expect(verdict.status).toBe("possibly_eligible");
    expect(verdict.warnings.join(" ")).toContain("Needs verification");
  });

  it("caps a scheme marked uncertain at possibly_eligible and adds its note", () => {
    const verdict = evaluateScheme(t.uncertain.toObject(), [], { age: 30 });
    expect(verdict.status).toBe("possibly_eligible");
    expect(verdict.warnings).toContain("Enrolment status is being checked with the department.");
  });
});

// ── Worker API ───────────────────────────────────────────────────────

describe("scheme catalogue", () => {
  it("requires a signed-in account", async () => {
    await api.get("/api/v1/schemes").expect(401);
    await api.get("/api/v1/schemes/test-health-scheme").expect(401);
  });

  it("lists only active schemes and supports search and level filters", async () => {
    const res = await api.get("/api/v1/schemes").set(auth(t.tok.workerA)).expect(200);
    const slugs = res.body.schemes.map((s) => s.slug);
    expect(slugs).toContain("test-health-scheme");
    expect(slugs).not.toContain("test-inactive-scheme");

    const search = await api
      .get("/api/v1/schemes")
      .query({ search: "Uncertain" })
      .set(auth(t.tok.workerA))
      .expect(200);
    expect(search.body.schemes.map((s) => s.slug)).toEqual(["test-uncertain-scheme"]);

    const kerala = await api
      .get("/api/v1/schemes")
      .query({ level: "kerala" })
      .set(auth(t.tok.workerA))
      .expect(200);
    expect(kerala.body.schemes.every((s) => s.level === "kerala")).toBe(true);
  });

  it("hides an inactive scheme from workers but not from officials", async () => {
    await api.get("/api/v1/schemes/test-inactive-scheme").set(auth(t.tok.workerA)).expect(404);
    await api.get("/api/v1/schemes/test-inactive-scheme").set(auth(t.tok.district)).expect(200);
  });

  it("returns the scheme with its rules, links and documents", async () => {
    const res = await api.get("/api/v1/schemes/test-health-scheme").set(auth(t.tok.workerA)).expect(200);
    expect(res.body.scheme.name).toBe("Test Health Scheme");
    expect(res.body.rules).toHaveLength(2);
    expect(res.body.scheme.last_verified_at).toBeTruthy();
  });
});

describe("saved schemes", () => {
  it("saves, lists and unsaves a scheme for the signed-in worker only", async () => {
    await api.post(`/api/v1/schemes/${t.scheme._id}/save`).set(auth(t.tok.workerA)).expect(200);

    const saved = await api.get("/api/v1/schemes/saved").set(auth(t.tok.workerA)).expect(200);
    expect(saved.body.schemes.map((s) => s.slug)).toContain("test-health-scheme");

    const other = await api.get("/api/v1/schemes/saved").set(auth(t.tok.workerB)).expect(200);
    expect(other.body.schemes.map((s) => s.slug)).not.toContain("test-health-scheme");

    await api.delete(`/api/v1/schemes/${t.scheme._id}/save`).set(auth(t.tok.workerA)).expect(200);
    const after = await api.get("/api/v1/schemes/saved").set(auth(t.tok.workerA)).expect(200);
    expect(after.body.schemes.map((s) => s.slug)).not.toContain("test-health-scheme");
  });

  it("rejects an employer and an unknown scheme id", async () => {
    await api.post(`/api/v1/schemes/${t.scheme._id}/save`).set(auth(t.tok.employer)).expect(403);
    await api.post("/api/v1/schemes/not-an-id/save").set(auth(t.tok.workerA)).expect(404);
  });
});

describe("eligibility check", () => {
  it("rejects invalid input with 422", async () => {
    await api
      .post("/api/v1/schemes/eligibility")
      .set(auth(t.tok.workerA))
      .send({ answers: { age: 500 } })
      .expect(422);
  });

  it("is for workers only", async () => {
    await api
      .post("/api/v1/schemes/eligibility")
      .set(auth(t.tok.employer))
      .send({ answers: { age: 30 } })
      .expect(403);
  });

  it("returns an honest disclaimer, sorted results, and stores only the given answers", async () => {
    const res = await api
      .post("/api/v1/schemes/eligibility")
      .set(auth(t.tok.workerA))
      .send({ answers: { age: 30, has_ration_card: true, aadhaar_number: "1234 5678 9012" } })
      .expect(200);

    expect(res.body.disclaimer.toLowerCase()).toContain("does not guarantee");
    const statuses = res.body.results.map((r) => r.status);
    const priority = { eligible: 0, possibly_eligible: 1, more_info: 2, not_eligible: 3 };
    for (let i = 1; i < statuses.length; i += 1) {
      expect(priority[statuses[i]]).toBeGreaterThanOrEqual(priority[statuses[i - 1]]);
    }
    const health = res.body.results.find((r) => r.slug === "test-health-scheme");
    expect(health.status).toBe("eligible");
    expect(health.status_label).toBe("Appears eligible");

    const stored = await WorkerSchemeRecommendation.findOne({
      worker_id: t.workerA._id,
      scheme_id: t.scheme._id,
    }).lean();
    expect(stored.status).toBe("eligible");
    expect(stored.answers).toEqual({ age: 30, has_ration_card: true });
    expect(JSON.stringify(stored.answers)).not.toContain("1234");

    const mine = await api.get("/api/v1/schemes/recommendations/mine").set(auth(t.tok.workerA)).expect(200);
    expect(mine.body.results.map((r) => r.slug)).toContain("test-health-scheme");

    const other = await api.get("/api/v1/schemes/recommendations/mine").set(auth(t.tok.workerB)).expect(200);
    expect(other.body.results.map((r) => r.slug)).not.toContain("test-health-scheme");
  });
});

describe("application tracker", () => {
  let appId;

  it("starts one tracker per worker and scheme with a document checklist", async () => {
    const res = await api
      .post("/api/v1/schemes/applications")
      .set(auth(t.tok.workerA))
      .send({ scheme_id: String(t.scheme._id) })
      .expect(201);
    appId = res.body.application.id;
    expect(res.body.application.status).toBe("not_started");
    expect(res.body.application.checklist).toEqual([
      { item: "Aadhaar card", done: false },
      { item: "Ration card", done: false },
    ]);

    // Starting again returns the same tracker, not a second row.
    const again = await api
      .post("/api/v1/schemes/applications")
      .set(auth(t.tok.workerA))
      .send({ scheme_id: String(t.scheme._id) })
      .expect(200);
    expect(again.body.application.id).toBe(appId);
    expect(await SchemeApplication.countDocuments({ worker_id: t.workerA._id })).toBe(1);
  });

  it("lets the owner update progress and records a status history entry", async () => {
    const res = await api
      .patch(`/api/v1/schemes/applications/${appId}`)
      .set(auth(t.tok.workerA))
      .send({
        status: "applied_on_portal",
        current_step: 1,
        reference_number: "REF-1234",
        checklist: [
          { item: "Aadhaar card", done: true },
          { item: "Ration card", done: false },
        ],
      })
      .expect(200);
    expect(res.body.application.status).toBe("applied_on_portal");
    expect(res.body.application.reference_number).toBe("REF-1234");

    const detail = await api
      .get(`/api/v1/schemes/applications/${appId}`)
      .set(auth(t.tok.workerA))
      .expect(200);
    expect(detail.body.history.map((h) => h.status)).toEqual(["not_started", "applied_on_portal"]);
  });

  it("rejects an invalid status and a non-owner worker (404, not 403)", async () => {
    await api
      .patch(`/api/v1/schemes/applications/${appId}`)
      .set(auth(t.tok.workerA))
      .send({ status: "approved_by_my_friend" })
      .expect(422);

    await api.patch(`/api/v1/schemes/applications/${appId}`).set(auth(t.tok.workerB)).send({ status: "on_hold" }).expect(404);
    await api.get(`/api/v1/schemes/applications/${appId}`).set(auth(t.tok.workerB)).expect(404);
  });

  it("lets an in-scope official read the application but not an out-of-scope official", async () => {
    await api.get(`/api/v1/schemes/applications/${appId}`).set(auth(t.tok.district)).expect(200);
    await api.get(`/api/v1/schemes/applications/${appId}`).set(auth(t.tok.state)).expect(200);
    await api.get(`/api/v1/schemes/applications/${appId}`).set(auth(t.tok.superadmin)).expect(200);
    await api.get(`/api/v1/schemes/applications/${appId}`).set(auth(t.tok.noScope)).expect(404);
  });
});

describe("assistance requests (worker side)", () => {
  it("creates a request for an active scheme and rejects an empty message", async () => {
    const res = await api
      .post("/api/v1/schemes/assistance")
      .set(auth(t.tok.workerA))
      .send({ scheme_id: String(t.scheme._id), message: "Please help me upload my ration card.", preferred_language: "ml" })
      .expect(201);
    expect(res.body.request.status).toBe("open");

    await api
      .post("/api/v1/schemes/assistance")
      .set(auth(t.tok.workerA))
      .send({ scheme_id: String(t.scheme._id), message: "   " })
      .expect(422);
  });

  it("lists only the worker's own requests", async () => {
    await api
      .post("/api/v1/schemes/assistance")
      .set(auth(t.tok.workerB))
      .send({ scheme_id: String(t.scheme._id), message: "Thrissur worker needs help." })
      .expect(201);
    await api
      .post("/api/v1/schemes/assistance")
      .set(auth(t.tok.workerC))
      .send({ scheme_id: String(t.scheme._id), message: "Karnataka worker needs help." })
      .expect(201);

    const mine = await api.get("/api/v1/schemes/assistance/mine").set(auth(t.tok.workerA)).expect(200);
    expect(mine.body.requests).toHaveLength(1);
    expect(mine.body.requests[0].message).toContain("ration card");
  });
});

// ── Official routes ──────────────────────────────────────────────────

describe("scheme management access", () => {
  it("refuses workers, employers and unauthenticated callers", async () => {
    await api.get("/api/v1/schemes/admin/overview").expect(401);
    await api.get("/api/v1/schemes/admin/overview").set(auth(t.tok.workerA)).expect(403);
    await api.get("/api/v1/schemes/admin/schemes").set(auth(t.tok.employer)).expect(403);
    await api
      .post("/api/v1/schemes/admin/schemes")
      .set(auth(t.tok.workerA))
      .send(schemeFields({ slug: "worker-made", name: "Worker Made" }))
      .expect(403);
  });

  it("creates a scheme, rejects a duplicate slug and writes the update log", async () => {
    const payload = schemeFields({ slug: "test-new-scheme", name: "Test New Scheme" });
    const res = await api
      .post("/api/v1/schemes/admin/schemes")
      .set(auth(t.tok.district))
      .send({ ...payload, rules: [{ field: "age", operator: "gte", value: 18, explanation: "Age 18 or older" }] })
      .expect(201);
    expect(res.body.scheme.slug).toBe("test-new-scheme");

    await api.post("/api/v1/schemes/admin/schemes").set(auth(t.tok.district)).send(payload).expect(409);
    await api
      .post("/api/v1/schemes/admin/schemes")
      .set(auth(t.tok.district))
      .send({ name: "Incomplete" })
      .expect(422);

    const log = await SchemeInformationUpdate.findOne({ change_type: "created" }).sort({ createdAt: -1 }).lean();
    expect(log.summary).toContain("Test New Scheme");

    const updated = await api
      .patch(`/api/v1/schemes/admin/schemes/${res.body.scheme.id}`)
      .set(auth(t.tok.district))
      .send({ helpline: "1800-000-000", verification_note: "Checked with the department." })
      .expect(200);
    expect(updated.body.scheme.helpline).toBe("1800-000-000");

    const verify = await api
      .patch(`/api/v1/schemes/admin/schemes/${res.body.scheme.id}/verification`)
      .set(auth(t.tok.district))
      .send({ verification_note: "Verified again." })
      .expect(200);
    expect(verify.body.scheme.verification_note).toBe("Verified again.");
  });

  it("logs link and document removal with distinct audit labels", async () => {
    const link = await api
      .post(`/api/v1/schemes/admin/schemes/${t.scheme._id}/links`)
      .set(auth(t.tok.district))
      .send({ label: "Official portal", url: "https://example.gov.in" })
      .expect(201);
    await api
      .delete(`/api/v1/schemes/admin/schemes/${t.scheme._id}/links/${link.body.link.id}`)
      .set(auth(t.tok.district))
      .expect(200);
    const linkLog = await SchemeInformationUpdate.findOne({
      scheme_id: t.scheme._id,
      summary: /Official link removed/,
    })
      .sort({ createdAt: -1 })
      .lean();
    expect(linkLog.change_type).toBe("link_removed");

    const doc = await api
      .post(`/api/v1/schemes/admin/schemes/${t.scheme._id}/documents`)
      .set(auth(t.tok.district))
      .send({ title: "Guideline PDF", url: "https://example.gov.in/guideline.pdf" })
      .expect(201);
    await api
      .delete(`/api/v1/schemes/admin/schemes/${t.scheme._id}/documents/${doc.body.document.id}`)
      .set(auth(t.tok.district))
      .expect(200);
    const docLog = await SchemeInformationUpdate.findOne({
      scheme_id: t.scheme._id,
      summary: /Document removed/,
    })
      .sort({ createdAt: -1 })
      .lean();
    expect(docLog.change_type).toBe("document_removed");
  });

  it("rejects a link URL that is not http(s)", async () => {
    await api
      .post(`/api/v1/schemes/admin/schemes/${t.scheme._id}/links`)
      .set(auth(t.tok.district))
      .send({ label: "Bad link", url: "javascript:alert(1)" })
      .expect(422);
  });

  it("returns the overview counts", async () => {
    const res = await api.get("/api/v1/schemes/admin/overview").set(auth(t.tok.superadmin)).expect(200);
    expect(res.body.totals.schemes).toBeGreaterThanOrEqual(3);
    expect(res.body.totals.open_assistance).toBe(3);
    expect(Array.isArray(res.body.recent_updates)).toBe(true);
  });
});

describe("jurisdiction scoping of worker data for officials", () => {
  it("scopes assistance requests: district < state < superadmin, fail-closed with no scope", async () => {
    const district = await api.get("/api/v1/schemes/admin/assistance").set(auth(t.tok.district)).expect(200);
    expect(district.body.requests.map((r) => r.message)).toEqual(["Please help me upload my ration card."]);

    const state = await api.get("/api/v1/schemes/admin/assistance").set(auth(t.tok.state)).expect(200);
    expect(state.body.requests).toHaveLength(2);
    expect(state.body.requests.every((r) => !r.message.includes("Karnataka"))).toBe(true);

    const superadmin = await api.get("/api/v1/schemes/admin/assistance").set(auth(t.tok.superadmin)).expect(200);
    expect(superadmin.body.requests).toHaveLength(3);

    const none = await api.get("/api/v1/schemes/admin/assistance").set(auth(t.tok.noScope)).expect(200);
    expect(none.body.requests).toEqual([]);
  });

  it("blocks an out-of-scope official from updating another jurisdiction's request", async () => {
    const keralaRow = await SchemeAssistanceRequest.findOne({ message: /Karnataka/ }).lean();
    const ownRow = await SchemeAssistanceRequest.findOne({ message: /ration card/ }).lean();

    await api
      .patch(`/api/v1/schemes/admin/assistance/${keralaRow._id}`)
      .set(auth(t.tok.district))
      .send({ status: "in_progress" })
      .expect(404);

    const ok = await api
      .patch(`/api/v1/schemes/admin/assistance/${ownRow._id}`)
      .set(auth(t.tok.district))
      .send({ status: "resolved", admin_note: "Called the worker." })
      .expect(200);
    expect(ok.body.request.status).toBe("resolved");

    await api
      .patch(`/api/v1/schemes/admin/assistance/${ownRow._id}`)
      .set(auth(t.tok.district))
      .send({ status: "not_a_status" })
      .expect(422);
  });

  it("scopes the applications list the same way", async () => {
    const district = await api.get("/api/v1/schemes/admin/applications").set(auth(t.tok.district)).expect(200);
    expect(district.body.applications).toHaveLength(1);
    expect(district.body.applications[0].worker.full_name).toBe("Anitha Worker");

    const state = await api.get("/api/v1/schemes/admin/applications").set(auth(t.tok.state)).expect(200);
    expect(state.body.applications).toHaveLength(1);

    const none = await api.get("/api/v1/schemes/admin/applications").set(auth(t.tok.noScope)).expect(200);
    expect(none.body.applications).toEqual([]);
  });
});
