import fs from "node:fs";
import mongoose from "mongoose";
import { config, assertProductionSafe } from "./config.js";
import { connectDB } from "./db.js";
import { User } from "./models/User.js";
import { hashPassword } from "./utils/crypto.js";
import { seedDemoData } from "./seed/seed.js";
import { sendExpiryReminders } from "./utils/insuranceReminders.js";
import { escalateOverdueGrievances } from "./utils/slaEscalation.js";
import app from "./app.js";
import { captureError, flushErrorTracking } from "./utils/errorTracking.js";

assertProductionSafe();

// Terminal delivery in production is legal only through the explicit
// SMS_ALLOW_TERMINAL escape hatch (docker-compose's demo default). Say so on
// every boot: a deployment that forgot a gateway would otherwise look healthy
// while not a single worker can receive a code.
if (config.env !== "development" && config.sms.provider === "terminal") {
  console.warn(
    "[server] SMS_PROVIDER=terminal (SMS_ALLOW_TERMINAL=true) — OTPs are printed to this log, " +
      "not delivered. Set SMS_PROVIDER=msg91|twilio|webhook for a real deployment.",
  );
}

// A rejected promise nobody awaited used to kill the process silently on
// modern Node. Log it with the stack so a failing SMS gateway or AI call shows
// up in the server log instead of vanishing.
process.on("unhandledRejection", (reason) => {
  console.error("[process] unhandled promise rejection:", reason);
  captureError(reason, { source: "unhandledRejection" });
});

async function bootstrap() {
  fs.mkdirSync(config.uploadDir, { recursive: true });
  await connectDB();

  // Schema-upgrade backfill: workers created BEFORE the government
  // acceptance gate have no gov_approve_status field at all. The schema's
  // documented intent is that they keep access ("accepted") — but every
  // real filter is an equality match ("accepted"), so an absent field would
  // hide them from the public directory forever. New registrations always
  // set the field explicitly ("pending"), so this can never accept a fresh
  // signup.
  const backfill = await User.updateMany(
    { role: "worker", gov_approve_status: { $exists: false } },
    { $set: { gov_approve_status: "accepted" } }
  );
  if (backfill.modifiedCount) {
    console.log(`[bootstrap] backfilled gov_approve_status=accepted for ${backfill.modifiedCount} pre-gate worker(s)`);
  }

  // Bootstrap government superadmin — CREATE ONLY. The password is never
  // reset here: an attacker who can restart the server must not be able to
  // take over an admin account whose password was changed.
  const adminId = config.bootstrapAdmin.employeeId;
  const existing = await User.findOne({ role: "government", employee_id: adminId });
  if (!existing) {
    await User.create({
      role: "government",
      employee_id: adminId,
      full_name: "ShramSetu Superadmin",
      mobile_number: "9000000000",
      email: null,
      password_hash: await hashPassword(config.bootstrapAdmin.password),
      department: "Labour Department",
      designation: "Commissioner",
      state: null,
      district: null,
      is_superadmin: true,
      is_active: true,
    });
    console.log(`[bootstrap] admin created: ${adminId}`);
  } else {
    console.log(`[bootstrap] admin exists: ${adminId} (password not modified)`);
  }

  if (config.seedDemoData) {
    await seedDemoData();
  }

  // Insurance cover lapsing in silence is exactly the failure the card exists
  // to prevent, so the reminder sweep runs once at boot and then twice a day.
  // A failure here must not stop the API: a missing nudge is bad, a server
  // that will not start is worse.
  const sweepInsurance = () =>
    sendExpiryReminders().catch((err) => console.error("[insurance-reminders]", err));
  await sweepInsurance();
  // unref() so the interval never keeps the process alive on its own.
  setInterval(sweepInsurance, 12 * 60 * 60 * 1000).unref();

  // Same shape, different promise: a grievance that passes its SLA deadline is
  // escalated to the district office, then the state office. Nothing about a
  // missed deadline should depend on somebody remembering to look.
  const sweepSla = () =>
    escalateOverdueGrievances()
      .then(({ districtEscalated, stateEscalated }) => {
        if (districtEscalated || stateEscalated) {
          console.log(
            `[sla] escalated ${districtEscalated} to district, ${stateEscalated} to state`,
          );
        }
      })
      .catch((err) => console.error("[sla-escalation]", err));
  await sweepSla();
  setInterval(sweepSla, 6 * 60 * 60 * 1000).unref();

  const server = app.listen(config.port, () => {
    console.log(`[server] ShramSetu Node API on http://127.0.0.1:${config.port} (env=${config.env})`);
  });
  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      console.error(
        `[server] Port ${config.port} is already in use — another ShramSetu API instance is likely running.\n` +
        `         Find it:   netstat -ano | findstr :${config.port}\n` +
        `         Stop it:   taskkill /PID <pid> /F\n` +
        `         (Under 'npm run dev', save a file afterwards to retry.)`
      );
    } else {
      console.error("[server] listen error:", err);
    }
    process.exit(1);
  });

  // Graceful shutdown. A deploy (Render, `docker stop`, Ctrl+C) sends SIGTERM
  // and kills the process after a grace period. Closing the listener first lets
  // in-flight requests finish instead of being cut mid-write — a wage entry or
  // grievance half-saved is a record the worker has to re-enter. Then the Mongo
  // connection is closed so the server sees a clean disconnect. The 10s force
  // exit guarantees the deploy never hangs on a stuck socket.
  const shutdown = (signal) => {
    console.log(`[server] ${signal} received — finishing in-flight requests`);
    const force = setTimeout(() => {
      console.error("[server] shutdown timed out after 10s — exiting");
      process.exit(1);
    }, 10_000);
    force.unref();
    server.close(async () => {
      try {
        await mongoose.disconnect();
      } catch (err) {
        console.error("[server] mongo disconnect:", err);
      }
      await flushErrorTracking();
      clearTimeout(force);
      console.log("[server] stopped cleanly");
      process.exit(0);
    });
  };
  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));
}

bootstrap().catch((err) => {
  console.error("[server] fatal:", err);
  captureError(err, { source: "bootstrap" });
  process.exit(1);
});
