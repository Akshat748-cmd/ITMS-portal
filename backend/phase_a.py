"""Phase A domain engine (Tender Core): #1 Scheduling, #2 Crew Rules, #3 Incident SOPs,
#21 AIS-140 Compliance, #24 Historical Replay, #8 Bunching Control, #4 GCC Billing.

All methods execute inside Sim._lock (RLock) to preserve thread safety across
background ticks and concurrent FastAPI request workers.
"""
from __future__ import annotations

import copy
import math
from collections import deque
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional

from phase_a_data import CREW_SKILLS, EMERGENCY_POIS, GCC_OPERATORS, SOP_PLAYBOOKS, VLT_MODELS
from seed import CAPACITY


def _clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


def _fmt_hhmm(mins: int) -> str:
    mins = mins % (24 * 60)
    return f"{mins // 60:02d}:{mins % 60:02d}"


def _parse_hhmm(hhmm: str) -> int:
    parts = hhmm.strip().split(":")
    if len(parts) != 2:
        raise ValueError(f"Invalid HH:MM time: {hhmm}")
    h, m = int(parts[0]), int(parts[1])
    if not (0 <= h <= 23 and 0 <= m <= 59):
        raise ValueError(f"Out of range HH:MM time: {hhmm}")
    return h * 60 + m


class PhaseAMixin:
    """Mixin composed into Sim implementing all 7 Phase A Tender Core features."""

    # ------------------------------------------------------------------ bootstrap
    def _init_phase_a(self):
        self.audit_logs: deque = deque(maxlen=400)
        self.timetables: Dict[str, dict] = {}
        self.trips: Dict[str, dict] = {}
        self.duty_blocks: Dict[str, dict] = {}
        self.trip_seq = 1000
        self.replay_ring: deque = deque(maxlen=180)
        self.bunching_actions: deque = deque(maxlen=150)
        self.action_seq = 200
        self.contracts: Dict[str, dict] = {}
        self.gcc_bills: List[dict] = []
        self.bill_seq = 300

        self._init_vlt()
        self._enrich_crew()
        self._init_planning()
        self._backfill_alert_sops()
        self._init_replay()
        self._init_contracts()

    def _audit(self, actor: str, role: str, action: str, entity: str, summary: str):
        from sim import iso
        self.audit_logs.appendleft({
            "ts": iso(),
            "actor": actor,
            "role": role,
            "action": action,
            "entity": entity,
            "summary": summary,
        })

    # ------------------------------------------------------------------ #21 AIS-140 init
    def _init_vlt(self):
        from sim import iso, now
        today = now()
        for idx, b in enumerate(self.buses.values()):
            ok = b["devices"]["vlt"] == "ok"
            cert_days = self.r.randint(-12, 22) if not ok else self.r.randint(25, 420)
            b["vlt"] = {
                "imei": f"86429105{(idx + 100000):07d}"[:15],
                "model": VLT_MODELS[idx % len(VLT_MODELS)],
                "esim": self.r.choice(["Airtel IoT", "Jio M2M", "BSNL M2M"]),
                "cert_expiry": (today + timedelta(days=cert_days)).date().isoformat(),
                "packet_rate_s": 10 if ok else self.r.choice([65, 140, 0]),
                "last_packet_ts": iso(today - timedelta(seconds=self.r.randint(2, 9) if ok else self.r.randint(180, 900))),
                "erss_registered": True if ok else self.r.random() > 0.35,
                "panic_tested_ts": iso(today - timedelta(days=self.r.randint(1, 14))),
                "panic_test_ok": ok or self.r.random() > 0.4,
            }
            b["dispatch_instruction"] = None
            b["hold_ticks"] = 0
            b["catchup_ticks"] = 0

    # ------------------------------------------------------------------ #2 Crew enrichment
    def _enrich_crew(self):
        from sim import now
        today = now()
        for code, members in self.crew.items():
            depot_buses = [b for b in self.buses.values() if b["depot"] == code]
            has_ebus = any(b["cls"] == "E-bus" for b in depot_buses)
            for idx, c in enumerate(members):
                # Keep realistic mix of compliant + occasional rule flags for planner demos
                med_days = self.r.randint(-4, 18) if self.r.random() < 0.05 else self.r.randint(35, 360)
                rest_h = round(self.r.uniform(6.5, 9.5), 1) if self.r.random() < 0.04 else round(self.r.uniform(10.5, 16.0), 1)
                weekly_h = round(self.r.uniform(47.0, 52.0), 1) if self.r.random() < 0.05 else round(self.r.uniform(22.0, 42.0), 1)
                skills = ["Expressway NH-48"]
                if has_ebus and self.r.random() < 0.85:
                    skills.append("E-bus certified")
                elif self.r.random() < 0.35:
                    skills.append("E-bus certified")
                if self.r.random() < 0.55:
                    skills.append(self.r.choice(CREW_SKILLS[2:]))
                c.update({
                    "skills": list(dict.fromkeys(skills)),
                    "medical_expiry": (today + timedelta(days=med_days)).date().isoformat(),
                    "rest_hours": rest_h,
                    "weekly_hours": weekly_h,
                    "leave_status": "Leave" if c["attendance"] == "Leave" else ("Sick" if self.r.random() < 0.02 else "None"),
                    "home_km": round(self.r.uniform(1.2, 18.5), 1),
                    "allotted_trips": 2 if c["attendance"] == "Present" else 0,
                })

    # ------------------------------------------------------------------ #1 Scheduling init & tick sync
    def _init_planning(self):
        from sim import now
        now_m = now().hour * 60 + now().minute
        for code, rt in self.routes.items():
            avg_spd = {"Ordinary": 42, "Semi-luxury": 48, "AC Seater": 55, "E-bus": 40}[rt["cls"]]
            trip_min = max(35, round(rt["length"] / avg_spd * 60))
            headway = max(12, min(45, round((trip_min * 2) / max(2, rt["buses"])) // 5 * 5 or 15))
            tt = {
                "route": code,
                "first_dep": "05:30",
                "last_dep": "22:30",
                "peak_headway_min": headway,
                "offpeak_headway_min": int(headway * 1.5),
                "trip_duration_min": trip_min,
                "published_at": now().isoformat(timespec="seconds"),
                "version": 1,
            }
            self.timetables[code] = tt
            self._generate_route_trips(rt, tt, now_m=now_m, initial=True)

    def _generate_route_trips(self, rt: dict, tt: dict, now_m: int, initial: bool = False):
        code = rt["code"]
        route_buses = sorted([b for b in self.buses.values() if b["route"] == code and not b.get("reserve") and not b.get("festival_event")], key=lambda x: x["id"])
        if not route_buses:
            return
        if not initial:
            # Remove unstarted scheduled future trips for this route before regenerating
            to_del = [tid for tid, t in self.trips.items() if t["route"] == code and t["status"] == "Scheduled"]
            for tid in to_del:
                del self.trips[tid]

        first_m = _parse_hhmm(tt["first_dep"])
        last_m = _parse_hhmm(tt["last_dep"])
        dur = max(30, tt["trip_duration_min"])
        # Build departure slots using peak vs off-peak windows
        tt["uncovered_departures"] = []
        slots: List[int] = []
        cur = first_m
        while cur <= last_m:
            in_peak = (420 <= cur <= 660) or (1020 <= cur <= 1230)
            step = tt["peak_headway_min"] if in_peak else tt["offpeak_headway_min"]
            slots.append(cur)
            cur += max(10, step)

        # Track per-bus existing committed end time (if regenerating mid-day)
        busy_intervals: Dict[str, List[tuple[int, int]]] = {b["id"]: [] for b in route_buses}
        if not initial:
            for t in self.trips.values():
                if t["route"] == code and t["bus_id"] in busy_intervals:
                    busy_intervals[t["bus_id"]].append((t["sched_dep_min"], t["sched_arr_min"]))

        for idx, dep_m in enumerate(slots):
            if not initial and dep_m < now_m:
                continue
            arr_m = dep_m + dur
            direction = 1 if idx % 2 == 0 else -1
            # Pick available bus without interval overlap
            chosen = None
            for offset in range(len(route_buses)):
                cand = route_buses[(idx + offset) % len(route_buses)]
                if all(arr_m + 5 <= s or dep_m >= e + 5 for s, e in busy_intervals[cand["id"]]):
                    chosen = cand
                    break
            if chosen is None:
                tt.setdefault("uncovered_departures", []).append(_fmt_hhmm(dep_m))
                if not initial:
                    raise ValueError(f"Insufficient buses for departure {_fmt_hhmm(dep_m)}; increase headway or reserve more buses")
                continue
            busy_intervals[chosen["id"]].append((dep_m, arr_m))

            self.trip_seq += 1
            tid = f"TR-{code}-{self.trip_seq}"
            blk_id = f"BLK-{chosen['id']}-{'AM' if dep_m < 810 else 'PM'}"
            self.duty_blocks.setdefault(blk_id, {
                "id": blk_id, "bus_id": chosen["id"], "route": code, "depot": chosen["depot"],
                "shift": "Morning" if dep_m < 810 else "Evening",
                "driver": chosen["driver"]["name"], "driver_id": chosen["driver"]["id"],
                "conductor": chosen["conductor"]["name"], "conductor_id": chosen["conductor"]["id"],
            })

            if arr_m < now_m:
                st = "Completed"
                delay = round(self.r.uniform(-1, 6), 1)
                act_dep = _fmt_hhmm(max(0, dep_m + int(delay)))
            elif dep_m <= now_m <= arr_m and chosen["status"] != "depot":
                st = "Dispatched"
                frac = _clamp((now_m - dep_m) / max(15, dur), 0.05, 0.92)
                if initial:
                    chosen["dir"] = direction
                    chosen["s"] = rt["length"] * (frac if direction == 1 else (1.0 - frac))
                    chosen["active_trip_id"] = tid
                    self._place(chosen)
                delay = round(chosen["delay"], 1)
                act_dep = _fmt_hhmm(max(0, dep_m + int(delay)))
                if delay > 5:
                    st = "Delayed"
            else:
                st = "Scheduled"
                delay = 0.0
                act_dep = None

            self.trips[tid] = {
                "id": tid,
                "block_id": blk_id,
                "route": code,
                "state": rt["state"],
                "depot": rt["depot"],
                "bus_id": chosen["id"],
                "driver": chosen["driver"]["name"],
                "driver_id": chosen["driver"]["id"],
                "conductor": chosen["conductor"]["name"],
                "conductor_id": chosen["conductor"]["id"],
                "dir": direction,
                "from_stop": rt["stops"][0] if direction == 1 else rt["stops"][-1],
                "to_stop": rt["stops"][-1] if direction == 1 else rt["stops"][0],
                "sched_dep": _fmt_hhmm(dep_m),
                "sched_arr": _fmt_hhmm(arr_m),
                "sched_dep_min": dep_m,
                "sched_arr_min": arr_m,
                "act_dep": act_dep,
                "delay_min": delay,
                "status": st,
                "km": rt["length"],
            }

        rt["scheduled_trips"] = sum(1 for t in self.trips.values() if t["route"] == code and t["status"] != "Cancelled")

    def _sync_bus_trip_delay(self, b: dict, rt: dict, now_m: int):
        """Drive adherence delay deterministically against #1 active trip schedule."""
        tid = b.get("active_trip_id")
        trip = self.trips.get(tid) if tid else None
        if not trip or trip["status"] in ("Completed", "Cancelled"):
            # Pick current scheduled trip if any for this bus
            candidates = [
                t for t in self.trips.values()
                if t["bus_id"] == b["id"] and t["status"] in ("Scheduled", "Dispatched", "Delayed")
                and t["sched_dep_min"] <= now_m <= t["sched_arr_min"] + 25
            ]
            if candidates:
                trip = sorted(candidates, key=lambda x: x["sched_dep_min"])[0]
                b["active_trip_id"] = trip["id"]
                trip["status"] = "Dispatched"
                trip["act_dep"] = trip["act_dep"] or _fmt_hhmm(now_m)
            else:
                trip = None

        if trip:
            dur = max(20, trip["sched_arr_min"] - trip["sched_dep_min"])
            expected_frac = _clamp((now_m - trip["sched_dep_min"]) / dur, 0.0, 1.15)
            actual_frac = (b["s"] / max(1.0, rt["length"])) if b["dir"] == 1 else (1.0 - b["s"] / max(1.0, rt["length"]))
            raw_delay = (expected_frac - actual_frac) * dur
            # Smoothly converge bus delay towards schedule deviation plus traffic/hold effects
            b["delay"] = _clamp(b["delay"] * 0.85 + raw_delay * 0.15 + self.r.gauss(0.0, 0.12), -6.0, 45.0)
            trip["delay_min"] = round(b["delay"], 1)
            trip["status"] = "Delayed" if b["delay"] > 5 else "Dispatched"
        else:
            b["delay"] = _clamp(b["delay"] + self.r.gauss(0.0, 0.18), -6.0, 45.0)

    def _on_trip_terminus_reached(self, b: dict, now_m: int):
        tid = b.get("active_trip_id")
        if tid and tid in self.trips:
            t = self.trips[tid]
            t["status"] = "Completed"
            t["delay_min"] = round(b["delay"], 1)
        b["active_trip_id"] = None
        # Clear completed hold/catchup instruction cleanly at terminus
        if b.get("dispatch_instruction"):
            b["dispatch_instruction"] = None

    # ------------------------------------------------------------------ #1 Planning API handlers
    def get_planning(self, state: str, route: Optional[str] = None) -> dict:
        with self._lock:
            routes = [r for r in self.routes.values() if state == "ALL" or r["state"] == state]
            routes.sort(key=lambda x: x["code"])
            sel_route = route if route and route in self.routes else (routes[0]["code"] if routes else None)
            all_trips = [t for t in self.trips.values() if (state == "ALL" or t["state"] == state)]
            if sel_route:
                route_trips = sorted([copy.deepcopy(t) for t in all_trips if t["route"] == sel_route],
                                     key=lambda x: (x["sched_dep_min"], x["bus_id"]))
            else:
                route_trips = []

            completed = sum(1 for t in all_trips if t["status"] == "Completed")
            dispatched = sum(1 for t in all_trips if t["status"] in ("Dispatched", "Delayed"))
            cancelled = sum(1 for t in all_trips if t["status"] == "Cancelled")
            delayed = sum(1 for t in all_trips if t["status"] == "Delayed")
            scheduled = sum(1 for t in all_trips if t["status"] == "Scheduled")
            on_time_trips = sum(1 for t in all_trips if t["status"] in ("Completed", "Dispatched") and abs(t["delay_min"]) <= 5)
            evaluated = max(1, completed + dispatched)

            draft=getattr(self,"planning_drafts",{}).get(sel_route)
            if draft: route_trips=copy.deepcopy(draft["trips"])

            # Build planned vs actual time-distance stringline points for selected route
            stringlines = []
            if sel_route and sel_route in self.routes:
                rt = self.routes[sel_route]
                by_bus: Dict[str, List[dict]] = {}
                for t in route_trips[:48]:
                    by_bus.setdefault(t["bus_id"], []).append(t)
                for bid, btrips in sorted(by_bus.items())[:8]:
                    planned = []
                    actual = []
                    for t in btrips:
                        d0 = 0.0 if t["dir"] == 1 else rt["length"]
                        d1 = rt["length"] if t["dir"] == 1 else 0.0
                        planned.append({"t": t["sched_dep_min"], "km": d0, "label": t["sched_dep"]})
                        planned.append({"t": t["sched_arr_min"], "km": d1, "label": t["sched_arr"]})
                        if t["status"] in ("Completed", "Dispatched", "Delayed"):
                            shift_m = max(-5, min(30, int(round(t["delay_min"]))))
                            actual.append({"t": t["sched_dep_min"] + max(0, shift_m // 2), "km": d0})
                            actual.append({"t": t["sched_arr_min"] + shift_m, "km": d1})
                    stringlines.append({"bus_id": bid, "planned": planned, "actual": actual})

            route_buses = [
                {"id": b["id"], "reg": b["reg"], "cls": b["cls"], "status": b["status"], "driver": b["driver"]["name"]}
                for b in self.buses.values() if b["route"] == sel_route
            ] if sel_route else []

            return {
                "selected_route": sel_route,
                "timetable": copy.deepcopy(draft["timetable"] if draft else self.timetables.get(sel_route)) if sel_route else None,
                "is_draft": bool(draft),
                "timetables": [copy.deepcopy(self.timetables[r["code"]]) for r in routes],
                "trips": route_trips,
                "route_buses": route_buses,
                "route_length": self.routes[sel_route]["length"] if sel_route else 0,
                "stringlines": stringlines,
                "kpis": {
                    "total_trips": len(all_trips),
                    "completed": completed,
                    "active": dispatched,
                    "scheduled": scheduled,
                    "delayed": delayed,
                    "cancelled": cancelled,
                    "headway_otp_pct": round(on_time_trips / evaluated * 100, 1),
                },
            }

    def generate_timetable(self, route, first_dep, last_dep, peak_headway_min, offpeak_headway_min, by="Network Planner"):
        with self._lock:
            if route not in self.routes: raise KeyError(f"Unknown route: {route}")
            fm,lm=_parse_hhmm(first_dep),_parse_hhmm(last_dep)
            if not (0<=fm<1440 and 0<=lm<1440) or lm<=fm+30: raise ValueError("Choose valid first/last times at least 30 minutes apart")
            if peak_headway_min<5 or offpeak_headway_min<5: raise ValueError("Headway must be at least 5 minutes")
            from sim import now
            baseline=(copy.deepcopy(self.trips),copy.deepcopy(self.duty_blocks),copy.deepcopy(self.timetables[route]),self.trip_seq,self.routes[route]['scheduled_trips'])
            tt=self.timetables[route]
            try:
                tt.update(first_dep=first_dep,last_dep=last_dep,peak_headway_min=peak_headway_min,offpeak_headway_min=offpeak_headway_min)
                self._generate_route_trips(self.routes[route],tt,now().hour*60+now().minute,initial=False)
                draft={'timetable':copy.deepcopy(tt),'trips':[copy.deepcopy(t) for t in self.trips.values() if t['route']==route], 'base_version':baseline[2]['version'],'base_trip_seq':baseline[3], 'base_trips':[copy.deepcopy(t) for t in baseline[0].values() if t['route']==route]}
            finally:
                self.trips,self.duty_blocks,self.timetables[route],self.trip_seq,self.routes[route]['scheduled_trips']=baseline
            if not hasattr(self,'planning_drafts'):self.planning_drafts={}
            self.planning_drafts[route]=draft
            self._audit(by,'planner','draft_timetable',route,'Draft validated; live schedule unchanged until publication')
            out=self.get_planning(self.routes[route]['state'],route)
            out.update(timetable=draft['timetable'],trips=draft['trips'],is_draft=True)
            return out

    def publish_timetable(self, route, by="Network Planner"):
        with self._lock:
            if route not in self.timetables:raise KeyError(f"Unknown route: {route}")
            from sim import iso
            draft=getattr(self,'planning_drafts',{}).get(route)
            if draft:
                if self.timetables[route]['version']!=draft['base_version'] or self.trip_seq!=draft['base_trip_seq']:raise ValueError("Schedule changed; regenerate the draft")
                if [t for t in self.trips.values() if t['route']==route]!=draft['base_trips']:raise ValueError('Route duties changed; regenerate the draft before publishing')
                self.trips={k:t for k,t in self.trips.items() if t['route']!=route}
                for t in draft['trips']:self.trips[t['id']]=copy.deepcopy(t)
                self.trip_seq=max([self.trip_seq]+[int(t['id'].rsplit('-',1)[-1]) for t in draft['trips']])
                self.timetables[route]=copy.deepcopy(draft['timetable']);del self.planning_drafts[route]
                self._rebuild_blocks()
            tt=self.timetables[route];tt['version']+=1;tt['published_at']=iso()
            self.routes[route]['scheduled_trips']=sum(t['route']==route and t['status']!='Cancelled' for t in self.trips.values())
            self._emit_ws('trip',{'route':route,'version':tt['version'],'state':self.routes[route]['state']})
            self._audit(by,'planner','publish_timetable',route,f"Published v{tt['version']} to shared schedule consumers")
            return copy.deepcopy(tt)

    def update_trip(self, trip_id: str, action: str, bus_id: Optional[str] = None,
                    by: str = "CCC Dispatcher") -> dict:
        with self._lock:
            t = self.trips.get(trip_id)
            if not t:
                raise KeyError(f"Unknown trip: {trip_id}")
            from sim import now
            now_m = now().hour * 60 + now().minute
            if action == "cancel":
                if t["status"] == "Completed":
                    raise ValueError("Completed trips cannot be cancelled")
                t["status"] = "Cancelled"
                if self.buses.get(t["bus_id"], {}).get("active_trip_id") == trip_id:
                    self.buses[t["bus_id"]]["active_trip_id"] = None
                self._audit(by, "operator", "cancel_trip", trip_id, f"Cancelled trip on {t['route']}")
            elif action == "dispatch":
                if self.buses.get(t["bus_id"],{}).get("inspection_hold"):raise ValueError("Vehicle is held after a failed pre-dispatch inspection")
                if t["status"] in ("Completed", "Cancelled"):
                    raise ValueError(f"Cannot dispatch {t['status'].lower()} trip")
                t["status"] = "Dispatched"
                t["act_dep"] = _fmt_hhmm(now_m)
                b = self.buses.get(t["bus_id"])
                if b:
                    if b["status"] == "depot":
                        b["status"] = "running"
                    b["active_trip_id"] = trip_id
                self._audit(by, "operator", "dispatch_trip", trip_id, f"Dispatched {t['bus_id']} manually")
            elif action == "reassign":
                if not bus_id or bus_id not in self.buses:
                    raise ValueError("Valid target bus_id required")
                if t["status"] == "Completed":
                    raise ValueError("Completed trips cannot be reassigned")
                nb = self.buses[bus_id]
                if nb["route"] != t["route"] or nb["status"] == "breakdown":
                    raise ValueError(f"Bus {bus_id} belongs to depot {nb['depot']}, expected {t['depot']}")
                # Conflict check against overlapping scheduled/active trips on target bus
                for ot in self.trips.values():
                    if ot["id"] == trip_id or ot["bus_id"] != bus_id or ot["status"] == "Cancelled":
                        continue
                    if not (t["sched_arr_min"] + 5 <= ot["sched_dep_min"] or t["sched_dep_min"] >= ot["sched_arr_min"] + 5):
                        raise ValueError(f"Schedule conflict with {ot['id']} ({ot['sched_dep']}–{ot['sched_arr']}) on {bus_id}")
                old_bus = t["bus_id"]
                t["bus_id"] = bus_id
                t["driver"] = nb["driver"]["name"]
                t["driver_id"] = nb["driver"]["id"]
                t["conductor"] = nb["conductor"]["name"]
                t["conductor_id"] = nb["conductor"]["id"]
                self._audit(by, "planner", "reassign_trip", trip_id, f"Reassigned {old_bus} -> {bus_id}")
            else:
                raise ValueError(f"Unsupported trip action: {action}")
            self._rebuild_blocks()
            self._emit_ws("trip", {"route": t["route"], "trip_id": t["id"], "state": t["state"]})
            return copy.deepcopy(t)

    # ------------------------------------------------------------------ #2 Crew rules & planner
    def _eval_crew_rules(self, c: dict, route_code: Optional[str] = None) -> List[str]:
        from sim import now
        today = now().date().isoformat()
        v: List[str] = []
        if c.get("festival_event"):v.append("Reserved for festival "+c["festival_event"])
        if c["licence_expiry"] < today:
            v.append("Expired licence")
        if c.get("medical_expiry", today) < today:
            v.append("Expired medical certificate")
        if c["breath"] != "Pass":
            v.append("Failed / pending breathalyzer")
        if c.get("leave_status", "None") != "None" or c["attendance"] == "Leave":
            v.append(f"Unavailable ({c.get('leave_status', 'Leave')})")
        if c.get("rest_hours", 12) < 10.0:
            v.append(f"Rest < 10h ({c['rest_hours']}h)")
        if c.get("weekly_hours", 30) >= 48.0:
            v.append(f"Weekly limit reached ({c['weekly_hours']}h)")
        if route_code and route_code in self.routes and self.routes[route_code]["cls"] == "E-bus":
            if "E-bus certified" not in c.get("skills", []):
                v.append("Missing E-bus certification")
        return v

    def get_crew_planner(self, depot_code: str) -> dict:
        with self._lock:
            members = self.crew.get(depot_code, [])
            evaluated = []
            violations_summary = {"expired_docs": 0, "rest_or_overtime": 0, "breath_fail": 0, "on_leave": 0}
            for c in members:
                v = self._eval_crew_rules(c, c.get("route"))
                if any("Expired" in x for x in v):
                    violations_summary["expired_docs"] += 1
                if any("Rest" in x or "Weekly" in x for x in v):
                    violations_summary["rest_or_overtime"] += 1
                if any("breathalyzer" in x for x in v):
                    violations_summary["breath_fail"] += 1
                if any("Unavailable" in x for x in v):
                    violations_summary["on_leave"] += 1
                evaluated.append({**copy.deepcopy(c), "violations": v, "eligible": len(v) == 0})

            depot_trips = sorted(
                [copy.deepcopy(t) for t in self.trips.values() if t["depot"] == depot_code and t["status"] != "Cancelled"],
                key=lambda x: x["sched_dep_min"],
            )[:30]
            return {
                "depot": depot_code,
                "members": evaluated,
                "leave_requests": [copy.deepcopy(l) for l in getattr(self,"leave_requests",[]) if l["depot"]==depot_code],
                "hours_report": [{"crew_id":c["id"],"name":c["name"],"scheduled_hours":round(self._crew_hours(c["id"]),2),"weekly_total":round(c.get("weekly_hours",0)+self._crew_hours(c["id"]),2),"overtime":round(max(0,c.get("weekly_hours",0)+self._crew_hours(c["id"])-48),2)} for c in members],
                "trips": depot_trips,
                "summary": {
                    "total": len(members),
                    "eligible": sum(1 for m in evaluated if m["eligible"]),
                    "flagged": sum(1 for m in evaluated if not m["eligible"]),
                    **violations_summary,
                },
            }

    def suggest_spares(self, depot_code: str, trip_id: str, role: str = "Driver") -> List[dict]:
        with self._lock:
            t = self.trips.get(trip_id)
            route_code = t["route"] if t else None
            cands = []
            for c in self.crew.get(depot_code, []):
                if c["role"].lower() != role.lower():
                    continue
                v = self._eval_crew_rules(c, route_code)
                cands.append({
                    **copy.deepcopy(c),
                    "violations": v,
                    "eligible": len(v) == 0,
                    "rank_score": (0 if not v else 100) + c.get("home_km", 5) + c.get("weekly_hours", 30) * 0.5,
                })
            cands.sort(key=lambda x: x["rank_score"])
            return cands[:10]

    def auto_allot_crew(self, depot_code: str, trip_id: Optional[str] = None,
                        crew_id: Optional[str] = None, override_reason: str = "",
                        by: str = "Depot Manager") -> dict:
        with self._lock:
            members = self.crew.get(depot_code)
            if members is None:
                raise KeyError(f"Unknown depot: {depot_code}")
            if trip_id and crew_id:
                t = self.trips.get(trip_id)
                c = next((x for x in members if x["id"] == crew_id), None)
                if not t or not c:
                    raise ValueError("Trip or crew member not found in depot")
                v = self._eval_crew_rules(c, t["route"])
                if self._crew_conflicts(c["id"], t, t["id"]):
                    raise ValueError("Crew has an overlapping duty")
                projected=c.get("weekly_hours",0)+self._crew_hours(c["id"],t["id"])+(t["sched_arr_min"]-t["sched_dep_min"])/60
                if projected>48:raise ValueError("Allocation would exceed weekly duty-hour limit")
                if v:
                    raise ValueError(f"Rule check failed: {', '.join(v)}. Provide override reason to force allot.")
                if c["role"] == "Driver":
                    t["driver"] = c["name"]
                    t["driver_id"] = c["id"]
                else:
                    t["conductor"] = c["name"]
                    t["conductor_id"] = c["id"]
                self._rebuild_blocks()
                c["allotted_trips"] = c.get("allotted_trips", 0) + 1
                self._audit(by, "depot", "allot_crew", trip_id,
                            f"Allotted {c['name']} ({c['role']})" + (f" [Override: {override_reason}]" if v else ""))
                return {"allotted": 1, "skipped": 0, "trip": copy.deepcopy(t), "warnings": v}

            allotted = 0
            skipped = 0
            eligible_drivers = [c for c in members if c["role"] == "Driver" and not self._eval_crew_rules(c)]
            eligible_conds = [c for c in members if c["role"] == "Conductor" and not self._eval_crew_rules(c)]
            target_trips = [t for t in self.trips.values() if t["depot"] == depot_code and t["status"] == "Scheduled"]
            if not eligible_drivers:
                return {"allotted": 0, "skipped": len(target_trips), "warnings": ["No rule-eligible drivers in depot"]}
            for idx, t in enumerate(target_trips):
                drv = next((d for d in eligible_drivers[idx % len(eligible_drivers):] + eligible_drivers[:idx % len(eligible_drivers)]
                            if not self._eval_crew_rules(d, t["route"]) and not self._crew_conflicts(d["id"],t,t["id"]) and d.get("weekly_hours",0)+self._crew_hours(d["id"],t["id"])+(t["sched_arr_min"]-t["sched_dep_min"])/60<=48), None)
                cond = next((c for c in eligible_conds if not self._crew_conflicts(c["id"],t,t["id"]) and c.get("weekly_hours",0)+self._crew_hours(c["id"],t["id"])+(t["sched_arr_min"]-t["sched_dep_min"])/60<=48),None)
                if not drv or not cond:
                    skipped += 1
                    continue
                t["driver"], t["driver_id"] = drv["name"], drv["id"]
                t["conductor"], t["conductor_id"] = cond["name"], cond["id"]
                allotted += 1
            self._rebuild_blocks()
            self._audit(by, "depot", "auto_allot_crew", depot_code, f"Auto-allotted {allotted} trips ({skipped} skipped)")
            return {"allotted": allotted, "skipped": skipped, "warnings": []}

    def update_crew_status(self, depot_code: str, crew_id: str, breath: Optional[str] = None,
                           leave_status: Optional[str] = None, by: str = "Depot Manager") -> dict:
        with self._lock:
            members = self.crew.get(depot_code, [])
            c = next((x for x in members if x["id"] == crew_id), None)
            if not c:
                raise KeyError(f"Unknown crew member: {crew_id}")
            if breath is not None:
                c["breath"] = breath
            if leave_status is not None:
                c["leave_status"] = leave_status
                c["attendance"] = "Present" if leave_status == "None" else "Leave"
            self._audit(by, "depot", "update_crew", crew_id, f"breath={c['breath']}, leave={c['leave_status']}")
            return {**copy.deepcopy(c), "violations": self._eval_crew_rules(c, c.get("route"))}

    # ------------------------------------------------------------------ #3 Incident SOPs & Responders
    def _build_sop(self, kind: str) -> dict:
        tpl = SOP_PLAYBOOKS.get(kind, SOP_PLAYBOOKS["default"])
        return {
            "name": tpl["name"],
            "steps": [
                {"id": s["id"], "order": s["order"], "label": s["label"], "sla_sec": s["sla_sec"],
                 "done": False, "by": None, "ts": None, "note": ""}
                for s in tpl["steps"]
            ],
        }

    def _backfill_alert_sops(self):
        for a in self.alerts:
            a["sop"] = self._build_sop(a["type"])
            if a["status"] != "new" and a["sop"]["steps"]:
                a["sop"]["steps"][0].update({"done": True, "by": "CCC Operator 2", "ts": a["ts"], "note": "Initial triage completed"})

    def get_alert_sop(self, aid: str) -> Optional[dict]:
        with self._lock:
            from sim import haversine, now
            a = next((x for x in self.alerts if x["id"] == aid), None)
            if not a:
                return None
            if "sop" not in a:
                a["sop"] = self._build_sop(a["type"])
            cur = now()
            a_ts = datetime.fromisoformat(a["ts"])
            elapsed_s = max(0, int((cur - a_ts).total_seconds()))
            sop = copy.deepcopy(a["sop"])
            for s in sop["steps"]:
                s["overdue"] = (not s["done"]) and (elapsed_s > s["sla_sec"])

            # Nearest responders: nearest police, hospital, tow (from EMERGENCY_POIS) + nearest depot
            bus_pt = (a["lat"], a["lng"])
            responders = []
            for kind in ("police", "hospital", "tow"):
                pool = [p for p in EMERGENCY_POIS if p["kind"] == kind and p["state"] == a["state"]]
                if not pool:
                    pool = [p for p in EMERGENCY_POIS if p["kind"] == kind]
                if pool:
                    best = min(pool, key=lambda p: haversine(bus_pt, (p["lat"], p["lng"])))
                    dist = round(haversine(bus_pt, (best["lat"], best["lng"])), 1)
                    responders.append({**best, "km": dist, "eta_min": max(3, round(dist / 45 * 60))})
            best_depot = min(self.depots.values(), key=lambda d: haversine(bus_pt, (d["lat"], d["lng"])))
            ddist = round(haversine(bus_pt, (best_depot["lat"], best_depot["lng"])), 1)
            responders.append({"id": best_depot["code"], "kind": "depot", "name": best_depot["name"],
                               "phone": "Depot Control Desk", "lat": best_depot["lat"], "lng": best_depot["lng"],
                               "km": ddist, "eta_min": max(4, round(ddist / 40 * 60))})
            responders.sort(key=lambda x: x["km"])

            return {"alert": copy.deepcopy(a), "sop": sop, "elapsed_s": elapsed_s, "responders": responders}

    def complete_sop_step(self, aid: str, step_id: str, by: str, note: str = "") -> Optional[dict]:
        with self._lock:
            from sim import iso
            a = next((x for x in self.alerts if x["id"] == aid), None)
            if not a:
                return None
            if a["status"] == "closed":
                raise ValueError("Closed alerts cannot execute SOP steps")
            if "sop" not in a:
                a["sop"] = self._build_sop(a["type"])
            step = next((s for s in a["sop"]["steps"] if s["id"] == step_id), None)
            if not step:
                raise ValueError(f"Unknown SOP step: {step_id}")
            if not step["done"] and any(not s["done"] and s["order"]<step["order"] for s in a["sop"]["steps"]):
                raise ValueError("Complete preceding SOP steps first")
            if not step["done"]:
                step["done"] = True
                step["by"] = by
                step["ts"] = iso()
                step["note"] = note
                if a["status"] == "new":
                    a["status"] = "acknowledged"
                    secs = (datetime.now(a_tz := datetime.fromisoformat(a["ts"]).tzinfo) - datetime.fromisoformat(a["ts"])).total_seconds()
                    self.ack_times.append(max(4.0, secs))
                a["timeline"].append({"ts": step["ts"], "action": f"SOP step {step['order']}", "by": by,
                                      "note": f"{step['label']}{f' — {note}' if note else ''}"})
                self._audit(by, "operator", "sop_step", f"{aid}:{step_id}", step["label"])
                if all(s["done"] for s in a["sop"]["steps"]):
                    self._close(a, by, note or "All SOP checklist steps verified & closed")
            return self.get_alert_sop(aid)

    # ------------------------------------------------------------------ #21 AIS-140 compliance
    def get_compliance(self, state: str, depot: Optional[str] = None) -> dict:
        with self._lock:
            from sim import now
            today = now().date().isoformat()
            soon = (now() + timedelta(days=30)).date().isoformat()
            buses = [b for b in self.buses.values()
                     if (state == "ALL" or b["state"] == state) and (not depot or b["depot"] == depot)]
            rows = []
            by_depot: Dict[str, dict] = {}
            for b in buses:
                vlt = b["vlt"]
                ok_vlt = b["devices"]["vlt"] == "ok" and vlt["cert_expiry"] >= today and vlt["erss_registered"] and vlt["panic_test_ok"] and 0 < vlt["packet_rate_s"] <= 30 and (now()-datetime.fromisoformat(vlt["last_packet_ts"])).total_seconds() <= 60
                reasons = []
                if b["devices"]["vlt"] != "ok" or vlt["packet_rate_s"] == 0 or vlt["packet_rate_s"] > 30:
                    reasons.append("Packet delay / fault")
                if vlt["cert_expiry"] < today:
                    reasons.append("Expired AIS-140 cert")
                elif vlt["cert_expiry"] < soon:
                    reasons.append("Cert expiring < 30d")
                if (now()-datetime.fromisoformat(vlt["last_packet_ts"])).total_seconds()>60:
                    reasons.append("Stale telemetry")
                if not vlt["erss_registered"]:
                    reasons.append("ERSS 112 sync missing")
                if not vlt["panic_test_ok"]:
                    reasons.append("Panic button check due")

                rows.append({
                    "bus_id": b["id"], "reg": b["reg"], "route": b["route"], "depot": b["depot"], "state": b["state"],
                    "cls": b["cls"], "compliant": ok_vlt, "reasons": reasons, **copy.deepcopy(vlt),
                })
                ds = by_depot.setdefault(b["depot"], {"depot": b["depot"], "name": self.depots[b["depot"]]["name"], "total": 0, "compliant": 0})
                ds["total"] += 1
                if ok_vlt:
                    ds["compliant"] += 1

            depot_summary = sorted(
                [{**d, "pct": round(d["compliant"] / max(1, d["total"]) * 100, 1)} for d in by_depot.values()],
                key=lambda x: x["pct"],
            )
            comp_n = sum(1 for r in rows if r["compliant"])
            return {
                "summary": {
                    "total": len(rows),
                    "compliant": comp_n,
                    "non_compliant": len(rows) - comp_n,
                    "compliance_pct": round(comp_n / max(1, len(rows)) * 100, 1),
                    "expiring_30d": sum(1 for r in rows if today <= r["cert_expiry"] < soon),
                    "erss_linked": sum(1 for r in rows if r["erss_registered"]),
                },
                "depots": depot_summary,
                "devices": rows,
            }

    def test_panic_heartbeat(self, bus_id: str, by: str = "Compliance Officer") -> Optional[dict]:
        with self._lock:
            from sim import iso, now
            b = self.buses.get(bus_id)
            if not b:
                return None
            b["devices"]["vlt"] = "ok"
            b["vlt"]["packet_rate_s"] = 10
            b["vlt"]["last_packet_ts"] = iso()
            b["vlt"]["simulation_test"] = True
            b["vlt"]["panic_test_ok"] = True
            b["vlt"]["panic_tested_ts"] = iso()
            # A simulated heartbeat never changes certification or proves a live ERSS connection.
            self._audit(by, "operator", "panic_heartbeat_test", bus_id, f"Simulated VLT {b['vlt']['imei']} heartbeat test; external ERSS verification not performed")
            return {"bus_id": b["id"], "reg": b["reg"], **copy.deepcopy(b["vlt"])}

    # ------------------------------------------------------------------ #24 Historical Fleet Replay
    def _snap_point(self, b: dict, dt_s_offset: float) -> list:
        """Estimate bus [lat, lng, h, spd, adh, delay, occ, route, state] at `dt_s_offset` seconds relative to now."""
        if dt_s_offset == 0 or b["status"] in ("depot", "breakdown"):
            return [round(b["lat"], 5), round(b["lng"], 5), round(b["heading"]), round(b["speed"]),
                    self.adherence(b), round(b["delay"], 1), b["occ"], b["route"], b["state"]]
        rt = self.routes[b["route"]]
        km_shift = b["speed"] * (dt_s_offset / 3600.0) * b["dir"]
        s = _clamp(b["s"] + km_shift, 0.0, rt["length"])
        cum, path = rt["cum"], rt["path"]
        i = 1
        while i < len(cum) - 1 and cum[i] < s:
            i += 1
        seg = cum[i] - cum[i - 1] or 1
        f = (s - cum[i - 1]) / seg
        a, c = path[i - 1], path[i]
        lat = a[0] + (c[0] - a[0]) * f
        lng = a[1] + (c[1] - a[1]) * f
        return [round(lat, 5), round(lng, 5), round(b["heading"]), round(max(15, b["speed"] + self.r.gauss(0, 3))),
                self.adherence(b), round(b["delay"], 1), b["occ"], b["route"], b["state"]]

    def _init_replay(self):
        from sim import iso, now
        cur = now()
        # Seed 45 snapshots spanning the last 45 minutes so replay is rich immediately
        for step in range(45, -1, -1):
            ts = iso(cur - timedelta(minutes=step))
            offset_s = -step * 60
            buses_snap = {bid: self._snap_point(b, offset_s) for bid, b in self.buses.items()}
            self.replay_ring.append({"ts": ts, "tick": max(0, self.tick_no - step * 2), "source": "reconstructed demo history", "buses": buses_snap})

    def _record_replay(self):
        from sim import iso
        if self.tick_no % 2 != 0:
            return
        self.replay_ring.append({
            "ts": iso(),
            "tick": self.tick_no,
            "source": "recorded simulator telemetry",
            "buses": {bid: self._snap_point(b, 0) for bid, b in self.buses.items()},
        })

    def get_replay_window(self, state: str) -> dict:
        with self._lock:
            frames = list(self.replay_ring)
            markers = [
                {"id": a["id"], "ts": a["ts"], "bus_id": a["bus_id"], "title": a["title"], "severity": a["severity"]}
                for a in self.in_state(list(self.alerts), state)[:25]
            ]
            return {
                "count": len(frames),
                "sources": [f.get("source","unknown") for f in frames],
                "retention_note": "In-memory rolling window; reconstructed demo frames are labeled",
                "timestamps": [f["ts"] for f in frames],
                "start_ts": frames[0]["ts"] if frames else None,
                "end_ts": frames[-1]["ts"] if frames else None,
                "incidents": markers,
            }

    def get_replay_frame(self, state: str, index: int = -1, bus_id: Optional[str] = None) -> dict:
        with self._lock:
            frames = list(self.replay_ring)
            if not frames:
                return {"ts": None, "buses": [], "series": []}
            idx = max(0, min(len(frames) - 1, index if index >= 0 else len(frames) - 1))
            frame = frames[idx]
            buses_out = []
            for bid, arr in frame["buses"].items():
                if state != "ALL" and arr[8] != state:
                    continue
                b = self.buses.get(bid)
                buses_out.append({
                    "id": bid, "lat": arr[0], "lng": arr[1], "h": arr[2], "spd": arr[3],
                    "adh": arr[4], "delay": arr[5], "occ": arr[6], "cap": b["capacity"] if b else 44,
                    "route": arr[7], "state": arr[8], "cls": b["cls"] if b else "Ordinary", "st": "running",
                })
            series = []
            if bus_id:
                for f in frames:
                    pt = f["buses"].get(bus_id)
                    if pt:
                        series.append({"ts": f["ts"][11:16], "spd": pt[3], "delay": pt[5], "occ": pt[6]})
            return {"index": idx, "total": len(frames), "ts": frame["ts"], "buses": buses_out, "series": series}

    # ------------------------------------------------------------------ #8 Bunching & Headway Control
    def get_bunching(self, state: str, route: Optional[str] = None) -> dict:
        with self._lock:
            issues = []
            for rcode, rt in self.routes.items():
                if state != "ALL" and rt["state"] != state:
                    continue
                if route and rcode != route:
                    continue
                target_hw = self.timetables.get(rcode, {}).get("peak_headway_min", 20)
                for direction in (1, -1):
                    r_buses = [b for b in self.buses.values()
                               if b["route"] == rcode and b["dir"] == direction and b["status"] == "running"]
                    r_buses.sort(key=lambda x: x["s"] if direction == 1 else -x["s"])
                    for i in range(len(r_buses) - 1):
                        trail = r_buses[i]
                        lead = r_buses[i + 1]
                        gap_km = abs(lead["s"] - trail["s"])
                        avg_spd = max(25.0, (lead["speed"] + trail["speed"]) / 2.0)
                        gap_min = round(gap_km / avg_spd * 60.0, 1)
                        ratio = gap_min / max(5.0, target_hw)
                        if ratio < 0.45:
                            hold_min = max(2, min(6, round(target_hw * 0.7 - gap_min)))
                            issues.append({
                                "id": f"HW-{trail['id']}-{lead['id']}",
                                "kind": "Bunching",
                                "severity": "critical" if ratio < 0.25 else "high",
                                "route": rcode,
                                "state": rt["state"],
                                "lead_bus": lead["id"],
                                "trail_bus": trail["id"],
                                "stop_id": trail["next_stop"] or rt["stops"][0],
                                "stop_name": self.stops[trail["next_stop"]]["name"] if trail["next_stop"] else rt["stops"][0],
                                "target_headway_min": target_hw,
                                "actual_headway_min": gap_min,
                                "action_kind": "HOLD",
                                "duration_min": hold_min,
                                "recommendation": f"Hold {trail['id']} at {self.stops[trail['next_stop']]['name'] if trail['next_stop'] else 'next stop'} for {hold_min} min",
                                "predicted_effect": f"Restores spacing to ~{round(gap_min + hold_min, 1)} min",
                                "active_instruction": trail.get("dispatch_instruction"),
                            })
                        elif ratio > 1.65:
                            issues.append({
                                "id": f"GAP-{trail['id']}-{lead['id']}",
                                "kind": "Service Gap",
                                "severity": "medium",
                                "route": rcode,
                                "state": rt["state"],
                                "lead_bus": lead["id"],
                                "trail_bus": trail["id"],
                                "stop_id": trail["next_stop"] or rt["stops"][0],
                                "stop_name": self.stops[trail["next_stop"]]["name"] if trail["next_stop"] else rt["stops"][0],
                                "target_headway_min": target_hw,
                                "actual_headway_min": gap_min,
                                "action_kind": "EXPRESS_SKIP",
                                "duration_min": 0,
                                "recommendation": f"Run {trail['id']} express next 2 minor stops to close {gap_min}m gap",
                                "predicted_effect": "Reduces headway variance by ~35%",
                                "active_instruction": trail.get("dispatch_instruction"),
                            })
            issues.sort(key=lambda x: (0 if x["severity"] == "critical" else 1 if x["severity"] == "high" else 2, x["actual_headway_min"]))
            return {
                "issues": issues,
                "recent_actions": list(self.bunching_actions)[:20],
                "summary": {
                    "bunched": sum(1 for i in issues if i["kind"] == "Bunching"),
                    "gaps": sum(1 for i in issues if i["kind"] == "Service Gap"),
                    "interventions_today": len(self.bunching_actions),
                },
            }

    def apply_bunching_action(self, bus_id: str, kind: str, stop_id: Optional[str] = None,
                              duration_min: int = 4, by: str = "CCC Dispatcher") -> dict:
        with self._lock:
            from sim import iso
            b = self.buses.get(bus_id)
            if not b:
                raise KeyError(f"Unknown bus: {bus_id}")
            stop_name = self.stops[stop_id]["name"] if stop_id and stop_id in self.stops else (
                self.stops[b["next_stop"]]["name"] if b.get("next_stop") else "next stop"
            )
            if kind == "HOLD":
                from sim import TICK_SECONDS, TIME_SCALE
                import math
                b["hold_ticks"] = max(1, math.ceil(duration_min*60/(TICK_SECONDS*TIME_SCALE)))
                msg = f"Hold {duration_min} min at {stop_name}"
            elif kind == "EXPRESS_SKIP":
                b["catchup_ticks"] = 12
                msg = f"Express skip minor stops after {stop_name}"
            elif kind == "SHORT_TURN":
                b["dir"] *= -1
                msg = f"Short-turn at {stop_name} to cover reverse headway"
            else:
                raise ValueError(f"Unsupported bunching action: {kind}")

            self.action_seq += 1
            rec = {
                "id": f"ACT-{self.action_seq}",
                "ts": iso(),
                "bus_id": bus_id,
                "route": b["route"],
                "state": b["state"],
                "kind": kind,
                "stop": stop_name,
                "instruction": msg,
                "by": by,
                "status": "Sent to cab console",
            }
            b["dispatch_instruction"] = msg
            self.bunching_actions.appendleft(rec)
            self._emit_ws("headway", rec)
            self._audit(by, "operator", "bunching_action", bus_id, msg)
            return copy.deepcopy(rec)

    # ------------------------------------------------------------------ #4 GCC Contracts & Billing
    def _init_contracts(self):
        from sim import iso, now
        # Seed canonical GCC contracts and ensure every state with buses has an active contract view
        for op in GCC_OPERATORS:
            self.contracts[op["id"]] = copy.deepcopy(op)
        covered_states = {c["state"] for c in self.contracts.values()}
        for st in self.states:
            if st not in covered_states:
                cid = f"OP-{st}-STU"
                self.contracts[cid] = {
                    "id": cid, "name": f"{self.states[st]['name']} Mobility SPV", "state": st,
                    "cls_match": ["Ordinary", "Semi-luxury", "AC Seater", "E-bus"],
                    "rate_km": 60.0, "assured_km_day": 195, "min_otp": 88.0, "min_vlt": 97.5, "max_credit_cap_pct": 10.0,
                }

        # Historical invoices require recorded operation-ledger entries.

    def _contract_buses(self, c: dict) -> List[dict]:
        bs = [b for b in self.buses.values() if b["state"] == c["state"] and b["cls"] in c["cls_match"]]
        if not bs:
            bs = [b for b in self.buses.values() if b["state"] == c["state"]]
        return bs

    def _compute_gcc_bill_obj(self,c,period,status='Draft',note='',days_factor=1):
        from sim import iso,now
        from datetime import date
        import calendar
        if len(period)==7:
            yr,month=map(int,period.split('-'));days=calendar.monthrange(yr,month)[1]
        else:date.fromisoformat(period);days=1
        bs=self._contract_buses(c);ids={b['id'] for b in bs};rows=[r for r in self.operation_ledger if r['bus_id'] in ids and r['ts'].startswith(period)]
        if not rows:return None
        gross_km=sum(r['km'] for r in rows);eligible=sum(r['km'] for r in rows if r['eligible']);invalid=sum(r['km'] for r in rows if not r['vlt_ok']);dead=max(0,gross_km-eligible-invalid)
        trips=[t for t in self.trips.values() if t['bus_id'] in ids and t.get('service_date',now().date().isoformat()).startswith(period)]
        missed=sum(t['status']=='Cancelled' for t in trips);late=sum(t['status']=='Delayed' for t in trips);bd=sum(a['type']=='breakdown' and a['bus_id'] in ids and a['ts'].startswith(period) for a in self.alerts)
        gross=round(eligible*c['rate_km']);vlt=round(sum(r['vlt_ok'] for r in rows)/len(rows)*100,1);otp=round(sum(abs(t['delay_min'])<=5 for t in trips)/max(1,len(trips))*100,1)
        cap=round(gross*c['max_credit_cap_pct']/100);pen={'missed_trips':missed*1200,'late_starts':late*350,'breakdowns':bd*2500,'vlt_downtime':round(max(0,c['min_vlt']-vlt)*1800),'cap_applied':cap};pen['total']=min(cap,sum(pen[k] for k in ('missed_trips','late_starts','breakdowns','vlt_downtime')))
        self.bill_seq+=1
        return {'id':f'GCC-{self.bill_seq}','contract_id':c['id'],'operator':c['name'],'state':c['state'],'period':period,'fleet_size':len(bs),'rate_km':c['rate_km'],'assured_km':len(bs)*c['assured_km_day']*days,'gross_km':round(gross_km,3),'dead_km':round(dead,3),'invalid_vlt_km':round(invalid,3),'billable_km':round(eligible,3),'gross_amount':gross,'penalties':pen,'net_payable':gross-pen['total'],'sla':{'otp_pct':otp,'min_otp':c['min_otp'],'vlt_uptime_pct':vlt,'min_vlt':c['min_vlt'],'missed_trips':missed,'breakdowns':bd},'status':status,'note':note,'generated_at':iso(),'source':'Recorded simulator operation ledger, not projected daily km'}

    def get_contracts(self, state: str) -> dict:
        with self._lock:
            from sim import now
            period_today = now().date().isoformat()
            contracts = [c for c in self.contracts.values() if state == "ALL" or c["state"] == state]
            previews = []
            for c in contracts:
                b = self._compute_gcc_bill_obj(c, period=period_today, status="Live Preview", days_factor=1)
                if b:
                    previews.append(b)
            bills = [copy.deepcopy(b) for b in self.gcc_bills if state == "ALL" or b["state"] == state]
            bills.sort(key=lambda x: x["generated_at"], reverse=True)
            return {
                "contracts": [copy.deepcopy(c) for c in contracts],
                "live_cycles": previews,
                "bills": bills,
                "summary": {
                    "operators": len(contracts),
                    "billable_km_today": round(sum(x["billable_km"] for x in previews), 1),
                    "payable_today": sum(x["net_payable"] for x in previews),
                    "penalties_today": sum(x["penalties"]["total"] for x in previews),
                },
            }

    def generate_gcc_bill(self, contract_id: str, period: str, by: str = "Accounts Officer") -> dict:
        with self._lock:
            c = self.contracts.get(contract_id)
            if not c:
                raise KeyError(f"Unknown contract: {contract_id}")
            days = 30 if len(period) == 7 else 1  # YYYY-MM vs YYYY-MM-DD
            bill = self._compute_gcc_bill_obj(c, period=period, status="Draft", days_factor=days)
            if not bill:
                raise ValueError("No recorded operation history for this contract and period")
            self.gcc_bills.insert(0, bill)
            self._audit(by, "planner", "generate_gcc_bill", bill["id"], f"{c['name']} · {period} · Net ₹{bill['net_payable']}")
            return copy.deepcopy(bill)

    def update_gcc_bill(self, bill_id: str, status: str, note: str = "", by: str = "Accounts Officer") -> dict:
        with self._lock:
            b = next((x for x in self.gcc_bills if x["id"] == bill_id), None)
            if not b:
                raise KeyError(f"Unknown bill: {bill_id}")
            if b["status"] == "Approved":
                raise ValueError("Approved bills are locked")
            b["status"] = status
            b["note"] = note or b["note"]
            self._audit(by, "operator", "update_gcc_bill", bill_id, f"Status -> {status}: {note}".strip())
            return copy.deepcopy(b)
