"""Connected prototype journeys, ownership and actual uploaded byte persistence."""
import asyncio,base64,tempfile,unittest
from pathlib import Path
import main
from sim import Sim
from uploads import UploadStore
from test_api import request
PNG=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6ioAAAAASUVORK5CYII=')
class ConnectedTests(unittest.TestCase):
 def setUp(self):
  main.sim=Sim();self.s=main.sim;self.tmp=tempfile.TemporaryDirectory();self.old=main.upload_store;main.upload_store=UploadStore(self.tmp.name)
  self.b=next(b for b in self.s.buses.values() if b['depot']=='MH-SWG' and b['status']=='running');self.r=self.s.routes[self.b['route']]
 def tearDown(self):main.upload_store=self.old;self.tmp.cleanup()
 def call(self,path,method='GET',data=None,role='commuter',query=None):return asyncio.run(request(path,method,data,query,role))
 def upload(self,purpose='grievance',role='commuter'):
  code,f=self.call('/api/uploads','POST',{'name':'../evidence.png','mime':'image/png','data':base64.b64encode(PNG).decode(),'purpose':purpose},role);self.assertEqual(code,200,f);return f
 def test_actual_bytes_persist_and_links_are_signed(self):
  f=self.upload();reopened=UploadStore(self.tmp.name);record=reopened.get(f['id']);self.assertEqual(reopened.path(record).read_bytes(),PNG);self.assertEqual(record['name'],'evidence.png')
  token=reopened.token(f['id']);self.assertTrue(reopened.verify(f['id'],token));self.assertFalse(reopened.verify(f['id'],token+'x'));self.assertFalse(reopened.verify(f['id'],reopened.token(f['id'],1)))
  self.assertEqual(self.call('/api/uploads/'+f['id']+'/content',query={'token':token})[0],200)
  self.assertEqual(self.call('/api/uploads/'+f['id']+'/content',query={'token':'bad'})[0],403)
  self.assertEqual(self.call('/api/uploads/'+f['id'],role='planner')[0],403)
 def test_invalid_files_are_rejected(self):
  for mime,data in [('text/html',b'<script>'),('image/png',b'not a png')]:
   code,_=self.call('/api/uploads','POST',{'name':'bad','mime':mime,'data':base64.b64encode(data).decode(),'purpose':'grievance'});self.assertEqual(code,409)
  self.assertEqual(self.call('/api/uploads','POST',{'name':'image.png','mime':'image/png','data':base64.b64encode(PNG).decode(),'purpose':'breakdown'})[0],403)
 def test_ticket_complaint_staff_reply_same_record(self):
  code,t=self.call('/api/tickets','POST',{'bus_id':self.b['id'],'from_stop':self.r['stops'][0],'to_stop':self.r['stops'][-1],'pax':1,'mode':'UPI','channel':'App QR'});self.assertEqual(code,200,t)
  own=self.call('/api/commuter/tickets')[1]['items'];self.assertEqual(len(own),1);self.assertEqual(own[0]['id'],t['id'])
  f=self.upload();code,g=self.call('/api/grievances','POST',{'bus_id':self.b['id'],'category':'Service','description':'Air conditioning failed','ticket_id':t['id'],'attachment_id':f['id']});self.assertEqual(code,200,g)
  self.assertEqual(self.call('/api/grievances/'+g['id'],'PATCH',{'status':'Resolved','reply':'Crew checked and repaired the AC.'},'depot')[0],200)
  rows=self.call('/api/commuter/complaints')[1]['items'];self.assertEqual(len(rows),1);self.assertEqual(rows[0]['status'],'Resolved');self.assertEqual(rows[0]['attachments'][0]['id'],f['id']);self.assertIn('repaired',rows[0]['reply'])
 def test_depot_scope_and_cross_depot_writes(self):
  other=next(b for b in self.s.buses.values() if b['depot']=='MH-MUM')
  for path in ['/api/depots/MH-MUM','/api/buses/'+other['id'],'/api/crew/MH-MUM']:
   self.assertEqual(self.call(path,role='depot')[0],403,path)
  self.assertEqual(self.call('/api/jobcards','POST',{'bus_id':other['id'],'issue':'Repair','priority':'High'},'depot')[0],403)
  for path in ['/api/buses','/api/jobcards']:
   code,rows=self.call(path,role='depot');self.assertEqual(code,200);self.assertTrue(all(r['depot']=='MH-SWG' for r in rows))
  self.assertEqual(self.call('/api/buses',role='operator',query={'state':'KA'})[0],403)
 def test_uploaded_breakdown_reaches_jobcard_and_incident(self):
  f=self.upload('breakdown','depot');crew=self.s.crew['MH-SWG'][0]
  code,res=self.call('/api/crew/breakdown','POST',{'depot':'MH-SWG','crew_id':crew['id'],'issue':'Brake warning on dashboard','attachment_id':f['id']},'depot');self.assertEqual(code,200,res)
  self.assertEqual(res['alert']['attachments'][0]['id'],f['id']);self.assertEqual(res['jobcard']['attachments'][0]['id'],f['id'])
  self.assertEqual(self.call('/api/uploads/'+f['id'],role='operator')[0],200)
 def test_lost_items_are_private_and_staff_can_match(self):
  code,item=self.call('/api/lost-found','POST',{'kind':'Lost','bus_id':self.b['id'],'item':'Blue travel backpack','contact':'Demo commuter'});self.assertEqual(code,200,item)
  self.assertEqual([r['id'] for r in self.call('/api/lost-found')[1]],[item['id']])
  code,found=self.call('/api/lost-found','POST',{'kind':'Found','bus_id':self.b['id'],'item':'Blue travel backpack','contact':'Depot desk'},'depot');self.assertEqual(code,200,found)
  self.assertEqual(self.call('/api/lost-found')[1][0]['status'],'Potential Match')
if __name__=='__main__':unittest.main()
