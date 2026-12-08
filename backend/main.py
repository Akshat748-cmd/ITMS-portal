"""Cygnex ITMS prototype API (FastAPI). Run: uvicorn main:app --reload --port 8000"""
from __future__ import annotations
from scope_rules import assigned_depot

import asyncio
import csv
import io
from contextlib import asynccontextmanager
from typing import Literal, Optional

from fastapi import FastAPI, HTTPException, Query, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse, HTMLResponse, Response
from pydantic import BaseModel, Field

from config import CORS_ORIGINS
from sim import TICK_SECONDS, Sim

sim = Sim()
tick_event = asyncio.Event()
_loop: Optional[asyncio.AbstractEventLoop] = None


def _pulse_ws():
    global tick_event
    ev, tick_event = tick_event, asyncio.Event()
    ev.set()


def notify_ws():
    """Wake all connected /ws/live subscribers safely from any thread."""
    if _loop is not None and not _loop.is_closed():
        _loop.call_soon_threadsafe(_pulse_ws)


async def ticker():
    while True:
        await asyncio.sleep(TICK_SECONDS)
        sim.tick()
        _pulse_ws()


@asynccontextmanager
async def lifespan(app: FastAPI):
    global _loop
    _loop = asyncio.get_running_loop()
    task = asyncio.create_task(ticker())
    try:
        yield
    finally:
        task.cancel()
        _loop = None


app = FastAPI(title="Cygnex ITMS API", version="0.1.0", lifespan=lifespan)
from rbac import DemoRBACMiddleware
app.add_middleware(DemoRBACMiddleware,sim_provider=lambda:sim)
app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS, allow_methods=["*"], allow_headers=["*"])

StateQ = Query("MH", description="State code, or ALL for all-India")


def check_state(state: str) -> str:
    from scope_rules import current_scope
    state = state.upper()
    if current_scope.get().get('role') in ('operator','depot','planner'):
        if state not in ('MH','ALL'):raise HTTPException(403,'Region is outside your assigned Maharashtra network')
        state='MH' 
    if state != "ALL" and state not in sim.states:
        raise HTTPException(404, "Unknown state")
    return state


@app.get("/api/health")
def health():
    return sim.get_health()


@app.get("/api/regions")
def regions():
    return sim.regions()


@app.get("/api/overview")
def overview(state: str = StateQ):
    return sim.kpis(check_state(state))


@app.get("/api/routes")
def routes(state: str = StateQ):
    return sim.get_routes(check_state(state))


@app.get("/api/stops")
def stops(state: str = StateQ, q: str = ""):
    return sim.search_stops(q, check_state(state))


@app.get("/api/depots")
def depots(state: str = StateQ):
    return [d for d in sim.get_depots(check_state(state)) if not assigned_depot() or d["code"]==assigned_depot()]


@app.get("/api/depots/{code}")
def depot(code: str):
    if code not in sim.depots:
        raise HTTPException(404, "Unknown depot")
    return sim.depot(code)


@app.get("/api/buses")
def buses(state: str = StateQ):
    return [b for b in sim.get_buses(check_state(state)) if not assigned_depot() or b["depot"]==assigned_depot()]


@app.get("/api/buses/{bus_id}")
def bus(bus_id: str):
    detail = sim.get_bus(bus_id)
    if not detail:
        raise HTTPException(404, "Unknown bus")
    return detail


AlertKind = Literal[
    "panic", "breakdown", "overspeed", "fatigue", "distraction", "route_deviation",
    "overcrowding", "late_running", "camera_tamper", "collision_warning", "revenue_leakage",
]


class Trigger(BaseModel):
    kind: AlertKind = "panic"


@app.post("/api/buses/{bus_id}/trigger")
def trigger(bus_id: str, body: Trigger):
    try:
        a = sim.trigger(bus_id, body.kind)
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    if not a:
        raise HTTPException(404, "Unknown bus")
    notify_ws()
    return a


@app.get("/api/alerts")
def alerts(
    state: str = StateQ,
    status: Optional[Literal["open", "new", "acknowledged", "assigned", "closed"]] = None,
    limit: int = Query(100, ge=1, le=500),
):
    return sim.get_alerts(check_state(state), status=status, limit=limit)


class AlertAction(BaseModel):
    action: Literal["ack", "assign", "close", "escalate"]
    by: str = Field("CCC Operator 1", min_length=1, max_length=80)
    note: str = Field("", max_length=300)
    assignee: Optional[str] = Field(None, max_length=80)


@app.post("/api/alerts/{alert_id}/action")
def alert_action(alert_id: str, body: AlertAction):
    try:
        a = sim.alert_action(alert_id, body.action, body.by, body.note, body.assignee)
    except ValueError as exc:
        raise HTTPException(409, str(exc))
    if not a:
        raise HTTPException(404, "Unknown alert")
    return a


@app.get("/api/revenue")
def revenue(state: str = StateQ):
    return sim.revenue(check_state(state))


class TicketIn(BaseModel):
    bus_id: str = Field(..., min_length=1)
    from_stop: str = Field(..., min_length=1)
    to_stop: str = Field(..., min_length=1)
    mode: Literal["Cash", "UPI", "NCMC", "Pass", "App QR"] = "Cash"
    pax: int = Field(1, ge=1, le=9)
    channel: str = Field("ETIM", min_length=1, max_length=32)
    concession_id: str = Field("GEN", min_length=1, max_length=24)
    card_id: Optional[str] = Field(None, max_length=40)
    age: Optional[int] = Field(None, ge=0, le=120)
    eligibility_confirmed: bool = False


@app.post("/api/tickets")
def ticket(body: TicketIn, request: Request):
    if request.state.demo_role=="commuter" and (body.channel!="App QR" or body.mode=="Cash"):
        raise HTTPException(403,"Commuters may book passenger app tickets only")
    try:
        t = sim.book_ticket(
            body.bus_id, body.from_stop, body.to_stop, body.mode, body.pax,
            channel=body.channel, concession_id=body.concession_id, card_id=body.card_id, age=body.age, eligibility_confirmed=body.eligibility_confirmed,
        )
    except ValueError as exc:
        raise HTTPException(409, str(exc))
    if not t:
        raise HTTPException(400, "Invalid bus or stops")
    if request.state.demo_role=="commuter":
        with sim._lock:sim.ticket_index[t["id"]]["owner_id"]="COMMUTER-DEMO"
        t["owner_id"]="COMMUTER-DEMO"
    notify_ws()
    return t


@app.get("/api/safety")
def safety(state: str = StateQ):
    return sim.safety(check_state(state))


@app.get("/api/eta/{stop_id}")
def eta(stop_id: str, accessible_only: bool = False):
    if stop_id not in sim.stops:
        raise HTTPException(404, "Unknown stop")
    arr = sim.etas(stop_id)
    if accessible_only:
        arr = [a for a in arr if a.get("accessible")]
    return {"stop": sim.stops[stop_id], "arrivals": arr}


@app.get("/api/jobcards")
def jobcards(state: str = StateQ):
    rows=sim.get_jobcards(check_state(state))
    return [r for r in rows if not assigned_depot() or r.get('depot')==assigned_depot()]


class JobIn(BaseModel):
    bus_id: str = Field(..., min_length=1)
    issue: str = Field(..., min_length=1, max_length=240)
    priority: Literal["High", "Medium", "Low"] = "Medium"


@app.post("/api/jobcards")
def add_job(body: JobIn):
    jc = sim.add_jobcard(body.bus_id, body.issue, body.priority)
    if not jc:
        raise HTTPException(404, "Unknown bus")
    return jc


class JobStatus(BaseModel):
    status: Literal["Open", "In progress", "Closed"]


@app.patch("/api/jobcards/{jid}")
def job_status(jid: str, body: JobStatus):
    jc = sim.update_jobcard(jid, body.status)
    if not jc:
        raise HTTPException(404, "Unknown job card")
    return jc


# ------------------------------------------------------------------ Phase A (#1, #2, #3, #21, #24, #8, #4)

@app.get("/api/audit")
def audit_logs(limit: int = Query(50, ge=1, le=200)):
    with sim._lock:
        return list(sim.audit_logs)[:limit]


@app.get("/api/planning")
def planning(state: str = StateQ, route: Optional[str] = None):
    return sim.get_planning(check_state(state), route=route)


class TimetableGenerateIn(BaseModel):
    route: str = Field(..., min_length=2)
    first_dep: str = Field("05:30", pattern=r"^\d{2}:\d{2}$")
    last_dep: str = Field("22:30", pattern=r"^\d{2}:\d{2}$")
    peak_headway_min: int = Field(15, ge=5, le=120)
    offpeak_headway_min: int = Field(25, ge=5, le=180)
    by: str = Field("Network Planner", min_length=1, max_length=80)


@app.post("/api/planning/timetables")
def planning_generate(body: TimetableGenerateIn):
    try:
        out = sim.generate_timetable(
            body.route, body.first_dep, body.last_dep,
            body.peak_headway_min, body.offpeak_headway_min, body.by,
        )
    except KeyError as exc:
        raise HTTPException(404, str(exc))
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    notify_ws()
    return out


class PublishPlanIn(BaseModel):
    route: str = Field(..., min_length=2)
    by: str = Field("Network Planner", min_length=1, max_length=80)


@app.post("/api/planning/publish")
def planning_publish(body: PublishPlanIn):
    try:
        tt = sim.publish_timetable(body.route, body.by)
    except KeyError as exc:
        raise HTTPException(404, str(exc))
    notify_ws()
    return tt


class TripPatchIn(BaseModel):
    action: Literal["dispatch", "reassign", "cancel"]
    bus_id: Optional[str] = None
    by: str = Field("CCC Dispatcher", min_length=1, max_length=80)


@app.patch("/api/planning/trips/{trip_id}")
def planning_trip_patch(trip_id: str, body: TripPatchIn):
    try:
        t = sim.update_trip(trip_id, body.action, bus_id=body.bus_id, by=body.by)
    except KeyError as exc:
        raise HTTPException(404, str(exc))
    except ValueError as exc:
        raise HTTPException(409, str(exc))
    notify_ws()
    return t


@app.get("/api/crew/{depot_code}")
def crew_planner(depot_code: str):
    if depot_code not in sim.depots:
        raise HTTPException(404, "Unknown depot")
    return sim.get_crew_planner(depot_code)


@app.get("/api/crew/{depot_code}/spares")
def crew_spares(depot_code: str, trip_id: str, role: Literal["Driver", "Conductor"] = "Driver"):
    if depot_code not in sim.depots:
        raise HTTPException(404, "Unknown depot")
    return sim.suggest_spares(depot_code, trip_id, role=role)


class CrewAllotIn(BaseModel):
    depot: str = Field(..., min_length=2)
    trip_id: Optional[str] = None
    crew_id: Optional[str] = None
    override_reason: str = Field("", max_length=200)
    by: str = Field("Depot Manager", min_length=1, max_length=80)


@app.post("/api/crew/allot")
def crew_allot(body: CrewAllotIn):
    try:
        return sim.auto_allot_crew(body.depot, body.trip_id, body.crew_id, body.override_reason, body.by)
    except KeyError as exc:
        raise HTTPException(404, str(exc))
    except ValueError as exc:
        raise HTTPException(409, str(exc))


class CrewStatusPatch(BaseModel):
    breath: Optional[Literal["Pass", "Retest"]] = None
    leave_status: Optional[Literal["None", "Leave", "Sick"]] = None
    by: str = Field("Depot Manager", min_length=1, max_length=80)


class LeaveDecision(BaseModel):
    status: Literal["Approved","Rejected"]
    by: str = Field("Depot Manager",min_length=1,max_length=80)

@app.patch("/api/crew/leave/{leave_id}")
def crew_leave_decide(leave_id: str,body: LeaveDecision):
    try:out=sim.decide_crew_leave(leave_id,body.status,body.by)
    except KeyError as exc:raise HTTPException(404,str(exc))
    notify_ws()
    return out


@app.patch("/api/crew/{depot_code}/{crew_id}")
def crew_update(depot_code: str, crew_id: str, body: CrewStatusPatch):
    if depot_code not in sim.depots:
        raise HTTPException(404, "Unknown depot")
    try:
        return sim.update_crew_status(depot_code, crew_id, body.breath, body.leave_status, body.by)
    except KeyError as exc:
        raise HTTPException(404, str(exc))


@app.get("/api/alerts/{alert_id}/sop")
def alert_sop(alert_id: str):
    res = sim.get_alert_sop(alert_id)
    if not res:
        raise HTTPException(404, "Unknown alert")
    return res


class SopStepIn(BaseModel):
    by: str = Field("CCC Operator 1", min_length=1, max_length=80)
    note: str = Field("", max_length=300)


@app.post("/api/alerts/{alert_id}/sop/{step_id}")
def alert_sop_step(alert_id: str, step_id: str, body: SopStepIn):
    try:
        res = sim.complete_sop_step(alert_id, step_id, body.by, body.note)
    except ValueError as exc:
        raise HTTPException(409, str(exc))
    if not res:
        raise HTTPException(404, "Unknown alert")
    notify_ws()
    return res


@app.get("/api/compliance")
def compliance(state: str = StateQ, depot: Optional[str] = None):
    return sim.get_compliance(check_state(state), depot=assigned_depot() or depot)


@app.post("/api/compliance/{bus_id}/panic-test")
def compliance_panic_test(bus_id: str):
    res = sim.test_panic_heartbeat(bus_id)
    if not res:
        raise HTTPException(404, "Unknown bus")
    return res


@app.get("/api/compliance/export")
def compliance_export(state: str = StateQ, depot: Optional[str] = None):
    data = sim.get_compliance(check_state(state), depot=assigned_depot() or depot)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["bus_id", "reg", "route", "depot", "imei", "model", "esim", "cert_expiry",
                "packet_rate_s", "erss_registered", "panic_test_ok", "compliant", "reasons"])
    for d in data["devices"]:
        w.writerow([d["bus_id"], d["reg"], d["route"], d["depot"], d["imei"], d["model"], d["esim"],
                    d["cert_expiry"], d["packet_rate_s"], d["erss_registered"], d["panic_test_ok"],
                    d["compliant"], "; ".join(d["reasons"])])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="ais140_compliance_{state.lower()}.csv"'},
    )


@app.get("/api/replay/window")
def replay_window(state: str = StateQ):
    return sim.get_replay_window(check_state(state))


@app.get("/api/replay/frame")
def replay_frame(state: str = StateQ, index: int = Query(-1, ge=-1, le=500), bus_id: Optional[str] = None):
    return sim.get_replay_frame(check_state(state), index=index, bus_id=bus_id)


@app.get("/api/bunching")
def bunching(state: str = StateQ, route: Optional[str] = None):
    return sim.get_bunching(check_state(state), route=route)


class BunchingActionIn(BaseModel):
    bus_id: str = Field(..., min_length=2)
    kind: Literal["HOLD", "EXPRESS_SKIP", "SHORT_TURN"]
    stop_id: Optional[str] = None
    duration_min: int = Field(4, ge=0, le=20)
    by: str = Field("CCC Dispatcher", min_length=1, max_length=80)


@app.post("/api/bunching/action")
def bunching_action(body: BunchingActionIn):
    try:
        res = sim.apply_bunching_action(body.bus_id, body.kind, body.stop_id, body.duration_min, body.by)
    except KeyError as exc:
        raise HTTPException(404, str(exc))
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    notify_ws()
    return res


@app.get("/api/contracts")
def contracts(state: str = StateQ):
    return sim.get_contracts(check_state(state))


class BillGenerateIn(BaseModel):
    contract_id: str = Field(..., min_length=2)
    period: str = Field(..., pattern=r"^\d{4}-\d{2}(-\d{2})?$")
    by: str = Field("Accounts Officer", min_length=1, max_length=80)


@app.post("/api/contracts/bills")
def contracts_generate_bill(body: BillGenerateIn):
    try:
        return sim.generate_gcc_bill(body.contract_id, body.period, body.by)
    except KeyError as exc:
        raise HTTPException(404, str(exc))
    except ValueError as exc:
        raise HTTPException(400, str(exc))


class BillPatchIn(BaseModel):
    status: Literal["Approved", "Disputed"]
    note: str = Field("", max_length=300)
    by: str = Field("Accounts Officer", min_length=1, max_length=80)


@app.patch("/api/contracts/bills/{bill_id}")
def contracts_update_bill(bill_id: str, body: BillPatchIn):
    try:
        return sim.update_gcc_bill(bill_id, body.status, body.note, body.by)
    except KeyError as exc:
        raise HTTPException(404, str(exc))
    except ValueError as exc:
        raise HTTPException(409, str(exc))


# ------------------------------------------------------------------ Phase B (#5, #15, #11, #7, #16, #18, #22, #6)

@app.get("/api/concessions")
def concessions(state: str = StateQ, period: Optional[str] = Query(None,pattern=r"^\d{4}-\d{2}$")):
    return sim.get_concessions(check_state(state),period)


@app.get("/api/concessions/export")
def concessions_export(state: str = StateQ, period: Optional[str] = Query(None,pattern=r"^\d{4}-\d{2}$")):
    data = sim.get_concessions(check_state(state),period)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["scheme_id", "scheme_name", "discount_pct", "tickets_pax", "gross_inr", "claimable_forgone_inr", "net_collected_inr"])
    for s in data["schemes"]:
        w.writerow([s["id"], s["name"], s["discount_pct"], s["tickets_pax"], s["gross"], s["forgone"], s["net"]])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="concession_claim_{state.lower()}.csv"'},
    )


class ConcessionPatchIn(BaseModel):
    active: Optional[bool] = None
    requires_ncmc: Optional[bool] = None
    by: str = Field("Accounts Officer", min_length=1, max_length=80)


@app.patch("/api/concessions/schemes/{scheme_id}")
def concession_patch(scheme_id: str, body: ConcessionPatchIn):
    try:
        return sim.update_concession_scheme(scheme_id, body.active, body.requires_ncmc, body.by)
    except KeyError as exc:
        raise HTTPException(404, str(exc))


class OndcBookIn(BaseModel):
    buyer_app: Literal["Google Pay", "PhonePe", "Paytm", "WhatsApp"] = "Google Pay"
    bus_id: str = Field(..., min_length=1)
    from_stop: str = Field(..., min_length=1)
    to_stop: str = Field(..., min_length=1)
    pax: int = Field(1, ge=1, le=9)
    concession_id: str = Field("GEN", min_length=1, max_length=24)
    card_id: Optional[str] = Field(None, max_length=40)
    age: Optional[int] = Field(None, ge=0, le=120)
    eligibility_confirmed: bool = False


@app.post("/api/ondc/book")
def ondc_book(body: OndcBookIn,request: Request):
    try:
        t = sim.book_ondc_ticket(body.buyer_app, body.bus_id, body.from_stop, body.to_stop,
                                 body.pax, body.concession_id, body.card_id, body.age, body.eligibility_confirmed)
    except ValueError as exc:
        raise HTTPException(409, str(exc))
    if not t:
        raise HTTPException(400, "Invalid bus or stops")
    with sim._lock:sim.ticket_index[t["id"]]["owner_id"]="COMMUTER-DEMO"
    t["owner_id"]="COMMUTER-DEMO"
    notify_ws()
    return t


class QrValidateIn(BaseModel):
    code: str = Field(..., min_length=1, max_length=180)
    by: str = Field("Conductor ETIM", min_length=1, max_length=80)


@app.post("/api/tickets/validate")
def ticket_validate(body: QrValidateIn):
    return sim.validate_qr(body.code, body.by)


@app.get("/api/inspectors")
def inspectors(state: str = StateQ):
    return sim.get_inspectors(check_state(state))


class InspectLogIn(BaseModel):
    bus_id: str = Field(..., min_length=1)
    finding: Literal["Clear", "Warning Issued", "Shortage Confirmed"]
    shortage_inr: int = Field(0, ge=0, le=100000)
    inspector: str = Field("Flying Squad 1", min_length=1, max_length=80)
    note: str = Field("", max_length=300)


@app.post("/api/inspectors/logs")
def inspector_log(body: InspectLogIn):
    res = sim.log_inspection(body.bus_id, body.finding, body.shortage_inr, body.inspector, body.note)
    if not res:
        raise HTTPException(404, "Unknown bus")
    notify_ws()
    return res


class ShareTripIn(BaseModel):
    bus_id: str = Field(..., min_length=1)
    from_stop: str = Field(..., min_length=1)
    to_stop: str = Field(..., min_length=1)


@app.post("/api/passenger/share-trip")
def passenger_share(body: ShareTripIn):
    res = sim.create_trip_share(body.bus_id, body.from_stop, body.to_stop)
    if not res:
        raise HTTPException(404, "Unknown bus")
    return res


@app.get("/api/track/{token}")
def track_share(token: str):
    res = sim.get_trip_share(token)
    if not res:
        raise HTTPException(404, "Trip share token not found or expired")
    return res


class PassengerSosIn(BaseModel):
    bus_id: str = Field(..., min_length=1)
    stop_id: Optional[str] = None
    note: str = Field("", max_length=240)


@app.post("/api/passenger/sos")
def passenger_sos(body: PassengerSosIn):
    a = sim.passenger_sos(body.bus_id, body.stop_id, body.note)
    if not a:
        raise HTTPException(404, "Unknown bus")
    notify_ws()
    return a


@app.get("/api/grievances")
def grievances(state: str = StateQ, status: Optional[Literal["Open", "Assigned", "Resolved"]] = None):
    result=sim.get_grievances(check_state(state),status=status)
    if assigned_depot():
        result['items']=[g for g in result['items'] if g['depot']==assigned_depot()]
        rows=result['items'];result['summary']={'total':len(rows),'open':sum(g['status']=='Open' for g in rows),'assigned':sum(g['status']=='Assigned' for g in rows),'resolved':sum(g['status']=='Resolved' for g in rows)}
    return result


class GrievanceIn(BaseModel):
    bus_id: str = Field(..., min_length=1)
    category: str = Field(..., min_length=2, max_length=60)
    description: str = Field(..., min_length=3, max_length=400)
    reporter: str = Field("Commuter", min_length=1, max_length=80)
    ticket_id: Optional[str] = None
    attachment_id: Optional[str] = None


@app.post("/api/grievances")
def grievance_add(body: GrievanceIn,request: Request):
    evidence=upload_store.get(body.attachment_id) if body.attachment_id else None
    if body.attachment_id and (not evidence or evidence['purpose']!='grievance' or not upload_store.allowed(evidence,request.state.demo_role)):raise HTTPException(403,'Invalid complaint attachment')
    if body.ticket_id and sim.ticket_index.get(body.ticket_id,{}).get('owner_id')!='COMMUTER-DEMO':raise HTTPException(403,'Ticket is not part of your account')
    if body.ticket_id and sim.ticket_index[body.ticket_id].get('bus_id')!=body.bus_id:raise HTTPException(409,'Selected ticket belongs to another bus')
    g = sim.submit_grievance(body.bus_id, body.category, body.description, body.reporter, body.ticket_id)
    if not g:
        raise HTTPException(404, "Unknown bus")
    with sim._lock:
        stored=next(row for row in sim.grievances if row['id']==g['id'])
        stored['owner_id']='COMMUTER-DEMO';g['owner_id']='COMMUTER-DEMO'
        if evidence:
            ref={k:evidence[k] for k in ('id','name','mime','size')}
            stored['attachments']=[ref];g['attachments']=[ref]
            upload_store.bind_depot(evidence['id'],stored['depot'])
    notify_ws()
    return g


class GrievancePatchIn(BaseModel):
    status: Literal["Open", "Assigned", "Resolved"]
    assignee: Optional[str] = Field(None, max_length=80)
    reply: str = Field("", max_length=300)
    by: str = Field("Grievance Officer", min_length=1, max_length=80)


@app.patch("/api/grievances/{gid}")
def grievance_patch(gid: str, body: GrievancePatchIn):
    g = sim.update_grievance(gid, body.status, body.assignee, body.reply, body.by)
    if not g:
        raise HTTPException(404, "Unknown grievance")
    return g


@app.get("/api/broadcasts")
def broadcasts(state: str = StateQ, active_only: bool = True, route: Optional[str] = None, stop: Optional[str] = None, channel: Optional[str] = None):
    return sim.get_broadcasts(check_state(state), active_only, route, stop, channel)


class BroadcastIn(BaseModel):
    state: str = Field("MH", min_length=2, max_length=4)
    routes: list[str] = Field(default_factory=list)
    stops: list[str] = Field(default_factory=list)
    channels: list[str] = Field(default_factory=lambda: ["App", "Stop LED", "Bus PIS", "ETIM"])
    title: str = Field(..., min_length=2, max_length=120)
    msg_en: str = Field(..., min_length=3, max_length=300)
    msg_mr: str = Field("", max_length=300)
    msg_hi: str = Field("", max_length=300)
    duration_min: int = Field(120, ge=15, le=1440)
    by: str = Field("CCC Operator 1", min_length=1, max_length=80)
    starts_at: Optional[str] = None


@app.post("/api/broadcasts")
def broadcast_add(body: BroadcastIn):
    b = sim.publish_broadcast(check_state(body.state), body.routes, body.stops, body.channels,
                              body.title, body.msg_en, body.msg_mr, body.msg_hi, body.duration_min, body.by, body.starts_at)
    notify_ws()
    return b


@app.delete("/api/broadcasts/{bid}")
def broadcast_clear(bid: str):
    if not sim.clear_broadcast(bid):
        raise HTTPException(404, "Unknown broadcast")
    notify_ws()
    return {"ok": True}


@app.get("/api/events")
def events(state: str = StateQ):
    return sim.get_events(check_state(state))


class EventAllocIn(BaseModel):
    depot: str = Field(..., min_length=2)
    buses_add: int = Field(1, ge=-10, le=30)
    crew_add: int = Field(2, ge=-20, le=60)


@app.post("/api/events/{event_id}/allocate")
def event_allocate(event_id: str, body: EventAllocIn):
    try:
        return sim.allocate_festival_resources(event_id, body.depot, body.buses_add, body.crew_add)
    except KeyError as exc:
        raise HTTPException(404, str(exc))
    except ValueError as exc:
        raise HTTPException(400, str(exc))


class EventBookingIn(BaseModel):
    org: str = Field(..., min_length=2, max_length=100)
    seats: int = Field(..., ge=1, le=200)
    origin: str = Field(..., min_length=2, max_length=80)


@app.post("/api/events/{event_id}/bookings")
def event_booking(event_id: str, body: EventBookingIn):
    try:
        return sim.add_festival_booking(event_id, body.org, body.seats, body.origin)
    except KeyError as exc:
        raise HTTPException(404, str(exc))
    except ValueError as exc:
        raise HTTPException(409, str(exc))


# ------------------------------------------------------------------ Phase C (#13, #29, #9, #30)

@app.get("/api/depots/{code}/charging")
def depot_charging(code: str):
    try:
        return sim.get_charging(code)
    except KeyError as exc:
        raise HTTPException(404, str(exc))


@app.post("/api/depots/{code}/charging/optimize")
def depot_charging_optimize(code: str):
    try:
        return sim.optimize_charging(code)
    except KeyError as exc:
        raise HTTPException(404, str(exc))


@app.get("/api/depots/{code}/stores")
def depot_stores(code: str):
    try:
        return sim.get_stores(code)
    except KeyError as exc:
        raise HTTPException(404, str(exc))


class PartIssueIn(BaseModel):
    jobcard_id: str = Field(..., min_length=2)
    sku: str = Field(..., min_length=2)
    qty: int = Field(1, ge=1, le=50)
    by: str = Field("Stores Keeper", min_length=1, max_length=80)


@app.post("/api/depots/{code}/stores/issue")
def depot_stores_issue(code: str, body: PartIssueIn):
    try:
        return sim.issue_part(code, body.jobcard_id, body.sku, body.qty, body.by)
    except KeyError as exc:
        raise HTTPException(404, str(exc))
    except ValueError as exc:
        raise HTTPException(409, str(exc))


class PurchaseIndentIn(BaseModel):
    sku: str = Field(..., min_length=2)
    qty: int = Field(5, ge=1, le=200)
    by: str = Field("Stores Keeper", min_length=1, max_length=80)


@app.post("/api/depots/{code}/stores/indent")
def depot_stores_indent(code: str, body: PurchaseIndentIn):
    try:
        return sim.add_purchase_indent(code, body.sku, body.qty, body.by)
    except KeyError as exc:
        raise HTTPException(404, str(exc))


@app.get("/api/depots/{code}/predictive")
def depot_predictive(code: str):
    if code not in sim.depots:
        raise HTTPException(404, "Unknown depot")
    return sim.get_predictive(code)


class PredictiveJobIn(BaseModel):
    bus_id: str = Field(..., min_length=2)
    component: Literal["brakes", "tyres", "powertrain", "hvac"]


@app.post("/api/depots/{code}/predictive/jobcard")
def depot_predictive_jobcard(code: str, body: PredictiveJobIn):
    try:
        return sim.create_predictive_jobcard(code, body.bus_id, body.component)
    except KeyError as exc:
        raise HTTPException(404, str(exc))


@app.get("/api/crew/{depot_code}/workspace")
def crew_app_workspace(depot_code: str, crew_id: Optional[str] = None):
    try:
        return sim.get_crew_workspace(depot_code, crew_id=crew_id)
    except KeyError as exc:
        raise HTTPException(404, str(exc))


class CrewBreakdownIn(BaseModel):
    depot: str = Field(..., min_length=2)
    crew_id: str = Field(..., min_length=2)
    issue: str = Field(..., min_length=3, max_length=240)
    photo_name: str = Field("", max_length=120)
    attachment_id: Optional[str] = None


@app.post("/api/crew/breakdown")
def crew_app_breakdown(body: CrewBreakdownIn, request: Request):
    evidence=None
    if body.attachment_id:
        evidence=upload_store.get(body.attachment_id)
        if not evidence or evidence['purpose']!='breakdown' or not upload_store.allowed(evidence,request.state.demo_role):raise HTTPException(403,'Invalid breakdown attachment')
    try:
        res = sim.submit_crew_breakdown(body.depot, body.crew_id, body.issue, evidence["name"] if evidence else body.photo_name)
    except KeyError as exc:
        raise HTTPException(404, str(exc))
    if evidence:
        ref={k:evidence[k] for k in ('id','name','mime','size')}
        with sim._lock:
            for record in sim.jobcards:
                if record['id']==res['jobcard']['id']:record.setdefault('attachments',[]).append(ref)
            for record in sim.alerts:
                if record['id']==res['alert']['id']:record.setdefault('attachments',[]).append(ref)
        res['jobcard']['attachments']=[ref];res['alert']['attachments']=[ref]
    notify_ws()
    return res


class CrewLeaveIn(BaseModel):
    depot: str = Field(..., min_length=2)
    crew_id: str = Field(..., min_length=2)
    from_date: str = Field(..., min_length=8, max_length=20)
    to_date: str = Field(..., min_length=8, max_length=20)
    reason: str = Field(..., min_length=2, max_length=200)


@app.post("/api/crew/leave")
def crew_app_leave(body: CrewLeaveIn):
    try:
        return sim.submit_crew_leave(body.depot, body.crew_id, body.from_date, body.to_date, body.reason)
    except KeyError as exc:
        raise HTTPException(404, str(exc))


class CrewAckIn(BaseModel):
    bus_id: str = Field(..., min_length=2)
    crew_id: str = Field(..., min_length=2)


@app.post("/api/crew/ack-instruction")
def crew_app_ack(body: CrewAckIn):
    try:
        res = sim.ack_crew_instruction(body.bus_id, body.crew_id)
    except KeyError as exc:
        raise HTTPException(404, str(exc))
    notify_ws()
    return res


# ------------------------------------------------------------------ Phase D (#26,#27,#10,#28,#23,#17,#19,#20,#12,#14,#25)

@app.get("/api/planning/profitability")
def planning_profitability(state: str = StateQ):
    return sim.get_profitability(check_state(state))


@app.get("/api/planning/demand-heatmap")
def planning_demand_heatmap(state: str = StateQ, band: Literal["all","peak"] = "all", passenger_type: Optional[str] = None):
    return sim.get_demand_heatmap(check_state(state), band=band, passenger_type=passenger_type)


@app.get("/api/planning/forecast")
def planning_forecast(route: str = "MH-01"):
    try:
        return sim.get_forecast(route)
    except KeyError as exc:
        raise HTTPException(404, str(exc))


class ForecastApplyIn(BaseModel):
    route: str = Field(..., min_length=2)
    hour: int = Field(..., ge=5, le=22)
    count: int = Field(1, ge=1, le=5)


@app.post("/api/planning/forecast/apply")
def planning_forecast_apply(body: ForecastApplyIn):
    try:
        out = sim.apply_forecast_trips(body.route, body.hour, body.count)
    except KeyError as exc:
        raise HTTPException(404, str(exc))
    notify_ws()
    return out


class WhatIfIn(BaseModel):
    route: str = Field(..., min_length=2)
    delta_buses: int = Field(0, ge=-5, le=10)
    peak_headway_min: int = Field(15, ge=5, le=60)
    fare_delta_pct: int = Field(0, ge=-50, le=50)
    apply_to_plan: bool = False


@app.post("/api/planning/simulate")
def planning_simulate(body: WhatIfIn):
    try:
        out = sim.simulate_whatif(body.route, body.delta_buses, body.peak_headway_min,
                                  body.fare_delta_pct, body.apply_to_plan)
    except KeyError as exc:
        raise HTTPException(404, str(exc))
    if body.apply_to_plan:
        notify_ws()
    return out


@app.get("/api/weather")
def weather(state: str = StateQ):
    return sim.get_weather(check_state(state))


class WeatherToggleIn(BaseModel):
    push_broadcast: bool = False


@app.post("/api/weather/{zone_id}/toggle")
def weather_toggle(zone_id: str, body: WeatherToggleIn):
    try:
        res = sim.toggle_weather_zone(zone_id, body.push_broadcast)
    except KeyError as exc:
        raise HTTPException(404, str(exc))
    notify_ws()
    return res


class AssistIn(BaseModel):
    bus_id: str = Field(..., min_length=2)
    stop_id: str = Field(..., min_length=2)
    need: str = Field("Wheelchair Ramp", min_length=2, max_length=80)


@app.post("/api/passenger/assist")
def passenger_assist(body: AssistIn):
    res = sim.request_assist(body.bus_id, body.stop_id, body.need)
    if not res:
        raise HTTPException(404, "Unknown bus")
    return res


@app.get("/api/passenger/assist-pings/{bus_id}")
def bus_assist_pings(bus_id: str):
    with sim._lock:
        return [p for p in sim.assist_pings if p["bus_id"] == bus_id][:5]


@app.get("/api/lost-found")
def lost_found(request: Request,state: str = StateQ):
    rows=sim.get_lost_found(check_state(state))
    if request.state.demo_role=='commuter':return [r for r in rows if r.get('owner_id')=='COMMUTER-DEMO']
    return [r for r in rows if r.get('depot')==assigned_depot()]


class LostFoundIn(BaseModel):
    kind: Literal["Lost", "Found"]
    bus_id: str = Field(..., min_length=2)
    item: str = Field(..., min_length=2, max_length=160)
    contact: str = Field("Passenger / Desk", min_length=2, max_length=80)


@app.post("/api/lost-found")
def lost_found_add(body: LostFoundIn,request: Request):
    if request.state.demo_role=='commuter' and body.kind!='Lost':raise HTTPException(403,'Found items must be registered by the depot desk')
    res = sim.add_lost_found(body.kind, body.bus_id, body.item, body.contact)
    if not res:raise HTTPException(404,'Unknown bus')
    if request.state.demo_role=='commuter':
        with sim._lock:
            next(r for r in sim.lost_found if r['id']==res['id'])['owner_id']='COMMUTER-DEMO'
        res['owner_id']='COMMUTER-DEMO'
    return res


@app.get("/api/wallet/{card_id}")
def wallet_get(card_id: str):
    return sim.get_wallet(card_id)


class WalletActionIn(BaseModel):
    action: Literal["topup", "buy_pass", "hotlist"]
    amount: int = Field(200, ge=50, le=5000)
    pass_id: Optional[str] = None


@app.post("/api/wallet/{card_id}/action")
def wallet_act(card_id: str, body: WalletActionIn):
    try:
        return sim.wallet_action(card_id, body.action, body.amount, body.pass_id)
    except ValueError as exc:
        raise HTTPException(409, str(exc))


@app.get("/api/briefing")
def briefing(state: str = StateQ):
    return sim.get_briefing(check_state(state))


@app.get("/api/reports/summary")
def reports_summary(state: str = StateQ):
    return sim.get_reports_summary(check_state(state))


@app.get("/api/reports/export")
def reports_export(kind: str = 'ops',state: str = StateQ,period: Optional[str] = None):
    from reporting import report_csv
    with sim._lock:csv_text=report_csv(sim,kind,check_state(state),period)
    return StreamingResponse(iter([csv_text]),media_type='text/csv',headers={'Content-Disposition':f'attachment; filename="cygnex_{kind}_{state.lower()}.csv"'})


class ScheduleReportIn(BaseModel):
    kind: str = Field("ops", min_length=2, max_length=40)
    frequency: str = Field("Daily 07:30 IST", min_length=3, max_length=60)
    recipients: str = Field(..., min_length=5, max_length=140)


@app.post("/api/reports/schedules")
def reports_schedule(body: ScheduleReportIn):
    with sim._lock:
        from reporting import KINDS
        if body.kind not in KINDS:raise ValueError("Unknown report kind")
        import re
        if not all(re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+",e.strip()) for e in body.recipients.split(",")):raise ValueError("Enter valid recipient email addresses")
        rec = {"id": f"SCH-{len(sim.report_schedules) + 1}", "kind": body.kind,
               "frequency": body.frequency, "recipients": body.recipients, "active": False, "status": "Awaiting email provider configuration"}
        sim.report_schedules.insert(0, rec)
        return rec


@app.websocket("/ws/live")
async def live(ws: WebSocket, state: str = "MH"):
    if ws.query_params.get("demo_role") != "operator":
        await ws.close(code=1008,reason="Live control room requires operator role")
        return
    st = state.upper()
    if st != "ALL" and st not in sim.states:
        await ws.close(code=1008, reason="Unknown state")
        return
    await ws.accept()
    try:
        initial, last_seq = sim.ws_frame(st, None)
        await ws.send_json(initial)
        while True:
            ev = tick_event
            await ev.wait()
            frame, last_seq = sim.ws_frame(st, last_seq)
            await ws.send_json(frame)
    except (WebSocketDisconnect, RuntimeError):
        pass


@app.exception_handler(ValueError)
async def domain_value_error(request,exc):
    return JSONResponse(status_code=409,content={"detail":str(exc)})



@app.get("/api/reports/document")
def report_document(kind: str = "ops",state: str = StateQ,format: Literal["html","xlsx"] = "html",period: Optional[str] = None):
    from reporting import report_csv,report_html,report_xlsx
    if period:
        from datetime import date
        date.fromisoformat(period+"-01" if len(period)==7 else period)
    with sim._lock:text=report_csv(sim,kind,check_state(state),period)
    if format=="html":return HTMLResponse(report_html(kind,state,text))
    return Response(report_xlsx(text),media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",headers={"Content-Disposition":f'attachment; filename="cygnex_{kind}.xlsx"'})

# Local file bytes and metadata survive restarts; operational simulator records remain in memory.
from pathlib import Path
from uploads import UploadStore
from fastapi.responses import FileResponse
upload_store=UploadStore(__import__('os').getenv('ITMS_UPLOAD_DIR',str(Path(__file__).parent/'data'/'uploads')))

class UploadIn(BaseModel):
    name: str = Field(...,min_length=1,max_length=160)
    mime: str
    data: str = Field(...,min_length=1,max_length=11184812)
    purpose: Literal['breakdown','grievance','maintenance','lost-found']

@app.post('/api/uploads')
def upload_file(body: UploadIn,request: Request):
    role=request.state.demo_role
    if role=='commuter' and body.purpose not in ('grievance','lost-found'):raise HTTPException(403,'Attachment purpose is outside your role')
    return upload_store.public(upload_store.save(body.name,body.mime,body.data,role,'MH-SWG' if role=='depot' else '',body.purpose))

@app.get('/api/uploads/{upload_id}')
def upload_metadata(upload_id: str,request: Request):
    record=upload_store.get(upload_id)
    if not record:raise HTTPException(404,'Attachment not found')
    if not upload_store.allowed(record,request.state.demo_role):raise HTTPException(403,'Attachment outside your assigned scope')
    return upload_store.public(record)

@app.get('/api/uploads/{upload_id}/content')
def upload_content(upload_id: str,token: str,download: bool=False):
    if not upload_store.verify(upload_id,token):raise HTTPException(403,'Attachment link expired or invalid')
    record=upload_store.get(upload_id)
    if not record or not upload_store.path(record).is_file():raise HTTPException(404,'File not found')
    return FileResponse(upload_store.path(record),media_type=record['mime'],filename=record['name'],content_disposition_type='attachment' if download or record['mime']=='application/pdf' else 'inline',headers={'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'})

@app.get('/api/commuter/tickets')
def commuter_tickets():
    import copy
    with sim._lock:
        return {'items':[copy.deepcopy(t) for t in reversed(list(sim.ticket_index.values())) if t.get('owner_id')=='COMMUTER-DEMO']}

@app.get('/api/commuter/complaints')
def commuter_complaints():
    import copy
    with sim._lock:return {'items':[copy.deepcopy(g) for g in sim.grievances if g.get('owner_id')=='COMMUTER-DEMO']}

@app.get('/api/commuter/buses')
def commuter_buses(state: str=StateQ):
    return [{k:b.get(k) for k in ('id','reg','route','route_name','cls','st')} for b in sim.get_buses(check_state(state))]

@app.get('/api/depots/{code}/report')
def depot_report(code: str,format: Literal['csv','xlsx','html']='csv'):
    from reporting import report_html,report_xlsx
    if code not in sim.depots:raise HTTPException(404,'Unknown depot')
    d=sim.depot(code);out=io.StringIO();w=csv.writer(out);w.writerow(['Type','Reference','Description','Status','Value'])
    for key in ('buses','in_service','in_depot','breakdown','availability','km_operated','km_scheduled','revenue'):w.writerow(['Metric',code,key,'',d[key]])
    def safe(value):
        v=str(value)
        return "'"+v if v.startswith(('=','+','-','@')) else v
    for b in d['dispatch']:w.writerow(['Vehicle',b['bus'],safe(b['reg']),b['status'],b['soc'] if b['soc'] is not None else b['fuel']])
    for j in d['jobcards']:w.writerow(['Maintenance',j['id'],safe(j['issue']),j['status'],j.get('parts_cost',0)])
    text=out.getvalue()
    if format=='html':return HTMLResponse(report_html('Depot operations',code,text))
    if format=='xlsx':return Response(report_xlsx(text),media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',headers={'Content-Disposition':f'attachment; filename="{code}-depot-report.xlsx"'})
    return Response(text,media_type='text/csv',headers={'Content-Disposition':f'attachment; filename="{code}-depot-report.csv"'})

# Connected feature extensions, authorized by the same persona middleware.
from feature_extensions import inspect_vehicle,inspection_list,leave_coverage,compare_plan
from pydantic import StrictBool

class InspectionIn(BaseModel):
    bus_id: str
    checks: dict[str,StrictBool]
    notes: str=Field('',max_length=500)
    attachment_id: Optional[str]=None

@app.get('/api/depots/{code}/inspections')
def inspections(code: str):
    if code not in sim.depots:raise HTTPException(404,'Unknown depot')
    return {'items':inspection_list(sim,code)}

@app.post('/api/depots/{code}/inspections')
def inspection_submit(code: str,body: InspectionIn,request: Request):
    bus=sim.buses.get(body.bus_id)
    if not bus or bus['depot']!=code:raise HTTPException(404,'Vehicle is not assigned to this depot')
    record=upload_store.get(body.attachment_id) if body.attachment_id else None
    if body.attachment_id and (not record or record['purpose']!='maintenance' or not upload_store.allowed(record,request.state.demo_role)):raise HTTPException(403,'Invalid inspection evidence')
    evidence={k:record[k] for k in ('id','name','mime','size')} if record else None
    result=inspect_vehicle(sim,body.bus_id,body.checks,body.notes,evidence)
    notify_ws()
    return result

@app.get('/api/crew/leave/{leave_id}/coverage')
def coverage_preview(leave_id: str):
    try:return leave_coverage(sim,leave_id)
    except KeyError as exc:raise HTTPException(404,str(exc))

@app.get('/api/planning/comparison')
def planning_comparison(route: str):
    try:return compare_plan(sim,route)
    except KeyError as exc:raise HTTPException(404,str(exc))
