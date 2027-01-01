import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "..", ".env") });

const bool = (v, dflt = false) =>
  v === undefined || v === "" ? dflt : ["1", "true", "yes", "on"].includes(String(v).toLowerCase());
const int = (v, dflt) => {
  const n = v !== undefined && v !== "" ? parseInt(v, 10) : NaN;
  return Number.isFinite(n) && n > 0 ? n : dflt;
};

// Safe by default: a missing ENV is treated as production, so the demo
// conveniences (terminal OTP echo, seeded accounts, verbose errors) have to be
// switched ON explicitly. Every one of these was previously on by default,
// which meant a deploy that forgot a variable ran in demo mode.
const envName = process.env.ENV || "production";

/**
 * Express's `trust proxy` setting decides what req.ip is, and every rate limit
 * keys off req.ip. Behind one reverse proxy (Render, nginx, Fly) the socket
 * address is the proxy's, so without this a single noisy client throttles the
 * whole platform — and with `true` a client can spoof X-Forwarded-For and evade
 * the limit entirely. Hence a hop COUNT (1), not a boolean, and only when the
 * deployment says it is behind a proxy. `TRUST_PROXY` accepts a hop count, a
 * boolean, or any value Express itself understands ("loopback", CIDR list).
 */
function parseTrustProxy(env) {
  const raw = process.env.TRUST_PROXY;
  if (raw === undefined || raw.trim() === "") return env === "production" ? 1 : false;
  const value = raw.trim();
  const lowered = value.toLowerCase();
  if (["false", "0", "no", "off"].includes(lowered)) return false;
  if (["true", "1", "yes", "on"].includes(lowered)) return 1;
  const hops = Number(value);
  if (Number.isInteger(hops) && hops >= 0) return hops;
  return value; // e.g. "loopback" or a CIDR list
}

// MONGODB_URI wins whole (docker-compose sets it). On Render the blueprint
// only supplies the private host — render.yaml cannot interpolate a full URI
// (no variable interpolation), so assemble it from parts:
//   MONGO_HOST (required, via fromService property: host) + optional
//   MONGO_USER / MONGO_PASSWORD / MONGO_PORT / MONGO_DB.
// Falls back to "memory" (dev) when neither is set.
function resolveMongoUri() {
  if (process.env.MONGODB_URI) return process.env.MONGODB_URI;
  const host = process.env.MONGO_HOST;
  if (!host) return "memory";
  const user = process.env.MONGO_USER || "root";
  const pass = process.env.MONGO_PASSWORD || "";
  const port = process.env.MONGO_PORT || "27017";
  const db = process.env.MONGO_DB || "shramsetu";
  const auth = pass ? `${encodeURIComponent(user)}:${encodeURIComponent(pass)}@` : "";
  return `mongodb://${auth}${host}:${port}/${db}?authSource=admin`;
}

export const config = {
  env: envName,
  debug: bool(process.env.DEBUG, false),
  port: int(process.env.PORT, 8000),

  // Sentry error tracking DSN (public write-only key). Empty = disabled.
  sentryDsn: process.env.SENTRY_DSN || "",
  // Hop count (or Express value) for X-Forwarded-For; see parseTrustProxy.
  trustProxy: parseTrustProxy(envName),

  // "memory" = embedded MongoDB for development (no install needed).
  // Production: MONGODB_URI (full) or MONGO_HOST (+ parts) — see
  // resolveMongoUri() above, e.g. mongodb://user:pass@host:27017/shramsetu.
  mongodbUri: resolveMongoUri(),
  seedDemoData: bool(process.env.SEED_DEMO_DATA, false),

  jwtSecret: process.env.JWT_SECRET_KEY,
  // Short-lived access tokens: a stolen one expires fast, and the liveness
  // re-check (see middleware/auth.js) catches disabled users sooner. The
  // browser refreshes silently through an httpOnly refresh cookie, so a short
  // access token costs the worker nothing. JWT_EXPIRES_IN is honoured for
  // deployments that already tuned it.
  jwtExpiresIn: process.env.ACCESS_TOKEN_TTL || process.env.JWT_EXPIRES_IN || "15m",
  // Refresh-session lifetime (rotating; see models/Session.js).
  refreshTtlDays: int(process.env.REFRESH_TTL_DAYS, 30),
  // Cookies are httpOnly and Lax by default, which is what a same-origin SPA
  // (docker-compose nginx proxy) needs. A cross-site deployment (SPA on one
  // origin, API on another, e.g. Render static site → API) must set
  // COOKIE_SAMESITE=none, and browsers only accept that with Secure.
  cookieSameSite: (process.env.COOKIE_SAMESITE || "lax").toLowerCase(),
  cookieSecure: bool(
    process.env.COOKIE_SECURE,
    envName === "production" || (process.env.COOKIE_SAMESITE || "lax").toLowerCase() === "none"
  ),
  cookieDomain: process.env.COOKIE_DOMAIN || undefined,

  otp: {
    echoEnabled: bool(process.env.OTP_ECHO_ENABLED, false), // DEV ONLY
    // HMAC key for stored OTP digests. A 6-digit code has only a million
    // possible values, so an UNKEYED sha256 in a database dump is reversible in
    // milliseconds; the pepper lives in the environment, never in the DB.
    pepper: process.env.OTP_PEPPER || "",
    expireSeconds: int(process.env.OTP_EXPIRE_SECONDS, 300),
    resendCooldownSeconds: int(process.env.OTP_RESEND_COOLDOWN_SECONDS, 60),
    maxAttempts: int(process.env.OTP_MAX_ATTEMPTS, 5),
  },

  // SMS delivery of the OTP. `terminal` prints the code to the server log and
  // is the development default; production refuses it, because a worker who
  // never receives the code cannot register or sign in at all.
  sms: {
    provider: (process.env.SMS_PROVIDER || "terminal").trim().toLowerCase(),
    // An explicit, loud escape hatch for a demonstration deployment where no
    // gateway exists. Off by default: a real deployment must deliver the OTP.
    allowTerminalInProduction: bool(process.env.SMS_ALLOW_TERMINAL, false),
    senderId: process.env.SMS_SENDER_ID || "SHRMST",
    timeoutMs: int(process.env.SMS_TIMEOUT_MS, 10000),
    // Spend guard: a real gateway turns the OTP form into a bill. Both
    // ceilings are per provider per UTC day and are enforced in-process
    // (utils/smsBudget.js), so a multi-instance deployment needs a shared
    // counter before these are a hard cap.
    dailyBudget: int(process.env.SMS_DAILY_BUDGET, 500),
    perRecipientDaily: int(process.env.SMS_MAX_PER_RECIPIENT_DAY, 8),
    // Event SMS (complaint escalated, slip issued, policy verified…) is off by
    // default: it costs money per message and is an operational choice.
    notifyEvents: bool(process.env.SMS_NOTIFY_EVENTS, false),
    msg91: {
      authKey: process.env.MSG91_AUTH_KEY || "",
      templateId: process.env.MSG91_TEMPLATE_ID || "",
      url: process.env.MSG91_OTP_URL || "https://control.msg91.com/api/v5/otp",
      // Free-text MSG91 SMS is template-bound (Flow API). Without this id,
      // event SMS is reported as unsupported rather than silently dropped.
      notifyTemplateId: process.env.MSG91_NOTIFY_TEMPLATE_ID || "",
      flowUrl: process.env.MSG91_FLOW_URL || "https://control.msg91.com/api/v5/flow/",
    },
    twilio: {
      accountSid: process.env.TWILIO_ACCOUNT_SID || "",
      authToken: process.env.TWILIO_AUTH_TOKEN || "",
      from: process.env.TWILIO_FROM || "",
    },
    webhook: {
      url: process.env.SMS_WEBHOOK_URL || "",
      token: process.env.SMS_WEBHOOK_TOKEN || "",
    },
  },

  bootstrapAdmin: {
    employeeId: process.env.BOOTSTRAP_ADMIN_EMPLOYEE_ID || "ADMIN001",
    password: process.env.BOOTSTRAP_ADMIN_PASSWORD,
  },

  uploadDir: process.env.UPLOAD_DIR || path.join(__dirname, "..", "uploads"),
  maxUploadMb: int(process.env.MAX_UPLOAD_MB, 10),

  aiServiceUrl: process.env.AI_SERVICE_URL || "http://127.0.0.1:8100",
  // Budget for one Node→AI call. A warm /ask answers in ~1-2s, but the first
  // one after a service restart can legitimately spend a minute loading the
  // embedding model, FAISS index and (for Indic voice) Whisper on a 4-core
  // box. 60s aborted those mid-load and surfaced as "ai-service unavailable:
  // This operation was aborted", so the budget is generous on purpose; the UI
  // already shows a thinking state for the wait.
  aiTimeoutMs: int(process.env.AI_TIMEOUT_MS, 120000),
  // Shared secret sent as X-Internal-Key on every Node→AI call. Empty in dev
  // (AI service accepts unauthenticated /ask,/speak,/transcribe only when
  // AI_INTERNAL_KEY is unset on ITS side too).
  aiInternalKey: process.env.AI_INTERNAL_KEY || "",

  // Document-wallet master key (32 bytes, base64). Wraps per-file AES keys.
  docMasterKeyRaw: process.env.DOC_MASTER_KEY,

  // Public origin of the SPA (e.g. https://shramsetu.example.org). Only used to
  // build the QR/verification URL printed on a worker identity card; when unset
  // the route falls back to the origin the request came from.
  publicAppUrl: process.env.PUBLIC_APP_URL || "",

  corsOrigins: (process.env.CORS_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),

  // Rate limits (requests per window). Configurable via env.
  rateLimits: {
    windowMs: int(process.env.RATE_LIMIT_WINDOW_MS, 60_000),
    api: int(process.env.RATE_LIMIT_API, 300),
    otpRequest: int(process.env.RATE_LIMIT_OTP_REQUEST, 5),
    otpVerify: int(process.env.RATE_LIMIT_OTP_VERIFY, 10),
    workerLogin: int(process.env.RATE_LIMIT_WORKER_LOGIN, 10),
    governmentLogin: int(process.env.RATE_LIMIT_GOV_LOGIN, 10),
    register: int(process.env.RATE_LIMIT_REGISTER, 5),
  },
};

// ── Doc master key parsing + validation ───────────────────────────────
function parseDocMasterKey() {
  const raw = config.docMasterKeyRaw;
  if (!raw) return null;
  const buf = Buffer.from(raw, "base64");
  if (buf.length !== 32) {
    throw new Error(
      `DOC_MASTER_KEY must be 32 bytes of base64 (got ${buf.length} bytes). Generate one with:\n` +
        `  node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`
    );
  }
  return buf;
}
config.docMasterKey = parseDocMasterKey();

if (!config.jwtSecret) {
  throw new Error(
    "JWT_SECRET_KEY is not set — refusing to boot without a signing secret. " +
      "Generate one with: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\""
  );
}

const SMS_PROVIDERS = ["terminal", "msg91", "twilio", "webhook"];

/** Everything wrong with the SMS settings, as boot-guard phrases. */
export function smsConfigProblems(sms = config.sms) {
  const problems = [];
  if (!SMS_PROVIDERS.includes(sms.provider)) {
    problems.push(
      `SMS_PROVIDER='${sms.provider}' is not supported (expected ${SMS_PROVIDERS.join(", ")})`,
    );
  }
  if (sms.provider === "terminal" && !sms.allowTerminalInProduction) {
    problems.push(
      "SMS_PROVIDER=terminal would print login codes to the server log — connect a real gateway, " +
        "or set SMS_ALLOW_TERMINAL=true to run a demonstration where no worker can sign in by OTP",
    );
  }
  if (sms.provider === "msg91" && (!sms.msg91.authKey || !sms.msg91.templateId)) {
    problems.push("MSG91_AUTH_KEY / MSG91_TEMPLATE_ID are unset — OTPs could not be delivered");
  }
  if (sms.provider === "twilio" && (!sms.twilio.accountSid || !sms.twilio.authToken || !sms.twilio.from)) {
    problems.push("TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_FROM are unset — OTPs could not be delivered");
  }
  if (sms.provider === "webhook" && !sms.webhook.url) {
    problems.push("SMS_WEBHOOK_URL is unset — OTPs could not be delivered");
  }
  return problems;
}

// ── Production startup guard: fail loud, fail early ─────────────────
// Every one of these settings is a dev/demo convenience that would be a
// real vulnerability in production. Refusing to boot beats failing open.
export function assertProductionSafe() {
  // Only an EXPLICIT ENV=development opts out. An unset or mistyped ENV is
  // checked as production, so a missing variable can never silently downgrade
  // a deployment to demo mode.
  if (config.env === "development") return;
  const problems = [];
  if (!process.env.JWT_SECRET_KEY) problems.push("JWT_SECRET_KEY is empty (ephemeral secret would invalidate sessions on restart)");
  if (!process.env.BOOTSTRAP_ADMIN_PASSWORD || config.bootstrapAdmin.password === "Admin@123") {
    problems.push("BOOTSTRAP_ADMIN_PASSWORD is unset or the default 'Admin@123'");
  }
  if (config.otp.echoEnabled) problems.push("OTP_ECHO_ENABLED=true would print login codes to the server terminal");
  if (config.seedDemoData) problems.push("SEED_DEMO_DATA=true would create demo workers with known passwords");
  if (config.mongodbUri === "memory") problems.push("MONGODB_URI=memory (in-process MongoDB — data is lost on restart)");
  if (!config.docMasterKey) problems.push("DOC_MASTER_KEY is unset — document-wallet keys would be unwrapped in the DB");
  if (!config.otp.pepper || config.otp.pepper.length < 32) {
    problems.push("OTP_PEPPER is unset or shorter than 32 characters — stored OTP digests would be brute-forceable");
  }
  if (!config.aiInternalKey) {
    problems.push("AI_INTERNAL_KEY is unset — the AI service would answer unauthenticated requests");
  }
  problems.push(...smsConfigProblems());
  if (problems.length) {
    throw new Error(
      "Refusing to boot in production:\n  - " + problems.join("\n  - ") +
        "\nFix these in server/.env, or run with ENV=development for local demo mode."
    );
  }
}
