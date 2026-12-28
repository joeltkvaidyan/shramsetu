import { config } from "../config.js";
import { recordRequest, SLOW_REQUEST_MS } from "../utils/metrics.js";

/**
 * One log line per request, plus a counter for /health/metrics.
 *
 * In tests nothing is printed (the suite would be unreadable). Slow or failed
 * requests are always logged so a problem still shows up where it happened.
 */
export function requestLogger(req, res, next) {
  const start = process.hrtime.bigint();
  // Vitest sets VITEST (and NODE_ENV=test); config.env is a separate switch.
  const quiet = Boolean(process.env.VITEST) || process.env.NODE_ENV === "test";
  res.on("finish", () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    recordRequest(res.statusCode, ms);
    if (quiet) return;
    if (res.statusCode >= 400 || ms >= SLOW_REQUEST_MS || config.env === "development") {
      const line = `${req.method} ${req.originalUrl} ${res.statusCode} ${ms.toFixed(1)}ms`;
      if (res.statusCode >= 500) console.error(`[http] ${line}`);
      else console.log(`[http] ${line}`);
    }
  });
  next();
}
