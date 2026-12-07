"""Phase D domain engine: #26 Profitability, #27 Heatmap, #10 Forecast, #28 What-If,
#23 Weather, #17 Accessibility, #19 Lost & Found, #20 NCMC Wallet, #12 Briefing, #14 ESG, #25 Reports.
"""
from __future__ import annotations

import copy
import csv
import io
from typing import Any, Dict, List, Optional

from phase_a import _fmt_hhmm
from phase_d_data import ESG_CONSTANTS, PASS_CATALOG, WEATHER_ZONES
from seed import CAPACITY


class PhaseDMixin:
    """Mixin composed into Sim implementing all 11 Phase D features under self._lock."""

    def _init_phase_d(self):
        from sim import iso
        self.weather_zones: List[dict] = copy.deepcopy(WEATHER_ZONES)
        self.assist_pings: List[dict] = []
        self.assist_seq = 100
        self.lost_found: List[dict] = []
        self.lf_seq = 500
        self.wallets: Dict[str, dict] = {
            "NCMC-4401": {
                "card_id": "NCMC-4401", "holder": "Ananya Kulkarni", "balance": 640,
                "active_pass": {"id": "PASS-MO", "name": "Monthly Unlimited Pass", "valid_till": "2026-12-31"},
                "status": "Active",
                "txns": [
                    {"ts": iso(), "kind": "Top-up (UPI)", "amount": 500},
                    {"ts": iso(), "kind": "Ticket Debited (MH-01)", "amount": -65},
                ],
            }
        }
        self.report_schedules: List[dict] = [
            {"id": "SCH-1", "kind": "ops", "frequency": "Daily 07:30 IST", "recipients": "md-ops@msrtc-demo.in", "active": False, "status": "Awaiting email provider configuration"},
            {"id": "SCH-2", "kind": "concessions", "frequency": "Monthly 1st 09:00 IST", "recipients": "accounts@msrtc-demo.in", "active": False, "status": "Awaiting email provider configuration"},
        ]

        # Accessibility flag on buses (#17)
        for b in self.buses.values():
            b["accessible"] = b["cls"] == "E-bus" or (b["cls"] == "AC Seater" and self.r.random() < 0.7) or self.r.random() < 0.25

        # Seed 2 sample Lost & Found items (#19)
        self.lost_found.extend([
            {"id": "LF-501", "ts": iso(), "kind": "Found", "state": "MH", "depot": "MH-SWG", "route": "MH-04",
             "bus_id": "MH-04-01", "item": "Black leather laptop backpack", "contact": "Conductor Desk", "status": "In Depot Custody", "matched_id": None},
            {"id": "LF-502", "ts": iso(), "kind": "Lost", "state": "MH", "depot": "MH-MUM", "route": "MH-01",
             "bus_id": "MH-01-01", "item": "Blue umbrella & specs case", "contact": "98201-44120", "status": "Open", "matched_id": None},
        ])

    # ------------------------------------------------------------------ #26 Route Profitability
    def get_profitability(self, state: str) -> dict:
        with self._lock:
            rev = self.revenue(state)
            cost_rate = {"Ordinary": 48.0, "Semi-luxury": 54.0, "AC Seater": 61.0, "E-bus": 43.0}
            rows = []
            for r in rev["routes"]:
                c_km = cost_rate.get(r["cls"], 52.0)
                route_buses={b["id"] for b in self.buses.values() if b["route"]==r["route"]}
                part_cost=sum(j.get("parts_cost",0) for j in self.jobcards if j["bus_id"] in route_buses)
                energy_cost=sum(slot.get("cost_inr",0) for p in self.charging_plans.values() for slot in p["slots"] if slot["bus_id"] in route_buses)
                est_cost = round(r["km"] * c_km + part_cost + energy_cost)
                profit = round(r["revenue"] - est_cost)
                margin = round(profit / max(1, r["revenue"]) * 100, 1)
                epkm = r["epkm"]
                if profit > 0 and r["pax"] >= 180:
                    rec, quad = "Add Peak Trips", "Star Corridor"
                elif profit > 0:
                    rec, quad = "Maintain", "Cash Cow"
                elif r["pax"] >= 180:
                    rec, quad = "Optimize Fleet / E-bus", "High Demand / Low Margin"
                else:
                    rec, quad = "Trim Off-Peak / Rationalize", "Underperforming"
                rows.append({**r, "cost_per_km": c_km, "est_cost": est_cost, "profit": profit,
                             "margin_pct": margin, "quadrant": quad, "recommendation": rec})
            return {
                "routes": rows,
                "summary": {
                    "profitable_count": sum(1 for x in rows if x["profit"] >= 0),
                    "loss_making_count": sum(1 for x in rows if x["profit"] < 0),
                    "total_profit": sum(x["profit"] for x in rows),
                    "total_cost": sum(x["est_cost"] for x in rows),
                },
            }

    # ------------------------------------------------------------------ #27 Bus-Stop Demand Heatmap
    def get_demand_heatmap(self,state,band='all',passenger_type=None):
        with self._lock:
            weights={};ods={}
            for t in self._ticket_rows(state):
                h=int(t['ts'][11:13])
                if band=='peak' and not (7<=h<11 or 17<=h<20):continue
                if passenger_type and t.get('concession_id','GEN')!=passenger_type:continue
                fid,tid=t.get('from_id'),t.get('to_id')
                if not fid or not tid:continue
                weights[fid]=weights.get(fid,0)+t['pax'];key=(fid,tid,t['route'])
                row=ods.setdefault(key,{'from':t['from'],'to':t['to'],'route':t['route'],'pax':0,'revenue':0});row['pax']+=t['pax'];row['revenue']+=t['amount']
            points=[{'id':sid,'name':self.stops[sid]['name'],'lat':self.stops[sid]['lat'],'lng':self.stops[sid]['lng'],'boardings':w} for sid,w in weights.items()]
            return {'stops':sorted(points,key=lambda x:-x['boardings']),'top_od':sorted(ods.values(),key=lambda x:-x['pax'])[:15]}

    # ------------------------------------------------------------------ #10 Demand Forecasting & Extra Trips
    def get_forecast(self, route):
        with self._lock:
            from seed import CAPACITY
            if route not in self.routes:raise KeyError(f'Unknown route: {route}')
            rt=self.routes[route];history=[t for t in self._ticket_rows() if t['route']==route];days={t['ts'][:10] for t in history}
            hourly=[];shortfalls=[]
            for h in range(5,23):
                trips=[t for t in self.trips.values() if t['route']==route and t['status']!='Cancelled' and t['sched_dep_min']//60==h]
                predicted=round(sum(t['pax'] for t in history if int(t['ts'][11:13])==h)/max(1,len(days)))
                seats=len(trips)*CAPACITY[rt['cls']];gap=max(0,predicted-seats)
                hourly.append({'hour':f'{h:02d}:00','predicted':predicted,'capacity':seats,'trips':len(trips),'gap':gap})
                if gap>0:shortfalls.append({'hour':h,'label':f'{h:02d}:00–{h+1:02d}:00','gap_pax':gap,'suggest_trips':min(5,(gap+CAPACITY[rt['cls']]-1)//CAPACITY[rt['cls']])})
            return {'route':route,'hourly':hourly,'shortfalls':shortfalls,'history_days':len(days),'model':'Observed ticket boardings by hour; insufficient history is shown as zero, not an AI prediction'}

    def apply_forecast_trips(self, route, hour, count, by="Network Planner"):
        with self._lock:
            from sim import now
            if route not in self.routes:raise KeyError(f"Unknown route: {route}")
            if not 5<=hour<=22 or not 1<=count<=5:raise ValueError("Invalid extra-trip request")
            rt=self.routes[route];dur=self.timetables[route]['trip_duration_min'];pending=[]
            candidates=[b for b in self.buses.values() if b['route']==route and b['status']!='breakdown' and not b.get('reserve') and not b.get('festival_event')]
            for i in range(count):
                pick=None
                for minute in range(hour*60,(hour+1)*60,5):
                    trial={'sched_dep_min':minute,'sched_arr_min':minute+dur}
                    for b in candidates:
                        busy=self._bus_conflicts(b['id'],trial) or any(p['bus_id']==b['id'] and self._trip_overlap(p,trial) for p in pending)
                        if not busy:pick=(b,minute);break
                    if pick:break
                if not pick:raise ValueError("No conflict-free bus available in this hour; reserve capacity before adding trips")
                b,minute=pick
                t={'id':'pending','bus_id':b['id'],'sched_dep_min':minute,'sched_arr_min':minute+dur}
                for role,key in [('Driver','driver'),('Conductor','conductor')]:
                    c=next((c for c in self.crew[rt['depot']] if c['role']==role and not self._eval_crew_rules(c,route) and not self._crew_conflicts(c['id'],t) and not any(c['id'] in (p.get('driver_id'),p.get('conductor_id')) and self._trip_overlap(p,t,0) for p in pending) and c.get('weekly_hours',0)+self._crew_hours(c['id'])+dur/60<=48),None)
                    if not c:raise ValueError("No rule-eligible crew available for additional trip")
                    t[key]=c['name'];t[key+'_id']=c['id']
                t.update(route=route,state=rt['state'],depot=rt['depot'],dir=1,from_stop=rt['stops'][0],to_stop=rt['stops'][-1],sched_dep=_fmt_hhmm(minute),sched_arr=_fmt_hhmm(minute+dur),act_dep=None,delay_min=0,status='Scheduled',km=rt['length'])
                pending.append(t)
            for t in pending:
                self.trip_seq+=1;t['id']=f'TR-{route}-{self.trip_seq}';self.trips[t['id']]=t
            self._rebuild_blocks();rt['scheduled_trips']+=len(pending)
            self._audit(by,'planner','add_forecast_trips',route,f'Added {count} validated trips')
            self._emit_ws('trip',{'route':route,'state':rt['state']})
            return {'added':copy.deepcopy(pending),'forecast':self.get_forecast(route)}

    # ------------------------------------------------------------------ #28 What-If Simulator
    def simulate_whatif(self,route,delta_buses,peak_headway_min,fare_delta_pct,apply_to_plan=False,by='Network Planner'):
        with self._lock:
            from sim import now
            if route not in self.routes:raise KeyError(f'Unknown route: {route}')
            rt=self.routes[route];pool=[b for b in self.buses.values() if b['route']==route and not b.get('reserve')]
            if len(pool)+delta_buses<1:raise ValueError('At least one bus must remain allocated')
            before={'buses':len(pool),'headway_min':self.timetables[route]['peak_headway_min'],'otp_pct':round(sum(self.adherence(b)=='on_time' for b in pool)/len(pool)*100,1),'avg_load_pct':round(sum(b['occ']/b['capacity'] for b in pool)/len(pool)*100,1),'revenue':round(sum(b['today_revenue'] for b in pool))}
            factor=(len(pool)+delta_buses)/len(pool);after={'buses':len(pool)+delta_buses,'headway_min':peak_headway_min,'otp_pct':min(99,max(0,before['otp_pct']+delta_buses*2)),'avg_load_pct':round(before['avg_load_pct']/factor,1),'revenue':round(before['revenue']*(1+fare_delta_pct/100))}
            if apply_to_plan:
                now_m=now().hour*60+now().minute
                if delta_buses>0:
                    available=[b for b in self.buses.values() if b['depot']==rt['depot'] and (b.get('reserve') or b['route']!=route) and not b.get('festival_event') and b['status']=='depot' and not any(t['bus_id']==b['id'] and t['status']!='Cancelled' and t['sched_arr_min']>now_m for t in self.trips.values())]
                    if len(available)<delta_buses:raise ValueError('Insufficient unreserved depot buses; scenario was not applied')
                    moves=available[:delta_buses]
                else:
                    moves=[b for b in pool if b['status']=='depot' and not b.get('active_trip_id')][:abs(delta_buses)]
                    if len(moves)<abs(delta_buses):raise ValueError('Cannot remove buses currently serving trips')
                attrs=['buses','routes','trips','duty_blocks','timetables','trip_seq','planning_drafts']
                backup={k:copy.deepcopy(getattr(self,k,{})) for k in attrs}
                try:
                    for b in moves:
                        if delta_buses>0:b.update(route=route,reserve=False)
                        else:b['reserve']=True
                    rt['buses']=after['buses'];tt=self.timetables[route]
                    self.generate_timetable(route,tt['first_dep'],tt['last_dep'],peak_headway_min,max(5,round(peak_headway_min*1.5)),by)
                    self.publish_timetable(route,by);self.routes[route]['fare_delta_pct']=fare_delta_pct
                    self._audit(by,'planner','apply_scenario',route,f'Fleet {delta_buses:+d}, fare {fare_delta_pct:+d}%, headway {peak_headway_min}')
                except Exception:
                    for k,v in backup.items():setattr(self,k,v)
                    raise
            return {'route':route,'applied':apply_to_plan,'before':before,'after':after,'model_note':'Illustrative scenario assumptions; not a calibrated forecast'}

    # ------------------------------------------------------------------ #23 Weather & Road Alerts
    def get_weather(self, state: str) -> List[dict]:
        with self._lock:
            out = []
            for z in self.weather_zones:
                if state != "ALL" and z["state"] != state:
                    continue
                affected_buses = sum(1 for b in self.buses.values() if b["route"] in z["routes"] and b["status"] == "running")
                out.append({**copy.deepcopy(z), "affected_buses": affected_buses})
            return out

    def toggle_weather_zone(self, zone_id: str, push_broadcast: bool = False, by: str = "CCC Operator 1") -> dict:
        with self._lock:
            z = next((x for x in self.weather_zones if x["id"] == zone_id), None)
            if not z:
                raise KeyError(f"Unknown weather zone: {zone_id}")
            if not push_broadcast:
                z["active"] = not z["active"]
            else:
                z["active"] = True
                self.publish_broadcast(
                    z["state"], z["routes"], [], ["App", "Stop LED", "Bus PIS", "ETIM"],
                    f"Weather Alert: {z['name']}",
                    f"{z['kind']}. {z['diversion']}",
                    f"हवामान इशारा ({z['name']}): {z['diversion']}",
                    f"मौसम चेतावनी ({z['name']}): {z['diversion']}",
                    duration_min=180, by=by,
                )
            return copy.deepcopy(z)

    # ------------------------------------------------------------------ #17 Accessibility
    def request_assist(self, bus_id: str, stop_id: str, need: str) -> Optional[dict]:
        with self._lock:
            from sim import iso
            b = self.buses.get(bus_id)
            if not b:
                return None
            self.assist_seq += 1
            sname = self.stops[stop_id]["name"] if stop_id in self.stops else stop_id
            ping = {"id": f"AST-{self.assist_seq}", "ts": iso(), "bus_id": bus_id, "route": b["route"],
                    "stop": sname, "need": need, "status": "Sent to Crew"}
            self.assist_pings.insert(0, ping)
            return copy.deepcopy(ping)

    # ------------------------------------------------------------------ #19 Lost & Found
    def get_lost_found(self, state: str) -> List[dict]:
        with self._lock:
            return [copy.deepcopy(x) for x in self.lost_found if state == "ALL" or x["state"] == state]

    def add_lost_found(self, kind, bus_id, item, contact):
        with self._lock:
            from sim import iso,now
            from datetime import datetime
            import re
            b=self.buses.get(bus_id)
            if not b:return None
            self.lf_seq+=1
            rec={'id':f'LF-{self.lf_seq}','ts':iso(),'kind':kind,'state':b['state'],'depot':b['depot'],'route':b['route'],'bus_id':bus_id,'item':item,'contact':contact,'status':'In Depot Custody' if kind=='Found' else 'Open','matched_id':None}
            def tokens(s):return set(re.findall(r'\w+',s.lower()))-{'a','the','and','with','lost','found'}
            words=tokens(item)
            for x in self.lost_found:
                if x['kind']==kind or x['bus_id']!=bus_id or x['status'] not in ('Open','In Depot Custody'):continue
                if abs((now()-datetime.fromisoformat(x['ts'])).total_seconds())>86400:continue
                other=tokens(x['item']);similarity=len(words&other)/max(1,len(words|other))
                if similarity>=0.6:
                    rec.update(status='Potential Match',matched_id=x['id']);x.update(status='Potential Match',matched_id=rec['id']);break
            self.lost_found.insert(0,rec)
            self._audit('Lost & found desk','operator','record_item',rec['id'],'Potential matches require ownership verification before collection')
            return copy.deepcopy(rec)

    # ------------------------------------------------------------------ #20 Passes & NCMC Wallet
    def get_wallet(self, card_id: str) -> dict:
        with self._lock:
            w = self.wallets.get(card_id)
            if not w:
                w = {"card_id": card_id, "holder": "Commuter Card", "balance": 0, "active_pass": None,
                     "status": "Hotlisted" if card_id in self.hotlisted_cards else "Active", "txns": []}
                self.wallets[card_id] = w
            return {**copy.deepcopy(w), "catalog": PASS_CATALOG}

    def wallet_action(self, card_id: str, action: str, amount: int = 200, pass_id: Optional[str] = None) -> dict:
        with self._lock:
            from sim import iso
            w = self.wallets.setdefault(card_id, {
                "card_id": card_id, "holder": "Commuter Card", "balance": 0, "active_pass": None, "status": "Active", "txns": []
            })
            if w["status"]=="Hotlisted" and action!="hotlist":raise ValueError("Hot-listed card cannot be used")
            if action == "hotlist":
                w["status"] = "Hotlisted"
                self.hotlisted_cards.add(card_id)
                w["txns"].insert(0, {"ts": iso(), "kind": "Card Hot-listed (Blocked)", "amount": 0})
                self._audit("Commuter", "commuter", "hotlist_card", card_id, "Card hot-listed across ETIMs")
            elif action == "topup":
                if w["status"] == "Hotlisted":
                    raise ValueError("Hot-listed card cannot be recharged")
                if amount<=0:raise ValueError("Top-up amount must be positive")
                w["balance"] += amount
                w["txns"].insert(0, {"ts": iso(), "kind": "UPI Demo Top-Up", "amount": amount})
            elif action == "buy_pass":
                p = next((x for x in PASS_CATALOG if x["id"] == pass_id), None)
                if not p:
                    raise ValueError("Invalid pass ID")
                if w["balance"] < p["price"]:
                    raise ValueError(f"Insufficient wallet balance (₹{w['balance']} < ₹{p['price']})")
                w["balance"] -= p["price"]
                from sim import now
                from datetime import timedelta
                w["active_pass"] = {"id": p["id"], "name": p["name"], "valid_till": (now().date()+timedelta(days=p["days"])).isoformat()}
                w["txns"].insert(0, {"ts": iso(), "kind": f"Purchased {p['name']}", "amount": -p["price"]})
            else:
                raise ValueError(f"Unsupported wallet action: {action}")
            return self.get_wallet(card_id)

    # ------------------------------------------------------------------ #12 Briefing, #14 ESG & #25 Reports
    def get_briefing(self,state):
        with self._lock:
            from sim import now
            from datetime import timedelta
            period=(now().date()-timedelta(days=1)).isoformat();tickets=self._ticket_rows(state,period);ops=[r for r in self.operation_ledger if r['ts'].startswith(period) and state in ('ALL',r['state'])];alerts=[a for a in self.alerts if a['ts'].startswith(period) and state in ('ALL',a['state'])]
            k=self.kpis(state)
            if not tickets and not ops and not alerts:bullets=[f'No recorded history for {period}. Live KPIs below are current, not a fabricated yesterday summary.']
            else:bullets=[f'{period}: recorded farebox ₹{sum(t["amount"] for t in tickets):,} across {sum(t["pax"] for t in tickets)} passengers.',f'Recorded operated distance {sum(r["km"] for r in ops):.1f} km; {len(alerts)} safety incidents.']
            return {'kpis':k,'period':period,'bullets':bullets,'top_route':'See route report','worst_route':'See route report','top_leak_bus':None,'links':[{'label':'Operations','href':'/reports'},{'label':'Incidents','href':'/safety'}]}

    def get_esg(self,state):
        with self._lock:
            bs=self.in_state(list(self.buses.values()),state);e=[b for b in bs if b['cls']=='E-bus'];d=[b for b in bs if b['cls']!='E-bus'];C=ESG_CONSTANTS
            def calc(km):
                litres=km/C['diesel_km_per_l'];grid=km*C['ebus_kwh_per_km']*C['grid_kg_co2_per_kwh']
                return litres,litres*C['diesel_kg_co2_per_l']-grid,grid
            ekm=sum(b['today_km'] for b in e);dkm=sum(b['today_km'] for b in d);litres,saved,grid=calc(ekm)
            rows=[]
            for code,depot in self.depots.items():
                km=sum(b['today_km'] for b in e if b['depot']==code)
                if km:rows.append({'depot':code,'name':depot['name'],'ebus_km':round(km,1),'co2_saved_kg':round(calc(km)[1],1)})
            routes=[]
            for code,rt in self.routes.items():
                km=sum(b['today_km'] for b in e if b['route']==code)
                if km:routes.append({'route':code,'ebus_km':round(km,1),'co2_saved_kg':round(calc(km)[1],1)})
            paxkm=sum(t.get('km',0)*t['pax'] for t in self._ticket_rows(state));total=dkm/C['diesel_km_per_l']*C['diesel_kg_co2_per_l']+grid
            return {'ebus_count':len(e),'ebus_km':round(ekm,1),'diesel_km':round(dkm,1),'diesel_avoided_l':round(litres,1),'co2_saved_kg':round(sum(r['co2_saved_kg'] for r in rows),1),'trees_equivalent':round(saved/C['kg_co2_per_tree_yr'],1),'co2_per_pax_kg':round(total/max(1,sum(b['today_pax'] for b in bs)),2),'co2_per_passenger_km_kg':round(total/paxkm,4) if paxkm else None,'by_depot':rows,'by_route':routes,'assumptions':copy.deepcopy(C),'period':'Current simulated operating day','note':'Negative net savings are retained; no unsupported green claim'}

    def get_reports_summary(self, state: str) -> dict:
        with self._lock:
            return {
                "kpis": self.kpis(state),
                "briefing": self.get_briefing(state),
                "esg": self.get_esg(state),
                "profitability": self.get_profitability(state)["summary"],
                "concessions": self.get_concessions(state)["summary"],
                "compliance": self.get_compliance(state)["summary"],
                "contracts": self.get_contracts(state)["summary"],
                "schedules": copy.deepcopy(self.report_schedules),
            }

    def export_report_csv(self, kind: str, state: str) -> str:
        with self._lock:
            buf = io.StringIO()
            w = csv.writer(buf)
            if kind == "esg":
                esg = self.get_esg(state)
                w.writerow(["depot", "name", "ebus_km", "co2_saved_kg"])
                for d in esg["by_depot"]:
                    w.writerow([d["depot"], d["name"], d["ebus_km"], d["co2_saved_kg"]])
            elif kind == "profitability":
                prof = self.get_profitability(state)
                w.writerow(["route", "cls", "km", "revenue_inr", "est_cost_inr", "profit_inr", "epkm", "recommendation"])
                for r in prof["routes"]:
                    w.writerow([r["route"], r["cls"], r["km"], r["revenue"], r["est_cost"], r["profit"], r["epkm"], r["recommendation"]])
            elif kind == "gcc":
                gc = self.get_contracts(state)
                w.writerow(["operator", "period", "billable_km", "gross_inr", "penalties_inr", "net_payable_inr", "status"])
                for b in gc["live_cycles"] + gc["bills"]:
                    w.writerow([b["operator"], b["period"], b["billable_km"], b["gross_amount"], b["penalties"]["total"], b["net_payable"], b["status"]])
            elif kind == "leakage":
                ins = self.get_inspectors(state)
                w.writerow(["bus_id", "route", "conductor", "apc", "tickets", "leak_pct", "risk_score", "reasons"])
                for t in ins["targets"]:
                    w.writerow([t["bus_id"], t["route"], t["conductor"], t["apc"], t["tickets"], t["leak_pct"], t["risk_score"], "; ".join(t["reasons"])])
            else:
                k = self.kpis(state)
                w.writerow(["metric", "value"])
                for key, val in k.items():
                    w.writerow([key, val])
            return buf.getvalue()
