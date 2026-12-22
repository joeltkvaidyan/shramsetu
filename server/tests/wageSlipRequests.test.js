/**
 * Wage-slip requests.
 *
 * The slip stays employer-issued — a request must never become a document the
 * employer did not sign. These tests hold the loop shut:
 *
 *  - only the worker party can ask, and only on a paid engagement;
 *  - asking twice is one request, and a declined ask can be raised again;
 *  - the employer sees only their own requests and must give a reason to decline;
 *  - issuing the slip fulfils the request automatically;
 *  - the worker's evidence sheet shows the request state on the day it is about.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import mongoose from "mongoose";
import supertest from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";

import app from "../src/app.js";
import { User } from "../src/models/User.js";
import { Engagement } from "../src/models/Engagement.js";
import { WageSlip } from "../src/models/WageSlip.js";
import { WageSlipRequest } from "../src/models/WageSlipRequest.js";
import { WageEntry } from "../src/models/WageEntry.js";
import { Grievance } from "../src/models/Grievance.js";
import { hashPassword } from "../src/utils/crypto.js";

const api = supertest(app);
const PASSWORD = "SlipReq@123";
const DAY = 86_400_000;

let mongod;
let worker;
let otherWorker;
let employer;

async function token(path, body) {
  const res = await api.post(path).send({ ...body, password: PASSWORD });
  expect(res.status).toBe(200);
  return res.body.access_token;
}

const workerToken = () => token("/api/v1/auth/worker/login", { mobile_number: worker.mobile_number });
const employerToken = () =>
  token("/api/v1/auth/employer/login", { mobile_number: employer.mobile_number });

/** A paid engagement — the only state in which a Form V slip can exist. */
function paidEngagement(workerId = worker._id, overrides = {}) {
  const workDate = new Date(Date.now() - 3 * DAY);
  return Engagement.create({
    employer_account_id: employer._id,
    employer_name: "Kochi Builders",
    worker_id: workerId,
    worker_code: "SS-820001",
    worker_name: "Slip Worker",
    occupation: "Mason",
    work_date: workDate,
    wage_basis: "day",
    agreed_wage: 700,
    status: "paid",
    paid_at: new Date(),
    payment: { amount: 700, method: "cash", paid_at: new Date() },
    ...overrides,
  });
}

beforeAll(async () => {
  mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  await mongoose.connect(mongod.getUri("shramsetu-slip-requests"));
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Engagement.deleteMany({}),
    WageSlip.deleteMany({}),
    WageSlipRequest.deleteMany({}),
    WageEntry.deleteMany({}),
    Grievance.deleteMany({}),
  ]);
  const password_hash = await hashPassword(PASSWORD);

  worker = await User.create({
    role: "worker",
    full_name: "Slip Worker",
    mobile_number: "9532100401",
    worker_id: "SS-820001",
    current_state: "Kerala",
    current_district: "Ernakulam",
    password_hash,
    is_phone_verified: true,
    is_active: true,
  });
  otherWorker = await User.create({
    role: "worker",
    full_name: "Someone Else",
    mobile_number: "9532100402",
    worker_id: "SS-820002",
    password_hash,
    is_phone_verified: true,
    is_active: true,
  });
  employer = await User.create({
    role: "employer",
    full_name: "Site Owner",
    mobile_number: "9532100403",
    business_name: "Kochi Builders",
    password_hash,
    is_phone_verified: true,
    is_active: true,
  });
});

describe("asking for a slip", () => {
  it("creates one request for the worker's own paid engagement", async () => {
    const engagement = await paidEngagement();
    const res = await api
      .post("/api/v1/wage-slips/requests")
      .set("Authorization", `Bearer ${await workerToken()}`)
      .send({ engagement_id: String(engagement._id), note: "For my wage claim." });

    expect(res.status).toBe(201);
    expect(res.body.request.status).toBe("pending");
    expect(res.body.request.note).toBe("For my wage claim.");
    expect(await WageSlipRequest.countDocuments({})).toBe(1);
  });

  it("is idempotent — asking twice is the same request", async () => {
    const engagement = await paidEngagement();
    const auth = `Bearer ${await workerToken()}`;
    const first = await api
      .post("/api/v1/wage-slips/requests")
      .set("Authorization", auth)
      .send({ engagement_id: String(engagement._id) });
    const second = await api
      .post("/api/v1/wage-slips/requests")
      .set("Authorization", auth)
      .send({ engagement_id: String(engagement._id) });

    expect(second.status).toBe(200);
    expect(second.body.request.id).toBe(first.body.request.id);
    expect(await WageSlipRequest.countDocuments({})).toBe(1);
  });

  it("refuses another worker's engagement, an unpaid engagement, and an existing slip", async () => {
    const other = await paidEngagement(otherWorker._id);
    const auth = `Bearer ${await workerToken()}`;
    expect(
      (
        await api
          .post("/api/v1/wage-slips/requests")
          .set("Authorization", auth)
          .send({ engagement_id: String(other._id) })
      ).status,
    ).toBe(404);

    const unpaid = await paidEngagement(worker._id, {
      status: "worked",
      paid_at: null,
      payment: { amount: 0, method: "cash", paid_at: null },
    });
    expect(
      (
        await api
          .post("/api/v1/wage-slips/requests")
          .set("Authorization", auth)
          .send({ engagement_id: String(unpaid._id) })
      ).status,
    ).toBe(409);

    const slipped = await paidEngagement();
    await WageSlip.create({
      slip_number: "WS-REQ0001",
      engagement_id: slipped._id,
      worker_id: worker._id,
      employer_account_id: employer._id,
      issue_date: new Date(),
      establishment: { name: "Kochi Builders" },
      wage_period: { from: slipped.work_date, to: slipped.work_date, days: 1 },
      employee: { name: worker.full_name },
      earnings: { basic: 700 },
      gross_wages: 700,
      total_deductions: 0,
      net_wages: 700,
      signature: { name: "Site Owner" },
      form_source_note: "test",
      retain_until: new Date(),
    });
    expect(
      (
        await api
          .post("/api/v1/wage-slips/requests")
          .set("Authorization", auth)
          .send({ engagement_id: String(slipped._id) })
      ).status,
    ).toBe(409);
  });
});

describe("the employer's side", () => {
  it("sees only their own requests", async () => {
    const mine = await paidEngagement();
    await WageSlipRequest.create({
      engagement_id: mine._id,
      worker_id: worker._id,
      employer_account_id: employer._id,
      status: "pending",
      requested_at: new Date(),
    });
    const foreign = new mongoose.Types.ObjectId();
    await WageSlipRequest.create({
      engagement_id: new mongoose.Types.ObjectId(),
      worker_id: otherWorker._id,
      employer_account_id: foreign,
      status: "pending",
      requested_at: new Date(),
    });

    const res = await api
      .get("/api/v1/wage-slips/requests")
      .set("Authorization", `Bearer ${await employerToken()}`);

    expect(res.status).toBe(200);
    expect(res.body.requests).toHaveLength(1);
    expect(res.body.requests[0].engagement.id).toBe(String(mine._id));
  });

  it("requires a readable reason to decline, and the worker can ask again", async () => {
    const engagement = await paidEngagement();
    const auth = `Bearer ${await workerToken()}`;
    const created = await api
      .post("/api/v1/wage-slips/requests")
      .set("Authorization", auth)
      .send({ engagement_id: String(engagement._id) });
    const id = created.body.request.id;

    expect(
      (
        await api
          .post(`/api/v1/wage-slips/requests/${id}/decline`)
          .set("Authorization", `Bearer ${await employerToken()}`)
          .send({ reason: "no" })
      ).status,
    ).toBe(422);

    const declined = await api
      .post(`/api/v1/wage-slips/requests/${id}/decline`)
      .set("Authorization", `Bearer ${await employerToken()}`)
      .send({ reason: "The establishment does not issue slips." });
    expect(declined.status).toBe(200);
    expect(declined.body.request.status).toBe("declined");

    const again = await api
      .post("/api/v1/wage-slips/requests")
      .set("Authorization", auth)
      .send({ engagement_id: String(engagement._id) });
    expect(again.status).toBe(201);
    expect(again.body.request.status).toBe("pending");
    expect(await WageSlipRequest.countDocuments({})).toBe(1);
  });

  it("is fulfilled by issuing the slip through the existing route", async () => {
    const engagement = await paidEngagement();
    const workerAuth = `Bearer ${await workerToken()}`;
    await api
      .post("/api/v1/wage-slips/requests")
      .set("Authorization", workerAuth)
      .send({ engagement_id: String(engagement._id) });

    const issued = await api
      .post("/api/v1/wage-slips")
      .set("Authorization", `Bearer ${await employerToken()}`)
      .send({ engagement_id: String(engagement._id) });
    expect(issued.status).toBe(201);

    const after = await WageSlipRequest.findOne({ engagement_id: engagement._id });
    expect(after.status).toBe("fulfilled");
    expect(after.responded_at).toBeTruthy();
  });
});

describe("what the worker sees", () => {
  it("lists a paid day that has no slip, without counting it as owed", async () => {
    const engagement = await paidEngagement();
    await WageEntry.create({
      worker_id: worker._id,
      work_date: engagement.work_date,
      employer_name: "Kochi Builders",
      agreed_amount: 700,
      paid_amount: 700,
      payment_status: "paid",
      source: "employer_confirmed",
      engagement_id: engagement._id,
      employer_account_id: employer._id,
    });
    const auth = `Bearer ${await workerToken()}`;
    await api
      .post("/api/v1/wage-slips/requests")
      .set("Authorization", auth)
      .send({ engagement_id: String(engagement._id) });

    const res = await api.get("/api/v1/wages/evidence-pack").set("Authorization", auth);
    expect(res.status).toBe(200);
    const pack = res.body.evidence_pack;
    // It is not a claim: nothing is owed on a fully paid day.
    expect(pack.by_employer).toEqual([]);
    expect(pack.totals.owed).toBe(0);
    expect(pack.paid_without_slip).toHaveLength(1);
    expect(pack.paid_without_slip[0].engagement_id).toBe(String(engagement._id));
    expect(pack.paid_without_slip[0].slip_request_status).toBe("pending");
  });
});

describe("the worker's deadline clock", () => {
  it("reports days filed, days left, and whether the office deadline has passed", async () => {
    const grievance = await Grievance.create({
      owner_id: worker._id,
      owner_state: "Kerala",
      owner_district: "Ernakulam",
      complaint_number: "GR-CLOCK1",
      category: "unpaid_wages",
      subject: "Wages",
      description: "Not paid.",
      status: "under_review",
      priority: "high",
      sla_deadline: new Date(Date.now() - 2 * DAY),
      timeline: [{ status: "submitted", changed_by: "Worker", created_at: new Date() }],
    });
    await Grievance.collection.updateOne(
      { _id: grievance._id },
      { $set: { createdAt: new Date(Date.now() - 20 * DAY) } },
    );

    const res = await api
      .get(`/api/v1/grievances/${grievance._id}`)
      .set("Authorization", `Bearer ${await workerToken()}`);

    expect(res.status).toBe(200);
    expect(res.body.days_since_filed).toBe(20);
    expect(res.body.days_to_deadline).toBe(-2);
    expect(res.body.sla_overdue).toBe(true);
  });

  it("does not call a resolved complaint overdue", async () => {
    const grievance = await Grievance.create({
      owner_id: worker._id,
      owner_state: "Kerala",
      owner_district: "Ernakulam",
      complaint_number: "GR-CLOCK2",
      category: "unpaid_wages",
      subject: "Wages",
      description: "Paid after the deadline.",
      status: "resolved",
      priority: "high",
      sla_deadline: new Date(Date.now() - 5 * DAY),
      resolved_at: new Date(),
      timeline: [{ status: "submitted", changed_by: "Worker", created_at: new Date() }],
    });

    const res = await api
      .get(`/api/v1/grievances/${grievance._id}`)
      .set("Authorization", `Bearer ${await workerToken()}`);

    expect(res.body.sla_overdue).toBe(false);
  });
});
