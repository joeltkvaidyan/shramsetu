#!/usr/bin/env node
/**
 * Small load test with no extra dependencies.
 *
 * Sends concurrent requests for a fixed time and prints throughput, error
 * count and latency percentiles. Use it to compare a change on your machine,
 * not to claim production capacity.
 *
 * Env:
 *   BASE_URL       default http://127.0.0.1:8000
 *   TARGET_PATH    default /health
 *   CONCURRENCY    default 20
 *   DURATION_S     default 10
 *
 * Example:
 *   BASE_URL=http://127.0.0.1:8000 TARGET_PATH=/health CONCURRENCY=20 DURATION_S=10 \
 *     node server/scripts/load-test.mjs
 */
import http from "node:http";
import https from "node:https";

const baseUrl = process.env.BASE_URL || "http://127.0.0.1:8000";
const targetPath = process.env.TARGET_PATH || "/health";
const concurrency = Math.max(1, Number(process.env.CONCURRENCY || 20));
const durationS = Math.max(1, Number(process.env.DURATION_S || 10));

const client = baseUrl.startsWith("https") ? https : http;
const url = new URL(targetPath, baseUrl);

const latencies = [];
let errors = 0;
let sent = 0;
let running = true;

function once() {
  return new Promise((resolve) => {
    const start = process.hrtime.bigint();
    const req = client.get(url, (res) => {
      res.resume();
      res.on("end", () => {
        const ms = Number(process.hrtime.bigint() - start) / 1e6;
        sent += 1;
        if (res.statusCode >= 400) errors += 1;
        latencies.push(ms);
        resolve();
      });
    });
    req.on("error", () => {
      sent += 1;
      errors += 1;
      resolve();
    });
    req.setTimeout(10000, () => req.destroy(new Error("timeout")));
  });
}

async function worker() {
  while (running) await once();
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, index)];
}

console.log(
  `[load] ${concurrency} concurrent requests to ${url.href} for ${durationS}s ...`,
);
const started = Date.now();
setTimeout(() => {
  running = false;
}, durationS * 1000);

await Promise.all(Array.from({ length: concurrency }, () => worker()));
const elapsedS = (Date.now() - started) / 1000;
latencies.sort((a, b) => a - b);

const summary = {
  target: url.href,
  concurrency,
  duration_s: Number(elapsedS.toFixed(1)),
  requests: sent,
  errors,
  requests_per_second: Number((sent / elapsedS).toFixed(1)),
  latency_ms: {
    p50: Number(percentile(latencies, 50).toFixed(1)),
    p95: Number(percentile(latencies, 95).toFixed(1)),
    p99: Number(percentile(latencies, 99).toFixed(1)),
  },
};
console.log(JSON.stringify(summary, null, 2));
process.exit(errors > 0 ? 1 : 0);
