"""API boundary tests using ASGI directly, without a running network service."""
import unittest,asyncio,json,sys
from pathlib import Path
from urllib.parse import urlencode
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import main
from sim import Sim
from reporting import KINDS
async def request(path,method='GET',data=None,query=None,role=None):
 from rbac import allowed_roles
 if role is None:role='operator' if 'operator' in allowed_roles(method,path) else next(iter(sorted(allowed_roles(method,path))), 'commuter')
 body=json.dumps(data).encode() if data is not None else b'';msgs=[];sent=False
 async def receive():
  nonlocal sent
  if not sent:sent=True;return {'type':'http.request','body':body,'more_body':False}
  await asyncio.Future()
 async def send(msg):msgs.append(msg)
 scope={'type':'http','asgi':{'version':'3.0','spec_version':'2.4'},'http_version':'1.1','method':method,'scheme':'http','path':path,'raw_path':path.encode(),'query_string':urlencode(query or {}).encode(),'root_path':'','headers':[(b'content-type',b'application/json'),(b'x-demo-role',role.encode())],'client':('127.0.0.1',50000),'server':('testserver',80)}
 try:await asyncio.wait_for(main.app(scope,receive,send),15)
 except Exception as ex:
  if not msgs:return 0,{'error':str(ex)}
 status=next((m['status'] for m in msgs if m['type']=='http.response.start'),0);body=b''.join(m.get('body',b'') for m in msgs if m['type']=='http.response.body')
 try:return status,json.loads(body)
 except Exception:return status,body.decode(errors='replace')

class ApiTests(unittest.TestCase):
 def setUp(self):
  main.sim=Sim();self.s=main.sim;self.b=next(b for b in self.s.buses.values() if b['depot']=='MH-SWG' and b['status']=='running');self.r=self.s.routes[self.b['route']]
 def call(self,*args,**kwargs):return asyncio.run(request(*args,**kwargs))
 def test_read_endpoints(self):
  share=self.s.create_trip_share(self.b['id'],self.r['stops'][0],self.r['stops'][-1]);params={'bus_id':self.b['id'],'alert_id':next(iter(self.s.alerts))['id'],'code':self.b['depot'],'depot_code':self.b['depot'],'stop_id':self.r['stops'][0],'card_id':'NCMC-4401','token':share['token'],'leave_id':next(l['id'] for l in self.s.leave_requests if l['depot']=='MH-SWG')};count=0
  for endpoint in main.app.routes:
   if not getattr(endpoint,'path','').startswith('/api/') or 'GET' not in (getattr(endpoint,'methods',[]) or []):continue
   path=endpoint.path
   if '/uploads/' in path:continue # Signed file routes have dedicated content tests.
   for k,v in params.items():path=path.replace('{'+k+'}',v)
   q={'state':'MH'}
   if path=='/api/planning/comparison':q['route']=self.b['route']
   if 'spares' in path:q['trip_id']=next(t['id'] for t in self.s.trips.values() if t['depot']=='MH-SWG')
   with self.subTest(path=path):self.assertEqual(self.call(path,query=q)[0],200)
   count+=1
  self.assertEqual(count,54)
 def test_ticket_boundary_and_claim_ledger(self):
  payload={'bus_id':self.b['id'],'from_stop':self.r['stops'][0],'to_stop':self.r['stops'][-1],'pax':1,'mode':'App QR'}
  status,t=self.call('/api/tickets','POST',payload,role='operator');self.assertEqual(status,200);self.assertEqual(t['payment_status'],'paid')
  payload.update(concession_id='SR75',age=20,eligibility_confirmed=True);self.assertEqual(self.call('/api/tickets','POST',payload,role='operator')[0],409)
  payload['pax']=0;self.assertEqual(self.call('/api/tickets','POST',payload,role='operator')[0],422)
 def test_leave_decision_http(self):
  c=self.s.crew[self.b['depot']][0];day=__import__('sim').now().date().isoformat();lv=self.s.submit_crew_leave(self.b['depot'],c['id'],day,day,'Personal')
  self.assertEqual(self.call('/api/crew/leave/'+lv['id'],'PATCH',{'status':'Approved'})[0],200);self.assertEqual(c['attendance'],'Leave')
  self.assertEqual(self.call('/api/crew/leave/'+lv['id'],'PATCH',{'status':'Rejected'})[0],409)
 def test_all_report_routes_and_bad_kinds(self):
  for kind in KINDS:
   for fmt in ('html','xlsx'):
    with self.subTest(kind=kind,format=fmt):self.assertEqual(self.call('/api/reports/document',query={'kind':kind,'format':fmt})[0],200)
   self.assertEqual(self.call('/api/reports/export',query={'kind':kind})[0],200)
  self.assertEqual(self.call('/api/reports/document',query={'kind':'invalid'})[0],409)
 def test_email_schedule_truthful(self):
  code,data=self.call('/api/reports/schedules','POST',{'kind':'ops','recipients':'test@example.com'});self.assertEqual(code,200);self.assertFalse(data['active']);self.assertIn('configuration',data['status'])
  self.assertEqual(self.call('/api/reports/schedules','POST',{'kind':'ops','recipients':'invalid'})[0],409)

if __name__=='__main__':unittest.main()
