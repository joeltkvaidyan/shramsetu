#!/usr/bin/env node
/**
 * End-to-end smoke against a RUNNING stack (docker compose or any deployment).
 *
 * No browser, no build step, no dependencies: it exercises the paths a worker
 * and a labour office actually use, over HTTP, against the real database.
 *
 * Environment:
 *   BASE_URL            default http://127.0.0.1:8000
 *   GOV_EMPLOYEE_ID     default ADMIN001
 *   GOV_PASSWORD        required for the authenticated checks
 *
 * Exit code 0 = every check passed; 1 = at least one failed.
 */
const BASE = (process.env.BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const EMPLOYEE_ID = process.env.GOV_EMPLOYEE_ID || "ADMIN001";
const PASSWORD = process.env.GOV_PASSWORD || "";

let failures = 0;

async function check(name, fn) {
  try {
    const detail = await fn();
    console.log(`✔ ${name}${detail ? ` — ${detail}` : ""}`);
  } catch (err) {
    failures += 1;
    console.error(`✖ ${name} — ${err.message}`);
  }
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

async function req(path, init = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    signal: AbortSignal.timeout(15_000),
    headers: { "Content-Type": "application/json", ...(init.headers || {}) },
  });
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: res.status, body };
}

await check("liveness", async () => {
  const r = await req("/health");
  assert(r.status === 200 && r.body?.status === "ok", `got ${r.status}`);
  return r.body.service;
});

await check("readiness (database connected)", async () => {
  const r = await req("/health/ready");
  assert(r.status === 200 && r.body?.status === "ready", `got ${r.status} ${JSON.stringify(r.body)}`);
  return `mongo ${r.body.db}`;
});

await check("public occupations", async () => {
  const r = await req("/api/v1/public/occupations");
  assert(r.status === 200 && Array.isArray(r.body?.occupations), `got ${r.status}`);
  return `${r.body.occupations.length} trades`;
});

await check("unknown API route is a JSON 404", async () => {
  const r = await req("/api/v1/definitely-not-a-route");
  assert(r.status === 404 && r.body?.detail === "Not found", `got ${r.status}`);
});

await check("worker login rejects a wrong password", async () => {
  const r = await req("/api/v1/auth/worker/login", {
    method: "POST",
    body: JSON.stringify({ mobile_number: "9555500101", password: "definitely-wrong" }),
  });
  assert(r.status === 401 || r.status === 429, `got ${r.status}`);
});

if (!PASSWORD) {
  console.log("… skipping authenticated checks (set GOV_PASSWORD to run them)");
} else {
  let token = null;

  await check("government login", async () => {
    const r = await req("/api/v1/auth/government/login", {
      method: "POST",
      body: JSON.stringify({ employee_id: EMPLOYEE_ID, password: PASSWORD }),
    });
    assert(r.status === 200 && r.body?.access_token, `got ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`);
    token = r.body.access_token;
    return r.body.user?.designation || "signed in";
  });

  const auth = () => ({ Authorization: `Bearer ${token}` });

  await check("dashboard stats include the worker-confirmed funnel", async () => {
    const r = await req("/api/v1/government/dashboard/stats", { headers: auth() });
    assert(r.status === 200, `got ${r.status}`);
    assert(r.body?.funnel && typeof r.body.funnel.worker_confirmed === "number", "funnel missing");
    return `${r.body.funnel.resolved_by_office} closed, ${r.body.funnel.worker_confirmed} confirmed`;
  });

  await check("establishment patterns endpoint", async () => {
    const r = await req("/api/v1/government/establishment-patterns?min=2", { headers: auth() });
    assert(r.status === 200 && Array.isArray(r.body?.patterns), `got ${r.status}`);
    assert(/not findings/i.test(r.body.notice || ""), "honesty notice missing");
    return `${r.body.patterns.length} pattern(s)`;
  });

  await check("grievance list is scoped and readable", async () => {
    const r = await req("/api/v1/government/grievances", { headers: auth() });
    assert(r.status === 200 && Array.isArray(r.body?.grievances), `got ${r.status}`);
    return `${r.body.total} total`;
  });
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed against ${BASE}`);
  process.exit(1);
}
console.log(`\nAll checks passed against ${BASE}`);
