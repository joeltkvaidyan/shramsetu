import fs from "node:fs";
import { config } from "../config.js";
import { consumeSms } from "../utils/smsBudget.js";

/**
 * SMS delivery adapter.
 *
 * Two kinds of message travel through here, and they are not the same thing:
 *
 *   send(mobile, code)            the OTP — the only door into an account
 *   sendText(mobile, message)     an event notification ("your complaint
 *                                 moved", "your wage slip is ready")
 *
 * Providers:
 *   SMS_PROVIDER=terminal   prints to the server log (development only —
 *                           production refuses to boot with it)
 *   SMS_PROVIDER=msg91      MSG91 Send-OTP v5 for OTPs; MSG91's Flow API for
 *                           notifications, which needs its own template id
 *   SMS_PROVIDER=twilio     Twilio Programmable SMS
 *   SMS_PROVIDER=webhook    any gateway: POST {to, message, sender_id, type}
 *
 * A non-2xx answer, a timeout, or a gateway-level error REJECTS. The OTP caller
 * (routes/auth.js) then deletes the OTP row and answers 502, so a worker is
 * never told "code sent" when nothing was delivered.
 *
 * Every message is charged to the daily budget first (utils/smsBudget.js). A
 * refused budget is a failed send, never a silent drop that still answers 200.
 *
 * The provider is read from `config` on every call, not captured at import, so a
 * deployment (and a test) can change it without reloading the module.
 */

function otpMessage(code) {
  const minutes = Math.max(1, Math.round(config.otp.expireSeconds / 60));
  return `${code} is your ShramSetu verification code. It expires in ${minutes} minutes. Never share it with anyone.`;
}

async function postJson(url, init, label) {
  let res;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(config.sms.timeoutMs) });
  } catch (err) {
    // Network failure or timeout. Name the gateway so the server log shows
    // which hop failed; `AbortSignal.timeout` surfaces as an AbortError.
    throw new Error(`${label} unreachable: ${err?.name === "AbortError" ? "timed out" : err.message}`);
  }
  const body = await res.text().catch(() => "");
  if (!res.ok) {
    // Gateway bodies can be long HTML pages; keep the log readable. They never
    // contain the code we sent (the message is a request parameter, not the
    // echoed payload), but truncate anyway rather than trust that.
    throw new Error(`${label} rejected the message: HTTP ${res.status} ${body.slice(0, 200)}`);
  }
  return body;
}

/** MSG91 answers 200 with `{"type":"error"}` for some failures — check the body. */
function assertMsg91Ok(body, label = "MSG91") {
  try {
    const parsed = JSON.parse(body);
    if (parsed?.type === "error") {
      throw new Error(`${label} rejected the message: ${String(parsed.message || "").slice(0, 200)}`);
    }
  } catch (err) {
    if (err instanceof SyntaxError) {
      // A non-JSON 2xx is not something we can call a success.
      throw new Error(`${label} returned an unreadable answer: ${body.slice(0, 200)}`);
    }
    throw err;
  }
}

async function sendMsg91(mobile, code) {
  const { authKey, templateId, url } = config.sms.msg91;
  const body = await postJson(
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", authkey: authKey },
      body: JSON.stringify({
        template_id: templateId,
        mobile: `91${mobile}`,
        otp: code,
        sender: config.sms.senderId,
        // The message text lives in the DLT-registered template; MSG91 rejects
        // an unknown variable, so only the OTP is passed.
      }),
    },
    "MSG91",
  );
  assertMsg91Ok(body);
}

async function sendTwilio(mobile, message) {
  const { accountSid, authToken, from } = config.sms.twilio;
  const auth = Buffer.from(`${accountSid}:${authToken}`).toString("base64");
  const form = new URLSearchParams({
    To: `+91${mobile}`,
    From: from,
    Body: message,
  });
  await postJson(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
    },
    "Twilio",
  );
}

async function postWebhook(mobile, message, type) {
  const { url, token } = config.sms.webhook;
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  await postJson(
    url,
    {
      method: "POST",
      headers,
      body: JSON.stringify({ to: `+91${mobile}`, message, sender_id: config.sms.senderId, type }),
    },
    "SMS webhook",
  );
}

/**
 * MSG91 notification SMS goes through the Flow API, which is template-bound:
 * an unregistered body cannot be sent, so this refuses loudly instead of
 * pretending the message went out. Set MSG91_NOTIFY_TEMPLATE_ID to enable it.
 */
async function sendMsg91Text(mobile, message) {
  const { authKey, notifyTemplateId, flowUrl } = config.sms.msg91;
  if (!notifyTemplateId) {
    throw new Error(
      "MSG91 notification delivery needs MSG91_NOTIFY_TEMPLATE_ID (the DLT-registered Flow template); no message was sent",
    );
  }
  const body = await postJson(
    flowUrl,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", authkey: authKey },
      body: JSON.stringify({
        template_id: notifyTemplateId,
        sender: config.sms.senderId,
        recipients: [{ mobiles: `91${mobile}`, message }],
      }),
    },
    "MSG91 Flow",
  );
  assertMsg91Ok(body, "MSG91 Flow");
}

function logTerminal(kind, mobile, message) {
  const line = "─".repeat(52);
  console.log(`\n${line}`);
  console.log(`  📩 ${kind} for +91 ${mobile}:`);
  console.log(`  ${String(message).replace(/\n/g, "\n  ")}`);
  console.log(`  (ShramSetu dev terminal delivery)`);
  console.log(`${line}\n`);
}

async function writeEchoLog(line) {
  try {
    if (config.otp.echoEnabled) {
      fs.mkdirSync("logs", { recursive: true });
      fs.appendFileSync("logs/otp-dev.log", `${new Date().toISOString()} ${line}\n`);
    }
  } catch {
    /* best-effort; never block a login or a notification over a log write */
  }
}

export async function send(mobile, code) {
  // Charge the message before touching the gateway: a refused budget must not
  // spend money, and must never look like a delivered code.
  consumeSms(mobile);
  switch (config.sms.provider) {
    case "terminal": {
      const line = "─".repeat(52);
      console.log(`\n${line}`);
      console.log(`  📩 OTP for +91 ${mobile}:  ${code}`);
      console.log(`  (valid ${Math.round(config.otp.expireSeconds / 60)} min — ShramSetu dev terminal delivery)`);
      console.log(`${line}\n`);
      await writeEchoLog(`+91 ${mobile} OTP ${code}`);
      return;
    }
    case "msg91":
      return sendMsg91(mobile, code);
    case "twilio":
      return sendTwilio(mobile, otpMessage(code));
    case "webhook":
      return postWebhook(mobile, otpMessage(code), "otp");
    default:
      throw new Error(`SMS_PROVIDER '${config.sms.provider}' is not supported`);
  }
}

/**
 * Send a plain-text notification SMS. Same failure contract as `send`: a
 * non-2xx, a timeout or an exhausted budget rejects, so the caller can record
 * "not delivered" instead of assuming it arrived.
 */
export async function sendText(mobile, message) {
  const text = String(message || "").trim();
  if (!text) throw new Error("Refusing to send an empty SMS");
  consumeSms(mobile);
  switch (config.sms.provider) {
    case "terminal":
      logTerminal("Notification", mobile, text);
      await writeEchoLog(`+91 ${mobile} NOTIFY ${text.slice(0, 120)}`);
      return;
    case "msg91":
      return sendMsg91Text(mobile, text);
    case "twilio":
      return sendTwilio(mobile, text);
    case "webhook":
      return postWebhook(mobile, text, "notification");
    default:
      throw new Error(`SMS_PROVIDER '${config.sms.provider}' is not supported`);
  }
}

/** True when this deployment has a channel that can carry free-text SMS. */
export function canSendText() {
  const p = config.sms.provider;
  if (p === "terminal" || p === "twilio" || p === "webhook") return true;
  if (p === "msg91") return Boolean(config.sms.msg91.notifyTemplateId);
  return false;
}

export { otpMessage };
