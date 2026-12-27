/**
 * Worker-confirmed resolution.
 *
 * A labour office can mark a complaint `resolved`; that is a desk decision, not
 * a fixed problem. These tests protect the worker's half of the record:
 *
 *  - only the owner can answer for a complaint, and only once it is resolved;
 *  - confirming is final and does not stack timeline entries on repeat taps;
 *  - sending it back reopens the complaint (`under_review`, `resolved_at`
 *    cleared) and leaves the reason in the timeline, so the same case can be
 *    worked again;
 *  - the government funnel reports "closed by office" and "confirmed by
 *    worker" separately, and counts the worker's answer at all.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import mongoose from "mongoose";
import supertest from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";

import app from "../src/app.js";
import { User } from "../src/models/User.js";
import { Grievance } from "../src/models/Grievance.js";
import { ChatMessage } from "../src/models/Document.js";
import { hashPassword } from "../src/utils/crypto.js";

const api = supertest(app);
const PASSWORD = "Resolution@123";
const DAY = 86_400_000;

let mongod;
let worker;
let otherWorker;
let official;

async function loginWorker(user) {
  const res = await api
    .post("/api/v1/auth/worker/login")
    .send({ mobile_number: user.mobile_number, password: PASSWORD });
  expect(res.status).toBe(200);
  return res.body.access_token;
}

async function loginOfficial() {
  const res = await api
    .post("/api/v1/auth/government/login")
    .send({ employee_id: official.employee_id, password: PASSWORD });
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
    subject: "Two weeks of wages not paid",
    description: "The contractor stopped paying after the second week.",
    status: "submitted",
    priority: "high",
    timeline: [{ status: "submitted", changed_by: "Worker", created_at: new Date() }],
    ...overrides,
  });
}

/** A resolved complaint whose closure happened `days` after it was filed. */
async function resolvedGrievance({ confirmed = false, days = 4, overrides = {} } = {}) {
  const resolvedAt = new Date();
  const g = await makeGrievance({
    status: "resolved",
    resolved_at: resolvedAt,
    ...(confirmed ? { resolution_confirmed_at: resolvedAt } : {}),
    ...overrides,
  });
  // Through the driver, not the model: Mongoose's timestamps plugin keeps
  // `createdAt` out of UpdateOne, and the funnel's median depends on the real
  // filing date being older than the closure.
  await Grievance.collection.updateOne(
    { _id: g._id },
    { $set: { createdAt: new Date(resolvedAt.getTime() - days * DAY) } }
  );
  return g;
}

const answer = (token, id, body) =>
  api
    .post(`/api/v1/grievances/${id}/resolution`)
    .set("Authorization", `Bearer ${token}`)
    .send(body);

beforeAll(async () => {
  mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  await mongoose.connect(mongod.getUri("shramsetu-test"));
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Grievance.deleteMany({}), ChatMessage.deleteMany({})]);
  const password_hash = await hashPassword(PASSWORD);

  worker = await User.create({
    role: "worker",
    full_name: "Resolution Worker",
    mobile_number: "9123400201",
    current_state: "Kerala",
    current_district: "Ernakulam",
    password_hash,
    is_phone_verified: true,
    is_active: true,
  });
  otherWorker = await User.create({
    role: "worker",
    full_name: "Someone Else",
    mobile_number: "9123400202",
    current_state: "Kerala",
    current_district: "Ernakulam",
    password_hash,
    is_phone_verified: true,
    is_active: true,
  });
  official = await User.create({
    role: "government",
    full_name: "Super Admin",
    employee_id: "RES-001",
    mobile_number: "9123400203",
    password_hash,
    is_active: true,
    is_superadmin: true,
  });
});

describe("answering for a complaint", () => {
  it("refuses an answer from anyone but the worker who filed it", async () => {
    const g = await resolvedGrievance();
    const token = await loginWorker(otherWorker);

    const res = await answer(token, g._id, { confirmed: true });
    expect(res.status).toBe(404);

    const after = await Grievance.findById(g._id).lean();
    expect(after.resolution_confirmed_at).toBeNull();
  });

  it("only accepts a resolved complaint", async () => {
    const g = await makeGrievance(); // still submitted
    const token = await loginWorker(worker);

    const res = await answer(token, g._id, { confirmed: true });
    expect(res.status).toBe(400);
    expect(res.body.detail).toMatch(/resolved/i);
  });

  it("requires an explicit true/false answer", async () => {
    const g = await resolvedGrievance();
    const token = await loginWorker(worker);

    const res = await answer(token, g._id, { confirmed: "yes" });
    expect(res.status).toBe(422);
  });
});

describe("confirming a resolution", () => {
  it("records the worker's confirmation and a timeline entry", async () => {
    const g = await resolvedGrievance();
    const token = await loginWorker(worker);

    const res = await answer(token, g._id, { confirmed: true });
    expect(res.status).toBe(200);
    expect(res.body.grievance.resolution_confirmed_at).toBeTruthy();

    const after = await Grievance.findById(g._id).lean();
    expect(after.resolution_confirmed_at).toBeTruthy();
    expect(after.timeline.map((t) => t.status)).toContain("resolution_confirmed");
  });

  it("is idempotent: a second tap does not stack duplicate timeline entries", async () => {
    const g = await resolvedGrievance();
    const token = await loginWorker(worker);

    expect((await answer(token, g._id, { confirmed: true })).status).toBe(200);
    const again = await answer(token, g._id, { confirmed: true });
    expect(again.status).toBe(200);

    const after = await Grievance.findById(g._id).lean();
    expect(after.timeline.filter((t) => t.status === "resolution_confirmed")).toHaveLength(1);
  });
});

describe("sending a complaint back", () => {
  it("reopens it with the worker's reason and a fresh reopen count", async () => {
    const g = await resolvedGrievance();
    const token = await loginWorker(worker);

    const res = await answer(token, g._id, { confirmed: false, note: "Employer still owes ₹4,000." });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("under_review");

    const after = await Grievance.findById(g._id).lean();
    expect(after.status).toBe("under_review");
    expect(after.resolved_at).toBeNull();
    expect(after.reopen_count).toBe(1);
    expect(after.reopened_at).toBeTruthy();
    const last = after.timeline[after.timeline.length - 1];
    expect(last.status).toBe("reopened");
    expect(last.note).toBe("Employer still owes ₹4,000.");
    expect(last.changed_by).toBe("Worker");
  });

  it("cannot be sent back twice in a row, or after the worker confirmed it", async () => {
    const g = await resolvedGrievance();
    const token = await loginWorker(worker);

    expect((await answer(token, g._id, { confirmed: false })).status).toBe(200);
    // It is now under_review, not resolved: a second "not resolved" is refused.
    expect((await answer(token, g._id, { confirmed: false })).status).toBe(400);

    const confirmed = await resolvedGrievance({ confirmed: true });
    const res = await answer(token, confirmed._id, { confirmed: false });
    expect(res.status).toBe(400);
    expect((await Grievance.findById(confirmed._id).lean()).status).toBe("resolved");
  });

  it("leaves the complaint workable again for the labour office", async () => {
    const g = await resolvedGrievance();
    const token = await loginWorker(worker);
    await answer(token, g._id, { confirmed: false, note: "Not fixed." });

    const govToken = await loginOfficial();
    const move = await api
      .post(`/api/v1/government/grievances/${g._id}/status`)
      .set("Authorization", `Bearer ${govToken}`)
      .send({ status: "resolved", note: "Contractor cleared the balance." });
    expect(move.status).toBe(200);

    const after = await Grievance.findById(g._id).lean();
    expect(after.status).toBe("resolved");
    expect(after.reopen_count).toBe(1);
  });
});

describe("the government access funnel", () => {
  it("counts registration, information, filings, closures and the worker's answer separately", async () => {
    // One worker asked the assistant (the assistant's own reply must not count).
    await ChatMessage.create({ user_id: worker._id, role: "user", content: "What is the minimum wage?", language: "en" });
    await ChatMessage.create({ user_id: worker._id, role: "assistant", content: "It is fixed by…", language: "en" });

    await resolvedGrievance({ confirmed: true, days: 4 });
    await resolvedGrievance({ days: 4 });
    const reopened = await resolvedGrievance({ days: 2 });
    await Grievance.updateOne(
      { _id: reopened._id },
      { $set: { status: "under_review", resolved_at: null, reopened_at: new Date(), reopen_count: 1 } }
    );
    await makeGrievance();

    const token = await loginOfficial();
    const res = await api
      .get("/api/v1/government/dashboard/stats")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    const funnel = res.body.funnel;
    expect(funnel.registered_workers).toBe(2);
    expect(funnel.workers_asked_assistant).toBe(1);
    expect(funnel.grievances_filed).toBe(4);
    expect(funnel.resolved_by_office).toBe(2);
    expect(funnel.worker_confirmed).toBe(1);
    expect(funnel.resolved_awaiting_worker).toBe(1);
    expect(funnel.reopened_by_worker).toBe(1);
    // Both closed complaints took four days.
    expect(funnel.median_resolution_days).toBeCloseTo(4, 1);
  });
});
