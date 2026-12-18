#!/usr/bin/env node
/**
 * Verify the audit hash chain, and exit non-zero when it does not verify.
 *
 * Usage:
 *   node scripts/verify-audit-chain.js
 *   MONGODB_URI=mongodb://… node scripts/verify-audit-chain.js
 *
 * Exit codes: 0 intact · 1 broken · 2 could not run (no database configured).
 */
import mongoose from "mongoose";
import { config } from "../src/config.js";
import { verifyAuditChain } from "../src/utils/auditChain.js";

const uri = process.env.MONGODB_URI || config.mongodbUri;

if (!uri || uri === "memory") {
  console.error(
    "No database to check: set MONGODB_URI (an in-process memory database has no history to verify).",
  );
  process.exit(2);
}

try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  const result = await verifyAuditChain();
  if (result.ok) {
    console.log(`✔ audit chain intact — ${result.entries} entries verified`);
    process.exit(0);
  }
  console.error(`✖ audit chain BROKEN at ${result.broken_at}: ${result.reason}`);
  console.error(
    "  Treat the log as unreliable. Do not \"repair\" the chain in place: keep a copy, find out which write was changed, and review the entries after it.",
  );
  process.exit(1);
} catch (err) {
  console.error("Could not verify the audit chain:", err.message);
  process.exit(2);
} finally {
  await mongoose.disconnect().catch(() => {});
}
