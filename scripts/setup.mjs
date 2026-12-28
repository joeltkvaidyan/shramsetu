#!/usr/bin/env node
/**
 * One-command local setup.
 *
 *   node scripts/setup.mjs            # check, copy missing .env files, npm install
 *   node scripts/setup.mjs --check    # check only, change nothing
 *
 * It does not start MongoDB or the servers. At the end it prints the two
 * commands that do. See SETUP.md for the full guide.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const checkOnly = process.argv.includes("--check");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

function fail(message) {
  console.error(`[setup] ${message}`);
  process.exit(1);
}

// 1. Node version: the server and Vite need Node 20 or newer.
const major = Number(process.versions.node.split(".")[0]);
console.log(`[setup] Node ${process.versions.node}`);
if (major < 20) fail("Node 20 or newer is required.");

// 2. Env files: copy the example next to each service when the real file is missing.
const envPairs = [
  ["server/.env.example", "server/.env"],
  ["frontend/.env.example", "frontend/.env"],
  [".env.example", ".env"],
];
const toCopy = envPairs.filter(
  ([example, target]) => existsSync(path.join(root, example)) && !existsSync(path.join(root, target)),
);

if (toCopy.length === 0) {
  console.log("[setup] Env files are present.");
} else {
  for (const [example, target] of toCopy) {
    console.log(`[setup] Missing ${target} (would copy from ${example}).`);
    if (!checkOnly) copyFileSync(path.join(root, example), path.join(root, target));
  }
}

// 3. Dependencies: server and frontend each have their own package.json.
const installDirs = ["server", "frontend"];
for (const dir of installDirs) {
  if (checkOnly) {
    console.log(`[setup] Would run: ${npm} install (in ${dir}/)`);
    continue;
  }
  console.log(`[setup] Installing packages in ${dir}/ ...`);
  const result = spawnSync(npm, ["install"], {
    cwd: path.join(root, dir),
    stdio: "inherit",
    shell: false,
  });
  if (result.status !== 0) fail(`npm install failed in ${dir}/.`);
}

if (!checkOnly && toCopy.length > 0) {
  console.log("[setup] New .env files need real values before production. Dev defaults work as-is.");
}

console.log(`
[setup] Done. Next steps:
  1. cd server && npm run dev     -> API at http://127.0.0.1:8000 (embedded MongoDB in dev)
  2. cd frontend && npm run dev   -> UI at http://127.0.0.1:5173 (check the port Vite prints)

See SETUP.md for the Docker option and the AI service.
`);
