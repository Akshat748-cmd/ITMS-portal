# Cygnex ITMS — working prototype

Intelligent Transport Management System for bus operations, built from the client's proposal document.
**Phase 1 is Maharashtra (full fleet); phases 2–3 scale the same platform to the rest of India.**

- `backend/` — FastAPI. Runs an in-memory live simulation (207 buses, 30 routes, 21 depots, 11 states):
  GPS movement, schedule adherence, ticketing, AI video events, alerts, depot operations. REST + WebSocket.
- `frontend/` — Next.js 16 (App Router, Tailwind v4, MapLibre, Recharts).

## Run it

```bash
./start.sh
```

or in two terminals:

```bash
cd backend && uv venv .venv && uv pip install -p .venv -r requirements.txt && .venv/bin/uvicorn main:app --port 8000 --reload
```

```bash
cd frontend && npm install && npm run dev
```

Open http://localhost:3000 (API docs at http://localhost:8000/docs).

## Screens (one per module in the proposal)

| Screen | Proposal module | What works |
|---|---|---|
| Command Centre `/` | CCC | Live map, KPIs, alert inbox (acknowledge → assign → escalate → close, SLA timers), panic banner, bus drawer with camera tiles, demo panic/fatigue triggers |
| All-India Rollout `/india` | Phased rollout | National map, state phases (live / pilot / onboarding), click a state to open its control room |
| Fleet & Tracking `/fleet` | AVLS | Searchable/filterable fleet table, route adherence, bus detail |
| Ticketing & Revenue `/ticketing` | AFCS | Hourly revenue, payment split, EPKM and APC leakage per route, daily reconciliation, waybills, **ETIM simulator that issues real tickets** |
| Video & Safety AI `/safety` | CCTV + edge AI | Event clips, evidence export, events by type, driver scorecards, camera health |
| Depot Management `/depot` | Depot MS | Dispatch/gate board, crew roster (biometric, breath test, licence expiry), **job cards (create / update)**, fuel and charging log, depot KPIs |
| Passenger App `/passenger` | PIS + app | Stop search, live ETAs with crowding, **QR ticket booking (demo UPI)**, bus-stop LED display |

## Prototype limits

- All data is simulated in memory and resets when the backend restarts. No database, no auth.
- Routes are straight lines between real towns, not road geometry. Camera feeds are placeholders.
- Payments are demo only; no payment gateway, bank, NPCI or ERSS 112 integration is called.
- Map tiles come from CARTO's free basemap (needs internet).
