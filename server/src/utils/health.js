/**
 * Liveness vs readiness.
 *
 * `/health` answers "is this process up?" and must not touch the database: a
 * container probe that fails during a Mongo blip would restart a perfectly
 * healthy API and lose every in-flight request. `/health/ready` answers "can
 * this instance serve requests right now?" and therefore does check the DB
 * connection — a load balancer must not send traffic to an instance whose
 * queries would all fail.
 */

const DB_STATE_NAMES = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

/**
 * @param {number} readyState mongoose.connection.readyState (or any 0–3 value)
 * @param {number} uptimeSeconds process.uptime(), passed in so this is pure
 */
export function readinessPayload(readyState, uptimeSeconds) {
  const db = DB_STATE_NAMES[readyState] ?? "unknown";
  const ready = readyState === 1;
  return {
    status: ready ? "ready" : "not_ready",
    service: "shramsetu-server",
    db,
    uptime_seconds: Math.round(uptimeSeconds),
  };
}
