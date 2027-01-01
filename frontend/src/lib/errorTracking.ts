/**
 * Optional Sentry error tracking for the browser build.
 *
 * The SDK lives in ./sentryClient, loaded with a dynamic import and only when
 * VITE_SENTRY_DSN is set, so it stays out of the startup chunk and costs
 * nothing when the DSN is empty (local dev, tests). The DSN is a public
 * write-only key by design.
 *
 * Privacy: the app handles worker documents and complaints, so cookies,
 * headers, query strings, bodies and the user object are removed before an
 * event leaves the browser (see scrub() in ./sentryClient). Tracing and
 * replay are not loaded.
 */

type SentryClient = typeof import("./sentryClient");

const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
const mode = import.meta.env.MODE as string;

let loader: Promise<SentryClient | null> | null = null;

function loadSentry(): Promise<SentryClient | null> {
  if (!dsn || typeof window === "undefined") return Promise.resolve(null);
  if (!loader) {
    loader = import("./sentryClient").catch(() => null);
    void loader.then((client) => {
      if (client) client.startSentry(dsn, mode);
    });
  }
  return loader;
}

/** Start global error capture (uncaught errors and unhandled rejections). */
export function initErrorTracking(): void {
  void loadSentry();
}

/** Send one handled error to Sentry, with optional low-cardinality tags. */
export function reportError(error: unknown, tags: Record<string, string> = {}): void {
  void loadSentry().then((client) => client?.sendToSentry(error, tags));
}
