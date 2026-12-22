/**
 * Production operations: readiness probe, graceful-restart surface, and real
 * SMS delivery of the OTP.
 *
 * The OTP is the only door into a worker's account. Before this, every
 * deployment printed the code to the server log, which means a worker with a
 * phone — the entire intended audience — could not register at all. These
 * tests hold the delivery path to three rules:
 *
 *  - the request the gateway receives actually carries the code and the number
 *    in the gateway's own shape (MSG91 / Twilio / generic webhook);
 *  - a gateway failure reaches the worker as 502 "could not send", never as
 *    200 "sent" — and the OTP row is removed so the resend cooldown does not
 *    lock them out;
 *  - production refuses to boot on `SMS_PROVIDER=terminal`.
 */
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import mongoose from "mongoose";
import supertest from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";

import app from "../src/app.js";
import { config, smsConfigProblems } from "../src/config.js";
import { send, otpMessage } from "../src/services/smsAdapter.js";
import { readinessPayload } from "../src/utils/health.js";
import { OtpCode } from "../src/models/Document.js";

const api = supertest(app);
const MOBILE = "9876500011";

let mongod;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  await mongoose.connect(mongod.getUri("shramsetu-ops"));
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

/** Replace global fetch for one test and restore it afterwards. */
function stubFetch(impl) {
  const original = globalThis.fetch;
  globalThis.fetch = vi.fn(impl);
  return () => {
    globalThis.fetch = original;
  };
}

const originalSms = { ...config.sms, msg91: { ...config.sms.msg91 }, twilio: { ...config.sms.twilio }, webhook: { ...config.sms.webhook } };

afterEach(() => {
  config.sms.provider = originalSms.provider;
  config.sms.msg91 = { ...originalSms.msg91 };
  config.sms.twilio = { ...originalSms.twilio };
  config.sms.webhook = { ...originalSms.webhook };
});

describe("readiness probe", () => {
  it("reports ready only when the database connection is up", () => {
    expect(readinessPayload(1, 12.4)).toMatchObject({ status: "ready", db: "connected", uptime_seconds: 12 });
    expect(readinessPayload(0, 1)).toMatchObject({ status: "not_ready", db: "disconnected" });
    expect(readinessPayload(2, 1)).toMatchObject({ status: "not_ready", db: "connecting" });
    expect(readinessPayload(99, 1)).toMatchObject({ status: "not_ready", db: "unknown" });
  });

  it("answers 200 on /health/ready while connected, and /health without touching the DB", async () => {
    const health = await api.get("/health");
    expect(health.status).toBe(200);
    expect(health.body).toMatchObject({ status: "ok", service: "shramsetu-server" });

    const ready = await api.get("/health/ready");
    expect(ready.status).toBe(200);
    expect(ready.body).toMatchObject({ status: "ready", db: "connected" });
    expect(typeof ready.body.uptime_seconds).toBe("number");
  });
});

describe("SMS configuration guard", () => {
  it("refuses terminal delivery and each provider's missing credentials", () => {
    expect(smsConfigProblems({ ...config.sms, provider: "terminal" }).join(" ")).toContain("SMS_PROVIDER=terminal");
    expect(
      smsConfigProblems({
        ...config.sms,
        provider: "msg91",
        msg91: { authKey: "", templateId: "", url: "https://example.invalid" },
      }).join(" "),
    ).toContain("MSG91_AUTH_KEY");
    expect(
      smsConfigProblems({ ...config.sms, provider: "webhook", webhook: { url: "", token: "" } }).join(" "),
    ).toContain("SMS_WEBHOOK_URL");
    expect(smsConfigProblems({ ...config.sms, provider: "carrier-pigeon" }).join(" ")).toContain("not supported");
  });

  it("allows terminal delivery only when the demo escape hatch is explicit", () => {
    expect(
      smsConfigProblems({ ...config.sms, provider: "terminal", allowTerminalInProduction: false }),
    ).toHaveLength(1);
    expect(
      smsConfigProblems({ ...config.sms, provider: "terminal", allowTerminalInProduction: true }),
    ).toEqual([]);
  });

  it("accepts a fully configured gateway", () => {
    const sms = {
      ...config.sms,
      provider: "msg91",
      msg91: { authKey: "k", templateId: "t", url: "https://control.msg91.com/api/v5/otp" },
    };
    expect(smsConfigProblems(sms)).toEqual([]);
  });
});

describe("SMS delivery", () => {
  it("sends the code through MSG91 in MSG91's shape", async () => {
    config.sms.provider = "msg91";
    config.sms.msg91 = { authKey: "key-123", templateId: "tpl-9", url: "https://control.msg91.com/api/v5/otp" };
    const calls = [];
    const restore = stubFetch(async (url, init) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ type: "success", message: "ok" }), { status: 200 });
    });

    await send(MOBILE, "123456");
    restore();

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://control.msg91.com/api/v5/otp");
    expect(calls[0].init.headers.authkey).toBe("key-123");
    const body = JSON.parse(calls[0].init.body);
    expect(body).toMatchObject({ template_id: "tpl-9", mobile: `91${MOBILE}`, otp: "123456" });
    expect(JSON.stringify(body)).not.toContain("is your ShramSetu"); // text lives in the DLT template
  });

  it("sends through Twilio with basic auth and the worker's number", async () => {
    config.sms.provider = "twilio";
    config.sms.twilio = { accountSid: "AC123", authToken: "secret", from: "+911234567890" };
    const calls = [];
    const restore = stubFetch(async (url, init) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ sid: "SM1" }), { status: 201 });
    });

    await send(MOBILE, "654321");
    restore();

    expect(calls[0].url).toContain("/Accounts/AC123/Messages.json");
    expect(calls[0].init.headers.Authorization).toBe(`Basic ${Buffer.from("AC123:secret").toString("base64")}`);
    const form = new URLSearchParams(calls[0].init.body);
    expect(form.get("To")).toBe(`+91${MOBILE}`);
    expect(form.get("From")).toBe("+911234567890");
    expect(form.get("Body")).toContain("654321");
  });

  it("sends through a generic gateway webhook with an optional bearer token", async () => {
    config.sms.provider = "webhook";
    config.sms.webhook = { url: "https://sms.example.org/send", token: "tok" };
    const calls = [];
    const restore = stubFetch(async (url, init) => {
      calls.push({ url, init });
      return new Response("queued", { status: 202 });
    });

    await send(MOBILE, "111222");
    restore();

    expect(calls[0].url).toBe("https://sms.example.org/send");
    expect(calls[0].init.headers.Authorization).toBe("Bearer tok");
    expect(JSON.parse(calls[0].init.body)).toMatchObject({
      to: `+91${MOBILE}`,
      message: otpMessage("111222"),
    });
  });

  it("rejects when the gateway answers non-2xx instead of pretending it sent", async () => {
    config.sms.provider = "webhook";
    config.sms.webhook = { url: "https://sms.example.org/send", token: "" };
    const restore = stubFetch(async () => new Response("quota exceeded", { status: 429 }));

    await expect(send(MOBILE, "000000")).rejects.toThrow(/HTTP 429/);
    restore();
  });

  it("rejects when the gateway is unreachable", async () => {
    config.sms.provider = "twilio";
    config.sms.twilio = { accountSid: "AC1", authToken: "t", from: "+911" };
    const restore = stubFetch(async () => {
      throw new TypeError("fetch failed");
    });

    await expect(send(MOBILE, "000000")).rejects.toThrow(/unreachable/);
    restore();
  });
});

describe("OTP request over a failing gateway", () => {
  it("answers 502 and leaves no OTP row behind, so the next try is not rate-limited", async () => {
    config.sms.provider = "msg91";
    config.sms.msg91 = { authKey: "k", templateId: "t", url: "https://control.msg91.com/api/v5/otp" };
    const restore = stubFetch(async () => new Response("down", { status: 503 }));

    const res = await api.post("/api/v1/auth/worker/login/otp/request").send({ mobile_number: MOBILE });
    restore();

    expect(res.status).toBe(502);
    expect(res.body.detail).toBe("Could not send OTP");
    // Nothing delivered ⇒ nothing left that would start the resend cooldown.
    expect(await OtpCode.countDocuments({ mobile_number: MOBILE })).toBe(0);
  });

  it("answers 200 only after the gateway accepted the message", async () => {
    config.sms.provider = "msg91";
    config.sms.msg91 = { authKey: "k", templateId: "t", url: "https://control.msg91.com/api/v5/otp" };
    const restore = stubFetch(async () => new Response(JSON.stringify({ type: "success" }), { status: 200 }));

    const res = await api.post("/api/v1/auth/worker/login/otp/request").send({ mobile_number: MOBILE });
    restore();

    expect(res.status).toBe(200);
    expect(res.body.detail).toBe("OTP sent");
    expect(await OtpCode.countDocuments({ mobile_number: MOBILE })).toBe(1);
  });
});
