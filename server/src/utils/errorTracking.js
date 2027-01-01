import * as Sentry from "@sentry/node";
import { config } from "../config.js";

/**
 * Optional Sentry error tracking for the Node API.
 *
 * Disabled unless SENTRY_DSN is set, so tests and local dev stay silent.
 * Sentry's default integrations are turned off on purpose: this module only
 * reports what the central error handler and the process hooks hand it, so
 * error events carry request metadata and a stack, never request bodies,
 * cookies, auth headers or user objects (the API handles worker data).
 */

let started = false;

function ensureStarted() {
  if (started) return true;
  if (!config.sentryDsn) return false;
  Sentry.init({
    dsn: config.sentryDsn,
    environment: config.env,
    tracesSampleRate: 0,
    sendDefaultPii: false,
    defaultIntegrations: false,
    integrations: [],
    beforeSend(event) {
      if (event.request) {
        delete event.request.cookies;
        delete event.request.data;
        delete event.request.headers;
        delete event.request.query_string;
      }
      delete event.user;
      return event;
    },
  });
  started = true;
  return true;
}

/** Report an error. `context.request` adds method + route template tags only. */
export function captureError(err, context = {}) {
  if (!ensureStarted()) return;
  try {
    Sentry.withScope((scope) => {
      if (context.request) {
        const req = context.request;
        if (req.method) scope.setTag("http.method", String(req.method));
        // Route template (e.g. /api/v1/grievances/:id), not the raw path, so
        // the issue list is not split per worker id.
        const route = req.route?.path ? `${req.baseUrl || ""}${req.route.path}` : req.baseUrl || "";
        if (route) scope.setTag("http.route", route);
      }
      if (context.source) scope.setTag("source", String(context.source));
      Sentry.captureException(err);
    });
  } catch {
    // Error reporting must never break the request or the process.
  }
}

/** Flush queued events before shutdown; bounded so exit is never blocked. */
export async function flushErrorTracking(timeoutMs = 2000) {
  if (!started) return;
  try {
    await Sentry.flush(timeoutMs);
  } catch {
    // ignore: nothing left to deliver
  }
}
