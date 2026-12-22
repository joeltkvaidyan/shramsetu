/**
 * Employer self-service password reset.
 *
 * An employer who forgot the password used to be stuck: OTP login starts a
 * session but never lets them choose a new password. The reset hands that over
 * to a code sent to the account's own mobile, so the properties worth protecting
 * are the ones that make the code trustworthy:
 *
 *  - the request endpoint answers identically for numbers with no account, so it
 *    cannot be used to find out which employers exist;
 *  - a wrong code changes nothing, and a new password under six characters is
 *    refused before the code is burned;
 *  - a code works exactly once;
 *  - success revokes every existing session, because a reset is often done
 *    precisely because someone else has been using the account.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import mongoose from "mongoose";
import supertest from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";

// Terminal delivery would only print; capture the code instead (and keep the
// real adapter's failure semantics out of the way).
const sms = vi.hoisted(() => ({ sent: [] }));
vi.mock("../src/services/smsAdapter.js", () => ({
  send: async (mobile, code) => {
    sms.sent.push({ mobile, code });
  },
}));

const { default: app } = await import("../src/app.js");
const { User } = await import("../src/models/User.js");
const { Session } = await import("../src/models/Session.js");
const { OtpCode } = await import("../src/models/Document.js");
const { hashPassword, hashOtp } = await import("../src/utils/crypto.js");

const api = supertest(app);

const MOBILE = "9123400101";
const UNKNOWN = "9123499999";
const PASSWORD = "Employer@123";
const NEW_PASSWORD = "Employer@456";

let mongod;
let employer;

/** A live recovery code for `mobile`, exactly as issueOtp would have written it. */
async function giveOtp(mobile, code) {
  await OtpCode.deleteMany({ mobile_number: mobile, purpose: "recovery" });
  await OtpCode.create({
    mobile_number: mobile,
    code_hash: hashOtp(code),
    purpose: "recovery",
    expires_at: new Date(Date.now() + 60_000),
    last_sent_at: new Date(),
  });
}

const requestReset = (mobile) =>
  api.post("/api/v1/auth/employer/password-reset/request").send({ mobile_number: mobile });

const confirmReset = (mobile, otp, new_password) =>
  api.post("/api/v1/auth/employer/password-reset/confirm").send({ mobile_number: mobile, otp, new_password });

const login = (password, mobile = MOBILE) =>
  api.post("/api/v1/auth/employer/login").send({ mobile_number: mobile, password });

function cookieValue(res, name) {
  for (const entry of res.headers["set-cookie"] || []) {
    const [pair] = entry.split(";");
    const index = pair.indexOf("=");
    if (pair.slice(0, index).trim() === name) return decodeURIComponent(pair.slice(index + 1));
  }
  return null;
}

beforeAll(async () => {
  mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  await mongoose.connect(mongod.getUri("shramsetu-test"));
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

beforeEach(async () => {
  sms.sent.length = 0;
  await User.deleteMany({ mobile_number: { $in: [MOBILE, UNKNOWN] } });
  await OtpCode.deleteMany({ mobile_number: { $in: [MOBILE, UNKNOWN] } });
  await Session.deleteMany({});
  employer = await User.create({
    role: "employer",
    full_name: "Reset Test Employer",
    business_name: "Reset Constructions",
    mobile_number: MOBILE,
    password_hash: await hashPassword(PASSWORD),
    is_phone_verified: true,
    is_active: true,
    gov_approve_status: "pending",
  });
});

describe("requesting a reset code", () => {
  it("answers identically for an unknown number and mints no code for it", async () => {
    const known = await requestReset(MOBILE);
    const unknown = await requestReset(UNKNOWN);

    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(unknown.body).toEqual(known.body);

    expect(await OtpCode.countDocuments({ mobile_number: UNKNOWN })).toBe(0);
    const sent = await OtpCode.countDocuments({ mobile_number: MOBILE, purpose: "recovery" });
    expect(sent).toBe(1);
    expect(sms.sent.filter((entry) => entry.mobile === MOBILE)).toHaveLength(1);
  });

  it("refuses a number that is not a valid Indian mobile", async () => {
    const res = await requestReset("12345");
    expect(res.status).toBe(422);
  });
});

describe("confirming a reset", () => {
  it("rejects a wrong code and leaves the password alone", async () => {
    await giveOtp(MOBILE, "313455");

    const wrong = await confirmReset(MOBILE, "000000", NEW_PASSWORD);
    expect(wrong.status).toBe(400);
    expect(wrong.body.detail).toBe("Incorrect OTP.");

    expect((await login(PASSWORD)).status).toBe(200);
    expect((await login(NEW_PASSWORD)).status).toBe(401);
  });

  it("refuses a too-short password before the code is spent, so it can still be used", async () => {
    await giveOtp(MOBILE, "313455");

    const short = await confirmReset(MOBILE, "313455", "12345");
    expect(short.status).toBe(422);
    expect((await login(PASSWORD)).status).toBe(200);

    const ok = await confirmReset(MOBILE, "313455", NEW_PASSWORD);
    expect(ok.status).toBe(200);
    expect((await login(NEW_PASSWORD)).status).toBe(200);
  });

  it("changes the password with a correct code, and the code cannot be used twice", async () => {
    await giveOtp(MOBILE, "313455");

    const ok = await confirmReset(MOBILE, "313455", NEW_PASSWORD);
    expect(ok.status).toBe(200);

    expect((await login(PASSWORD)).status).toBe(401);
    expect((await login(NEW_PASSWORD)).status).toBe(200);

    const reuse = await confirmReset(MOBILE, "313455", "Employer@789");
    expect(reuse.status).toBe(400);
    expect((await login("Employer@789")).status).toBe(401);
    expect((await login(NEW_PASSWORD)).status).toBe(200);
  });

  it("does not touch verification or the labour-office approval gate", async () => {
    await giveOtp(MOBILE, "313455");
    expect((await confirmReset(MOBILE, "313455", NEW_PASSWORD)).status).toBe(200);

    const after = await User.findById(employer._id).lean();
    expect(after.is_phone_verified).toBe(true);
    expect(after.is_active).toBe(true);
    expect(after.gov_approve_status).toBe("pending");
  });

  it("does not reset a disabled account", async () => {
    await User.updateOne({ _id: employer._id }, { $set: { is_active: false } });
    await giveOtp(MOBILE, "313455");

    const res = await confirmReset(MOBILE, "313455", NEW_PASSWORD);
    // A disabled account is refused even with a live code, and the refusal does
    // not reveal the password was accepted.
    expect(res.status).toBe(403);
    // The password was not changed: the old one still matches (and is then
    // refused as a disabled account), the new one does not match at all.
    expect((await login(NEW_PASSWORD)).status).toBe(401);
    expect((await login(PASSWORD)).status).toBe(403);
  });
});

describe("sessions after a reset", () => {
  it("revokes every existing session so an old login cannot refresh", async () => {
    const signedIn = await login(PASSWORD);
    expect(signedIn.status).toBe(200);
    const refresh = cookieValue(signedIn, "st_refresh");
    const csrf = cookieValue(signedIn, "st_csrf");
    expect(refresh).toBeTruthy();
    expect(await Session.countDocuments({ user_id: employer._id, revoked_at: null })).toBe(1);

    await giveOtp(MOBILE, "313455");
    expect((await confirmReset(MOBILE, "313455", NEW_PASSWORD)).status).toBe(200);

    const rows = await Session.find({ user_id: employer._id }).lean();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.revoked_at !== null)).toBe(true);
    expect(rows.every((row) => row.revoked_reason === "password_reset")).toBe(true);

    // The device that was already signed in can no longer trade its cookie.
    const renewed = await api
      .post("/api/v1/auth/refresh")
      .set("Cookie", `st_refresh=${refresh}; st_csrf=${csrf}`)
      .set("X-CSRF-Token", csrf);
    expect(renewed.status).toBe(401);

    // A fresh sign-in with the new password works.
    expect((await login(NEW_PASSWORD)).status).toBe(200);
  });
});
