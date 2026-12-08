"""Connected prototype features. All reads and mutations share Sim's lock."""
import copy,uuid
from datetime import date
CHECKS=('brakes','tyres','lights','cleanliness','safety_equipment','doors')

def inspection_list(sim,depot):
 with sim._lock:return copy.deepcopy([r for r in getattr(sim,'vehicle_inspections',[]) if r['depot']==depot])

def inspect_vehicle(sim,bus_id,checks,notes,attachment=None):
 from sim import iso
 with sim._lock:
  b=sim.buses.get(bus_id)
  if not b:raise KeyError('Unknown vehicle')
  if set(checks)!=set(CHECKS):raise ValueError('Complete all six inspection checks')
  failed=[key for key in CHECKS if not checks[key]]
  if failed and len(notes.strip())<3:raise ValueError('Describe the failed inspection checks')
  existing=[j for j in sim.jobcards if j['bus_id']==bus_id and j['source']=='Pre-dispatch inspection' and j['status']!='Closed']
  if not failed and existing:raise ValueError('Close inspection repair job cards before passing re-inspection')
  record={'id':'INSP-'+uuid.uuid4().hex[:10].upper(),'bus_id':bus_id,'depot':b['depot'],'ts':iso(),'checks':checks,'notes':notes.strip(),'status':'Failed' if failed else 'Passed','failed_checks':failed,'by':'Depot Manager','attachments':[attachment] if attachment else [],'jobcard_id':None}
  if failed:
   job=existing[0] if existing else sim._jobcard(bus_id,'Failed inspection: '+', '.join(failed)+'. '+notes.strip(),'High',source='Pre-dispatch inspection')
   if existing:job['issue']='Failed inspection: '+', '.join(failed)+'. '+notes.strip()
   if attachment and attachment['id'] not in [a['id'] for a in job.get('attachments',[])]:job.setdefault('attachments',[]).append(attachment)
   b['inspection_hold']=True;b['status']='breakdown';b['speed']=0
   record['jobcard_id']=job['id']
  elif b.get('inspection_hold'):
   b['inspection_hold']=False;b['status']='depot';b['active_trip_id']=None
  if not hasattr(sim,'vehicle_inspections'):sim.vehicle_inspections=[]
  sim.vehicle_inspections.insert(0,record)
  sim._audit('Depot Manager','depot','vehicle_inspection',record['id'],f"{bus_id}: {record['status']}")
  return copy.deepcopy(record)

def leave_coverage(sim,leave_id):
 from sim import now
 with sim._lock:
  leave=next((r for r in sim.leave_requests if r['id']==leave_id),None)
  if not leave:raise KeyError('Leave request not found')
  member=next(c for c in sim.crew[leave['depot']] if c['id']==leave['crew_id'])
  def overlaps(other):return other['from_date']<=leave['to_date'] and other['to_date']>=leave['from_date']
  overlapping=[r for r in sim.leave_requests if r['id']!=leave_id and r['depot']==leave['depot'] and r['status']!='Rejected' and overlaps(r)]
  approved={r['crew_id'] for r in overlapping if r['status']=='Approved'}
  candidates=[]
  for c in sim.crew[leave['depot']]:
   if c['id']==member['id'] or c['role']!=member['role'] or c['id'] in approved:continue
   problems=sim._eval_crew_rules(c,member.get('route'))
   if c['licence_expiry']<leave['to_date'] or c.get('medical_expiry',leave['to_date'])<leave['to_date']:problems.append('Documents expire before leave ends')
   if not problems:candidates.append({'id':c['id'],'name':c['name'],'role':c['role'],'current_bus':c.get('bus'),'rest_hours':c.get('rest_hours'),'weekly_hours':c.get('weekly_hours')})
  duties=[copy.deepcopy(t) for t in sim.trips.values() if t['status'] not in ('Cancelled','Completed') and member['id'] in (t.get('driver_id'),t.get('conductor_id'))]
  warnings=[]
  if not candidates:warnings.append('No eligible same-role replacement candidates in this depot')
  if overlapping:warnings.append(f'{len(overlapping)} other leave request(s) overlap these dates')
  today=now().date().isoformat();current=leave['from_date']<=today<=leave['to_date']
  if not current:warnings.append('Future-date estimate: candidates use current checks; revalidate rest, documents and duty conflicts on the leave dates')
  return {'leave_id':leave_id,'crew_name':member['name'],'role':member['role'],'depot':leave['depot'],'from_date':leave['from_date'],'to_date':leave['to_date'],'candidates':candidates,'overlapping':copy.deepcopy(overlapping),'duties':duties,'warnings':warnings,'basis':'Current-day duties' if current else 'Current roster used as a future-date estimate','coverage_status':'Review replacements' if candidates else 'Coverage shortage','automatic_assignment':False}

def compare_plan(sim,route):
 with sim._lock:
  if route not in sim.timetables:raise KeyError('Unknown route')
  current=[copy.deepcopy(t) for t in sim.trips.values() if t['route']==route]
  draft=getattr(sim,'planning_drafts',{}).get(route)
  live_tt=copy.deepcopy(sim.timetables[route])
  def summary(tt,trips):
   rows=[t for t in trips if t['status']!='Cancelled']
   return {'version':tt['version'],'first_dep':tt['first_dep'],'last_dep':tt['last_dep'],'peak_headway_min':tt['peak_headway_min'],'offpeak_headway_min':tt['offpeak_headway_min'],'trips':len(rows),'buses':len({t['bus_id'] for t in rows}),'operating_km':round(sum(t['km'] for t in rows),1)}
  baseline=summary(live_tt,current)
  if not draft:return {'route':route,'has_draft':False,'baseline':baseline,'proposed':None,'delta':None,'changes':[],'stale':False}
  proposed=summary(draft['timetable'],draft['trips']);proposed['version']=live_tt['version']+1
  old={t['id']:t for t in current};new={t['id']:t for t in draft['trips']};changes=[]
  fields=('bus_id','sched_dep','sched_arr','status','driver_id','conductor_id')
  for tid in sorted(old.keys()|new.keys()):
   before=old.get(tid);after=new.get(tid)
   if before and after and all(before.get(k)==after.get(k) for k in fields):continue
   changes.append({'id':tid,'kind':'Added' if not before else 'Removed' if not after else 'Changed','before':{k:before.get(k) for k in ('bus_id','sched_dep','sched_arr','status')} if before else None,'after':{k:after.get(k) for k in ('bus_id','sched_dep','sched_arr','status')} if after else None})
  stale=live_tt['version']!=draft['base_version'] or sim.trip_seq!=draft['base_trip_seq'] or current!=draft['base_trips']
  return {'route':route,'has_draft':True,'baseline':baseline,'proposed':proposed,'delta':{k:round(proposed[k]-baseline[k],1) for k in ('trips','buses','operating_km','peak_headway_min','offpeak_headway_min')},'changes':changes,'stale':stale}
