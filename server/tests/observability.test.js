/**
 * Monitoring: GET /health/metrics reports uptime, memory and request counts,
 * and counts go up as requests are served.
 */
import { describe, it, expect, beforeAll } from "vitest";
import supertest from "supertest";

const { default: app } = await import("../src/app.js");
const { resetMetrics, recordRequest, metricsPayload } = await import("../src/utils/metrics.js");

const api = supertest(app);

beforeAll(() => {
  resetMetrics();
});

describe("GET /health/metrics", () => {
  it("returns uptime, memory and request counters", async () => {
    await api.get("/health");
    await api.get("/api/v1/does-not-exist");

    const res = await api.get("/health/metrics");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.service).toBe("shramsetu-server");
    expect(typeof res.body.uptime_seconds).toBe("number");
    expect(typeof res.body.memory_rss_mb).toBe("number");
    expect(res.body.requests.total).toBeGreaterThanOrEqual(2);
    expect(res.body.requests.by_status["4xx"]).toBeGreaterThanOrEqual(1);
    expect(res.body.requests.slow_threshold_ms).toBe(1000);
  });

  it("counts 5xx responses as errors and slow requests", () => {
    resetMetrics();
    recordRequest(200, 50);
    recordRequest(500, 1500);
    const payload = metricsPayload({ uptimeSeconds: 12.4, memoryRssBytes: 64 * 1024 * 1024 });
    expect(payload.requests.total).toBe(2);
    expect(payload.requests.errors_5xx).toBe(1);
    expect(payload.requests.slow).toBe(1);
    expect(payload.requests.avg_ms).toBe(775);
    expect(payload.memory_rss_mb).toBe(64);
    expect(payload.uptime_seconds).toBe(12);
  });
});
