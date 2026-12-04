#!/usr/bin/env bash
# Start the FastAPI backend and the Next.js frontend.
# Reads shared defaults from root .env and reuses either server if already running.
set -e
cd "$(dirname "$0")"

if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

BACK_HOST="${BACKEND_HOST:-127.0.0.1}"
BACK_PORT="${BACKEND_PORT:-8000}"
FRONT_PORT="${FRONTEND_PORT:-3000}"

in_use() { lsof -iTCP:"$1" -sTCP:LISTEN -t >/dev/null 2>&1; }

if [ ! -d backend/.venv ]; then (cd backend && uv venv .venv && uv pip install -p .venv -r requirements.txt); fi
if [ ! -d frontend/node_modules ]; then (cd frontend && npm install); fi

if in_use "$BACK_PORT"; then
  echo "Backend already running on http://localhost:$BACK_PORT"
else
  (cd backend && .venv/bin/uvicorn main:app --host "$BACK_HOST" --port "$BACK_PORT" --reload) &
  BACK=$!
  trap 'kill $BACK 2>/dev/null' EXIT
fi

if in_use "$FRONT_PORT"; then
  echo "Frontend already running: open http://localhost:$FRONT_PORT"
  if [ -n "$BACK" ]; then wait "$BACK"; fi
else
  cd frontend && npm run dev -- --port "$FRONT_PORT"
fi
