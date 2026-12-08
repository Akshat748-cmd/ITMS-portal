"""Inspection safety, scoped coverage and non-mutating plan comparison."""
import asyncio,copy,unittest
import main
from sim import Sim
from feature_extensions import CHECKS,inspect_vehicle,leave_coverage,compare_plan
from test_api import request
class FeatureTests(unittest.TestCase):
 def setUp(self):
  main.sim=Sim();self.s=main.sim;self.b=next(b for b in self.s.buses.values() if b['depot']=='MH-SWG');self.route=self.b['route'];self.checks={k:True for k in CHECKS}
 def call(self,path,method='GET',data=None,role='depot',query=None):return asyncio.run(request(path,method,data,query,role))
 def test_failed_inspection_opens_job_and_holds_until_reinspection(self):
  self.checks['brakes']=False
  code,result=self.call('/api/depots/MH-SWG/inspections','POST',{'bus_id':self.b['id'],'checks':self.checks,'notes':'Brake pressure loss'});self.assertEqual(code,200,result)
  self.assertEqual(result['status'],'Failed');self.assertTrue(self.b['inspection_hold'])
  self.s.tick();self.assertEqual(self.b['status'],'breakdown')
  trip=next(t for t in self.s.trips.values() if t['bus_id']==self.b['id'] and t['status']=='Scheduled')
  with self.assertRaisesRegex(ValueError,'held'):self.s.update_trip(trip['id'],'dispatch')
  self.checks['brakes']=True
  with self.assertRaisesRegex(ValueError,'Close inspection'):inspect_vehicle(self.s,self.b['id'],self.checks,'Retest')
  self.s.update_jobcard(result['jobcard_id'],'Closed');self.assertTrue(self.b['inspection_hold'])
  passed=inspect_vehicle(self.s,self.b['id'],self.checks,'Repair tested');self.assertEqual(passed['status'],'Passed');self.assertFalse(self.b['inspection_hold']);self.assertEqual(self.b['status'],'depot')
 def test_incomplete_or_unexplained_inspection_is_atomic(self):
  count=len(self.s.jobcards)
  with self.assertRaises(ValueError):inspect_vehicle(self.s,self.b['id'],{'brakes':False},'Brake fault')
  self.checks['tyres']=False
  with self.assertRaises(ValueError):inspect_vehicle(self.s,self.b['id'],self.checks,'')
  self.assertEqual(count,len(self.s.jobcards));self.assertFalse(self.b.get('inspection_hold'))
 def test_inspection_role_and_depot_restrictions(self):
  payload={'bus_id':self.b['id'],'checks':self.checks}
  for role in ('operator','planner','commuter'):self.assertEqual(self.call('/api/depots/MH-SWG/inspections','POST',payload,role)[0],403)
  other=next(b for b in self.s.buses.values() if b['depot']=='MH-MUM');payload['bus_id']=other['id']
  self.assertEqual(self.call('/api/depots/MH-SWG/inspections','POST',payload)[0],403)
 def test_repeat_failed_inspection_reuses_open_job(self):
  self.checks['doors']=False
  a=inspect_vehicle(self.s,self.b['id'],self.checks,'Door stuck');b=inspect_vehicle(self.s,self.b['id'],self.checks,'Door still stuck')
  self.assertEqual(a['jobcard_id'],b['jobcard_id'])
 def test_coverage_excludes_approved_overlapping_crew(self):
  target=next(l for l in self.s.leave_requests if l['depot']=='MH-SWG')
  before=leave_coverage(self.s,target['id']);self.assertTrue(before['candidates']);candidate=before['candidates'][0]
  self.s.leave_requests.append({'id':'LV-TEST','depot':'MH-SWG','crew_id':candidate['id'],'name':candidate['name'],'from_date':target['from_date'],'to_date':target['to_date'],'status':'Approved','reason':'Test overlap'})
  after=leave_coverage(self.s,target['id']);self.assertNotIn(candidate['id'],[c['id'] for c in after['candidates']]);self.assertTrue(after['overlapping']);self.assertFalse(after['automatic_assignment'])
  self.assertEqual(target['status'],'Pending')
 def test_coverage_shortage_and_forecast_are_explicit(self):
  target=next(l for l in self.s.leave_requests if l['depot']=='MH-SWG')
  for c in self.s.crew['MH-SWG']:c['licence_expiry']='2000-01-01'
  preview=leave_coverage(self.s,target['id']);self.assertEqual(preview['coverage_status'],'Coverage shortage');self.assertFalse(preview['candidates']);self.assertTrue(preview['warnings'])
  other=self.s.crew['MH-MUM'][0]
  outside=self.s.submit_crew_leave('MH-MUM',other['id'],target['from_date'],target['to_date'],'Cross depot test')
  self.assertEqual(self.call('/api/crew/leave/'+outside['id']+'/coverage')[0],403)
 def test_plan_comparison_reports_real_delta_without_publishing(self):
  baseline=copy.deepcopy(self.s.timetables[self.route]);live=copy.deepcopy(self.s.trips)
  self.assertFalse(compare_plan(self.s,self.route)['has_draft'])
  self.s.generate_timetable(self.route,'05:30','22:30',60,90)
  comparison=compare_plan(self.s,self.route)
  self.assertTrue(comparison['has_draft']);self.assertEqual(comparison['proposed']['version'],baseline['version']+1)
  self.assertEqual(comparison['delta']['trips'],comparison['proposed']['trips']-comparison['baseline']['trips'])
  self.assertEqual(self.s.timetables[self.route],baseline);self.assertEqual(self.s.trips,live);self.assertFalse(comparison['stale'])
  self.s.trip_seq+=1;self.assertTrue(compare_plan(self.s,self.route)['stale'])
 def test_comparison_api_role_and_network(self):
  for role in ('operator','depot','commuter'):self.assertEqual(self.call('/api/planning/comparison',role=role,query={'route':self.route})[0],403)
  self.assertEqual(self.call('/api/planning/comparison',role='planner',query={'route':self.route})[0],200)
  other=next(r for r in self.s.routes.values() if r['state']!='MH')
  self.assertEqual(self.call('/api/planning/comparison',role='planner',query={'route':other['code']})[0],403)
if __name__=='__main__':unittest.main()
