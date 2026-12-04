-include .env
export

.PHONY: install dev backend frontend lint typecheck build

install:
	cd backend && uv venv .venv && uv pip install -p .venv -r requirements.txt
	cd frontend && npm install

dev:
	./start.sh

backend:
	cd backend && .venv/bin/uvicorn main:app --host $${BACKEND_HOST:-127.0.0.1} --port $${BACKEND_PORT:-8000} --reload

frontend:
	cd frontend && npm run dev -- --port $${FRONTEND_PORT:-3000}

lint:
	cd frontend && npm run lint

typecheck:
	cd frontend && npx tsc --noEmit

build:
	cd frontend && npm run build
