"""In-memory live simulation of the ITMS: buses, tickets, AI events, alerts, depots."""
from __future__ import annotations

import copy
import math
import random
import threading
from collections import deque
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from config import SIM_SEED, SIM_TICK_SECONDS, SIM_TIME_SCALE
from rules import RulesMixin
from phase_a import PhaseAMixin
from phase_b import PhaseBMixin
from phase_c import PhaseCMixin
from phase_d import PhaseDMixin
from seed import CAPACITY, DEPOTS, FARES, FIRST, LAST, ROUTES, STATES, STOPS

IST = timezone(timedelta(hours=5, minutes=30))
TICK_SECONDS = SIM_TICK_SECONDS
TIME_SCALE = SIM_TIME_SCALE  # one real second = 30 simulated seconds of driving
MODES = ["Cash", "UPI", "NCMC", "Pass", "App QR"]
MODE_WEIGHTS = [0.42, 0.30, 0.14, 0.09, 0.05]

ALERT_META = {
    "panic": ("critical", "Panic button pressed"),
    "breakdown": ("high", "Bus breakdown reported"),
    "overspeed": ("high", "Over-speed"),
    "fatigue": ("high", "Driver fatigue detected"),
    "distraction": ("medium", "Driver using phone"),
    "route_deviation": ("medium", "Route deviation"),
    "overcrowding": ("medium", "Overcrowding"),
    "late_running": ("low", "Running late"),
    "camera_tamper": ("medium", "Camera covered / tampered"),
    "collision_warning": ("high", "Forward collision warning"),
    "revenue_leakage": ("medium", "Passengers counted > tickets issued"),
}

AI_TYPES = ["fatigue", "distraction", "collision_warning", "overcrowding", "camera_tamper", "seatbelt", "smoking"]


def now() -> datetime:
    return datetime.now(IST)


def iso(dt: Optional[datetime] = None) -> str:
    return (dt or now()).isoformat(timespec="seconds")


def haversine(a, b) -> float:
    lat1, lon1, lat2, lon2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    d = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(d)) * 1.18  # road factor


def bearing(a, b) -> float:
    lat1, lon1, lat2, lon2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    y = math.sin(lon2 - lon1) * math.cos(lat2)
    x = math.cos(lat1) * math.sin(lat2) - math.sin(lat1) * math.cos(lat2) * math.cos(lon2 - lon1)
    return (math.degrees(math.atan2(y, x)) + 360) % 360


class Sim(RulesMixin, PhaseAMixin, PhaseBMixin, PhaseCMixin, PhaseDMixin):
    def __init__(self, seed: int = SIM_SEED):
        self._lock = threading.RLock()
        self.r = random.Random(seed)
        self.tick_no = 0
        self.started = now()
        self.stops = {k: {"id": k, "name": v[0], "lat": v[1], "lng": v[2], "state": v[3]} for k, v in STOPS.items()}
        self.states = {s["code"]: s for s in STATES}
        self.depots: Dict[str, Dict[str, Any]] = {}
        for code, name, st, div, stop in DEPOTS:
            s = self.stops[stop]
            self.depots[code] = {"code": code, "name": name, "state": st, "division": div,
                                 "lat": s["lat"], "lng": s["lng"]}
        self.routes: Dict[str, Dict[str, Any]] = {}
        self.buses: Dict[str, Dict[str, Any]] = {}
        self.alerts: deque = deque(maxlen=500)
        self.alert_seq = 1000
        self.tickets: deque = deque(maxlen=400)
        self.ticket_seq = 500000
        self._event_seq = 0
        self._ws_events: deque = deque(maxlen=500)
        self.ai_events: deque = deque(maxlen=400)
        self.jobcards: List[dict] = []
        self.jobcard_seq = 7000
        self.crew: Dict[str, List[dict]] = {}
        self.fuel: Dict[str, List[dict]] = {}
        self.hourly: Dict[str, List[float]] = {}
        self.ack_times: List[float] = []
        self.operation_ledger=[]
        self._build_routes()
        self._build_buses()
        self._seed_today()
        self._seed_depots()
        self._init_phase_a()
        self._init_phase_b()
        self._init_phase_c()
        self._init_phase_d()

    # ------------------------------------------------------------------ build
    def _build_routes(self):
        for code, depot, cls, stops, n in ROUTES:
            path = [[self.stops[s]["lat"], self.stops[s]["lng"]] for s in stops]
            cum = [0.0]
            for i in range(1, len(path)):
                cum.append(cum[-1] + haversine(path[i - 1], path[i]))
            st = self.depots[depot]["state"]
            self.routes[code] = {
                "code": code, "depot": depot, "state": st, "cls": cls, "stops": stops,
                "name": f"{self.stops[stops[0]]['name']} – {self.stops[stops[-1]]['name']}",
                "path": path, "cum": cum, "length": round(cum[-1], 1), "buses": n,
                "scheduled_trips": n * 4,
            }

    def _person(self) -> str:
        return f"{self.r.choice(FIRST)} {self.r.choice(LAST)}"

    def _build_buses(self):
        series = {"MH": ["12", "14", "04", "20", "40"], "GA": ["01", "07"], "KA": ["01", "09"], "GJ": ["01", "18"],
                  "DL": ["1P"], "TN": ["01"], "UP": ["32"], "RJ": ["14"], "TS": ["09"], "WB": ["02"], "KL": ["07"]}
        for code, rt in self.routes.items():
            for i in range(rt["buses"]):
                st = rt["state"]
                reg = f"{st} {self.r.choice(series[st])} {self.r.choice('ABCDEFGHJK')}{self.r.choice('ABCDEFGHJK')} {self.r.randint(1000, 9999)}"
                bid = f"{code}-{i + 1:02d}"
                status = "running"
                roll = self.r.random()
                if roll < 0.05:
                    status = "depot"
                drv = {"id": f"D{self.r.randint(10000, 99999)}", "name": self._person(),
                       "score": self.r.randint(68, 98), "events": 0}
                self.buses[bid] = {
                    "id": bid, "reg": reg, "route": code, "depot": rt["depot"], "state": st, "cls": rt["cls"],
                    "capacity": CAPACITY[rt["cls"]],
                    "s": self.r.uniform(0, rt["length"]), "dir": self.r.choice([1, -1]),
                    "speed": self.r.uniform(30, 60), "delay": self.r.gauss(1.5, 4), "occ": self.r.randint(8, 38),
                    "status": status, "layover": 0, "breakdown_ticks": 0,
                    "driver": drv, "conductor": {"id": f"C{self.r.randint(10000, 99999)}", "name": self._person()},
                    "devices": {k: ("fault" if self.r.random() < 0.025 else "ok") for k in ["vlt", "etim", "nvr", "dms", "pis"]},
                    "trip_tickets": 0, "trip_apc": 0, "today_km": round(self.r.uniform(40, 220), 1),
                    "today_revenue": 0.0, "today_pax": 0, "cash": 0.0, "digital": 0.0,
                    "mode_totals": {m: 0.0 for m in MODES},
                    "lat": 0.0, "lng": 0.0, "heading": 0.0, "next_stop": None, "late_alerted": False,
                    "fuel": "kWh" if rt["cls"] == "E-bus" else "Diesel",
                    "soc": self.r.randint(35, 95) if rt["cls"] == "E-bus" else None,
                }
                self._place(self.buses[bid])

    def _seed_today(self):
        """Give the dashboards 'today so far' history so they are not empty at start."""
        hour = now().hour
        prof = [0, 0, 0, 0, 0.2, 0.5, 0.9, 1.3, 1.5, 1.3, 1.0, 0.9, 0.9, 0.9, 1.0, 1.1, 1.3, 1.5, 1.4, 1.1, 0.8, 0.5, 0.3, 0.1]
        for st in self.states:
            self.hourly[st] = [0.0] * 24
        for b in self.buses.values():
            fare_km, base = FARES[b["cls"]]
            per_hour = self.r.uniform(650, 1250) * (fare_km / 1.45)
            for h in range(5, max(hour, 5)):
                amt = per_hour * prof[h] * self.r.uniform(0.8, 1.2)
                if b.get("reserve") or b.get("festival_event"):continue
                if b["status"] == "depot":
                    amt *= 0.2
                self.hourly[b["state"]][h] += amt
                b["today_revenue"] += amt
                pax = int(amt / (base + fare_km * 35))
                b["today_pax"] += pax
                dig = amt * self.r.uniform(0.45, 0.65)
                cash_amt = amt - dig
                b["digital"] += dig
                b["cash"] += cash_amt
                b["mode_totals"]["Cash"] += cash_amt
                b["mode_totals"]["UPI"] += dig * 0.61
                b["mode_totals"]["NCMC"] += dig * 0.30
                b["mode_totals"]["App QR"] += dig * 0.09
            b["today_apc"] = int(b["today_pax"] * self.r.uniform(1.0, 1.09))
        # AI events earlier today
        live = [b for b in self.buses.values()]
        for _ in range(int(len(live) * 0.9)):
            b = self.r.choice(live)
            t = self.r.choices(AI_TYPES, [5, 4, 3, 3, 1, 2, 1])[0]
            b["driver"]["events"] += 1
            self.ai_events.appendleft({"ts": iso(now() - timedelta(minutes=self.r.randint(5, 600))), "type": t,
                                       "bus_id": b["id"], "state": b["state"], "route": b["route"],
                                       "driver": b["driver"]["name"]})
        # a handful of alerts already in the inbox
        for _ in range(9):
            b = self.r.choice(live)
            t = self.r.choice(["late_running", "overspeed", "distraction", "overcrowding", "camera_tamper"])
            a = self._raise(b, t, ts=now() - timedelta(minutes=self.r.randint(2, 40)), quiet=True)
            if self.r.random() < 0.5:
                self.alert_action(a["id"], "ack", "CCC Operator 2", "")
        self.ack_times = [self.r.uniform(14, 75) for _ in range(20)]

    def _seed_depots(self):
        issues = ["Brake pad wear", "AC not cooling", "ETIM printer jam", "NVR disk fault", "Tyre puncture",
                  "Door sensor fault", "Battery low voltage", "Clutch slip", "PIS display blank", "Coolant leak"]
        for code, d in self.depots.items():
            buses = [b for b in self.buses.values() if b["depot"] == code]
            crew = []
            for b in buses:
                for role, p in (("Driver", b["driver"]), ("Conductor", b["conductor"])):
                    crew.append({
                        "id": p["id"], "name": p["name"], "role": role, "bus": b["id"], "route": b["route"],
                        "shift": self.r.choice(["05:30–13:30", "06:00–14:00", "13:30–21:30", "14:00–22:00"]),
                        "attendance": "Present" if b["status"] != "depot" else self.r.choice(["Present", "Leave"]),
                        "breath": "Pass" if self.r.random() > 0.01 else "Retest",
                        "licence_expiry": (now() + timedelta(days=self.r.randint(-5, 900))).date().isoformat(),
                        "overtime_h": round(max(0, self.r.gauss(0.6, 0.9)), 1),
                    })
            self.crew[code] = crew
            for _ in range(max(2, len(buses) // 4)):
                b = self.r.choice(buses)
                self._jobcard(b["id"], self.r.choice(issues), self.r.choice(["High", "Medium", "Low"]),
                              status=self.r.choice(["Open", "In progress", "Closed"]),
                              ts=now() - timedelta(hours=self.r.randint(1, 30)))
            fuel = []
            for b in buses:
                if b["fuel"] == "kWh":
                    qty = round(self.r.uniform(120, 210), 1)
                    eff = round(self.r.uniform(0.9, 1.25), 2)
                else:
                    qty = round(self.r.uniform(70, 140), 1)
                    eff = round(self.r.uniform(3.6, 5.1), 2)
                fuel.append({"bus": b["id"], "type": b["fuel"], "qty": qty, "efficiency": eff,
                             "unit": "kWh/km" if b["fuel"] == "kWh" else "km/l",
                             "anomaly": (b["fuel"] == "Diesel" and eff < 3.8)})
            self.fuel[code] = fuel

    # ------------------------------------------------------------------ motion
    def _place(self, b):
        rt = self.routes[b["route"]]
        s = min(max(b["s"], 0), rt["length"])
        cum, path = rt["cum"], rt["path"]
        i = 1
        while i < len(cum) - 1 and cum[i] < s:
            i += 1
        seg = cum[i] - cum[i - 1] or 1
        f = (s - cum[i - 1]) / seg
        a, c = path[i - 1], path[i]
        b["lat"] = a[0] + (c[0] - a[0]) * f
        b["lng"] = a[1] + (c[1] - a[1]) * f
        b["heading"] = bearing(a, c) if b["dir"] == 1 else bearing(c, a)
        nxt = i if b["dir"] == 1 else i - 1
        b["next_stop"] = rt["stops"][nxt]
        b["seg_index"] = i

    def _emit_ws(self, kind: str, payload: dict):
        self._event_seq += 1
        self._ws_events.append((self._event_seq, kind, copy.deepcopy(payload)))

    def tick(self):
        with self._lock:
            self.tick_no += 1
            dt_h = TICK_SECONDS * TIME_SCALE / 3600
            cur = now()
            now_m = cur.hour * 60 + cur.minute
            for b in self.buses.values():
                if b.get("inspection_hold"):
                    b["status"]="breakdown";b["speed"]=0;continue
                if b.get("reserve") or b.get("festival_event"):continue
                if b["status"] == "depot":
                    if self.r.random() < 0.002:
                        b["status"] = "running"
                    continue
                if b["status"] == "breakdown":
                    b["breakdown_ticks"] -= 1
                    b["speed"] = 0
                    if b["breakdown_ticks"] <= 0:
                        b["status"] = "running"
                    continue
                if b["status"] == "layover":
                    b["layover"] -= 1
                    b["speed"] = 0
                    if b["layover"] <= 0:
                        b["status"] = "running"
                        b["dir"] *= -1
                        b["trip_tickets"] = b["trip_apc"] = 0
                        b["occ"] = self.r.randint(10, 30)
                        b["late_alerted"] = False
                        b["delay"] = self.r.gauss(1, 2)
                    continue
                rt = self.routes[b["route"]]
                if b.get("hold_ticks", 0) > 0:
                    b["hold_ticks"] -= 1
                    b["speed"] = 0
                    b["delay"] = min(45.0, b["delay"] + 0.3)
                    continue
                target = {"Ordinary": 48, "Semi-luxury": 55, "AC Seater": 62, "E-bus": 45}[b["cls"]]
                if b.get("catchup_ticks", 0) > 0:
                    b["catchup_ticks"] -= 1
                    target += 8
                target += self.r.gauss(0, 7)
                if self.r.random() < 0.0012:
                    target = self.r.uniform(84, 96)  # speeding burst
                b["speed"] = max(5, b["speed"] + (target - b["speed"]) * 0.35)
                b["s"] += b["dir"] * b["speed"] * dt_h
                distance=b["speed"]*dt_h
                trip=self.trips.get(b.get("active_trip_id"),{})
                v=b["vlt"];valid=b["devices"]["vlt"]=="ok" and v["cert_expiry"]>=cur.date().isoformat() and 0<v["packet_rate_s"]<=30
                self.operation_ledger.append({"ts":iso(cur),"bus_id":b["id"],"route":b["route"],"state":b["state"],"km":distance,"eligible":bool(trip and trip.get("status") not in ("Cancelled","Completed") and valid),"vlt_ok":valid,"trip_id":trip.get("id")})
                b["today_km"] += distance
                if b["soc"] is not None:
                    b["soc"] = max(8, b["soc"] - 0.02)
                if b["s"] >= rt["length"] or b["s"] <= 0:
                    b["s"] = min(max(b["s"], 0), rt["length"])
                    b["status"] = "layover"
                    b["layover"] = self.r.randint(6, 15)
                    self._on_trip_terminus_reached(b, now_m)
                    if b["soc"] is not None:
                        b["soc"] = min(98, b["soc"] + 25)
                prev_seg = b.get("seg_index")
                self._place(b)
                self._sync_bus_trip_delay(b, rt, now_m)
                self._degrade_health(b)
                self._boarding(b, rt, crossed=prev_seg != b.get("seg_index"))
                self._events(b)
            self._sweep_alerts()
            self._lifecycle_sweep()
            for bus in self.buses.values():
                if bus["devices"]["vlt"]=="ok" and 0<bus["vlt"]["packet_rate_s"]<=30:bus["vlt"]["last_packet_ts"]=iso(cur)
            self._record_replay()

    def _boarding(self, b, rt, crossed: bool):
        p = 0.9 if crossed else 0.18
        if self.r.random() > p:
            return
        alight = self.r.randint(0, max(0, b["occ"] // 6)) + (self.r.randint(3, 12) if crossed else 0)
        board = self.r.randint(0, 3) + (self.r.randint(4, 14) if crossed else 0)
        b["occ"] = max(0, b["occ"] - min(alight, b["occ"]))
        b["occ"] = min(int(b["capacity"] * 1.35), b["occ"] + board)
        if board == 0:
            return
        b["trip_apc"] += board
        b["today_apc"] = b.get("today_apc", 0) + board
        issued = sum(1 for _ in range(board) if self.r.random() > 0.05)
        groups = []
        left = issued
        while left > 0:
            g = min(left, self.r.choice([1, 1, 1, 2, 2, 3]))
            groups.append(g)
            left -= g
        for g in groups:
            self._ticket(b, g)
        if b["trip_apc"] - b["trip_tickets"] >= 7 and self.r.random() < 0.25:
            self._raise(b, "revenue_leakage",
                        detail=f"APC {b['trip_apc']} boarded vs {b['trip_tickets']} tickets this trip")

    def _ticket(self, b, pax: int, mode: Optional[str] = None, from_stop: Optional[str] = None,
                to_stop: Optional[str] = None, channel: str = "ETIM", concession_id: str = "GEN",
                card_id: Optional[str] = None) -> dict:
        rt = self.routes[b["route"]]
        stops = rt["stops"]
        if from_stop is None:
            idx = max(0, min(len(stops) - 1, b.get("seg_index", 1) - (1 if b["dir"] == 1 else 0)))
            if b["dir"] == 1 and idx >= len(stops) - 1:
                idx = max(0, len(stops) - 2)
            elif b["dir"] == -1 and idx <= 0:
                idx = min(len(stops) - 1, 1)
            from_stop = stops[idx]
            ahead = stops[idx + 1:] if b["dir"] == 1 else list(reversed(stops[:idx]))
            to_stop = self.r.choice(ahead) if ahead else stops[-1 if b["dir"] == 1 else 0]
        fi, ti = stops.index(from_stop), stops.index(to_stop)
        km = abs(rt["cum"][ti] - rt["cum"][fi]) or 5
        fare_km, base = FARES[b["cls"]]
        fare = round((base + km * fare_km) * (1 + rt.get("fare_delta_pct", 0)/100) / 5) * 5
        mode = mode or self.r.choices(MODES, MODE_WEIGHTS)[0]
        self.ticket_seq += 1
        t = {"id": f"T{self.ticket_seq}", "ts": iso(), "bus_id": b["id"], "route": b["route"], "state": b["state"],
             "depot": b["depot"], "from": self.stops[from_stop]["name"], "to": self.stops[to_stop]["name"],
             "from_id": from_stop, "to_id": to_stop, "km": round(km, 1),
             "pax": pax, "fare": fare, "amount": fare * pax, "mode": mode, "conductor": b["conductor"]["name"]}
        if hasattr(self, "ticket_index"):
            self._apply_ticket_extensions(b, t, fare, pax, mode, channel, concession_id, card_id)
        elif mode == "Pass":
            t["fare"] = 0
            t["amount"] = 0
        self.tickets.appendleft(t)
        self._emit_ws("ticket", t)
        b["trip_tickets"] += pax
        b["today_pax"] += pax
        b["today_revenue"] += t["amount"]
        b["mode_totals"][mode] += t["amount"]
        if mode == "Cash":
            b["cash"] += t["amount"]
        else:
            b["digital"] += t["amount"]
        self.hourly[b["state"]][now().hour] += t["amount"]
        return t

    def _events(self, b):
        r = self.r.random
        if b["speed"] > 80 and r() < 0.35:
            self._raise(b, "overspeed", detail=f"{b['speed']:.0f} km/h in an 80 km/h zone")
        if r() < 0.0002:
            self._ai(b, "fatigue")
            self._raise(b, "fatigue", detail="Eyes closed > 2 s · in-cab buzzer sounded")
        if r() < 0.00015:
            self._ai(b, "distraction")
            self._raise(b, "distraction", detail="Phone in hand while moving")
        if r() < 0.00012:
            self._ai(b, "collision_warning")
            self._raise(b, "collision_warning", detail="Headway < 1.2 s to vehicle ahead")
        if r() < 0.0006:
            self._ai(b, self.r.choice(["seatbelt", "smoking"]))
        if b["occ"] > b["capacity"] * 1.2 and r() < 0.04:
            self._ai(b, "overcrowding")
            self._raise(b, "overcrowding", detail=f"{b['occ']} on board, capacity {b['capacity']}")
        if r() < 0.00012:
            self._raise(b, "route_deviation", detail="1.4 km off the approved route")
        if r() < 0.00008:
            b["devices"]["nvr"] = "fault"
            self._ai(b, "camera_tamper")
            self._raise(b, "camera_tamper", detail="Saloon camera 2 lens covered")
        if r() < 0.00006:
            self._raise(b, "panic", detail="Panic button 3 (rear door) pressed · live video opened")
        if r() < 0.00007:
            b["status"] = "breakdown"
            b["breakdown_ticks"] = self.r.randint(40, 90)
            self._raise(b, "breakdown", detail="Engine warning; driver stopped on shoulder")
        if b["delay"] > 15 and not b["late_alerted"]:
            b["late_alerted"] = True
            self._raise(b, "late_running", detail=f"{b['delay']:.0f} min behind schedule")

    def _ai(self, b, t):
        b["driver"]["events"] += 1
        b["driver"]["score"] = max(40, b["driver"]["score"] - (2 if t in ("fatigue", "collision_warning") else 1))
        self.ai_events.appendleft({"ts": iso(), "type": t, "bus_id": b["id"], "state": b["state"],
                                   "route": b["route"], "driver": b["driver"]["name"]})

    # ------------------------------------------------------------------ alerts
    def _raise(self, b, kind: str, detail: str = "", ts: Optional[datetime] = None, quiet: bool = False) -> dict:
        sev, title = ALERT_META[kind]
        dup = next((x for x in self.alerts if x["bus_id"] == b["id"] and x["type"] == kind and x["status"] != "closed"), None)
        if dup and kind != "panic":
            return dup
        self.alert_seq += 1
        t = ts or now()
        a = {
            "id": f"A{self.alert_seq}", "type": kind, "severity": sev, "title": title, "detail": detail,
            "bus_id": b["id"], "reg": b["reg"], "route": b["route"], "state": b["state"], "depot": b["depot"],
            "driver": b["driver"]["name"], "lat": b["lat"], "lng": b["lng"], "ts": iso(t), "status": "new",
            "assignee": None, "has_clip": kind in ("panic", "fatigue", "distraction", "collision_warning",
                                                   "overcrowding", "camera_tamper"),
            "erss": kind == "panic",
            "sla_due": iso(t + timedelta(seconds={"critical": 60, "high": 180, "medium": 600, "low": 1800}[sev])),
            "sop": self._build_sop(kind),
            "timeline": [{"ts": iso(t), "action": "raised", "by": "System", "note": detail}],
        }
        if kind == "panic":
            a["timeline"].append({"ts": iso(t), "action": "forwarded", "by": "System",
                                  "note": "Simulated ERSS forwarding; no external emergency service contacted"})
        self.alerts.appendleft(a)
        if not quiet:
            self._emit_ws("alert", a)
        return a

    def _sweep_alerts(self):
        # low-severity alerts auto-resolve when the condition clears, so the inbox stays readable
        for a in self.alerts:
            if a["status"] != "closed" and a["type"] == "late_running":
                b = self.buses.get(a["bus_id"])
                if b and b["delay"] < 8:
                    self._close(a, "System", "Back within schedule")

    def _close(self, a, by, note):
        a["status"] = "closed"
        a["timeline"].append({"ts": iso(), "action": "closed", "by": by, "note": note})

    def alert_action(self, aid: str, action: str, by: str, note: str, assignee: Optional[str] = None):
        with self._lock:
            a = next((x for x in self.alerts if x["id"] == aid), None)
            if not a:
                return None
            if a["status"] == "closed":
                raise ValueError("Closed alerts cannot be modified")
            if action == "ack":
                if a["status"] != "new":
                    raise ValueError("Alert has already been acknowledged")
                a["status"] = "acknowledged"
                secs = (now() - datetime.fromisoformat(a["ts"])).total_seconds()
                self.ack_times.append(max(4.0, secs))
                a["timeline"].append({"ts": iso(), "action": "acknowledged", "by": by, "note": note})
            elif action == "assign":
                a["status"] = "assigned"
                a["assignee"] = assignee or "Depot supervisor"
                a["timeline"].append({"ts": iso(), "action": "assigned", "by": by, "note": f"To {a['assignee']}. {note}".strip()})
            elif action == "close":
                self._close(a, by, note or "Resolved")
            elif action == "escalate":
                a["timeline"].append({"ts": iso(), "action": "escalated", "by": by, "note": note or "Internal demo escalation to depot manager; external messaging not configured"})
            return copy.deepcopy(a)

    def trigger(self, bus_id: str, kind: str) -> Optional[dict]:
        with self._lock:
            if kind not in ALERT_META:
                raise ValueError(f"Unknown trigger kind: {kind}")
            b = self.buses.get(bus_id)
            if not b:
                return None
            detail = {"panic": "Panic button pressed (demo) · live video opened",
                      "breakdown": "Reported by driver (demo)"}.get(kind, "Triggered from control room (demo)")
            if kind == "breakdown":
                b["status"] = "breakdown"
                b["breakdown_ticks"] = 60
            if kind in ("fatigue", "distraction", "collision_warning", "overcrowding", "camera_tamper"):
                self._ai(b, kind)
            a = self._raise(b, kind, detail=detail)
            return copy.deepcopy(a)

    # ------------------------------------------------------------------ depot ops
    def _jobcard(self, bus_id, issue, priority, status="Open", ts=None, source="Depot"):
        self.jobcard_seq += 1
        b = self.buses[bus_id]
        jc = {"id": f"JC{self.jobcard_seq}", "bus_id": bus_id, "reg": b["reg"], "depot": b["depot"], "state": b["state"],
              "issue": issue, "priority": priority, "status": status, "opened": iso(ts), "source": source,
              "mechanic": self._person() if status != "Open" else None, "parts_issued": [], "parts_cost": 0}
        self.jobcards.insert(0, jc)
        return jc

    def add_jobcard(self, bus_id, issue, priority):
        with self._lock:
            if bus_id not in self.buses:
                return None
            return copy.deepcopy(self._jobcard(bus_id, issue, priority, source="Manual"))

    def update_jobcard(self, jid, status):
        with self._lock:
            jc = next((j for j in self.jobcards if j["id"] == jid), None)
            if jc:
                jc["status"] = status
                if status != "Open" and not jc["mechanic"]:
                    jc["mechanic"] = self._person()
                if status == "Closed" and (b := self.buses.get(jc["bus_id"])) and "comp_health" in b:
                    component=jc.get("component")
                    if component in b["comp_health"]:b["comp_health"][component]=90
                return copy.deepcopy(jc)
            return None

    def book_ticket(self, bus_id, from_stop, to_stop, mode, pax, channel: str = "ETIM",
                    concession_id: str = "GEN", card_id: Optional[str] = None, age: Optional[int] = None, eligibility_confirmed: bool = False) -> Optional[dict]:
        with self._lock:
            b = self.buses.get(bus_id)
            if not b or b["status"] not in ("running", "layover"):
                return None
            stops = self.routes[b["route"]]["stops"]
            if from_stop not in stops or to_stop not in stops or from_stop == to_stop:
                return None
            if not isinstance(pax,int) or not 1<=pax<=100:raise ValueError("Passenger count must be between 1 and 100")
            sc=self.concessions.get(concession_id)
            if not sc or not sc["active"]:raise ValueError("Unknown or inactive concession scheme")
            if card_id in self.hotlisted_cards:raise ValueError("Card is hot-listed / blocked")
            if sc.get("requires_ncmc") and (not card_id or card_id not in self.wallets):raise ValueError("This scheme requires a registered NCMC/card ID")
            if concession_id != "GEN" and not eligibility_confirmed:raise ValueError("Confirm passenger eligibility before applying a concession")
            if concession_id in ("SR65","SR75"):
                if age is None or (concession_id=="SR65" and not 65<=age<75) or (concession_id=="SR75" and age<75):raise ValueError("Passenger age does not match the selected scheme")
            wallet=None
            if mode in ("NCMC","Pass"):
                if not card_id:raise ValueError("Card ID is required for NCMC/pass travel")
                wallet=self.get_wallet(card_id)
                if wallet["status"]!="Active":raise ValueError("Card is blocked")
                if mode=="Pass":
                    active=wallet.get("active_pass")
                    if not active or active["valid_till"]<now().date().isoformat():raise ValueError("No valid active pass on this card")
                else:
                    rt=self.routes[b["route"]];fi=rt["stops"].index(from_stop);ti=rt["stops"].index(to_stop)
                    rate,base=FARES[b["cls"]];gross=round((base+abs(rt["cum"][ti]-rt["cum"][fi])*rate)*(1+rt.get("fare_delta_pct",0)/100)/5)*5
                    unit=0 if sc["discount_pct"]==100 else round(gross*(100-sc["discount_pct"])/100/5)*5
                    if wallet["balance"]<unit*pax:raise ValueError("Insufficient NCMC wallet balance")
            t = self._ticket(b, pax, mode=mode, from_stop=from_stop, to_stop=to_stop,
                             channel=channel, concession_id=concession_id, card_id=card_id)
            if wallet and mode=="NCMC":
                w=self.wallets[card_id];w["balance"]-=t["amount"];w["txns"].insert(0,{"ts":iso(),"kind":"Ticket "+t["id"],"amount":-t["amount"]})
            t["payment_status"]="paid";t["simulation"]=True
            t["expires_at"]=iso(now()+timedelta(hours=4))
            b["occ"] = min(int(b["capacity"] * 1.35), b["occ"] + pax)
            b["trip_apc"] += pax
            return copy.deepcopy(t)

    # ------------------------------------------------------------------ queries
    def in_state(self, items, state: str):
        return [x for x in items if state == "ALL" or x["state"] == state]

    def adherence(self, b) -> str:
        if b["status"] != "running":
            return b["status"]
        if b["delay"] > 5:
            return "late"
        if b["delay"] < -3:
            return "early"
        return "on_time"

    def bus_compact(self, b):
        return {"id": b["id"], "lat": round(b["lat"], 5), "lng": round(b["lng"], 5), "h": round(b["heading"]),
                "st": b["status"], "adh": self.adherence(b), "occ": b["occ"], "cap": b["capacity"],
                "spd": round(b["speed"]), "route": b["route"], "state": b["state"], "cls": b["cls"],
                "delay": round(b["delay"], 1)}

    def bus_detail(self, b):
        rt = self.routes[b["route"]]
        d = {k: copy.deepcopy(v) for k, v in b.items() if k not in ("s", "mode_totals")}
        d.update({"adh": self.adherence(b), "route_name": rt["name"], "depot_name": self.depots[b["depot"]]["name"],
                  "next_stop_name": self.stops[b["next_stop"]]["name"] if b["next_stop"] else None,
                  "progress": round(b["s"] / rt["length"] * 100 if b["dir"] == 1 else (1 - b["s"] / rt["length"]) * 100),
                  "towards": self.stops[rt["stops"][-1] if b["dir"] == 1 else rt["stops"][0]]["name"],
                  "today_km": round(b["today_km"], 1), "today_revenue": round(b["today_revenue"]),
                  "cash": round(b["cash"]), "digital": round(b["digital"]),
                  "alerts": [copy.deepcopy(a) for a in self.alerts if a["bus_id"] == b["id"]][:8],
                  "route_stops": [self.stops[s] for s in rt["stops"]]})
        return d

    def get_health(self):
        with self._lock:
            return {"ok": True, "tick": self.tick_no, "buses": len(self.buses)}

    def get_routes(self, state: str):
        with self._lock:
            return [{k: copy.deepcopy(v) for k, v in r.items() if k != "cum"}
                    for r in self.routes.values() if state == "ALL" or r["state"] == state]

    def get_depots(self, state: str):
        with self._lock:
            out = []
            for code, d in self.depots.items():
                if state != "ALL" and d["state"] != state:
                    continue
                bs = [b for b in self.buses.values() if b["depot"] == code]
                out.append({**d, "buses": len(bs), "in_service": sum(1 for b in bs if b["status"] in ("running", "layover")),
                            "open_jobcards": sum(1 for j in self.jobcards if j["depot"] == code and j["status"] != "Closed")})
            return out

    def get_buses(self, state: str):
        with self._lock:
            out = []
            for b in self.buses.values():
                if state != "ALL" and b["state"] != state:
                    continue
                c = self.bus_compact(b)
                c.update({"reg": b["reg"], "driver": b["driver"]["name"], "depot": b["depot"],
                          "next_stop": self.stops[b["next_stop"]]["name"] if b["next_stop"] else None,
                          "inspection_hold":bool(b.get("inspection_hold")), "devices_ok": all(v == "ok" for v in b["devices"].values()), "today_km": round(b["today_km"]),
                          "today_revenue": round(b["today_revenue"]), "route_name": self.routes[b["route"]]["name"]})
                out.append(c)
            return out

    def get_bus(self, bus_id: str) -> Optional[dict]:
        with self._lock:
            b = self.buses.get(bus_id)
            return self.bus_detail(b) if b else None

    def get_alerts(self, state: str, status: Optional[str] = None, limit: int = 100):
        with self._lock:
            items = self.in_state(list(self.alerts), state)
            if status == "open":
                items = [a for a in items if a["status"] != "closed"]
            elif status:
                items = [a for a in items if a["status"] == status]
            return copy.deepcopy(items[:limit])

    def get_jobcards(self, state: str):
        with self._lock:
            return copy.deepcopy(self.in_state(self.jobcards, state))

    def event_seq(self) -> int:
        with self._lock:
            return self._event_seq

    def ws_frame(self, state: str, since_seq: Optional[int] = None) -> tuple[dict, int]:
        with self._lock:
            buses = [self.bus_compact(b) for b in self.buses.values() if state == "ALL" or b["state"] == state]
            if since_seq is None:
                alerts, tickets, headway, broadcasts = [], [], [], []
            else:
                alerts = [copy.deepcopy(p) for seq, k, p in self._ws_events
                          if seq > since_seq and k == "alert" and (state == "ALL" or p["state"] == state)]
                tickets = [copy.deepcopy(p) for seq, k, p in self._ws_events
                           if seq > since_seq and k == "ticket" and (state == "ALL" or p["state"] == state)][:20]
                headway = [copy.deepcopy(p) for seq, k, p in self._ws_events
                           if seq > since_seq and k == "headway" and (state == "ALL" or p["state"] == state)]
                broadcasts = [copy.deepcopy(p) for seq, k, p in self._ws_events
                              if seq > since_seq and k == "broadcast" and (state == "ALL" or p["state"] == state)]
            return {
                "tick": self.tick_no,
                "buses": buses,
                "kpis": self.kpis(state),
                "alerts": alerts,
                "tickets": tickets,
                "headway": headway,
                "broadcasts": broadcasts,
            }, self._event_seq

    def kpis(self, state: str):
        with self._lock:
            buses = self.in_state(list(self.buses.values()), state)
            running = [b for b in buses if b["status"] in ("running", "layover")]
            moving = [b for b in buses if b["status"] == "running"]
            on_time = [b for b in moving if self.adherence(b) == "on_time"]
            alerts = self.in_state(list(self.alerts), state)
            open_a = [a for a in alerts if a["status"] != "closed"]
            rev = sum(b["today_revenue"] for b in buses)
            dig = sum(b["digital"] for b in buses)
            devices = [v for b in buses for v in b["devices"].values()]
            return {
                "buses": len(buses), "in_service": len(running), "moving": len(moving),
                "depot": sum(1 for b in buses if b["status"] == "depot"),
                "breakdown": sum(1 for b in buses if b["status"] == "breakdown"),
                "on_time_pct": round(len(on_time) / max(1, len(moving)) * 100, 1),
                "late": sum(1 for b in moving if self.adherence(b) == "late"),
                "open_alerts": len(open_a), "critical_open": sum(1 for a in open_a if a["severity"] == "critical"),
                "new_alerts": sum(1 for a in open_a if a["status"] == "new"),
                "revenue_today": round(rev), "digital_pct": round(dig / max(1, rev) * 100, 1),
                "pax_today": sum(b["today_pax"] for b in buses),
                "avg_load": round(sum(b["occ"] / b["capacity"] for b in moving) / max(1, len(moving)) * 100, 1),
                "device_health": round(sum(1 for d in devices if d == "ok") / max(1, len(devices)) * 100, 1),
                "km_today": round(sum(b["today_km"] for b in buses)),
                "avg_ack_s": round(sum(self.ack_times[-50:]) / max(1, len(self.ack_times[-50:]))) if self.ack_times else None,
                "depots": len([d for d in self.depots.values() if state == "ALL" or d["state"] == state]),
                "routes": len([r for r in self.routes.values() if state == "ALL" or r["state"] == state]),
            }

    def regions(self):
        with self._lock:
            out = []
            for st in STATES:
                k = self.kpis(st["code"])
                out.append({**st, "buses": k["buses"], "in_service": k["in_service"], "on_time_pct": k["on_time_pct"],
                            "revenue_today": k["revenue_today"], "open_alerts": k["open_alerts"],
                            "depots": k["depots"], "routes": k["routes"]})
            return out

    def revenue(self, state: str):
        with self._lock:
            buses = self.in_state(list(self.buses.values()), state)
            tickets = self.in_state(list(self.tickets), state)
            total = sum(b["today_revenue"] for b in buses)
            live = {m: 0.0 for m in MODES}
            for t in tickets:
                live[t["mode"]] += t["amount"]
            modes = {m: sum(b["mode_totals"][m] for b in buses) for m in MODES}
            hourly = [0.0] * 24
            for st, arr in self.hourly.items():
                if state == "ALL" or st == state:
                    hourly = [a + b for a, b in zip(hourly, arr)]
            by_route = {}
            for b in buses:
                r = by_route.setdefault(b["route"], {"route": b["route"], "name": self.routes[b["route"]]["name"],
                                                     "revenue": 0, "pax": 0, "apc": 0, "km": 0, "buses": 0, "cls": b["cls"]})
                r["revenue"] += b["today_revenue"]
                r["pax"] += b["today_pax"]
                r["apc"] += b.get("today_apc", b["today_pax"])
                r["km"] += b["today_km"]
                r["buses"] += 1
            routes = []
            for r in by_route.values():
                r["epkm"] = round(r["revenue"] / max(1, r["km"]), 1)
                r["leakage_pct"] = round(max(0, (r["apc"] - r["pax"]) / max(1, r["apc"]) * 100), 1)
                r["revenue"] = round(r["revenue"])
                r["km"] = round(r["km"])
                routes.append(r)
            routes.sort(key=lambda x: -x["revenue"])
            rng = random.Random(42)
            recon = []
            for code, d in self.depots.items():
                if state != "ALL" and d["state"] != state:
                    continue
                dbs = [b for b in buses if b["depot"] == code]
                exp_cash = sum(b["cash"] for b in dbs) * 0.93
                exp_dig = sum(b["digital"] for b in dbs) * 0.93
                short = exp_cash * rng.choice([0, 0, 0, 0.002, 0.004, 0.011])
                unsettled = exp_dig * rng.choice([0, 0, 0, 0, 0.006])
                recon.append({"depot": code, "name": d["name"], "etim_cash": round(exp_cash), "remitted_cash": round(exp_cash - short),
                              "cash_diff": round(-short), "digital_expected": round(exp_dig),
                              "bank_settled": round(exp_dig - unsettled), "digital_diff": round(-unsettled),
                              "status": "Matched" if short == 0 and unsettled == 0 else "Mismatch"})
            waybills = []
            for b in sorted(buses, key=lambda x: -x["today_revenue"])[:40]:
                waybills.append({"bus": b["id"], "conductor": b["conductor"]["name"], "route": b["route"],
                                 "tickets": b["today_pax"], "cash": round(b["cash"]), "digital": round(b["digital"]),
                                 "status": "Open" if b["status"] != "depot" else "Closed"})
            ch_tot: Dict[str, float] = {}
            for st_key, cmap in self.channel_totals.items():
                if state == "ALL" or st_key == state:
                    for ch, val in cmap.items():
                        ch_tot[ch] = ch_tot.get(ch, 0.0) + val
            return {"total": round(total), "modes": [{"mode": m, "amount": round(v)} for m, v in modes.items()],
                    "hourly": [{"hour": f"{h:02d}:00", "amount": round(v)} for h, v in enumerate(hourly)],
                    "routes": routes, "reconciliation": recon, "waybills": waybills, "recent": copy.deepcopy(tickets[:60]),
                    "live_split": [{"mode": m, "amount": round(v)} for m, v in live.items()],
                    "channels": [{"channel": c, "amount": round(v)} for c, v in ch_tot.items()],
                    "gross_total": round(sum(b.get("gross_revenue", b["today_revenue"]) for b in buses)),
                    "discount_total": round(sum(b.get("concession_discount", 0.0) for b in buses))}

    def safety(self, state: str):
        with self._lock:
            events = self.in_state(list(self.ai_events), state)
            counts: Dict[str, int] = {t: 0 for t in AI_TYPES}
            for e in events:
                counts[e["type"]] = counts.get(e["type"], 0) + 1
            buses = self.in_state(list(self.buses.values()), state)
            drivers = sorted(({"name": b["driver"]["name"], "id": b["driver"]["id"], "bus": b["id"], "route": b["route"],
                               "score": b["driver"]["score"], "events": b["driver"]["events"]} for b in buses),
                             key=lambda d: d["score"])
            cams = [{"bus": b["id"], "reg": b["reg"], "nvr": b["devices"]["nvr"], "dms": b["devices"]["dms"]}
                    for b in buses if b["devices"]["nvr"] != "ok" or b["devices"]["dms"] != "ok"]
            return {"counts": [{"type": k, "count": v} for k, v in counts.items()], "events": copy.deepcopy(events[:80]),
                    "drivers_low": drivers[:12], "drivers_top": list(reversed(drivers[-8:])),
                    "avg_score": round(sum(d["score"] for d in drivers) / max(1, len(drivers)), 1), "camera_faults": cams,
                    "clips": copy.deepcopy([a for a in self.in_state(list(self.alerts), state) if a["has_clip"]][:24])}

    def depot(self, code: str):
        with self._lock:
            d = self.depots[code]
            buses = [b for b in self.buses.values() if b["depot"] == code]
            jcs = [j for j in self.jobcards if j["depot"] == code]
            km = sum(b["today_km"] for b in buses)
            rev = sum(b["today_revenue"] for b in buses)
            sched_km = sum(self.routes[b["route"]]["length"] * 2.2 for b in buses)
            breakdowns = sum(1 for b in buses if b["status"] == "breakdown") + 1
            dispatch = []
            rng = random.Random(code)
            for b in buses:
                out = f"{rng.randint(5, 8):02d}:{rng.choice(['00', '15', '30', '45'])}"
                dispatch.append({"bus": b["id"], "reg": b["reg"], "route": b["route"], "driver": b["driver"]["name"],
                                 "conductor": b["conductor"]["name"], "gate_out": out if b["status"] != "depot" else None,
                                 "status": b["status"], "adh": self.adherence(b), "fuel": b["fuel"], "soc": b["soc"],
                                 "inspection_hold":bool(b.get("inspection_hold")), "devices_ok": all(v == "ok" for v in b["devices"].values())})
            return {**d, "buses": len(buses), "in_service": sum(1 for b in buses if b["status"] in ("running", "layover")),
                    "in_depot": sum(1 for b in buses if b["status"] == "depot"),
                    "breakdown": sum(1 for b in buses if b["status"] == "breakdown"),
                    "availability": round(sum(1 for b in buses if b["status"] != "breakdown") / max(1, len(buses)) * 100, 1),
                    "km_operated": round(km), "km_scheduled": round(sched_km), "revenue": round(rev),
                    "epkm": round(rev / max(1, km), 1), "cost_per_km": round(rng.uniform(52, 64), 1),
                    "mdbf": round(km * 9 / breakdowns), "crew": self.get_crew_planner(code)["members"],
                    "jobcards": copy.deepcopy(jcs), "fuel": copy.deepcopy(self.fuel[code]), "dispatch": dispatch}

    def search_stops(self, q: str, state: str):
        with self._lock:
            q = q.lower().strip()
            out = [copy.deepcopy(s) for s in self.stops.values() if (state == "ALL" or s["state"] == state) and (not q or q in s["name"].lower())]
            return out[:20] if q else out

    def etas(self, stop_id: str):
        with self._lock:
            res = []
            for b in self.buses.values():
                if b["status"] not in ("running", "layover"):
                    continue
                rt = self.routes[b["route"]]
                if stop_id not in rt["stops"]:
                    continue
                i = rt["stops"].index(stop_id)
                stop_s = rt["cum"][i]
                eff_dir = -b["dir"] if b["status"] == "layover" else b["dir"]
                ahead = (stop_s - b["s"]) * eff_dir
                if ahead < 0.3:
                    continue
                spd = max(25, b["speed"]) if b["status"] == "running" else 40
                layover_min = (b["layover"] * TICK_SECONDS * TIME_SCALE / 60.0) if b["status"] == "layover" else 0.0
                mins = ahead / spd * 60 + layover_min
                dest = rt["stops"][-1] if eff_dir == 1 else rt["stops"][0]
                dest_stop = self.stops[dest]
                res.append({"bus_id": b["id"], "reg": b["reg"], "route": b["route"], "cls": b["cls"],
                            "towards": dest_stop["name"], "towards_mr": dest_stop.get("name_mr", dest_stop["name"]),
                            "towards_hi": dest_stop.get("name_hi", dest_stop["name"]), "towards_id": dest,
                            "eta_min": round(mins), "km": round(ahead, 1), "occ": b["occ"], "cap": b["capacity"],
                            "adh": self.adherence(b), "delay": round(b["delay"]), "stops": list(rt["stops"]), "dir": eff_dir,
                            "accessible": b.get("accessible", False),
                            "safety": {"cctv_ok": b["devices"]["nvr"] == "ok" and b["devices"]["dms"] == "ok",
                                       "panic_ok": b["vlt"]["panic_test_ok"],
                                       "woman_conductor": b.get("woman_conductor", False)}})
            res.sort(key=lambda x: x["eta_min"])
            return res[:12]
