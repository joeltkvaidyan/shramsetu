/**
 * Sentry browser client, loaded on demand by ./errorTracking.
 *
 * Only the named APIs used here are imported, so Rollup can tree-shake the
 * rest of the SDK (replay, feedback, tracing) out of the lazy chunk and the
 * bundle-size budget stays green.
 */
import { init, captureException, withScope } from "@sentry/browser";
import type { ErrorEvent } from "@sentry/browser";

function scrub(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    delete event.request.cookies;
    delete event.request.data;
    delete event.request.headers;
    delete event.request.query_string;
  }
  delete event.user;
  return event;
}

export function startSentry(dsn: string, environment: string): void {
  init({
    dsn,
    environment,
    tracesSampleRate: 0,
    beforeSend: scrub,
  });
}

export function sendToSentry(error: unknown, tags: Record<string, string>): void {
  withScope((scope) => {
    for (const [key, value] of Object.entries(tags)) scope.setTag(key, value);
    captureException(error);
  });
}
