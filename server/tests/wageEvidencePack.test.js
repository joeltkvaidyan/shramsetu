/**
 * The wage evidence sheet.
 *
 * What a worker takes to a labour office must be their own record, not someone
 * else's: these tests hold the route to worker scoping, the arithmetic, and the
 * honesty of the labels.
 *
 *  - only the caller's entries are counted, whatever ids are in the query;
 *  - a fully paid day is not a claim and is excluded, while the day count still
 *    reflects what was logged;
 *  - an employer-confirmed day is labelled confirmed and cites its Form V slip;
 *    a self-reported day is counted separately and produces the limitation;
 *  - the range is bounded (a bad or over-long period is a 422, not a shrug);
 *  - a non-worker account cannot reach it.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import mongoose from "mongoose";
import supertest from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";

import app from "../src/app.js";
import { User } from "../src/models/User.js";
import { WageEntry } from "../src/models/WageEntry.js";
import { WageSlip } from "../src/models/WageSlip.js";
import { hashPassword } from "../src/utils/crypto.js";

const api = supertest(app);
const PASSWORD = "Evidence@123";
const DAY = 86_400_000;

let mongod;
let worker;
let otherWorker;
let employer;

const iso = (d) => new Date(d).toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * DAY);

async function login(path, body) {
  const res = await api.post(path).send({ ...body, password: PASSWORD });
  expect(res.status).toBe(200);
  return res.body.access_token;
}

function sheet(token, query = "") {
  return api
    .get(`/api/v1/wages/evidence-pack${query}`)
    .set("Authorization", `Bearer ${token}`);
}

beforeAll(async () => {
  mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  await mongoose.connect(mongod.getUri("shramsetu-evidence"));
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), WageEntry.deleteMany({}), WageSlip.deleteMany({})]);
  const password_hash = await hashPassword(PASSWORD);

  worker = await User.create({
    role: "worker",
    full_name: "Evidence Worker",
    mobile_number: "9432100301",
    worker_id: "SS-810001",
    current_state: "Kerala",
    current_district: "Ernakulam",
    password_hash,
    is_phone_verified: true,
    is_active: true,
  });
  otherWorker = await User.create({
    role: "worker",
    full_name: "Other Worker",
    mobile_number: "9432100302",
    worker_id: "SS-810002",
    current_state: "Kerala",
    current_district: "Ernakulam",
    password_hash,
    is_phone_verified: true,
    is_active: true,
  });
  employer = await User.create({
    role: "employer",
    full_name: "Site Owner",
    mobile_number: "9432100303",
    business_name: "Kochi Builders",
    password_hash,
    is_phone_verified: true,
    is_active: true,
  });
});

describe("who the sheet covers", () => {
  it("counts only the caller's own days", async () => {
    await WageEntry.create({
      worker_id: worker._id,
      work_date: daysAgo(3),
      employer_name: "Kochi Builders",
      agreed_amount: 900,
      paid_amount: 400,
    });
    await WageEntry.create({
      worker_id: otherWorker._id,
      work_date: daysAgo(3),
      employer_name: "Kochi Builders",
      agreed_amount: 900,
      paid_amount: 0,
    });

    const token = await login("/api/v1/auth/worker/login", { mobile_number: worker.mobile_number });
    const res = await sheet(token);

    expect(res.status).toBe(200);
    expect(res.body.evidence_pack.totals.days_claimed).toBe(1);
    expect(res.body.evidence_pack.totals.owed).toBe(500);
    expect(res.body.evidence_pack.worker.code).toBe("SS-810001");
  });

  it("refuses a non-worker account", async () => {
    const token = await login("/api/v1/auth/employer/login", { mobile_number: employer.mobile_number });
    const res = await sheet(token);
    expect(res.status).toBe(403);
  });
});

describe("what the sheet says is owed", () => {
  it("groups by employer and leaves a fully paid day out of the claim", async () => {
    await WageEntry.create({
      worker_id: worker._id,
      work_date: daysAgo(10),
      employer_name: "Kochi Builders",
      agreed_amount: 1000,
      paid_amount: 0,
    });
    await WageEntry.create({
      worker_id: worker._id,
      work_date: daysAgo(9),
      employer_name: "Kochi Builders",
      agreed_amount: 1000,
      paid_amount: 600,
    });
    await WageEntry.create({
      worker_id: worker._id,
      work_date: daysAgo(8),
      employer_name: "Kochi Builders",
      agreed_amount: 1000,
      paid_amount: 1000,
      payment_status: "paid",
    });
    await WageEntry.create({
      worker_id: worker._id,
      work_date: daysAgo(7),
      employer_name: "Fort Cafe",
      agreed_amount: 800,
      paid_amount: 0,
    });

    const token = await login("/api/v1/auth/worker/login", { mobile_number: worker.mobile_number });
    const pack = (await sheet(token)).body.evidence_pack;

    expect(pack.totals.days_claimed).toBe(3);
    expect(pack.totals.owed).toBe(2200);
    expect(pack.by_employer.map((g) => g.name)).toEqual(["Fort Cafe", "Kochi Builders"]);

    const builders = pack.by_employer.find((g) => g.name === "Kochi Builders");
    expect(builders.owed).toBe(1400);
    expect(builders.entries.map((e) => e.date)).toEqual([iso(daysAgo(10)), iso(daysAgo(9))]);
  });

  it("labels an employer-confirmed day and cites its wage slip; a self-reported day does not", async () => {
    const engagementId = new mongoose.Types.ObjectId();
    await WageEntry.create({
      worker_id: worker._id,
      work_date: daysAgo(4),
      employer_name: "Kochi Builders",
      agreed_amount: 700,
      paid_amount: 0,
      source: "employer_confirmed",
      employer_account_id: employer._id,
      engagement_id: engagementId,
      confirmed_at: new Date(),
    });
    await WageEntry.create({
      worker_id: worker._id,
      work_date: daysAgo(3),
      employer_name: "Kochi Builders",
      agreed_amount: 700,
      paid_amount: 200,
    });
    await WageSlip.create({
      slip_number: "WS-EVID0001",
      engagement_id: engagementId,
      worker_id: worker._id,
      employer_account_id: employer._id,
      issue_date: new Date(),
      establishment: { name: "Kochi Builders" },
      wage_period: { from: daysAgo(4), to: daysAgo(4), days: 1 },
      employee: { name: worker.full_name, code: worker.worker_id },
      earnings: { basic: 700 },
      gross_wages: 700,
      total_deductions: 0,
      net_wages: 700,
      signature: { name: "Site Owner" },
      form_source_note: "test",
      retain_until: new Date(),
    });

    const token = await login("/api/v1/auth/worker/login", { mobile_number: worker.mobile_number });
    const pack = (await sheet(token)).body.evidence_pack;

    expect(pack.totals.confirmed_days).toBe(1);
    expect(pack.totals.self_reported_days).toBe(1);

    const group = pack.by_employer[0];
    const confirmed = group.entries.find((e) => e.confirmed);
    const self = group.entries.find((e) => !e.confirmed);
    expect(confirmed.wage_slip_number).toBe("WS-EVID0001");
    expect(self.wage_slip_number).toBeNull();
    // A self-reported day must make the sheet say so.
    expect(pack.limitations).toContain("self_reported_days");
    expect(pack.limitations).toContain("not_a_legal_finding");
  });

  it("returns an empty, still-explicit sheet when nothing is owed", async () => {
    const token = await login("/api/v1/auth/worker/login", { mobile_number: worker.mobile_number });
    const res = await sheet(token);

    expect(res.status).toBe(200);
    const pack = res.body.evidence_pack;
    expect(pack.totals.days_claimed).toBe(0);
    expect(pack.totals.owed).toBe(0);
    expect(pack.by_employer).toEqual([]);
  });
});

describe("the period", () => {
  it("defaults to the last 90 days and excludes older days", async () => {
    await WageEntry.create({
      worker_id: worker._id,
      work_date: daysAgo(120),
      employer_name: "Old Site",
      agreed_amount: 500,
      paid_amount: 0,
    });

    const token = await login("/api/v1/auth/worker/login", { mobile_number: worker.mobile_number });
    const pack = (await sheet(token)).body.evidence_pack;

    expect(pack.period.days).toBe(91);
    expect(pack.totals.days_claimed).toBe(0);
  });

  it("honours an explicit range", async () => {
    await WageEntry.create({
      worker_id: worker._id,
      work_date: daysAgo(120),
      employer_name: "Old Site",
      agreed_amount: 500,
      paid_amount: 0,
    });

    const token = await login("/api/v1/auth/worker/login", { mobile_number: worker.mobile_number });
    const from = iso(daysAgo(130));
    const to = iso(daysAgo(110));
    const pack = (await sheet(token, `?from=${from}&to=${to}`)).body.evidence_pack;

    expect(pack.period).toMatchObject({ from, to, days: 21 });
    expect(pack.totals.days_claimed).toBe(1);
    expect(pack.totals.owed).toBe(500);
  });

  it("rejects a malformed, reversed or over-long range instead of guessing", async () => {
    const token = await login("/api/v1/auth/worker/login", { mobile_number: worker.mobile_number });

    expect((await sheet(token, "?from=15-01-2026")).status).toBe(422);
    expect((await sheet(token, "?from=2026-05-01&to=2026-04-01")).status).toBe(422);
    expect((await sheet(token, "?from=2024-01-01&to=2026-01-01")).status).toBe(422);
  });
});
