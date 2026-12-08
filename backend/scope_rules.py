"""Fixed prototype assignments: one Maharashtra network and Swargate depot manager."""
from contextvars import ContextVar
current_scope=ContextVar('itms_scope',default={})
def assigned_depot():return 'MH-SWG' if current_scope.get().get('role')=='depot' else None

def scope_error(sim,role,path,query,body):
 if role not in ('operator','planner','depot'):return None
 parts=path.strip('/').split('/')
 bus_id=body.get('bus_id') or (parts[2] if len(parts)>2 and parts[1] in ('buses','compliance') else None)
 route_id=body.get('route_id') or body.get('route') or query.get('route',[None])[0]
 for record in (sim.buses.get(bus_id),sim.routes.get(route_id)):
  if record and record.get('state') not in (None,'MH'):return 'Record is outside your assigned Maharashtra network'
 if role!='depot':return None
 depot='MH-SWG'
 requested=body.get('depot') or query.get('depot',[None])[0]
 if requested and requested!=depot:return 'This depot is outside your assignment'
 parts=path.strip('/').split('/')
 if len(parts)>2 and parts[1]=='depots' and parts[2]!=depot:return 'This depot is outside your assignment'
 if len(parts)>2 and parts[1]=='crew' and parts[2] in sim.depots and parts[2]!=depot:return 'This crew roster is outside your depot'
 def different(record):return record and record.get('depot')!=depot
 bus_id=body.get('bus_id') or (parts[2] if len(parts)>2 and parts[1] in ('compliance','buses') else None)
 if bus_id and different(sim.buses.get(bus_id)):return 'Vehicle is outside your depot'
 trip_id=body.get('trip_id') or query.get('trip_id',[None])[0]
 if trip_id and different(sim.trips.get(trip_id)):return 'Duty is outside your depot'
 jid=body.get('jobcard_id') or (parts[2] if len(parts)>2 and parts[1]=='jobcards' else None)
 if jid and different(next((j for j in sim.jobcards if j['id']==jid),None)):return 'Job card is outside your depot'
 if len(parts)>3 and parts[1:3]==['crew','leave'] and different(next((l for l in sim.leave_requests if l['id']==parts[3]),None)):return 'Leave request is outside your depot'
 if len(parts)>2 and parts[1]=='grievances' and different(next((g for g in sim.grievances if g['id']==parts[2]),None)):return 'Complaint is outside your depot'
 return None
