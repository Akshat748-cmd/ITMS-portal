"""Phase B domain engine: #5 Concessions, #15 ONDC/QR, #11 Inspectors, #7 Trilingual,
#16 Safe Ride, #18 Grievances, #22 Broadcasts, #6 Festival Operations.
"""
from __future__ import annotations

import copy
import secrets
from collections import deque
from datetime import timedelta
from typing import Any, Dict, List, Optional

from phase_b_data import ALL_CHANNELS, BROADCAST_TEMPLATES, CONCESSION_SCHEMES, FESTIVAL_EVENTS, ONDC_BUYER_APPS, STOP_I18N
from seed import FARES


class PhaseBMixin:
    """Mixin composed into Sim implementing all 8 Phase B features cleanly under self._lock."""

    def _init_phase_b(self):
        from sim import iso, now
        self.concessions: Dict[str, dict] = copy.deepcopy(CONCESSION_SCHEMES)
        self.hotlisted_cards: set[str] = set()
        self.card_swipes: Dict[str, List[str]] = {}
        self.ticket_index: Dict[str, dict] = {}
        self.qr_index: Dict[str, dict] = {}
        self.channel_totals: Dict[str, Dict[str, float]] = {
            st: {ch: 0.0 for ch in ALL_CHANNELS} for st in self.states
        }
        self.inspections: deque = deque(maxlen=80)
        self.trip_shares: Dict[str, dict] = {}
        self.grievances: List[dict] = []
        self.grievance_seq = 400
        self.broadcasts: List[dict] = []
        self.broadcast_seq = 100
        self.events: Dict[str, dict] = {}
        self.group_booking_seq = 900

        # Enrich stops with Marathi & Hindi names
        for sid, s in self.stops.items():
            mr, hi = STOP_I18N.get(sid, (s["name"], s["name"]))
            s["name_mr"] = mr
            s["name_hi"] = hi

        # Enrich buses with woman conductor flag & concession trackers
        female_first = {"Pooja", "Sunita", "Asha", "Kavita", "Meena", "Priya", "Rekha", "Shital", "Swati", "Anita"}
        for b in self.buses.values():
            first = b["conductor"]["name"].split()[0]
            b["woman_conductor"] = (first in female_first) or (self.r.random() < 0.28)
            b["gross_revenue"] = round(b["today_revenue"] * 1.12, 2)
            b["concession_discount"] = round(b["gross_revenue"] - b["today_revenue"], 2)
            b["concession_counts"] = {"GEN": int(b["today_pax"] * 0.72), "MAHILA": int(b["today_pax"] * 0.19),
                                      "SR65": int(b["today_pax"] * 0.06), "SR75": int(b["today_pax"] * 0.03), "STUDENT": 0}
            # Backfill channel_totals cleanly from seeded digital split
            dig = b["digital"]
            self.channel_totals[b["state"]]["ETIM"] += b["cash"] + dig * 0.62
            self.channel_totals[b["state"]]["App QR"] += dig * 0.16
            self.channel_totals[b["state"]]["ONDC:Google Pay"] += dig * 0.09
            self.channel_totals[b["state"]]["ONDC:PhonePe"] += dig * 0.07
            self.channel_totals[b["state"]]["ONDC:Paytm"] += dig * 0.04
            self.channel_totals[b["state"]]["ONDC:WhatsApp"] += dig * 0.02

        # Index any existing seeded tickets and seed ONDC/concession tickets
        for _ in range(18):
            live_buses = [b for b in self.buses.values() if b["status"] == "running"]
            if not live_buses:
                break
            b = self.r.choice(live_buses)
            scheme = self.r.choices(["GEN", "MAHILA", "SR65", "SR75"], [0.55, 0.27, 0.12, 0.06])[0]
            ch = self.r.choices(["ETIM", "App QR", "ONDC:Google Pay", "ONDC:PhonePe", "ONDC:Paytm", "ONDC:WhatsApp"],
                                [0.45, 0.25, 0.10, 0.08, 0.07, 0.05])[0]
            mode = "App QR" if ch != "ETIM" else self.r.choice(["Cash", "UPI", "NCMC"])
            card_id = f"NCMC-{self.r.randint(4400, 4412)}" if scheme != "GEN" else None
            self._ticket(b, self.r.choice([1, 1, 2]), mode=mode, channel=ch, concession_id=scheme, card_id=card_id)

        # Seed grievances linked to live trips/drivers
        cats = ["Overcrowding", "AC / Fan Fault", "Skipped Stop", "Behaviour / Safety", "Overcharge / Concession"]
        sample_buses = [b for b in self.buses.values() if b["state"] == "MH"][:5] + [b for b in self.buses.values() if b["state"] != "MH"][:2]
        for idx, b in enumerate(sample_buses):
            self.grievance_seq += 1
            st = "Resolved" if idx % 3 == 2 else ("Assigned" if idx % 3 == 1 else "Open")
            self.grievances.append({
                "id": f"GRV-{self.grievance_seq}",
                "ts": iso(now() - timedelta(minutes=25 + idx * 35)),
                "sla_due": iso(now() + timedelta(hours=3 if st != "Resolved" else -1)),
                "state": b["state"],
                "depot": b["depot"],
                "bus_id": b["id"],
                "route": b["route"],
                "trip_id": b.get("active_trip_id") or f"TR-{b['route']}",
                "driver": b["driver"]["name"],
                "clip_ref": f"CAM3-{b['id']}",
                "category": cats[idx % len(cats)],
                "description": f"Passenger feedback on {b['route']} ({b['reg']}): {cats[idx % len(cats)].lower()} reported near stop.",
                "reporter": self._person(),
                "status": st,
                "assignee": "Depot Supervisor" if st != "Open" else None,
                "reply": "Checked NVR clip & briefed crew." if st == "Resolved" else "",
            })

        # Seed 2 active disruption broadcasts
        self.broadcast_seq += 1
        self.broadcasts.append({
            "id": f"BRD-{self.broadcast_seq}",
            "state": "MH",
            "routes": ["MH-01", "MH-04"],
            "stops": ["LNV", "SWG"],
            "channels": ["App", "Stop LED", "Bus PIS", "ETIM"],
            "title": "NH-48 Ghat Advisory",
            "msg_en": BROADCAST_TEMPLATES[0]["msg_en"],
            "msg_mr": BROADCAST_TEMPLATES[0]["msg_mr"],
            "msg_hi": BROADCAST_TEMPLATES[0]["msg_hi"],
            "starts_at": iso(now() - timedelta(minutes=15)),
            "ends_at": iso(now() + timedelta(hours=4)),
            "by": "CCC Operator 1",
            "active": True,
        })

        # Seed festival plans (#6)
        for ev in FESTIVAL_EVENTS:
            e = copy.deepcopy(ev)
            e["allocations"] = []
            for dcode in e["origin_depots"]:
                pool_bs = [b for b in self.buses.values() if b["depot"] == dcode]
                alloc_b = min(len(pool_bs), max(3, e["target_buses"] // len(e["origin_depots"])))
                alloc_c = alloc_b * 2 - (1 if dcode == "MH-SVN" else 0)
                e["allocations"].append({
                    "depot": dcode, "depot_name": self.depots[dcode]["name"],
                    "buses_available": len(pool_bs), "buses_allocated": alloc_b,
                    "crew_available": len(self.crew.get(dcode, [])), "crew_allocated": alloc_c,
                    "shortfall_buses": max(0, (e["target_buses"] // len(e["origin_depots"])) - alloc_b),
                    "shortfall_crew": max(0, alloc_b * 2 - alloc_c),
                })
            e["group_bookings"] = [
                {"id": "GRP-801", "org": "Pune Yatri Mandal", "seats": 44, "origin": "Pune Swargate", "status": "Confirmed"},
                {"id": "GRP-802", "org": "Ratnagiri Sahyadri Sangh", "seats": 80, "origin": "Mumbai Central", "status": "Confirmed"},
            ]
            e["fraud_checks"] = [
                {"id": "FRD-11", "qr_token": "ITMS|FEST-9921", "issue": "Duplicate resale scan at Swargate Gate 2", "severity": "high", "status": "Flagged"}
            ]
            for a in e["allocations"]:
                a.update(buses_allocated=0,crew_allocated=0,bus_ids=[],crew_ids=[],shortfall_buses=max(1,e["target_buses"]//len(e["allocations"])),shortfall_crew=0)
            e["seats_booked"]=0;e["seat_capacity_total"]=0;e["fraud_checks"]=[]
            for g in e["group_bookings"]:g["status"]="Requested"
            self.events[e["id"]] = e

    # ------------------------------------------------------------------ #5 & #15 Ticketing override helpers
    def _apply_ticket_extensions(self, b: dict, t: dict, fare: int, pax: int, mode: str,
                                 channel: str, concession_id: str, card_id: Optional[str]):
        if card_id and card_id in self.hotlisted_cards:
            raise ValueError(f"Card {card_id} is hot-listed / blocked")
        scheme = self.concessions.get(concession_id, self.concessions["GEN"])
        if not scheme["active"]:
            scheme = self.concessions["GEN"]
        if mode == "Pass":
            gross_unit = 0
            disc_unit = 0
            net_unit = 0
        else:
            gross_unit = fare
            disc_pct = scheme["discount_pct"]
            net_unit = round((gross_unit * (100 - disc_pct) / 100.0) / 5) * 5 if disc_pct < 100 else 0
            disc_unit = max(0, gross_unit - net_unit)

        gross_amt = gross_unit * pax
        disc_amt = disc_unit * pax
        net_amt = net_unit * pax

        qr_token = f"ITMS|{t['id']}|{b['route']}|{t['from_id']}-{t['to_id']}|{pax}|{net_amt}|{channel}"
        t.update({
            "fare": net_unit,
            "gross_amount": gross_amt,
            "discount_amount": disc_amt,
            "amount": net_amt,
            "channel": channel,
            "concession_id": scheme["id"],
            "concession_name": scheme["name"],
            "card_id": card_id,
            "qr": qr_token,
            "qr_status": "verified" if channel == "ETIM" and mode == "Cash" else "active",
            "validated_at": t["ts"] if channel == "ETIM" and mode == "Cash" else None,
        })
        b["gross_revenue"] = b.get("gross_revenue", 0.0) + gross_amt
        b["concession_discount"] = b.get("concession_discount", 0.0) + disc_amt
        cc = b.setdefault("concession_counts", {})
        cc[scheme["id"]] = cc.get(scheme["id"], 0) + pax
        if card_id:
            self.card_swipes.setdefault(card_id, []).append(t["ts"])
        st_ch = self.channel_totals.setdefault(b["state"], {c: 0.0 for c in ALL_CHANNELS})
        st_ch[channel] = st_ch.get(channel, 0.0) + net_amt
        self.ticket_index[t["id"]] = t
        self.qr_index[qr_token] = t

    # ------------------------------------------------------------------ #5 Concessions API
    def get_concessions(self, state, period=None):
        with self._lock:
            from sim import now
            period=period or now().strftime('%Y-%m')
            rows=self._ticket_rows(state,period)
            schemes=[]
            for sid,sc in self.concessions.items():
                ts=[t for t in rows if t.get('concession_id','GEN')==sid]
                gross=sum(t.get('gross_amount',t['amount']) for t in ts);net=sum(t['amount'] for t in ts)
                schemes.append({**copy.deepcopy(sc),'tickets_pax':sum(t['pax'] for t in ts),'gross':gross,'forgone':gross-net,'net':net})
            misuse=[];cards={}
            for t in rows:
                if t.get('card_id'):cards.setdefault(t['card_id'],[]).append(t)
            for cid,ts in cards.items():
                if len(ts)>=4:misuse.append({'kind':'Repeat card usage','target':cid,'detail':f'{len(ts)} uses in selected month; review, not proof of misuse','severity':'medium'})
            return {'period':period,'schemes':schemes,'summary':{'gross_value':sum(s['gross'] for s in schemes),'claimable_forgone':sum(s['forgone'] for s in schemes),'net_collected':sum(s['net'] for s in schemes),'misuse_flags':len(misuse)},'misuse':misuse,'concession_tickets':[copy.deepcopy(t) for t in rows if t.get('concession_id','GEN')!='GEN']}

    def update_concession_scheme(self, scheme_id: str, active: Optional[bool] = None,
                                 requires_ncmc: Optional[bool] = None, by: str = "Accounts Officer") -> dict:
        with self._lock:
            sc = self.concessions.get(scheme_id)
            if not sc:
                raise KeyError(f"Unknown concession scheme: {scheme_id}")
            if active is not None:
                sc["active"] = active
            if requires_ncmc is not None:
                sc["requires_ncmc"] = requires_ncmc
            self._audit(by, "planner", "update_concession", scheme_id, f"active={sc['active']}, requires_ncmc={sc['requires_ncmc']}")
            return copy.deepcopy(sc)

    # ------------------------------------------------------------------ #15 ONDC Booking & QR validation
    def book_ondc_ticket(self, buyer_app: str, bus_id: str, from_stop: str, to_stop: str,
                         pax: int, concession_id: str = "GEN", card_id: Optional[str] = None, age: Optional[int] = None, eligibility_confirmed: bool = False) -> Optional[dict]:
        return self.book_ticket(bus_id, from_stop, to_stop, mode="App QR", pax=pax,
                                channel=f"ONDC:{buyer_app}", concession_id=concession_id, card_id=card_id, age=age, eligibility_confirmed=eligibility_confirmed)

    def validate_qr(self, code: str, by: str = "Conductor ETIM") -> dict:
        with self._lock:
            from sim import iso
            key = code.strip()
            t = self.qr_index.get(key) or self.ticket_index.get(key)
            if not t:
                return {"valid": False, "status": "invalid", "reason": "QR / Ticket ID not found in active ledger", "ticket": None}
            from datetime import datetime
            from sim import now
            if t.get("card_id") in self.hotlisted_cards:
                return {"valid":False,"status":"blocked","reason":"Card is hot-listed","ticket":None}
            if t.get("expires_at") and datetime.fromisoformat(t["expires_at"])<=now():
                return {"valid":False,"status":"expired","reason":"Ticket has expired","ticket":None}
            if t.get("qr_status") == "used":
                if t.get("event_id"):
                    self.events[t["event_id"]]["fraud_checks"].insert(0,{"id":"DUP-"+t["id"],"qr_token":key,"issue":"Duplicate group entry scan","severity":"high","status":"Flagged"})
                return {"valid": False, "status": "duplicate", "reason": f"Already redeemed at {t.get('validated_at')}", "ticket": copy.deepcopy(t)}
            t["qr_status"] = "used"
            t["validated_at"] = iso()
            self._audit(by, "operator", "validate_qr", t["id"], f"Validated {t['channel']} ticket on {t['bus_id']}")
            return {"valid": True, "status": "verified", "reason": "Valid single-use transit pass", "ticket": copy.deepcopy(t)}

    # ------------------------------------------------------------------ #11 Inspectors
    def get_inspectors(self, state: str) -> dict:
        with self._lock:
            buses = self.in_state(list(self.buses.values()), state)
            targets = []
            for b in buses:
                apc = b.get("today_apc", b["today_pax"])
                pax = max(1, b["today_pax"])
                leak_pct = max(0.0, (apc - pax) / max(1, apc) * 100.0)
                c_sum = sum(v for k, v in b.get("concession_counts", {}).items() if k != "GEN")
                conc_pct = c_sum / max(1, pax) * 100.0
                score = round(min(99.0, leak_pct * 5.2 + (conc_pct - 25 if conc_pct > 25 else 0) * 0.8 + (6 if b["trip_apc"] - b["trip_tickets"] >= 4 else 0)), 1)
                shortage=sum(i.get("shortage_inr",0) for i in self.inspections if i["bus_id"]==b["id"] and i["ts"][:10]==__import__("sim").now().date().isoformat())
                score=round(min(99,score+min(35,shortage/20)),1)
                reasons = []
                if shortage:reasons.append(f"Confirmed cash shortage INR {shortage}")
                if leak_pct >= 3.0:
                    reasons.append(f"APC counted {round(leak_pct, 1)}% > tickets")
                if conc_pct >= 30.0:
                    reasons.append(f"High concession ratio ({round(conc_pct)}%)")
                if b["trip_apc"] - b["trip_tickets"] >= 4:
                    reasons.append(f"Live trip gap (+{b['trip_apc'] - b['trip_tickets']} pax)")
                targets.append({
                    "bus_id": b["id"], "reg": b["reg"], "route": b["route"], "depot": b["depot"],
                    "conductor": b["conductor"]["name"], "lat": b["lat"], "lng": b["lng"],
                    "risk_score": score, "leak_pct": round(leak_pct, 1),
                    "apc": apc, "tickets": pax, "reasons": reasons or ["Routine audit band"],
                })
            targets.sort(key=lambda x: -x["risk_score"])
            return {
                "targets": targets[:10],
                "logs": [copy.deepcopy(x) for x in self.inspections if state == "ALL" or x["state"] == state],
            }

    def log_inspection(self, bus_id: str, finding: str, shortage_inr: int = 0,
                       inspector: str = "Flying Squad 1", note: str = "") -> Optional[dict]:
        with self._lock:
            from sim import iso
            b = self.buses.get(bus_id)
            if not b:
                return None
            rec = {
                "id": f"INS-{100 + len(self.inspections) + 1}",
                "ts": iso(), "bus_id": bus_id, "route": b["route"], "state": b["state"],
                "conductor": b["conductor"]["name"], "finding": finding,
                "shortage_inr": shortage_inr, "inspector": inspector, "note": note,
            }
            self.inspections.appendleft(rec)
            if finding == "Clear":
                b["trip_apc"] = b["trip_tickets"]
            elif finding == "Shortage Confirmed":
                self._raise(b, "revenue_leakage", detail=f"Inspector confirmed shortage ₹{shortage_inr} · {note}".strip())
            self._audit(inspector, "operator", "inspection", bus_id, f"{finding} (₹{shortage_inr})")
            return copy.deepcopy(rec)

    # ------------------------------------------------------------------ #16 Safe Ride
    def create_trip_share(self, bus_id: str, from_stop: str, to_stop: str) -> Optional[dict]:
        with self._lock:
            from sim import iso, now
            b = self.buses.get(bus_id)
            if not b:
                return None
            tok = f"SR-{secrets.token_hex(4).upper()}"
            obj = {
                "token": tok, "bus_id": bus_id, "route": b["route"], "from_stop": from_stop,
                "to_stop": to_stop, "created_at": iso(), "expires_at": iso(now() + timedelta(hours=3)),
            }
            self.trip_shares[tok] = obj
            return copy.deepcopy(obj)

    def get_trip_share(self, token: str) -> Optional[dict]:
        with self._lock:
            s = self.trip_shares.get(token)
            from sim import now
            from datetime import datetime
            if not s or datetime.fromisoformat(s["expires_at"]) <= now() or s.get("revoked"):
                return None
            b = self.buses.get(s["bus_id"])
            if not b:
                return None
            rt = self.routes[b["route"]]
            return {
                **copy.deepcopy(s),
                "reg": b["reg"], "cls": b["cls"], "lat": b["lat"], "lng": b["lng"], "heading": b["heading"],
                "speed": round(b["speed"]), "adh": self.adherence(b),
                "next_stop": self.stops[b["next_stop"]]["name"] if b.get("next_stop") else None,
                "towards": self.stops[rt["stops"][-1 if b["dir"] == 1 else 0]]["name"],
                "safety": {
                    "cctv_ok": b["devices"]["nvr"] == "ok" and b["devices"]["dms"] == "ok",
                    "panic_ok": b["vlt"]["panic_test_ok"],
                    "woman_conductor": b.get("woman_conductor", False),
                },
            }

    def passenger_sos(self, bus_id: str, stop_id: Optional[str] = None, note: str = "") -> Optional[dict]:
        with self._lock:
            b = self.buses.get(bus_id)
            if not b:
                return None
            stop_name = self.stops[stop_id]["name"] if stop_id and stop_id in self.stops else (b.get("next_stop") or b["route"])
            detail = f"Passenger App SOS triggered near {stop_name}" + (f" · {note}" if note else "")
            a = self._raise(b, "panic", detail=detail)
            return copy.deepcopy(a)

    # ------------------------------------------------------------------ #18 Grievances
    def get_grievances(self, state: str, status: Optional[str] = None) -> dict:
        with self._lock:
            items = [copy.deepcopy(g) for g in self.grievances
                     if (state == "ALL" or g["state"] == state) and (not status or g["status"] == status)]
            return {
                "items": items,
                "summary": {
                    "total": len(items),
                    "open": sum(1 for g in items if g["status"] == "Open"),
                    "assigned": sum(1 for g in items if g["status"] == "Assigned"),
                    "resolved": sum(1 for g in items if g["status"] == "Resolved"),
                },
            }

    def submit_grievance(self, bus_id: str, category: str, description: str,
                         reporter: str = "Commuter", ticket_id: Optional[str] = None) -> Optional[dict]:
        with self._lock:
            from sim import iso, now
            b = self.buses.get(bus_id)
            if not b:
                return None
            self.grievance_seq += 1
            clip_alert = next((a["id"] for a in self.alerts if a["bus_id"] == bus_id and a["has_clip"]), f"CAM3-{bus_id}")
            grv = {
                "id": f"GRV-{self.grievance_seq}", "ts": iso(), "sla_due": iso(now() + timedelta(hours=4)),
                "state": b["state"], "depot": b["depot"], "bus_id": bus_id, "route": b["route"],
                "trip_id": b.get("active_trip_id") or f"TR-{b['route']}", "driver": b["driver"]["name"],
                "clip_ref": clip_alert, "ticket_id": ticket_id, "category": category,
                "description": description, "reporter": reporter, "status": "Open", "assignee": None, "reply": "",
            }
            self.grievances.insert(0, grv)
            self._emit_ws("grievance", grv)
            return copy.deepcopy(grv)

    def update_grievance(self, gid: str, status: str, assignee: Optional[str] = None,
                         reply: str = "", by: str = "Grievance Officer") -> Optional[dict]:
        with self._lock:
            g = next((x for x in self.grievances if x["id"] == gid), None)
            if not g:
                return None
            g["status"] = status
            if assignee:
                g["assignee"] = assignee
            if reply:
                g["reply"] = reply
            self._audit(by, "depot", "update_grievance", gid, f"{status}: {reply or 'updated'}")
            return copy.deepcopy(g)

    # ------------------------------------------------------------------ #22 Broadcasts
    def get_broadcasts(self, state, active_only=True, route=None, stop=None, channel=None):
        with self._lock:
            self._lifecycle_sweep()
            items=self._matching_broadcasts(state,route,stop,channel) if active_only else [copy.deepcopy(b) for b in self.broadcasts if state=='ALL' or b['state']==state]
            return {'items':items,'templates':copy.deepcopy(BROADCAST_TEMPLATES)}

    def publish_broadcast(self, state: str, routes: List[str], stops: List[str], channels: List[str],
                          title: str, msg_en: str, msg_mr: str, msg_hi: str,
                          duration_min: int = 120, by: str = "CCC Operator 1", starts_at: Optional[str] = None) -> dict:
        with self._lock:
            from sim import iso, now
            from datetime import datetime
            start=datetime.fromisoformat(starts_at) if starts_at else now()
            if start.tzinfo is None:raise ValueError("Broadcast start must include timezone")
            if not channels or any(c not in ("App","Stop LED","Bus PIS","ETIM") for c in channels):raise ValueError("Choose valid broadcast channels")
            if any(r not in self.routes or self.routes[r]["state"]!=state for r in routes):raise ValueError("Route is outside selected state")
            self.broadcast_seq += 1
            b = {
                "id": f"BRD-{self.broadcast_seq}", "state": state, "routes": routes, "stops": stops,
                "channels": channels, "title": title, "msg_en": msg_en, "msg_mr": msg_mr or msg_en,
                "msg_hi": msg_hi or msg_en, "starts_at": iso(start),
                "ends_at": iso(start + timedelta(minutes=duration_min)), "by": by, "active": True,
            }
            self.broadcasts.insert(0, b)
            self._emit_ws("broadcast", b)
            self._audit(by, "operator", "publish_broadcast", b["id"], f"{title} -> {', '.join(channels)}")
            return copy.deepcopy(b)

    def clear_broadcast(self, bid: str, by: str = "CCC Operator 1") -> bool:
        with self._lock:
            b = next((x for x in self.broadcasts if x["id"] == bid), None)
            if not b:
                return False
            b["active"] = False
            self._audit(by, "operator", "clear_broadcast", bid, b["title"])
            return True

    # ------------------------------------------------------------------ #6 Festival Planner
    def get_events(self, state: str) -> List[dict]:
        with self._lock:
            return [copy.deepcopy(e) for e in self.events.values() if state == "ALL" or e["state"] == state]

    def allocate_festival_resources(self,event_id,depot,buses_add,crew_add,by='Event Planner'):
        with self._lock:
            from sim import now
            if event_id not in self.events:raise KeyError('Unknown event')
            event=self.events[event_id];row=next((r for r in event['allocations'] if r['depot']==depot),None)
            if not row:raise ValueError('Depot is not part of this event')
            now_m=now().hour*60+now().minute
            free_buses=[b for b in self.buses.values() if b['depot']==depot and b['status']=='depot' and not b.get('festival_event') and not any(t['bus_id']==b['id'] and t['status']!='Cancelled' and t['sched_arr_min']>now_m for t in self.trips.values())]
            free_crew=[c for c in self.crew[depot] if not self._eval_crew_rules(c) and not c.get('festival_event') and not any(c['id'] in (t.get('driver_id'),t.get('conductor_id')) and t['status']!='Cancelled' and t['sched_arr_min']>now_m for t in self.trips.values())]
            if buses_add>len(free_buses) or crew_add>len(free_crew):raise ValueError(f'Insufficient unreserved resources: {len(free_buses)} buses, {len(free_crew)} crew')
            new_b=len(row['bus_ids'])+buses_add;new_c=len(row['crew_ids'])+crew_add
            if new_b<0 or new_c<0:raise ValueError('Cannot release more than allocated')
            new_capacity=event['seat_capacity_total']+sum(b['capacity'] for b in free_buses[:max(0,buses_add)])-sum(self.buses[id]['capacity'] for id in row['bus_ids'][new_b:] if buses_add<0)
            if new_capacity<event['seats_booked']:raise ValueError('Cannot release buses with confirmed group seats')
            if buses_add<0:
                for id in row['bus_ids'][new_b:]:self.buses[id].pop('festival_event',None)
                row['bus_ids']=row['bus_ids'][:new_b]
            else:
                for b in free_buses[:buses_add]:b['festival_event']=event_id;row['bus_ids'].append(b['id'])
            if crew_add<0:
                released=set(row['crew_ids'][new_c:]);row['crew_ids']=row['crew_ids'][:new_c]
                for c in self.crew[depot]:
                    if c['id'] in released:c.pop('festival_event',None)
            else:
                for c in free_crew[:crew_add]:c['festival_event']=event_id;row['crew_ids'].append(c['id'])
            row.update(buses_allocated=new_b,crew_allocated=new_c,buses_available=len(free_buses),crew_available=len(free_crew),shortfall_buses=max(0,event['target_buses']//len(event['allocations'])-new_b),shortfall_crew=max(0,new_b*2-new_c))
            event['seat_capacity_total']=new_capacity
            self._audit(by,'planner','festival_reserve',event_id,f"Reserved buses {row['bus_ids']} and crew {row['crew_ids']}")
            return copy.deepcopy(event)

    def add_festival_booking(self, event_id: str, org: str, seats: int, origin: str, by: str = "Event Desk") -> dict:
        with self._lock:
            e = self.events.get(event_id)
            if not e:
                raise KeyError(f"Unknown event: {event_id}")
            if seats<=0:raise ValueError("Seats must be positive")
            if sum(a["crew_allocated"] for a in e["allocations"])<sum(a["buses_allocated"] for a in e["allocations"])*2:raise ValueError("Reserve sufficient crew before confirming group travel")
            if e["seats_booked"] + seats > e["seat_capacity_total"]:
                raise ValueError("Exceeds remaining festival special bus capacity")
            self.group_booking_seq += 1
            e["seats_booked"] += seats
            import secrets
            from sim import now,iso
            token="FEST|"+event_id+"|"+secrets.token_urlsafe(24)
            self.qr_index[token]={"id":f"GRP-{self.group_booking_seq}","event_id":event_id,"bus_id":event_id,"channel":"Festival Group","pax":seats,"qr":token,"qr_status":"active","expires_at":iso(now()+timedelta(hours=24)),"simulation":True}
            e["group_bookings"].insert(0, {
                "id": f"GRP-{self.group_booking_seq}", "org": org, "seats": seats,
                "origin": origin, "status": "Confirmed", "qr": token, "expires_at": self.qr_index[token]["expires_at"],
            })
            self._audit(by, "planner", "festival_booking", event_id, f"{org} ({seats} seats from {origin})")
            return copy.deepcopy(e)
