/**
 * Tamper-evident audit chain.
 *
 * Each audit entry stores the hash of the entry before it, so editing or
 * deleting a row in the middle of the history no longer goes unnoticed: the
 * recomputed chain stops matching at the first changed entry.
 *
 * What this proves, and what it does not:
 *  - It detects an in-place edit, a deleted row, or a retro-inserted row made
 *    through the application's normal path (or by anyone who does not rewrite
 *    the rest of the chain).
 *  - It does NOT stop someone with full write access from rewriting every
 *    subsequent hash, and it has no external anchor (no WORM sink, no signature
 *    held elsewhere). Say "tamper-evident", never "tamper-proof".
 *  - Writes are serialised per process (middleware/auth.js), which is enough
 *    for one API instance. Two instances writing at once can fork the chain;
 *    a real multi-node deployment should append through one writer or a
 *    sequenced log.
 */
import crypto from "node:crypto";
import { AuditLog } from "../models/Document.js";

const GENESIS = "genesis";

/**
 * Canonical serialisation of the fields an entry commits to. Order is fixed,
 * every value is normalised, so the same row always hashes the same way.
 */
export function canonicalEntry(entry) {
  return JSON.stringify([
    entry.actor_role ?? "",
    entry.actor_identifier ?? "",
    entry.action ?? "",
    entry.resource_type ?? "",
    entry.resource_id ?? "",
    entry.ip_address ?? "",
    entry.success === false ? 0 : 1,
    entry.failure_reason ?? "",
    entry.createdAt ? new Date(entry.createdAt).toISOString() : "",
    entry.prev_hash ?? GENESIS,
  ]);
}

export function computeEntryHash(entry) {
  return crypto.createHash("sha256").update(canonicalEntry(entry)).digest("hex");
}

/**
 * Walk the whole chain in insertion order and report the first row that does
 * not match its own hash or its predecessor.
 *
 * @returns {Promise<{ok: boolean, entries: number, broken_at: string|null, reason: string|null}>}
 */
export async function verifyAuditChain() {
  const rows = await AuditLog.find({})
    .select("actor_role actor_identifier action resource_type resource_id ip_address success failure_reason prev_hash entry_hash createdAt")
    .sort({ _id: 1 })
    .lean();

  let prev = GENESIS;
  let index = 0;
  for (const row of rows) {
    index += 1;
    if ((row.prev_hash ?? GENESIS) !== prev) {
      return {
        ok: false,
        entries: rows.length,
        broken_at: String(row._id),
        reason: `entry ${index} does not follow the previous entry (chain link mismatch)`,
      };
    }
    const expected = computeEntryHash(row);
    if (row.entry_hash !== expected) {
      return {
        ok: false,
        entries: rows.length,
        broken_at: String(row._id),
        reason: `entry ${index} does not match its stored hash (row was edited)`,
      };
    }
    prev = expected;
  }

  return { ok: true, entries: rows.length, broken_at: null, reason: null };
}

export { GENESIS };
