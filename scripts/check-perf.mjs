#!/usr/bin/env node
/**
 * Frontend bundle size budget.
 *
 * Reads frontend/dist/assets (built by `npm run build`) and checks gzip sizes,
 * so a change that quietly doubles what a worker on a slow phone downloads
 * fails here instead of on their phone.
 *
 * Budgets (gzip):
 *   - all JavaScript together:  <= 420 KB
 *   - any single JavaScript file: <= 320 KB
 *   - all CSS together:           <= 30 KB
 *
 * Usage: node scripts/check-perf.mjs   (run `npm run build` in frontend first)
 */
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assetsDir = path.join(root, "frontend", "dist", "assets");

const BUDGET = {
  jsTotalKb: 420,
  jsFileKb: 320,
  cssTotalKb: 30,
};

if (!existsSync(assetsDir)) {
  console.error("frontend/dist/assets not found. Run `npm run build` in frontend/ first.");
  process.exit(1);
}

const files = readdirSync(assetsDir).filter((f) => f.endsWith(".js") || f.endsWith(".css"));
let jsTotal = 0;
let cssTotal = 0;
let largestJs = { name: "", kb: 0 };
const failures = [];

for (const name of files.sort()) {
  const gzKb = gzipSync(readFileSync(path.join(assetsDir, name))).length / 1024;
  const type = name.endsWith(".js") ? "js" : "css";
  if (type === "js") {
    jsTotal += gzKb;
    if (gzKb > largestJs.kb) largestJs = { name, kb: gzKb };
    if (gzKb > BUDGET.jsFileKb) {
      failures.push(`${name}: ${gzKb.toFixed(1)} KB gzip > ${BUDGET.jsFileKb} KB per-file budget`);
    }
  } else {
    cssTotal += gzKb;
  }
  console.log(`  ${name.padEnd(42)} ${gzKb.toFixed(1).padStart(7)} KB gzip`);
}

console.log(
  `\nJS total: ${jsTotal.toFixed(1)} KB (budget ${BUDGET.jsTotalKb} KB), ` +
    `largest ${largestJs.name || "-"}: ${largestJs.kb.toFixed(1)} KB (budget ${BUDGET.jsFileKb} KB)`,
);
console.log(`CSS total: ${cssTotal.toFixed(1)} KB (budget ${BUDGET.cssTotalKb} KB)`);

if (jsTotal > BUDGET.jsTotalKb) {
  failures.push(`JS total: ${jsTotal.toFixed(1)} KB gzip > ${BUDGET.jsTotalKb} KB budget`);
}
if (cssTotal > BUDGET.cssTotalKb) {
  failures.push(`CSS total: ${cssTotal.toFixed(1)} KB gzip > ${BUDGET.cssTotalKb} KB budget`);
}

if (failures.length) {
  console.error("\nBundle size budget FAILED:");
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log("\nBundle size budget OK.");
