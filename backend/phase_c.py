"""Phase C domain engine: #13 Smart E-Bus Charging, #29 Spare-Parts Inventory,
#9 Predictive Maintenance, and #30 Driver & Conductor App.
"""
from __future__ import annotations

import copy
from typing import Any, Dict, List, Optional

from phase_c_data import SPARE_PARTS_CATALOG, tod_rate_inr


class PhaseCMixin:
    """Mixin composed into Sim implementing all 4 Phase C features cleanly under self._lock."""

    def _init_phase_c(self):
        self.chargers: Dict[str, List[dict]] = {}
        self.charging_plans: Dict[str, dict] = {}
        self.parts: Dict[str, List[dict]] = {}
        self.purchase_indents: Dict[str, List[dict]] = {}
        self.leave_requests: List[dict] = []
        self.leave_seq = 600
        self.indent_seq = 800

        # Ensure jobcards have parts metadata
        for jc in self.jobcards:
            jc.setdefault("parts_issued", [])
            jc.setdefault("parts_cost", 0)

        # Seed #29 Parts per depot & #13 Charger bays per depot
        for dcode in self.depots:
            stock_list = []
            for idx, p in enumerate(SPARE_PARTS_CATALOG):
                qty = self.r.randint(1, p["reorder"] - 1) if (idx + hash(dcode)) % 5 == 0 else self.r.randint(p["reorder"] + 2, p["reorder"] + 16)
                stock_list.append({**copy.deepcopy(p), "qty": qty})
            self.parts[dcode] = stock_list
            self.purchase_indents[dcode] = []

            ebuses = [b for b in self.buses.values() if b["depot"] == dcode and b["cls"] == "E-bus"]
            bays = []
            n_bays = max(4, min(12, len(ebuses) + 1)) if ebuses else 2
            for i in range(n_bays):
                plugged = ebuses[i] if i < len(ebuses) and self.r.random() < 0.7 else None
                bays.append({
                    "id": f"CHG-{i + 1:02d}",
                    "rated_kw": 240,
                    "bus_id": plugged["id"] if plugged else None,
                    "soc": plugged["soc"] if plugged else None,
                    "status": "Charging" if plugged else "Idle",
                    "finish_hhmm": f"{self.r.randint(2, 5):02d}:{self.r.choice(['00', '15', '30', '45'])}" if plugged else None,
                })
            self.chargers[dcode] = bays

        # Seed #9 component health per bus
        for b in self.buses.values():
            low_seed = self.r.random() < 0.08
            b["comp_health"] = {
                "brakes": self.r.randint(46, 61) if low_seed else self.r.randint(74, 98),
                "tyres": self.r.randint(52, 65) if low_seed else self.r.randint(76, 98),
                "powertrain": self.r.randint(60, 97),
                "hvac": self.r.randint(50, 96),
            }

        # Seed 2 sample crew leave requests
        first_depot = "MH-SWG" if "MH-SWG" in self.crew else next(iter(self.crew))
        for member in self.crew[first_depot][:2]:
            self.leave_seq += 1
            self.leave_requests.append({
                "id": f"LV-{self.leave_seq}", "crew_id": member["id"], "name": member["name"],
                "role": member["role"], "depot": first_depot, "from_date": "2026-12-10", "to_date": "2026-12-11",
                "reason": "Family medical visit", "status": "Pending",
            })

    # ------------------------------------------------------------------ #13 Smart E-Bus Charging Scheduler
    def _build_charging_plan(self,depot_code,prefer_offpeak=True):
        import math
        ebuses=[b for b in self.buses.values() if b['depot']==depot_code and b['cls']=='E-bus'];bays=self.chargers.get(depot_code,[])
        limit_mw=round(min(10,max(1.2,len(bays)*.24*.7)),2);limit_kw=limit_mw*1000
        load={q:0 for q in range(72,168)};occupied={c['id']:set() for c in bays};slots=[]
        for b in sorted(ebuses,key=lambda b:b['soc'] or 0):
            soc=b['soc'] or 0;energy=round(max(0,(92-soc)*3.2),1);trips=sorted([t for t in self.trips.values() if t['bus_id']==b['id'] and t['status']!='Cancelled'],key=lambda t:t['sched_dep_min'])
            ready=max(18*60,max((t['sched_arr_min'] for t in trips),default=18*60));deadline=1440+min((t['sched_dep_min'] for t in trips),default=360)
            next_km=sum(t['km'] for t in trips[:2]);chosen=None
            for charger in bays:
                kw=charger['rated_kw'];duration=max(1,math.ceil(energy/(kw*.9*.25)))
                starts=list(range(max(72,math.ceil(ready/15)),min(168,deadline//15)-duration+1))
                starts.sort(key=lambda q:((0 if 23<=q/4<30 else 1) if prefer_offpeak else 0,q))
                for start in starts:
                    qs=range(start,start+duration)
                    if all(q in load and q not in occupied[charger['id']] and load[q]+kw<=limit_kw for q in qs):
                        cost=sum((energy/duration)*tod_rate_inr((q//4)%24)[1] for q in qs);candidate=(0 if 23<=start/4<30 else 1,start,charger,duration,cost)
                        if chosen is None or candidate[:2]<chosen[:2]:chosen=candidate
                        break
            base={'bus_id':b['id'],'reg':b['reg'],'soc':soc,'est_range_km':round(soc*2.6,1),'next_duty_km':round(next_km,1),'range_alert':soc*2.6<next_km+15,'kwh_needed':energy}
            if not chosen:
                slots.append({**base,'charger_id':'—','slot_hour':'Unscheduled','duration_min':0,'tariff_band':'No feasible slot','cost_inr':0,'scheduled':False,'range_alert':True,'reason':'No charger/power/time window before next departure'});continue
            _,start,c,duration,cost=chosen
            for q in range(start,start+duration):load[q]+=c['rated_kw'];occupied[c['id']].add(q)
            end=start+duration
            slots.append({**base,'charger_id':c['id'],'slot_hour':f'{start//4%24:02d}:{start%4*15:02d}–{end//4%24:02d}:{end%4*15:02d}','start_quarter':start,'end_quarter':end,'duration_min':duration*15,'rated_kw':c['rated_kw'],'efficiency':.9,'tariff_band':tod_rate_inr(start//4%24)[0],'cost_inr':round(cost,2),'scheduled':True})
        peak=sum(s['kwh_needed']*10.2 for s in slots if s['scheduled']);cost=sum(s['cost_inr'] for s in slots)
        curve=[{'hour':f'{h:02d}:00','kw':max((v for q,v in load.items() if q//4%24==h),default=0),'limit_kw':limit_kw,'band':tod_rate_inr(h)[0]} for h in range(24)]
        return {'depot':depot_code,'ebus_count':len(ebuses),'limit_mw':limit_mw,'chargers':copy.deepcopy(bays),'slots':slots,'load_curve':curve,'summary':{'peak_cost_inr':round(peak),'scheduled_cost_inr':round(cost),'savings_inr':round(max(0,peak-cost)),'range_alerts':sum(s['range_alert'] for s in slots),'max_load_kw':max(load.values(),default=0),'optimized':prefer_offpeak,'unscheduled':sum(not s['scheduled'] for s in slots)},'assumptions':'Simulated 320 kWh battery; 90% charger efficiency; availability from scheduled duty ends. No live charger controller.'}

    def get_charging(self, depot_code: str) -> dict:
        with self._lock:
            if depot_code not in self.depots:
                raise KeyError(f"Unknown depot: {depot_code}")
            if depot_code not in self.charging_plans:
                self.charging_plans[depot_code] = self._build_charging_plan(depot_code, prefer_offpeak=False)
            return copy.deepcopy(self.charging_plans[depot_code])

    def optimize_charging(self, depot_code: str, by: str = "Depot Energy Lead") -> dict:
        with self._lock:
            if depot_code not in self.depots:
                raise KeyError(f"Unknown depot: {depot_code}")
            plan = self._build_charging_plan(depot_code, prefer_offpeak=True)
            self.charging_plans[depot_code] = plan
            self._audit(by, "depot", "optimize_charging", depot_code,
                        f"Scheduled {plan['ebus_count']} e-buses off-peak (Saved ₹{plan['summary']['savings_inr']})")
            return copy.deepcopy(plan)

    # ------------------------------------------------------------------ #29 Spare-Parts Inventory
    def get_stores(self, depot_code: str) -> dict:
        with self._lock:
            if depot_code not in self.parts:
                raise KeyError(f"Unknown depot: {depot_code}")
            items = copy.deepcopy(self.parts[depot_code])
            return {
                "depot": depot_code,
                "parts": items,
                "indents": copy.deepcopy(self.purchase_indents.get(depot_code, [])),
                "summary": {
                    "total_skus": len(items),
                    "low_stock": sum(1 for p in items if p["qty"] <= p["reorder"]),
                    "stock_value": sum(p["qty"] * p["unit_cost"] for p in items),
                },
            }

    def issue_part(self, depot_code: str, jobcard_id: str, sku: str, qty: int, by: str = "Stores Keeper") -> dict:
        with self._lock:
            if depot_code not in self.parts:
                raise KeyError(f"Unknown depot: {depot_code}")
            part = next((p for p in self.parts[depot_code] if p["sku"] == sku), None)
            if not part:
                raise KeyError(f"Unknown spare SKU: {sku}")
            jc = next((j for j in self.jobcards if j["id"] == jobcard_id and j["depot"] == depot_code), None)
            if not jc:
                raise KeyError(f"Job card {jobcard_id} not found in {depot_code}")
            if qty<=0:raise ValueError("Quantity must be positive")
            if jc["status"]=="Closed":raise ValueError("Cannot issue parts to a closed job card")
            if part["qty"] < qty:
                raise ValueError(f"Insufficient stock for {part['name']} (available {part['qty']}, requested {qty})")
            part["qty"] -= qty
            cost = qty * part["unit_cost"]
            jc.setdefault("parts_issued", []).append({"sku": sku, "name": part["name"], "qty": qty, "cost": cost})
            jc["parts_cost"] = jc.get("parts_cost", 0) + cost
            self._audit(by, "depot", "issue_part", jobcard_id, f"Issued {qty}x {sku} (₹{cost})")
            return {"jobcard": copy.deepcopy(jc), "part": copy.deepcopy(part)}

    def add_purchase_indent(self, depot_code: str, sku: str, qty: int, by: str = "Stores Keeper") -> dict:
        with self._lock:
            from sim import iso
            if depot_code not in self.parts:
                raise KeyError(f"Unknown depot: {depot_code}")
            part = next((p for p in self.parts[depot_code] if p["sku"] == sku), None)
            if not part:
                raise KeyError(f"Unknown SKU: {sku}")
            self.indent_seq += 1
            ind = {"id": f"PR-{self.indent_seq}", "ts": iso(), "sku": sku, "name": part["name"],
                   "qty": qty, "est_cost": qty * part["unit_cost"], "status": "Submitted"}
            self.purchase_indents.setdefault(depot_code, []).insert(0, ind)
            self._audit(by, "depot", "purchase_indent", ind["id"], f"{qty}x {sku} for {depot_code}")
            return copy.deepcopy(ind)

    # ------------------------------------------------------------------ #9 Predictive Maintenance
    def _degrade_health(self, b: dict):
        ch = b.get("comp_health")
        if not ch:
            return
        if b["speed"] > 78:
            ch["brakes"] = max(25, ch["brakes"] - 0.15)
            ch["tyres"] = max(25, ch["tyres"] - 0.1)
        elif self.r.random() < 0.02:
            ch["hvac"] = max(30, ch["hvac"] - 0.2)

    def get_predictive(self, depot_code: str) -> dict:
        with self._lock:
            bs = [b for b in self.buses.values() if b["depot"] == depot_code]
            sku_map = {"brakes": "SP-BRK", "tyres": "SP-TYR", "powertrain": "SP-EVF", "hvac": "SP-HVC"}
            items = []
            for b in bs:
                ch = b.get("comp_health", {"brakes": 88, "tyres": 90, "powertrain": 92, "hvac": 85})
                worst_comp, worst_val = min(ch.items(), key=lambda kv: kv[1])
                risk = "High" if worst_val < 62 else ("Medium" if worst_val < 74 else "Low")
                sku = sku_map.get(worst_comp, "SP-BRK")
                part_row = next((p for p in self.parts.get(depot_code, []) if p["sku"] == sku), None)
                has_open = any(j["bus_id"] == b["id"] and j["status"] != "Closed" and j["source"] == "Predictive AI" for j in self.jobcards)
                items.append({
                    "bus_id": b["id"], "reg": b["reg"], "route": b["route"], "today_km": round(b["today_km"], 1),
                    "health": {k: round(v) for k, v in ch.items()},
                    "worst_component": worst_comp, "worst_score": round(worst_val),
                    "risk_7d": risk, "suggested_sku": sku,
                    "suggested_part": part_row["name"] if part_row else sku,
                    "in_stock": part_row["qty"] if part_row else 0,
                    "has_jobcard": has_open,
                })
            items.sort(key=lambda x: x["worst_score"])
            return {
                "items": items,
                "high_risk_count": sum(1 for i in items if i["risk_7d"] == "High"),
                "medium_risk_count": sum(1 for i in items if i["risk_7d"] == "Medium"),
            }

    def create_predictive_jobcard(self, depot_code: str, bus_id: str, component: str, by: str = "Predictive AI") -> dict:
        with self._lock:
            b = self.buses.get(bus_id)
            if not b or b["depot"] != depot_code:
                raise KeyError(f"Bus {bus_id} not in depot {depot_code}")
            sku_map = {"brakes": "SP-BRK", "tyres": "SP-TYR", "powertrain": "SP-EVF", "hvac": "SP-HVC"}
            sku = sku_map.get(component, "SP-BRK")
            jc = self._jobcard(bus_id, f"Predictive {component.title()} inspection & replacement", "High", source="Predictive AI")
            jc["component"]=component
            jc.setdefault("parts_issued", [])
            jc.setdefault("parts_cost", 0)
            part = next((p for p in self.parts.get(depot_code, []) if p["sku"] == sku), None)
            if part and part["qty"] > 0:
                self.issue_part(depot_code, jc["id"], sku, 1, by=by)
            self._audit(by, "depot", "predictive_jobcard", jc["id"], f"{bus_id} ({component})")
            return copy.deepcopy(jc)

    # ------------------------------------------------------------------ #30 Driver & Conductor App
    def get_crew_workspace(self, depot_code: str, crew_id: Optional[str] = None) -> dict:
        with self._lock:
            members = self.crew.get(depot_code, [])
            if not members:
                raise KeyError(f"Unknown depot: {depot_code}")
            member = next((m for m in members if m["id"] == crew_id), members[0])
            from sim import now
            assigned=sorted([t for t in self.trips.values() if member["id"] in (t.get("driver_id"),t.get("conductor_id")) and t["status"]!="Cancelled"],key=lambda t:(t["sched_arr_min"]<now().hour*60+now().minute,t["sched_dep_min"]))
            member=copy.deepcopy(member)
            if assigned:member.update(bus=assigned[0]["bus_id"],route=assigned[0]["route"])
            b = self.buses.get(member["bus"])
            trips = sorted(
                [copy.deepcopy(t) for t in self.trips.values()
                 if t.get("driver_id") == member["id"] or t.get("conductor_id") == member["id"]],
                key=lambda x: x["sched_dep_min"],
            )
            broadcasts = [
                copy.deepcopy(br) for br in self.broadcasts
                if br["id"] in {v["id"] for v in self._matching_broadcasts(self.depots[depot_code]["state"],member["route"],channel="ETIM")}
            ]
            ai_tips = [copy.deepcopy(e) for e in self.ai_events if e["bus_id"] == member["bus"]][:5]
            driver_score = b["driver"]["score"] if b else 86
            leaves = [copy.deepcopy(lv) for lv in self.leave_requests if lv["crew_id"] == member["id"]]
            return {
                "depot": depot_code,
                "depot_name": self.depots[depot_code]["name"],
                "roster": [{"id": m["id"], "name": m["name"], "role": m["role"], "bus": m["bus"]} for m in members[:30]],
                "member": copy.deepcopy(member),
                "bus": self.bus_detail(b) if b else None,
                "trips": trips[:10],
                "dispatch_instruction": b.get("dispatch_instruction") if b else None,
                "broadcasts": broadcasts[:3],
                "safety_score": driver_score,
                "recent_ai": ai_tips,
                "coaching_tip": "Maintain 2-second headway & check DMS alertness before ghat climbs." if driver_score < 82 else "Excellent defensive driving score this week.",
                "leaves": leaves,
            }

    def submit_crew_breakdown(self, depot_code: str, crew_id: str, issue: str, photo_name: str = "photo_cam.jpg") -> dict:
        with self._lock:
            member = next((m for m in self.crew.get(depot_code, []) if m["id"] == crew_id), None)
            if not member:
                raise KeyError(f"Crew member {crew_id} not found in {depot_code}")
            from sim import now
            assigned=sorted([t for t in self.trips.values() if member["id"] in (t.get("driver_id"),t.get("conductor_id")) and t["status"]!="Cancelled"],key=lambda t:(t["sched_arr_min"]<now().hour*60+now().minute,t["sched_dep_min"]))
            member=copy.deepcopy(member)
            if assigned:member.update(bus=assigned[0]["bus_id"],route=assigned[0]["route"])
            b = self.buses.get(member["bus"])
            if not b:
                raise KeyError("Assigned bus not found")
            b["status"] = "breakdown"
            b["breakdown_ticks"] = 50
            alert = self._raise(b, "breakdown", detail=f"Crew report ({member['name']}): {issue} [{photo_name}]")
            jc = self._jobcard(b["id"], f"{issue} (Photo: {photo_name})", "High", source="Crew App")
            jc.setdefault("parts_issued", [])
            jc.setdefault("parts_cost", 0)
            self._audit(member["name"], "crew", "report_breakdown", b["id"], issue)
            return {"alert": copy.deepcopy(alert), "jobcard": copy.deepcopy(jc)}

    def submit_crew_leave(self, depot_code: str, crew_id: str, from_date: str, to_date: str, reason: str) -> dict:
        with self._lock:
            member = next((m for m in self.crew.get(depot_code, []) if m["id"] == crew_id), None)
            if not member:
                raise KeyError(f"Crew member {crew_id} not found")
            from datetime import date
            if date.fromisoformat(to_date)<date.fromisoformat(from_date) or date.fromisoformat(from_date)<__import__("sim").now().date():raise ValueError("Choose a valid non-past leave date range")
            self.leave_seq += 1
            lv = {
                "id": f"LV-{self.leave_seq}", "crew_id": crew_id, "name": member["name"], "role": member["role"],
                "depot": depot_code, "from_date": from_date, "to_date": to_date, "reason": reason, "status": "Pending",
            }
            self.leave_requests.insert(0, lv)
            self._audit(member["name"], "crew", "leave_request", lv["id"], f"{from_date} to {to_date}: {reason}")
            return copy.deepcopy(lv)

    def ack_crew_instruction(self, bus_id: str, crew_id: str) -> dict:
        with self._lock:
            b = self.buses.get(bus_id)
            if not b:
                raise KeyError(f"Unknown bus: {bus_id}")
            msg = b.get("dispatch_instruction") or "Hold cleared"
            b["dispatch_instruction"] = None
            self._audit(crew_id, "crew", "ack_dispatch", bus_id, f"Acknowledged: {msg}")
            return {"ok": True, "acknowledged": msg}

    def decide_crew_leave(self,leave_id,status,by="Depot Manager"):
        with self._lock:
            from sim import now,iso
            lv=next((l for l in self.leave_requests if l['id']==leave_id),None)
            if not lv:raise KeyError("Leave request not found")
            if lv['status']!='Pending':raise ValueError("Leave request has already been decided")
            if status not in ('Approved','Rejected'):raise ValueError("Invalid decision")
            lv.update(status=status,decided_by=by,decided_at=iso())
            if status=='Approved' and lv['from_date']<=now().date().isoformat()<=lv['to_date']:
                for c in self.crew[lv['depot']]:
                    if c['id']==lv['crew_id']:c.update(leave_status='Approved',attendance='Leave')
                now_m=now().hour*60+now().minute
                for t in self.trips.values():
                    if t['sched_dep_min']<now_m or t['status'] in ('Completed','Cancelled'):continue
                    for role in ('driver','conductor'):
                        if t.get(role+'_id')==lv['crew_id']:t[role+'_id']=None;t[role]='Unassigned';t['status']='Scheduled'
                self._rebuild_blocks()
            self._audit(by,'depot','leave_'+status.lower(),lv['id'],lv['reason']);self._emit_ws('crew',lv)
            return copy.deepcopy(lv)
