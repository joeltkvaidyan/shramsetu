# ShramSetu — One-command local setup

This guide gets the Node API and the web app running on your machine with as
few steps as possible.

## Quick start (any OS)

Requirements: Node 20 or newer. MongoDB is not needed for development: the
server starts an embedded MongoDB when `MONGODB_URI=memory` (the dev default).

```bash
node scripts/setup.mjs
```

The script checks the Node version, copies any missing `.env` file from its
`.env.example`, and runs `npm install` in `server/` and `frontend/`.
Use `node scripts/setup.mjs --check` to see what it would do without changing
anything.

Then open two terminals:

```bash
# Terminal 1 — API at http://127.0.0.1:8000
cd server && npm run dev

# Terminal 2 — UI at http://localhost:5173 (Vite prints the URL)
cd frontend && npm run dev
```

In development, OTP codes print to the API terminal and to `logs/otp-dev.log`.
The server seeds the demo accounts on first boot (see `server/.env.example`
for the dev accounts list). Demo credentials are not repeated in this file.

## Optional: the AI service

The chat assistant lives in `ai-service/` (Python 3.10+). The API and UI work
without it; only AI chat answers and voice need it.

```bash
cd ai-service
python -m venv venv
venv/Scripts/python -m pip install -r requirements.txt   # Windows
# venv/bin/python -m pip install -r requirements.txt     # macOS/Linux
venv/Scripts/python -m uvicorn main:app --host 127.0.0.1 --port 8100
```

Use the same `AI_INTERNAL_KEY` value in `server/.env` and `ai-service/.env`.

## Optional: Docker Compose

```bash
cp .env.example .env    # fill in the required secrets first
docker compose up -d --build
```

See the "Deploy" section in [README.md](README.md) for the full stack and
health checks.

## Checks

```bash
cd server   && npm test          # API tests (in-memory MongoDB)
cd frontend && npm run build     # typecheck + production build
cd frontend && npm run test
node scripts/check-perf.mjs      # bundle size budget (after the build)
node scripts/check-locales.mjs   # 6-language parity
```
