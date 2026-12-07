"""Shared scheduling, ledger and lifecycle invariants used by all feature engines."""
from __future__ import annotations
import copy
from datetime import datetime

class RulesMixin:
    def _trip_overlap(self, a, b, turnaround=5):
        return a['sched_dep_min'] < b['sched_arr_min'] + turnaround and b['sched_dep_min'] < a['sched_arr_min'] + turnaround

    def _bus_conflicts(self, bus_id, trip, exclude=None):
        return [t for t in self.trips.values() if t['id'] != exclude and t['bus_id'] == bus_id and t['status'] != 'Cancelled' and self._trip_overlap(t, trip)]

    def _crew_conflicts(self, crew_id, trip, exclude=None):
        return [t for t in self.trips.values() if t['id'] != exclude and t['status'] != 'Cancelled' and crew_id in (t.get('driver_id'), t.get('conductor_id')) and self._trip_overlap(t, trip, 0)]

    def _crew_hours(self, crew_id, exclude=None):
        return sum((t['sched_arr_min']-t['sched_dep_min'])/60 for t in self.trips.values() if t['id'] != exclude and t['status'] != 'Cancelled' and crew_id in (t.get('driver_id'), t.get('conductor_id')))

    def _rebuild_blocks(self):
        blocks = {}
        for t in self.trips.values():
            if t['status'] == 'Cancelled': continue
            bid=f"BLK-{t['bus_id']}-{'AM' if t['sched_dep_min']<810 else 'PM'}"
            t['block_id']=bid
            blocks.setdefault(bid,{'id':bid,'bus_id':t['bus_id'],'route':t['route'],'depot':t['depot'],'shift':'Morning' if t['sched_dep_min']<810 else 'Evening','driver':t.get('driver'),'driver_id':t.get('driver_id'),'conductor':t.get('conductor'),'conductor_id':t.get('conductor_id')})
        self.duty_blocks=blocks

    def _ticket_rows(self, state='ALL', period=None):
        rows=list(getattr(self,'ticket_index',{}).values())
        if not rows: rows=list(self.tickets)
        return [t for t in rows if (state=='ALL' or t['state']==state) and (not period or t['ts'].startswith(period)) and t.get('payment_status','paid')=='paid']

    def _matching_broadcasts(self, state, route=None, stop=None, channel=None):
        from sim import now
        ts=now()
        return [copy.deepcopy(b) for b in self.broadcasts if b['active'] and (state=='ALL' or b['state'] in (state,'ALL')) and datetime.fromisoformat(b['starts_at'])<=ts<datetime.fromisoformat(b['ends_at']) and (not channel or channel in b['channels']) and (not route or not b['routes'] or route in b['routes']) and (not stop or not b['stops'] or stop in b['stops'])]

    def _lifecycle_sweep(self):
        from sim import now,iso
        cur=now()
        for b in self.broadcasts:
            if b['active'] and datetime.fromisoformat(b['ends_at'])<=cur:
                b['active']=False;self._emit_ws('broadcast',b)
        for g in self.grievances:
            if g['status']!='Resolved' and datetime.fromisoformat(g['sla_due'])<cur and not g.get('escalated_at'):
                g['escalated_at']=iso();g['escalation_owner']='Depot Grievance Lead'
                self._audit('System','system','grievance_escalated',g['id'],'Resolution deadline exceeded')
        for a in self.alerts:
            if a['status']=='closed':continue
            for step in a.get('sop',{}).get('steps',[]):
                elapsed=(cur-datetime.fromisoformat(a['ts'])).total_seconds()
                if not step['done'] and elapsed>step['sla_sec'] and not step.get('escalated_at'):
                    step['escalated_at']=iso();a['timeline'].append({'ts':iso(),'action':'SOP escalation','by':'System','note':f"Overdue step {step['order']}: assigned to duty supervisor (internal demo notification)"})
                    self._emit_ws('alert',a)
        for leave in getattr(self,'leave_requests',[]):
            if leave['status']=='Approved' and leave['from_date']<=cur.date().isoformat()<=leave['to_date']:
                for c in self.crew.get(leave['depot'],[]):
                    if c['id']==leave['crew_id']:c['leave_status']='Approved';c['attendance']='Leave'
