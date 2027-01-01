/**
 * The SPA's only session module.
 *
 * Before this, four separate token stores (worker, employer, citizen,
 * government) each kept a 12-hour JWT in localStorage. Any XSS read all four,
 * and sign-out was a localStorage delete that left the token valid everywhere
 * it had been copied.
 *
 * Now the browser holds no token at all: the server sets httpOnly cookies, so
 * JavaScript cannot read the access token, and the refresh token rotates and is
 * revocable server-side. What this module does:
 *
 *   - attaches credentials to every request of every instance it is given;
 *   - echoes the readable CSRF cookie in `X-CSRF-Token` for unsafe methods,
 *     which a cross-site request cannot forge;
 *   - turns a 401 `token_expired` into one shared refresh attempt and one retry;
 *   - tells the app when a session is truly over, so the UI leaves the dashboard.
 *
 * Legacy localStorage tokens are deleted on load and whenever a session starts,
 * so an upgrade cannot leave an old 12-hour token behind.
 */
import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from "axios";
import type { Worker } from "../types";
import { reportError } from "../lib/errorTracking";

export type SessionRole = "worker" | "employer" | "citizen" | "government";

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api/v1";

const CSRF_COOKIE = "st_csrf";
const CSRF_HEADER = "X-CSRF-Token";
const UNSAFE = /^(POST|PUT|PATCH|DELETE)$/i;

const LEGACY_KEYS = ["shramsetu.token", "gov_token", "employer_token", "citizen_token"];

let role: SessionRole | null = null;
let refreshing: Promise<boolean> | null = null;

/**
 * Last session the server confirmed on this device.
 *
 * Used for one purpose only: while the device is genuinely offline, the guard
 * can still open the pages whose content is cached (the wage evidence sheet,
 * the ID card) instead of showing a retry screen to a worker standing at a
 * labour-office counter. It grants no server access — every request still
 * carries the httpOnly cookie, and the first successful probe once the network
 * returns replaces this answer with the server's. Cleared on sign-out and on a
 * real 401.
 */
const SESSION_CACHE_KEY = "shramsetu.sessionCache";
const CACHED_ROLES: SessionRole[] = ["worker", "employer", "citizen", "government"];

function cacheConfirmedSession(session: ResolvedSession): void {
  try {
    localStorage.setItem(
      SESSION_CACHE_KEY,
      JSON.stringify({ role: session.role, worker: session.worker ?? null }),
    );
  } catch {
    /* storage blocked — offline access is simply unavailable */
  }
}

function clearCachedSession(): void {
  try {
    localStorage.removeItem(SESSION_CACHE_KEY);
  } catch {
    /* nothing to clear */
  }
}

function readCachedSession(): ResolvedSession | null {
  try {
    const raw = localStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { role?: unknown; worker?: Worker | null };
    if (!CACHED_ROLES.includes(parsed.role as SessionRole)) return null;
    const cachedRole = parsed.role as SessionRole;
    return parsed.worker ? { role: cachedRole, worker: parsed.worker } : { role: cachedRole };
  } catch {
    return null;
  }
}
const expiryListeners = new Set<() => void>();

/**
 * The answer from `GET /auth/session`, cached for the life of the page.
 *
 * Before this, every guarded route asked its own question — three token stores,
 * three "am I allowed here" checks — so a single navigation could fire several
 * requests that disagreed with each other. One probe, one answer, shared by the
 * route guard and the worker profile boot.
 */
export interface ResolvedSession {
  role: SessionRole;
  /** Present only for a worker session: the profile the dashboards render. */
  worker?: Worker;
}

let resolved: ResolvedSession | null = null;
let probing: Promise<ResolvedSession | null> | null = null;

function purgeLegacyTokens() {
  try {
    for (const key of LEGACY_KEYS) localStorage.removeItem(key);
  } catch {
    /* storage blocked — nothing to purge */
  }
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  for (const part of document.cookie.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) {
      return decodeURIComponent(part.slice(index + 1).trim());
    }
  }
  return null;
}

purgeLegacyTokens();

/** The signed-in role, once a login response has come back in this tab. */
export function currentRole(): SessionRole | null {
  return role;
}

/**
 * Record that a login just succeeded. There is no token to pass around: the
 * cookies are already set by the response.
 */
export function declareSession(next: SessionRole): void {
  purgeLegacyTokens();
  role = next;
  resolved = null;
  probing = null;
}

/** Forget the in-memory session marker (the server call is `signOut`). */
export function forgetSession(): void {
  role = null;
  resolved = null;
  probing = null;
  clearCachedSession();
}

export function onSessionExpired(listener: () => void): () => void {
  expiryListeners.add(listener);
  return () => expiryListeners.delete(listener);
}

function notifyExpired() {
  role = null;
  resolved = null;
  probing = null;
  purgeLegacyTokens();
  for (const listener of expiryListeners) {
    try {
      listener();
    } catch {
      /* a listener must not break sign-out */
    }
  }
}

/**
 * Trade the refresh cookie for a new pair. Concurrent callers share one request:
 * rotation is single-use, so two parallel refreshes would revoke each other's
 * chain and sign the user out for being busy.
 */
export function refreshSession(): Promise<boolean> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const csrf = readCookie(CSRF_COOKIE);
    try {
      const { data } = await axios.post<{ role?: SessionRole }>(
        `${API_BASE_URL}/auth/refresh`,
        null,
        { withCredentials: true, headers: csrf ? { [CSRF_HEADER]: csrf } : {} },
      );
      // A reload forgets the in-memory role; the refresh response restores it.
      if (data && typeof data.role === "string") role = data.role;
      return true;
    } catch {
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/** Revoke the session on the server and drop the marker here. */
export async function signOut(): Promise<void> {
  const csrf = readCookie(CSRF_COOKIE);
  try {
    await axios.post(`${API_BASE_URL}/auth/logout`, null, {
      withCredentials: true,
      headers: csrf ? { [CSRF_HEADER]: csrf } : {},
    });
  } catch {
    /* offline sign-out still clears the client */
  } finally {
    forgetSession();
  }
}

async function probeSession(retried: boolean): Promise<ResolvedSession | null> {
  try {
    const { data } = await axios.get<{ role?: SessionRole; worker?: Worker }>(
      `${API_BASE_URL}/auth/session`,
      { withCredentials: true },
    );
    if (!data || typeof data.role !== "string") return null;
    role = data.role;
    resolved = data.worker ? { role: data.role, worker: data.worker } : { role: data.role };
    cacheConfirmedSession(resolved);
    return resolved;
  } catch (err) {
    // An expired access cookie is not a signed-out visitor: refresh once, then
    // ask again. `no_token` is a real answer (nobody is signed in) and must not
    // trigger a refresh on every anonymous page load.
    if (!retried && isExpiredAuthError(err) && (await refreshSession())) {
      return probeSession(true);
    }
    if (axios.isAxiosError(err) && err.response?.status === 401) {
      role = null;
      resolved = null;
      clearCachedSession();
      return null;
    }
    // Offline, DNS failure, connection refused, or a gateway/proxy error (the
    // dev proxy answers 500 when the API is down) with a previously confirmed
    // session: open the app so the cached pages (evidence sheet, ID card) can
    // be read. A 4xx stays an error — that is the server answering about this
    // session, and pretending otherwise would show a revoked user their data.
    const infrastructureFailure =
      axios.isAxiosError(err) && (!err.response || (err.response.status ?? 0) >= 500);
    if (infrastructureFailure) {
      const cached = readCachedSession();
      if (cached) {
        role = cached.role;
        resolved = cached;
        return cached;
      }
    }
    // Network failure or 5xx: not "signed out", so let the caller offer retry
    // instead of bouncing a signed-in user to the login page.
    throw err;
  }
}

/**
 * Ask the server who this session belongs to — once per page, then cached.
 *
 * Resolves to `null` when there is no session (redirect to login). Throws when
 * the answer could not be obtained at all, which the guard renders as a
 * retryable error rather than a login redirect.
 */
export function resolveSession(force = false): Promise<ResolvedSession | null> {
  if (force) {
    resolved = null;
    probing = null;
  }
  if (resolved) return Promise.resolve(resolved);
  if (probing) return probing;
  probing = probeSession(false).finally(() => {
    probing = null;
  });
  return probing;
}

/** The role alone, for callers that do not need the profile. */
export async function resolveRole(force = false): Promise<SessionRole | null> {
  const session = await resolveSession(force);
  return session?.role ?? null;
}

interface RetriableConfig extends InternalAxiosRequestConfig {
  __retried?: boolean;
}

function isExpiredAuthError(error: unknown): boolean {
  if (!axios.isAxiosError(error)) return false;
  if (error.response?.status !== 401) return false;
  const data = error.response.data as { code?: unknown } | undefined;
  const code = data && typeof data === "object" ? data.code : undefined;
  // `no_token` means there was never a session; only an expired one is worth a
  // refresh, otherwise every signed-out page load would POST /auth/refresh.
  return code === "token_expired";
}

/** Wire one axios instance into the cookie session. Idempotent per instance. */
/**
 * Report failed API calls that are the server's fault (5xx or a malformed
 * response). 4xx answers and offline/no-signal errors are normal for workers
 * on a weak connection and are handled by the UI, so they are not noise in
 * Sentry.
 */
function reportServerFault(error: unknown): void {
  if (!axios.isAxiosError(error)) return;
  const status = error.response?.status;
  if (status === undefined || status < 500) return;
  reportError(error, { source: "api", status: String(status) });
}

export function attachSession(instance: AxiosInstance): AxiosInstance {
  instance.defaults.withCredentials = true;

  instance.interceptors.request.use((config) => {
    config.withCredentials = true;
    const method = config.method || "get";
    if (UNSAFE.test(method)) {
      const csrf = readCookie(CSRF_COOKIE);
      if (csrf) config.headers.set(CSRF_HEADER, csrf);
    }
    return config;
  });

  instance.interceptors.response.use(
    (response) => response,
    async (error: unknown) => {
      reportServerFault(error);
      const config = axios.isAxiosError(error)
        ? (error.config as RetriableConfig | undefined)
        : undefined;
      if (!config || config.__retried || !isExpiredAuthError(error)) throw error;

      const ok = await refreshSession();
      if (!ok) {
        notifyExpired();
        throw error;
      }
      config.__retried = true;
      return instance.request(config);
    },
  );

  return instance;
}
