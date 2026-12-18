#!/usr/bin/env node
/**
 * Server healthcheck for docker-compose.
 *
 * Probes GET /health/ready — "can this instance serve requests?" — and exits 0
 * only when the API has a live MongoDB connection. /health (liveness) stays
 * green through a database outage by design, so gating a container on it would
 * report a server healthy while every query failed.
 *
 * Usage: node scripts/healthcheck.js
 *   (reads PORT, MONGODB_URI etc. from the same env the server uses)
 */

import http from "node:http";
import { config } from "../src/config.js";

const port = config.port || 8000;
const options = {
  host: "127.0.0.1",
  port,
  path: "/health/ready",
  timeout: 5000,
  headers: { Accept: "application/json" },
};

http
  .get(options, (res) => {
    let body = "";
    res.on("data", (chunk) => (body += chunk));
    res.on("end", () => {
      try {
        const parsed = JSON.parse(body);
        if (res.statusCode === 200 && parsed?.status === "ready") {
          console.log("[healthcheck] server:", parsed);
          process.exit(0);
        }
      } catch (_) {
        // ignore non-JSON
      }
      console.error("[healthcheck] server is not ready:", body || res.statusCode);
      process.exit(1);
    });
  })
  .on("timeout", () => {
    console.error("[healthcheck] server did not respond within 5s");
    process.exit(1);
  })
  .on("error", (err) => {
    console.error("[healthcheck] server unreachable:", err.message);
    process.exit(1);
  });
