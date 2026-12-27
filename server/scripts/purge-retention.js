#!/usr/bin/env node
/**
 * Retention sweep for data that has outlived its purpose.
 *
 * Deletes only:
 *   - chat messages older than RETENTION_CHAT_DAYS (default 365)
 *   - OTP rows whose expiry passed more than a day ago
 *   - revoked/expired session rows Mongo's TTL has not collected yet
 *
 * It never touches grievances, wage entries, documents or insurance records:
 * those have statutory retention windows and are handled by the erasure path,
 * not by a timer.
 *
 * Usage:
 *   node scripts/purge-retention.js           # dry run: reports only
 *   node scripts/purge-retention.js --apply   # actually deletes
 */
import mongoose from "mongoose";
import { config } from "../src/config.js";
import { ChatMessage, OtpCode } from "../src/models/Document.js";
import { Session } from "../src/models/Session.js";

const apply = process.argv.includes("--apply");
const chatDays = Number(process.env.RETENTION_CHAT_DAYS) > 0 ? Number(process.env.RETENTION_CHAT_DAYS) : 365;
const uri = process.env.MONGODB_URI || config.mongodbUri;

if (!uri || uri === "memory") {
  console.error("Set MONGODB_URI; refusing to sweep an in-process memory database.");
  process.exit(2);
}

const cutoff = new Date(Date.now() - chatDays * 86_400_000);
const otpCutoff = new Date(Date.now() - 86_400_000);

await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });

const [chat, otp, sessions] = await Promise.all([
  ChatMessage.countDocuments({ createdAt: { $lt: cutoff } }),
  OtpCode.countDocuments({ expires_at: { $lt: otpCutoff } }),
  Session.countDocuments({ expires_at: { $lt: new Date() } }),
]);

console.log(`Chat messages older than ${chatDays} days : ${chat}`);
console.log(`OTP rows expired over a day ago         : ${otp}`);
console.log(`Session rows past expiry                : ${sessions}`);

if (!apply) {
  console.log("\nDry run. Re-run with --apply to delete these rows.");
  await mongoose.disconnect();
  process.exit(0);
}

const [chatRes, otpRes, sessionRes] = await Promise.all([
  ChatMessage.deleteMany({ createdAt: { $lt: cutoff } }),
  OtpCode.deleteMany({ expires_at: { $lt: otpCutoff } }),
  Session.deleteMany({ expires_at: { $lt: new Date() } }),
]);

console.log(
  `\nDeleted: ${chatRes.deletedCount} chat messages, ${otpRes.deletedCount} OTP rows, ${sessionRes.deletedCount} sessions.`,
);
await mongoose.disconnect();
