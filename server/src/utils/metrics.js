/**
 * In-process request metrics for monitoring.
 *
 * Counts only what a small deployment needs to see in one process: how many
 * requests it served, how many failed, and how long they took. Nothing here
 * stores user data or request bodies.
 */

const state = {
  total: 0,
  byStatusClass: { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0 },
  errors5xx: 0,
  slow: 0,
  totalMs: 0,
  startedAt: Date.now(),
};

/** Threshold above which a request counts as slow (milliseconds). */
export const SLOW_REQUEST_MS = 1000;

export function recordRequest(statusCode, durationMs) {
  state.total += 1;
  const bucket = `${Math.floor(statusCode / 100)}xx`;
  if (bucket in state.byStatusClass) state.byStatusClass[bucket] += 1;
  if (statusCode >= 500) state.errors5xx += 1;
  if (durationMs >= SLOW_REQUEST_MS) state.slow += 1;
  state.totalMs += durationMs;
}

export function resetMetrics() {
  state.total = 0;
  state.byStatusClass = { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0 };
  state.errors5xx = 0;
  state.slow = 0;
  state.totalMs = 0;
  state.startedAt = Date.now();
}

/**
 * Snapshot for GET /health/metrics. Takes process info as arguments so the
 * payload is pure and easy to test.
 */
export function metricsPayload({ uptimeSeconds, memoryRssBytes }) {
  return {
    status: "ok",
    service: "shramsetu-server",
    uptime_seconds: Math.round(uptimeSeconds),
    memory_rss_mb: Math.round(memoryRssBytes / (1024 * 1024)),
    requests: {
      total: state.total,
      by_status: { ...state.byStatusClass },
      errors_5xx: state.errors5xx,
      slow: state.slow,
      slow_threshold_ms: SLOW_REQUEST_MS,
      avg_ms: state.total ? Math.round((state.totalMs / state.total) * 10) / 10 : 0,
      since: new Date(state.startedAt).toISOString(),
    },
  };
}
