# Changelog

Notable changes to ShramSetu. Newest first.

## Unreleased

### Added

- Skip-to-content link and a labelled main content landmark on every page.
- `GET /health/metrics`: request counts, 5xx errors, slow requests, memory and
  uptime. Each request is logged with method, path, status and duration.
- Bundle size budget check: `node scripts/check-perf.mjs`.
- Load test script: `server/scripts/load-test.mjs` (no extra dependencies).
- One-command setup script and guide: `scripts/setup.mjs`, `SETUP.md`.
- Backup checksum verification: `server/scripts/verify-backup.sh`.
- End-to-end smoke tests for register → OTP → scheme application → document
  upload (`server/tests/smokeFlows.test.js`).
- Skip-link text in all six languages (`nav.skipToContent`).

### Changed

- Rate limiter does not warn when `TRUST_PROXY` is off; forged
  `X-Forwarded-For` headers are ignored.
- EJISDC research paper package: manuscript, blinded copy, title page, cover
  letter, and submission guide.

## Earlier work

See `git log` for the full history: welfare schemes hub, worker ID card and
insurance status, offline queue replay, wage calendar, grievance SLA
escalation, government review queues, six-language UI, and the design token
and contrast gates.
