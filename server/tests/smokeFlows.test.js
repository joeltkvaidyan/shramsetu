/**
 * End-to-end smoke tests for the main worker flows, in one file:
 *   1. a worker registers, verifies the phone OTP, and gets a session;
 *   2. the worker starts and updates a scheme application ("claim");
 *   3. the worker uploads a document and downloads it back unchanged.
 *
 * These run against the full Express stack and an in-memory MongoDB, so they
 * catch wiring mistakes that unit tests miss.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import mongoose from "mongoose";
import supertest from "supertest";
import crypto from "node:crypto";
import { MongoMemoryServer } from "mongodb-memory-server";

import app from "../src/app.js";
import { User } from "../src/models/User.js";
import { OtpCode } from "../src/models/Document.js";
import { GovernmentScheme, SchemeCategory } from "../src/models/Scheme.js";
import { hashOtp } from "../src/utils/crypto.js";

const api = supertest(app);
let mongod;
let scheme;
let token;
let workerId;
let documentId;

const mobile = `9${crypto.randomInt(100000000, 999999999)}`;
const auth = () => ({ Authorization: `Bearer ${token}` });
const PNG_BYTES = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  crypto.randomBytes(64),
]);

async function seedScheme() {
  await SchemeCategory.create({ slug: "smoke", name: "Smoke", order: 1 });
  return GovernmentScheme.create({
    slug: "smoke-scheme",
    name: "Smoke Test Scheme",
    short_name: "Smoke",
    level: "central",
    department: "Test Department",
    category_slug: "smoke",
    description: "A scheme created only for the smoke tests.",
    eligibility_summary: "Worker aged 18 or older.",
    required_documents: ["Aadhaar card"],
    application_steps: ["Open the official portal"],
    last_verified_at: new Date("2026-12-01T00:00:00.000Z"),
    is_active: true,
  });
}

beforeAll(async () => {
  mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  await mongoose.connect(mongod.getUri("shramsetu-smoke"));
  scheme = await seedScheme();
});

afterAll(async () => {
  await mongoose.connection.dropDatabase().catch(() => {});
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

describe("worker register → verify → claim → document upload", () => {
  it("registers a new worker and returns one recovery key", async () => {
    const res = await api.post("/api/v1/auth/worker/register").send({
      full_name: "Smoke Worker",
      mobile_number: mobile,
      password: "Smoke@123",
      occupation: "construction",
    });
    expect(res.status).toBe(201);
    expect(res.body.worker_id).toMatch(/^SS-\d{6}$/);
    expect(res.body.recovery_key).toMatch(/^SRK-/);
    workerId = res.body.worker_id;
  });

  it("verifies the phone OTP and returns a worker session", async () => {
    await OtpCode.create({
      mobile_number: mobile,
      code_hash: hashOtp("123456"),
      purpose: "register",
      expires_at: new Date(Date.now() + 5 * 60_000),
    });
    const res = await api
      .post("/api/v1/auth/worker/otp/verify")
      .send({ mobile_number: mobile, otp: "123456" });
    expect(res.status).toBe(200);
    expect(res.body.access_token).toBeTruthy();
    expect(res.body.worker.worker_id).toBe(workerId);
    token = res.body.access_token;
  });

  it("starts a scheme application and moves it forward", async () => {
    const started = await api
      .post("/api/v1/schemes/applications")
      .set(auth())
      .send({ scheme_id: String(scheme._id) });
    expect(started.status).toBe(201);
    const applicationId = started.body.application.id;
    expect(started.body.application.status).toBe("not_started");

    const updated = await api
      .patch(`/api/v1/schemes/applications/${applicationId}`)
      .set(auth())
      .send({ status: "applied_on_portal", reference_number: "SMOKE-REF-1" });
    expect(updated.status).toBe(200);
    expect(updated.body.application.status).toBe("applied_on_portal");
    expect(updated.body.application.reference_number).toBe("SMOKE-REF-1");
  });

  it("uploads a document and downloads it back unchanged", async () => {
    const uploaded = await api
      .post("/api/v1/documents")
      .set(auth())
      .attach("file", PNG_BYTES, "aadhaar.png");
    expect(uploaded.status).toBe(201);
    documentId = uploaded.body.id;
    expect(documentId).toBeTruthy();

    const list = await api.get("/api/v1/documents").set(auth());
    expect(list.status).toBe(200);
    expect(list.body.some((d) => d.id === documentId)).toBe(true);

    const downloaded = await api
      .get(`/api/v1/documents/${documentId}/download`)
      .set(auth())
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => cb(null, Buffer.concat(chunks)));
      });
    expect(downloaded.status).toBe(200);
    expect(Buffer.compare(downloaded.body, PNG_BYTES)).toBe(0);
  });

  it("keeps the worker account pending until an official accepts it", async () => {
    const user = await User.findOne({ worker_id: workerId });
    expect(user.is_phone_verified).toBe(true);
    expect(user.gov_approve_status).toBe("pending");
  });
});
