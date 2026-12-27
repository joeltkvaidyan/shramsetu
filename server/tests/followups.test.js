/**
 * The follow-up layer: a worker hears about their own case, can take their data
 * and leave, an employer can confirm a day's attendance in one pass, an officer
 * can see repeat establishments, SMS spending is capped, and the audit log can
 * prove it was not edited.
 *
 * These are the behaviours that turn the platform from "records are stored" to
 * "the person the record is about is reached".
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import mongoose from "mongoose";
import supertest from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";

import app from "../src/app.js";
import { User } from "../src/models/User.js";
import { Grievance } from "../src/models/Grievance.js";
import { WageEntry } from "../src/models/WageEntry.js";
import { Engagement } from "../src/models/Engagement.js";
import { PushNotification, WorkerNotification } from "../src/models/Notification.js";
import { AuditLog, ChatMessage, Document } from "../src/models/Document.js";
import { config } from "../src/config.js";
import { hashPassword } from "../src/utils/crypto.js";
import { notifyWorker } from "../src/utils/notify.js";
import { consumeSms, resetSmsBudget, SmsBudgetError } from "../src/utils/smsBudget.js";
import { sendText } from "../src/services/smsAdapter.js";
import { verifyAuditChain } from "../src/utils/auditChain.js";

const api = supertest(app);
const PASSWORD = "FollowUp@123";

let mongod;
let worker;
let employer;
let official;

async function makeUser(overrides) {
  return User.create({
    full_name: "Test Person",
    mobile_number: `9${Math.floor(100000000 + Math.random() * 899999999)}`,
    password_hash: await hashPassword(PASSWORD),
    is_active: true,
    is_phone_verified: true,
    ...overrides,
  });
}

async function workerToken() {
  const res = await api
    .post("/api/v1/auth/worker/login")
    .send({ mobile_number: worker.mobile_number, password: PASSWORD });
  expect(res.status).toBe(200);
  return res.body.access_token;
}

async function govToken() {
  const res = await api
    .post("/api/v1/auth/government/login")
    .send({ employee_id: official.employee_id, password: PASSWORD });
  expect(res.status).toBe(200);
  return res.body.access_token;
}

async function employerToken() {
  const res = await api
    .post("/api/v1/auth/employer/login")
    .send({ mobile_number: employer.mobile_number, password: PASSWORD });
  expect(res.status).toBe(200);
  return res.body.access_token;
}

async function makeGrievance(overrides = {}) {
  return Grievance.create({
    owner_id: worker._id,
    owner_state: "Kerala",
    owner_district: "Ernakulam",
    complaint_number: `GR-${Math.random().toString(16).slice(2, 10).toUpperCase()}`,
    category: "unpaid_wages",
    subject: "Two weeks unpaid",
    description: "The contractor stopped paying.",
    status: "submitted",
    priority: "high",
    timeline: [{ status: "submitted", changed_by: "Worker", created_at: new Date() }],
    ...overrides,
  });
}

beforeAll(async () => {
  mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  await mongoose.connect(mongod.getUri("shramsetu-followups"));
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Grievance.deleteMany({}),
    WageEntry.deleteMany({}),
    Engagement.deleteMany({}),
    PushNotification.deleteMany({}),
    WorkerNotification.deleteMany({}),
    AuditLog.deleteMany({}),
    ChatMessage.deleteMany({}),
    Document.deleteMany({}),
  ]);
  resetSmsBudget();

  worker = await makeUser({
    role: "worker",
    full_name: "Ramesh Kumar",
    worker_id: "SS-900001",
    occupation: "construction",
    current_state: "Kerala",
    current_district: "Ernakulam",
    gov_approve_status: "accepted",
    consent_ai_processing: true,
  });
  employer = await makeUser({
    role: "employer",
    full_name: "Suresh Nair",
    business_name: "Nair Constructions",
    gov_approve_status: "accepted",
  });
  official = await makeUser({
    role: "government",
    full_name: "District Officer",
    employee_id: "KL900",
    department: "labour",
    state: "Kerala",
    district: "Ernakulam",
  });
});

afterEach(() => {
  config.sms.notifyEvents = false;
  config.sms.provider = "terminal";
  config.sms.perRecipientDaily = 8;
  config.sms.dailyBudget = 500;
  resetSmsBudget();
});

// ── 1. A worker hears about their own case ───────────────────────────
describe("notification fan-out", () => {
  it("tells the worker when the labour office moves their complaint", async () => {
    const g = await makeGrievance();
    const token = await govToken();

    const res = await api
      .post(`/api/v1/government/grievances/${g._id}/status`)
      .set("Authorization", `Bearer ${token}`)
      .send({ status: "under_review", note: "Assigned to the inspector." });
    expect(res.status).toBe(200);

    const inbox = await api
      .get("/api/v1/notifications/my")
      .set("Authorization", `Bearer ${await workerToken()}`);
    expect(inbox.status).toBe(200);
    expect(inbox.body.notifications).toHaveLength(1);
    expect(inbox.body.notifications[0].title).toMatch(/being reviewed/i);
    expect(inbox.body.notifications[0].event).toBe("grievance.under_review");
    expect(inbox.body.notifications[0].body).toMatch(/Assigned to the inspector/);
  });

  it("does not leak an internal officer note to the worker", async () => {
    const g = await makeGrievance({ status: "under_review" });
    const token = await govToken();

    await api
      .post(`/api/v1/government/grievances/${g._id}/comment`)
      .set("Authorization", `Bearer ${token}`)
      .send({ content: "internal suspicion", is_internal: true })
      .expect(201);

    const count = await WorkerNotification.countDocuments({ worker_id: worker._id });
    expect(count).toBe(0);
  });

  it("writes one in-app row even when the SMS channel is off", async () => {
    const copy = await notifyWorker({
      workerId: worker._id,
      title: "Test",
      body: "Message",
      sms: true,
    });
    expect(copy.sms).toBeDefined();
    expect(await copy.sms).toBe("disabled");
    expect(await WorkerNotification.countDocuments({ worker_id: worker._id })).toBe(1);
  });
});

// ── 2. SMS spend guard ───────────────────────────────────────────────
describe("SMS budget", () => {
  it("refuses the message once a number has hit its daily cap", () => {
    config.sms.perRecipientDaily = 2;
    consumeSms("9876500001");
    consumeSms("9876500001");
    expect(() => consumeSms("9876500001")).toThrow(SmsBudgetError);
    // A different number is unaffected by the first number's cap.
    expect(() => consumeSms("9876500002")).not.toThrow();
  });

  it("refuses once the platform's daily budget is spent", () => {
    config.sms.dailyBudget = 1;
    consumeSms("9876500003");
    expect(() => consumeSms("9876500004")).toThrow(/budget/i);
  });

  it("a refused notification SMS never rejects the caller", async () => {
    config.sms.notifyEvents = true;
    config.sms.perRecipientDaily = 0; // 0 = no cap
    config.sms.dailyBudget = 1;
    consumeSms("9999999999"); // spend the only message
    const copy = await notifyWorker({
      workerId: worker._id,
      title: "Budget test",
      body: "Body",
      sms: true,
    });
    expect(await copy.sms).toBe("failed");
    // The in-app row still exists: the budget blocks the cost, not the record.
    expect(await WorkerNotification.countDocuments({ worker_id: worker._id })).toBe(1);
  });

  it("sendText rejects when the budget refuses instead of pretending it sent", async () => {
    config.sms.dailyBudget = 0; // unlimited
    config.sms.perRecipientDaily = 1;
    await sendText("9876500009", "first");
    await expect(sendText("9876500009", "second")).rejects.toThrow(SmsBudgetError);
  });
});

// ── 3. DPDP: withdraw consent, export, erase ─────────────────────────
describe("privacy controls", () => {
  it("stops the AI assistant the moment consent is withdrawn", async () => {
    const token = await workerToken();
    await api
      .post("/api/v1/account/consent/ai/withdraw")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    const res = await api
      .post("/api/v1/chat/ask")
      .set("Authorization", `Bearer ${token}`)
      .send({ question: "What is the minimum wage?", language: "en" });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("ai_consent_withdrawn");

    // Granting it again restores the assistant (no AI service here, so the
    // route gets past the consent gate and fails later, not with 403).
    await api
      .post("/api/v1/account/consent/ai/grant")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    const again = await api
      .post("/api/v1/chat/ask")
      .set("Authorization", `Bearer ${token}`)
      .send({ question: "What is the minimum wage?", language: "en" });
    expect(again.status).not.toBe(403);
  });

  it("exports the worker's own records and never a password hash", async () => {
    await makeGrievance();
    await Document.create({
      owner_id: worker._id,
      display_name: "Aadhaar card",
      original_filename: "aadhaar.pdf",
      content_type: "application/pdf",
      size_bytes: 1024,
      storage_key: "file-1",
      encryption_key: "wrapped",
    });

    const res = await api
      .get("/api/v1/account/export")
      .set("Authorization", `Bearer ${await workerToken()}`);
    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toMatch(/shramsetu-my-data/);
    expect(res.body.profile.full_name).toBe("Ramesh Kumar");
    expect(res.body.grievances).toHaveLength(1);
    expect(res.body.documents).toHaveLength(1);
    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain("password_hash");
    expect(raw).not.toContain("recovery_key_hash");
  });

  it("erases personal content, anonymises the row and ends the login", async () => {
    const token = await workerToken();
    await makeGrievance({ employer_name: "Nair Constructions" });
    await Document.create({
      owner_id: worker._id,
      display_name: "Aadhaar card",
      original_filename: "aadhaar.pdf",
      content_type: "application/pdf",
      size_bytes: 1024,
      storage_key: "file-2",
      encryption_key: "wrapped",
    });
    await ChatMessage.create({ user_id: worker._id, role: "user", content: "hello" });

    const res = await api
      .post("/api/v1/account/erasure")
      .set("Authorization", `Bearer ${token}`)
      .send({ confirm: "ERASE" });
    expect(res.status).toBe(200);
    expect(res.body.removed.documents).toBe(1);
    expect(res.body.retained.grievances).toBe(1);

    const after = await User.findById(worker._id);
    expect(after.is_active).toBe(false);
    expect(after.full_name).toBe("Erased account");
    expect(after.mobile_number).toMatch(/^erased-/);
    expect(after.password_hash).toBeNull();
    expect(after.worker_id).toBeNull();
    expect(after.erased_at).toBeTruthy();

    expect(await Document.countDocuments({ owner_id: worker._id })).toBe(0);
    expect(await ChatMessage.countDocuments({ user_id: worker._id })).toBe(0);

    const g = await Grievance.findOne({ owner_id: worker._id });
    expect(g.subject).toBe("Erased at the worker's request");
    expect(g.attachments).toHaveLength(0);

    // The old password cannot log in, and neither can the erased number.
    const login = await api
      .post("/api/v1/auth/worker/login")
      .send({ mobile_number: worker.mobile_number, password: PASSWORD });
    expect(login.status).toBeGreaterThanOrEqual(400);
  });

  it("requires the typed confirmation before erasing anything", async () => {
    const res = await api
      .post("/api/v1/account/erasure")
      .set("Authorization", `Bearer ${await workerToken()}`)
      .send({ confirm: "yes" });
    expect(res.status).toBe(422);
    expect((await User.findById(worker._id)).is_active).toBe(true);
  });
});

// ── 4. Repeat establishments ─────────────────────────────────────────
describe("establishment patterns", () => {
  it("groups complaints recorded against the same establishment name", async () => {
    await makeGrievance({ employer_name: "Balaji Traders" });
    await makeGrievance({ employer_name: "balaji  traders" });
    await makeGrievance({ employer_name: "Someone Else" });

    const res = await api
      .get("/api/v1/government/establishment-patterns?min=2")
      .set("Authorization", `Bearer ${await govToken()}`);
    expect(res.status).toBe(200);
    expect(res.body.patterns).toHaveLength(1);
    expect(res.body.patterns[0].complaints).toBe(2);
    expect(res.body.patterns[0].spellings_merged).toHaveLength(2);
    expect(res.body.notice).toMatch(/not findings/i);
  });

  it("stays inside the official's jurisdiction", async () => {
    // Scope follows the WORKER's recorded district, not the district written
    // on the complaint: a worker living in Ernakulam may complain about a
    // Kozhikode site, and that complaint is the Ernakulam office's to see.
    const outsider = await makeUser({
      role: "worker",
      full_name: "Kozhikode Worker",
      worker_id: "SS-900003",
      current_state: "Kerala",
      current_district: "Kozhikode",
      gov_approve_status: "accepted",
    });
    await makeGrievance({ employer_name: "Balaji Traders" });
    await makeGrievance({
      employer_name: "Balaji Traders",
      owner_id: outsider._id,
      owner_district: "Kozhikode",
    });

    const res = await api
      .get("/api/v1/government/establishment-patterns?min=2")
      .set("Authorization", `Bearer ${await govToken()}`);
    expect(res.status).toBe(200);
    expect(res.body.patterns).toHaveLength(0);
  });
});

// ── 5. Batch attendance ──────────────────────────────────────────────
describe("muster-roll confirmation", () => {
  it("records a day for several workers and writes each wage diary", async () => {
    const other = await makeUser({ role: "worker", full_name: "Sunita Devi", worker_id: "SS-900002" });
    const token = await employerToken();

    const res = await api
      .post("/api/v1/records/muster-roll/confirm")
      .set("Authorization", `Bearer ${token}`)
      .send({
        work_date: "2026-11-20",
        workers: [
          { worker_id: String(worker._id), wage_basis: "day", agreed_wage: 800 },
          { worker_id: String(other._id), wage_basis: "day", agreed_wage: 750 },
        ],
      });
    expect(res.status).toBe(201);
    expect(res.body.recorded).toBe(2);

    const engagements = await Engagement.find({ employer_account_id: employer._id });
    expect(engagements).toHaveLength(2);
    expect(engagements.every((e) => e.status === "worked")).toBe(true);
    expect(engagements.every((e) => e.employer_confirmed_at instanceof Date)).toBe(true);

    const days = await WageEntry.find({ employer_account_id: employer._id });
    expect(days).toHaveLength(2);
    expect(days.every((d) => d.source === "employer_confirmed")).toBe(true);
  });

  it("refuses a future date and never overwrites an existing day", async () => {
    const token = await employerToken();
    const future = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    const fut = await api
      .post("/api/v1/records/muster-roll/confirm")
      .set("Authorization", `Bearer ${token}`)
      .send({ work_date: future, workers: [{ worker_id: String(worker._id), agreed_wage: 500 }] });
    expect(fut.status).toBe(422);
    expect(fut.body.code).toBe("future_date");

    const body = {
      work_date: "2026-11-21",
      workers: [{ worker_id: String(worker._id), wage_basis: "day", agreed_wage: 800 }],
    };
    const first = await api
      .post("/api/v1/records/muster-roll/confirm")
      .set("Authorization", `Bearer ${token}`)
      .send(body);
    expect(first.body.recorded).toBe(1);

    const second = await api
      .post("/api/v1/records/muster-roll/confirm")
      .set("Authorization", `Bearer ${token}`)
      .send(body);
    expect(second.body.recorded).toBe(0);
    expect(second.body.results[0].reason).toBe("already_recorded");
    expect(await Engagement.countDocuments({ employer_account_id: employer._id })).toBe(1);
  });

  it("is employer-only", async () => {
    const res = await api
      .post("/api/v1/records/muster-roll/confirm")
      .set("Authorization", `Bearer ${await workerToken()}`)
      .send({ work_date: "2026-11-20", workers: [] });
    expect(res.status).toBe(403);
  });
});

// ── 6. Audit chain ──────────────────────────────────────────────────
describe("audit chain", () => {
  it("verifies clean history and detects an edited row", async () => {
    await auditEntries();
    const clean = await verifyAuditChain();
    expect(clean.ok).toBe(true);
    expect(clean.entries).toBeGreaterThan(0);

    // Edit a row the way an insider with database access would.
    const target = await AuditLog.findOne({}).sort({ _id: 1 });
    await AuditLog.collection.updateOne(
      { _id: target._id },
      { $set: { actor_identifier: "someone-else" } },
    );

    const broken = await verifyAuditChain();
    expect(broken.ok).toBe(false);
    expect(broken.broken_at).toBe(String(target._id));
  });

  it("exposes the check to a superadmin and refuses everyone else", async () => {
    const plain = await api
      .get("/api/v1/government/audit-chain")
      .set("Authorization", `Bearer ${await govToken()}`);
    expect(plain.status).toBe(403);

    await User.updateOne({ _id: official._id }, { $set: { is_superadmin: true } });
    const res = await api
      .get("/api/v1/government/audit-chain")
      .set("Authorization", `Bearer ${await govToken()}`);
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });
});

/** Two audit writes, so the chain has a link to verify. */
async function auditEntries() {
  const token = await workerToken();
  await api
    .post("/api/v1/account/consent/ai/withdraw")
    .set("Authorization", `Bearer ${token}`)
    .expect(200);
  await api
    .post("/api/v1/account/consent/ai/grant")
    .set("Authorization", `Bearer ${token}`)
    .expect(200);
}
