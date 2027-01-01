# ShramSetu — Production Deployment Guide

Ship the four-service stack with `docker compose`, which assembles Mongo, the AI
service, the Node API server and the nginx frontend into one Docker Compose file.
Run `docker compose up -d` from the repo root, then wait for readiness before
pointing the browser at the public origin.

```bash
# 1. Fill the ROOT .env — docker compose interpolates every bare env name
#    below from it (it is gitignored; copy keys from .env.example):
#      JWT_SECRET_KEY, GROQ_API_KEY, GROQ_MODEL, HF_TOKEN,
#      AI_INTERNAL_KEY, BOOTSTRAP_ADMIN_PASSWORD, DOC_MASTER_KEY, OTP_PEPPER
#    GEMINI_API_KEY / GOOGLE_API_KEY are optional fallbacks.
#    OTP delivery: the template defaults to SMS_PROVIDER=terminal +
#    SMS_ALLOW_TERMINAL=true (a demo — codes print to the server log). For real
#    workers set SMS_PROVIDER=msg91|twilio|webhook with its credentials and
#    SMS_ALLOW_TERMINAL=false.
#    Per-service .env files (server/.env, ai-service/.env) are NOT read by
#    the containers — the compose `environment:` block is the only source.

# 2. Build & start the stack detached.
docker compose up -d

# 3. Confirm every service is healthy before serving traffic.
docker compose ps          # every service "healthy" (not "starting" or "unhealthy")
curl -s http://localhost:8100/health/ready      # ai-service: true when warm
curl -s http://localhost:8000/health/ready      # server: 200 {status:"ready", db:"connected"}
wget -qO- http://localhost/                     # frontend: index.html (SPA)

# 4. Load a demo worker, verify the proxy chain is live.
#    From a browser log in as a worker and hit /api/v1/chat or
#    /api/v1/grievances. The chain is: nginx frontend :80 -> server :8000
#    -> ai-service :8100, exercised on every request.
```

## Services

| Service | Container | Port | Healthcheck |
|---|---|---|---|
| mongo | `mongo:8` | 27017 | `mongosh` ping |
| ai-service | `shramsetu-ai-service` (built from `ai-service/Dockerfile`) | 8100 | `/health/ready` (503 while warming) |
| server | `shramsetu-server` (built from `server/Dockerfile`) | 8000 | `node scripts/healthcheck.js` (probes `/health/ready`) |
| frontend | `shramsetu-frontend` (built from `frontend/Dockerfile`) | 80/443 | `wget` spider on `/` |

## The four live providers the platform routes traffic through

- **LLM:** Groq (primary) → Google Gemini (fallback) → deterministic local JSON
  fallback. `ai-service/app/services/rag_service.py::_get_llm()` resolves this
  chain; the AI service only accepts an internal key from the Node server, so
  the sandbox never calls a provider directly.
- **STT:** local `faster-whisper` (CPU, no key, no cloud call). Language is
  auto-detected, then re-decoded with a per-language fine-tuned Whisper
  checkpoint for non-English (Hindi/Bengali/Telugu/Tamil/Malayalam).
- **TTS:** AI4Bharat IndicParler-TTS (primary, gated on Hugging Face —
  `HF_TOKEN` must have clicked "Agree" once) with local Meta MMS VITS as the
  automatic fallback.
  `ai-service/app/services/tts_service.py::synthesize_speech()` returns
  `audio/wav`.
- **Query translation:** English-first retrieval (IndicTrans2 → NLLB fallback).

## Volumes

- `mongo_data` — persistent MongoDB data.
- `ai_index` — FAISS index; mounted at runtime so rebuilds don't rebuild the
  index.
- `ai_models` — Hugging Face model weights (whisper, IndicTrans2, embeddings),
  pinned via `HF_HOME=/app/models/huggingface` so restarts don't re-download.
- `frontend_uploads` — mounted but unused by nginx; server uploads live on the
  server container's writable layer (add a volume there if uploads must survive
  recreation).

## Data protection and operations

Run these against the deployed database. None of them is a scheduler: a
production host must put the retention sweep and the backup on cron (or an
equivalent timer).

```bash
# Backup / restore (mongodump / mongorestore wrappers).
# MONGO_URI defaults to the local compose instance; pass a URI to use another.
./server/scripts/backup-mongo.sh /var/backups/shramsetu
./server/scripts/restore-mongo.sh /var/backups/shramsetu/<dump-dir>
# Verify the restore into a scratch database before you trust the backup.

# Retention: delete rows past their retention window.
node server/scripts/purge-retention.js --dry-run   # count first
node server/scripts/purge-retention.js

# Audit hash chain: exits non-zero at the first broken link.
node server/scripts/verify-audit-chain.js
curl -s -b gov.cookie http://localhost:8000/api/v1/government/audit-chain

# HTTP smoke test of the running stack (no browser, no Playwright).
node server/scripts/e2e-smoke.mjs http://localhost:8000
```

Privacy rights are self-service at `/api/v1/account`: `GET /consent`,
`POST /consent/ai/grant`, `POST /consent/ai/withdraw`, `GET /export` and
`POST /erasure`. Erasure anonymises the worker's free text and evidence but
keeps complaint and engagement shells for the audit trail; it is not a hard
delete.

SMS spend is capped by `SMS_DAILY_BUDGET` and `SMS_PER_RECIPIENT_DAILY_BUDGET`
(both apply to OTP and opt-in notification SMS). The counters are in-process,
so with more than one API instance they must move to a shared store. Status-change
SMS is off unless `SMS_NOTIFY_EVENTS=true`, and MSG91 free-text needs a Flow
template in `MSG91_NOTIFY_TEMPLATE_ID`.

The CI `compose-boot` job runs this same boot path, waits for `/health/ready`,
starts only MongoDB and the API (not the multi-GB AI service), runs the smoke
script and verifies the audit chain.

## Pull the stack onto another host

```bash
docker compose pull && docker compose up -d
```

Named volumes are preserved, so the FAISS index and model weights survive
rebuilds.

## Scope & hard requirements

- `ENV=production` makes the server refuse to boot unless `JWT_SECRET_KEY`,
  `BOOTSTRAP_ADMIN_PASSWORD` (non-default), `OTP_ECHO_ENABLED=false`,
  `SEED_DEMO_DATA=false`, `DOC_MASTER_KEY`, `OTP_PEPPER` and `MONGODB_URI` (not
  the in-memory instance) are set, and unless OTP delivery is real:
  `SMS_PROVIDER=msg91|twilio|webhook` with that provider's credentials, or the
  explicit `SMS_ALLOW_TERMINAL=true` demo opt-in that compose ships by default.
- Requires a Groq API key for grounded LLM answers; retrieval and honest
  refusals still work without one.
- Real HTTPS/TLS termination and a real SMS gateway for OTP delivery are still
  needed for a production-grade rollout; this stack is production-*oriented*.
  OTPs are delivered by `server/src/services/smsAdapter.js`; the default
  `SMS_PROVIDER=terminal` prints them to the server log, so SMS_PROVIDER and
  SMS_ALLOW_TERMINAL=false must be set before workers can sign in by phone.

## Deploy on Render (render.yaml blueprint)

`render.yaml` at the repo root describes the same four services as a Render
Blueprint, mapped one service per Render resource (Render does not run
`docker compose` directly):

| Resource | Type | Plan | URL |
|---|---|---|---|
| `shramsetu-web` | static site (Vite build) | free | https://shramsetu-web.onrender.com |
| `shramsetu-api` | web service (Docker) | 0.5c-512mb | https://shramsetu-api.onrender.com |
| `shramsetu-ai` | web service (Docker) + 5GB disk | 2c-4g | https://shramsetu-ai.onrender.com |
| `shramsetu-db` | private service (`mongo:8`) + 1GB disk | 0.5c-512mb | private network only |

- **Secrets** are `sync: false` in the blueprint (`JWT_SECRET_KEY`,
  `BOOTSTRAP_ADMIN_PASSWORD`, `DOC_MASTER_KEY`, `AI_INTERNAL_KEY`,
  `GROQ_API_KEY`, `HF_TOKEN`). The Render dashboard prompts
  for them during blueprint creation; blueprints created through the API
  leave them empty until set — set them before first boot, and keep
  `AI_INTERNAL_KEY` **identical** on `shramsetu-api` and `shramsetu-ai`.
- **Cross-origin SPA:** static sites have no nginx proxy, so the SPA builds
  with `VITE_API_BASE_URL=https://shramsetu-api.onrender.com/api/v1` and the
  API allows the web origin via `CORS_ORIGINS`. Under docker-compose the
  variable is unset and the nginx same-origin proxy takes over unchanged.
- **Mongo** is private-only; the blueprint passes `MONGO_HOST` (a
  `fromService` `host` reference — render.yaml cannot interpolate a full
  URI) and `server/src/config.js` assembles the connection string from
  `MONGO_USER`/`MONGO_PASSWORD`/`MONGO_DB`.
- **Model footprint:** the Render plan runs `WHISPER_MODEL_SIZE=small` with
  `WHISPER_INDIC_MODEL` empty (one resident whisper model, ~2.5GB peak) to
  fit 4GB. Raise the plan to `2c-8g` and restore compose's
  `large-v3-turbo` + indic model for accuracy.
- **Health gates:** `shramsetu-ai` gates on `/health` (not `/health/ready`)
  because model downloads finish minutes after boot in background threads.
- **OTP demo mode:** worker login codes are printed to the `shramsetu-api`
  logs (readable in the Render dashboard). Admin login uses
  `BOOTSTRAP_ADMIN_PASSWORD` (employee id `ADMIN001`).

## Deploy the SPA on Vercel

`vercel.json` at the repo root builds only the frontend (install and build run
inside `frontend/`) and rewrites client-side routes to `/index.html`.

1. Vercel → Add New → Project → import `joeltkvaidyan/shramsetu`.
2. Add the project environment variable `VITE_API_BASE_URL` with the public API
   prefix, e.g. `https://shramsetu-api.onrender.com/api/v1`. Without it the
   browser calls `/api/v1` on the Vercel domain and gets a 404.
3. Add the Vercel domain to `CORS_ORIGINS` on the API and keep
   `COOKIE_SAMESITE=none` (the SPA and API are on different sites).
4. Deploy. `VITE_SENTRY_DSN` is read from `frontend/.env.production`.

Vercel hosts the static SPA only. The Express API, MongoDB and the Python AI
service still need Render (blueprint above) or Docker Compose.

## Error tracking (Sentry)

Two Sentry projects are set up under the `shramsetu` organisation:

| Project | Used by | DSN env var |
|---|---|---|
| `shramsetu-frontend` | Vite SPA (`@sentry/browser`, lazy chunk) | `VITE_SENTRY_DSN` |
| `shramsetu-server` | Node API (`@sentry/node`) | `SENTRY_DSN` |

- The frontend DSN is committed in `frontend/.env.production` (a DSN is a
  public write-only key). Set `VITE_SENTRY_DSN` in Vercel only if you move to
  your own Sentry project. Empty disables tracking.
- The server DSN is a setting, not a code default: add `SENTRY_DSN` in the API
  host (Render dashboard or `server/.env`). Empty disables tracking, so tests
  and local dev send no events.
- Events carry stack traces and the HTTP method plus route template only.
  Request bodies, cookies, headers, query strings and user objects are removed
  before sending. Performance tracing and session replay are off.
- Server errors reported: the central Express error handler, unhandled
  promise rejections and bootstrap failures. Browser errors reported: uncaught
  errors and unhandled promise rejections.
