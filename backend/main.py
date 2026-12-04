"""Cygnex ITMS prototype API (FastAPI). Run: uvicorn main:app --reload --port 8000"""
from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from config import CORS_ORIGINS
from sim import MODES, TICK_SECONDS, Sim

sim = Sim()
tick_event = asyncio.Event()


async def ticker():
    global tick_event
    while True:
        await asyncio.sleep(TICK_SECONDS)
        sim.tick()
        ev, tick_event = tick_event, asyncio.Event()
        ev.set()


@asynccontextmanager
async def lifespan(app: FastAPI):
    task = asyncio.create_task(ticker())
    yield
    task.cancel()


app = FastAPI(title="Cygnex ITMS API", version="0.1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS, allow_methods=["*"], allow_headers=["*"])

StateQ = Query("MH", description="State code, or ALL for all-India")


def check_state(state: str) -> str:
    state = state.upper()
    if state != "ALL" and state not in sim.states:
        raise HTTPException(404, "Unknown state")
    return state


@app.get("/api/health")
def health():
    return {"ok": True, "tick": sim.tick_no, "buses": len(sim.buses)}


@app.get("/api/regions")
def regions():
    return sim.regions()


@app.get("/api/overview")
def overview(state: str = StateQ):
    return sim.kpis(check_state(state))


@app.get("/api/routes")
def routes(state: str = StateQ):
    st = check_state(state)
    return [{k: v for k, v in r.items() if k != "cum"} for r in sim.routes.values() if st == "ALL" or r["state"] == st]


@app.get("/api/stops")
def stops(state: str = StateQ, q: str = ""):
    return sim.search_stops(q, check_state(state))


@app.get("/api/depots")
def depots(state: str = StateQ):
    st = check_state(state)
    out = []
    for code, d in sim.depots.items():
        if st != "ALL" and d["state"] != st:
            continue
        bs = [b for b in sim.buses.values() if b["depot"] == code]
        out.append({**d, "buses": len(bs), "in_service": sum(1 for b in bs if b["status"] in ("running", "layover")),
                    "open_jobcards": sum(1 for j in sim.jobcards if j["depot"] == code and j["status"] != "Closed")})
    return out


@app.get("/api/depots/{code}")
def depot(code: str):
    if code not in sim.depots:
        raise HTTPException(404, "Unknown depot")
    return sim.depot(code)


@app.get("/api/buses")
def buses(state: str = StateQ):
    st = check_state(state)
    out = []
    for b in sim.buses.values():
        if st != "ALL" and b["state"] != st:
            continue
        c = sim.bus_compact(b)
        c.update({"reg": b["reg"], "driver": b["driver"]["name"], "depot": b["depot"],
                  "next_stop": sim.stops[b["next_stop"]]["name"] if b["next_stop"] else None,
                  "devices_ok": all(v == "ok" for v in b["devices"].values()), "today_km": round(b["today_km"]),
                  "today_revenue": round(b["today_revenue"]), "route_name": sim.routes[b["route"]]["name"]})
        out.append(c)
    return out


@app.get("/api/buses/{bus_id}")
def bus(bus_id: str):
    b = sim.buses.get(bus_id)
    if not b:
        raise HTTPException(404, "Unknown bus")
    return sim.bus_detail(b)


class Trigger(BaseModel):
    kind: str = "panic"


@app.post("/api/buses/{bus_id}/trigger")
def trigger(bus_id: str, body: Trigger):
    a = sim.trigger(bus_id, body.kind)
    if not a:
        raise HTTPException(404, "Unknown bus")
    return a


@app.get("/api/alerts")
def alerts(state: str = StateQ, status: Optional[str] = None, limit: int = 100):
    st = check_state(state)
    items = sim.in_state(list(sim.alerts), st)
    if status == "open":
        items = [a for a in items if a["status"] != "closed"]
    elif status:
        items = [a for a in items if a["status"] == status]
    return items[:limit]


class AlertAction(BaseModel):
    action: str = Field(..., pattern="^(ack|assign|close|escalate)$")
    by: str = "CCC Operator 1"
    note: str = ""
    assignee: Optional[str] = None


@app.post("/api/alerts/{alert_id}/action")
def alert_action(alert_id: str, body: AlertAction):
    a = sim.alert_action(alert_id, body.action, body.by, body.note, body.assignee)
    if not a:
        raise HTTPException(404, "Unknown alert")
    return a


@app.get("/api/revenue")
def revenue(state: str = StateQ):
    return sim.revenue(check_state(state))


class TicketIn(BaseModel):
    bus_id: str
    from_stop: str
    to_stop: str
    mode: str = "Cash"
    pax: int = Field(1, ge=1, le=9)


@app.post("/api/tickets")
def ticket(body: TicketIn):
    if body.mode not in MODES:
        raise HTTPException(400, f"mode must be one of {MODES}")
    t = sim.book_ticket(body.bus_id, body.from_stop, body.to_stop, body.mode, body.pax)
    if not t:
        raise HTTPException(400, "Invalid bus or stops")
    return t


@app.get("/api/safety")
def safety(state: str = StateQ):
    return sim.safety(check_state(state))


@app.get("/api/eta/{stop_id}")
def eta(stop_id: str):
    if stop_id not in sim.stops:
        raise HTTPException(404, "Unknown stop")
    return {"stop": sim.stops[stop_id], "arrivals": sim.etas(stop_id)}


@app.get("/api/jobcards")
def jobcards(state: str = StateQ):
    return sim.in_state(sim.jobcards, check_state(state))


class JobIn(BaseModel):
    bus_id: str
    issue: str
    priority: str = "Medium"


@app.post("/api/jobcards")
def add_job(body: JobIn):
    jc = sim.add_jobcard(body.bus_id, body.issue, body.priority)
    if not jc:
        raise HTTPException(404, "Unknown bus")
    return jc


class JobStatus(BaseModel):
    status: str = Field(..., pattern="^(Open|In progress|Closed)$")


@app.patch("/api/jobcards/{jid}")
def job_status(jid: str, body: JobStatus):
    jc = sim.update_jobcard(jid, body.status)
    if not jc:
        raise HTTPException(404, "Unknown job card")
    return jc


@app.websocket("/ws/live")
async def live(ws: WebSocket, state: str = "MH"):
    await ws.accept()
    st = state.upper()
    try:
        while True:
            await tick_event.wait()
            buses = [sim.bus_compact(b) for b in sim.buses.values() if st == "ALL" or b["state"] == st]
            await ws.send_json({
                "tick": sim.tick_no,
                "buses": buses,
                "kpis": sim.kpis(st),
                "alerts": [a for a in sim.new_alerts if st == "ALL" or a["state"] == st],
                "tickets": [t for t in sim.new_tickets if st == "ALL" or t["state"] == st][:20],
            })
    except (WebSocketDisconnect, RuntimeError):
        pass
