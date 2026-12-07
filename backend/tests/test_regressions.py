"""Business invariant regressions; no provider credentials or network required."""
import unittest,copy,io,zipfile,sys
from pathlib import Path
from datetime import timedelta
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from sim import Sim,now,iso
from reporting import KINDS,report_csv,report_xlsx,report_html

class RegressionTests(unittest.TestCase):
 def setUp(self):
  self.s=Sim();self.b=next(b for b in self.s.buses.values() if b['state']=='MH' and b['status']=='running');self.r=self.s.routes[self.b['route']]
 def book(self,**kw):return self.s.book_ticket(self.b['id'],self.r['stops'][0],self.r['stops'][-1],kw.pop('mode','App QR'),1,**kw)
 def test_baseline_no_overlapping_buses(self):
  groups={}
  for t in self.s.trips.values():
   if t['status']!='Cancelled':groups.setdefault(t['bus_id'],[]).append(t)
  for ts in groups.values():
   ts.sort(key=lambda t:t['sched_dep_min'])
   for a,b in zip(ts,ts[1:]):self.assertGreaterEqual(b['sched_dep_min'],a['sched_arr_min']+5)
 def test_infeasible_draft_rolls_back(self):
  before=copy.deepcopy(self.s.trips)
  with self.assertRaises(ValueError):self.s.generate_timetable(self.r['code'],'05:30','22:30',5,5)
  self.assertEqual(before,self.s.trips)
 def test_draft_does_not_change_live_then_publish(self):
  before=copy.deepcopy(self.s.trips);code=self.r['code']
  result=self.s.generate_timetable(code,'05:30','22:30',120,120)
  self.assertTrue(result['is_draft']);self.assertEqual(before,self.s.trips)
  self.s.publish_timetable(code);self.assertFalse(self.s.get_planning('MH',code)['is_draft']);self.assertNotEqual(before,self.s.trips)
 def test_sop_rejects_out_of_order(self):
  a=self.s.trigger(self.b['id'],'panic');steps=self.s.get_alert_sop(a['id'])['sop']['steps']
  with self.assertRaises(ValueError):self.s.complete_sop_step(a['id'],steps[-1]['id'],'Tester')
 def test_claim_ledger_exact(self):
  self.book();rows=self.s._ticket_rows('MH',now().strftime('%Y-%m'));c=self.s.get_concessions('MH')
  self.assertEqual(c['summary']['net_collected'],sum(t['amount'] for t in rows))
  self.assertEqual(c['summary']['claimable_forgone'],sum(t.get('discount_amount',0) for t in rows))
  self.assertEqual(self.s.get_concessions('MH','1999-01')['summary']['net_collected'],0)
 def test_concession_requires_card_and_evidence(self):
  self.s.update_concession_scheme('MAHILA',requires_ncmc=True)
  with self.assertRaises(ValueError):self.book(concession_id='MAHILA')
  with self.assertRaises(ValueError):self.book(concession_id='MAHILA',card_id='NCMC-4401')
 def test_qr_single_use_and_expiry(self):
  t=self.book();self.assertTrue(self.s.validate_qr(t['qr'])['valid']);self.assertFalse(self.s.validate_qr(t['qr'])['valid'])
  t=self.book();self.s.ticket_index[t['id']]['expires_at']=iso(now()-timedelta(seconds=1));self.assertFalse(self.s.validate_qr(t['qr'])['valid'])
 def test_wallet_debit_and_blocked_redemption(self):
  balance=self.s.wallets['NCMC-4401']['balance'];t=self.book(mode='NCMC',card_id='NCMC-4401');self.assertEqual(self.s.wallets['NCMC-4401']['balance'],balance-t['amount'])
  self.s.wallet_action('NCMC-4401','hotlist');self.assertFalse(self.s.validate_qr(t['qr'])['valid'])
  with self.assertRaises(ValueError):self.s.wallet_action('NCMC-4401','buy_pass',pass_id='PASS-DAY')
 def test_insufficient_balance_is_atomic(self):
  self.s.wallets['NCMC-4401']['balance']=0;count=len(self.s.ticket_index)
  with self.assertRaises(ValueError):self.book(mode='NCMC',card_id='NCMC-4401')
  self.assertEqual(count,len(self.s.ticket_index))
 def test_pass_validity(self):
  w=self.s.wallet_action('NCMC-4401','buy_pass',pass_id='PASS-DAY');self.assertEqual(w['active_pass']['valid_till'],(now().date()+timedelta(days=1)).isoformat())
 def test_share_expiry(self):
  t=self.s.create_trip_share(self.b['id'],self.r['stops'][0],self.r['stops'][-1]);self.s.trip_shares[t['token']]['expires_at']=iso(now()-timedelta(seconds=1));self.assertIsNone(self.s.get_trip_share(t['token']))
 def test_panic_test_does_not_certify_device(self):
  self.b['vlt']['cert_expiry']='2000-01-01';self.s.test_panic_heartbeat(self.b['id']);self.assertEqual(self.b['vlt']['cert_expiry'],'2000-01-01')
 def test_packet_and_staleness_fail_compliance(self):
  self.b['vlt'].update(packet_rate_s=120,last_packet_ts=iso(now()-timedelta(minutes=5)))
  row=next(r for r in self.s.get_compliance('MH')['devices'] if r['bus_id']==self.b['id']);self.assertFalse(row['compliant']);self.assertIn('Stale telemetry',row['reasons'])
 def test_broadcast_audience_and_expiry(self):
  b=self.s.publish_broadcast('MH',[self.r['code']],[],['App'],'Test','Test','Test','Test')
  self.assertIn(b['id'],[b['id'] for b in self.s.get_broadcasts('ALL',True,self.r['code'],None,'App')['items']])
  self.assertNotIn(b['id'],[b['id'] for b in self.s.get_broadcasts('MH',True,'OTHER',None,'ETIM')['items']])
  next(x for x in self.s.broadcasts if x['id']==b['id'])['ends_at']=iso(now()-timedelta(seconds=1));self.assertNotIn(b['id'],[b['id'] for b in self.s.get_broadcasts('MH')['items']])
 def test_charging_energy_power_and_exclusivity(self):
  for d in self.s.depots:
   p=self.s.optimize_charging(d);by={}
   self.assertLessEqual(p['summary']['max_load_kw'],p['limit_mw']*1000)
   for slot in p['slots']:
    if not slot['scheduled']:continue
    self.assertLessEqual(slot['kwh_needed'],slot['rated_kw']*slot['duration_min']/60*slot['efficiency']+.01)
    qs=set(range(slot['start_quarter'],slot['end_quarter']));used=by.setdefault(slot['charger_id'],set());self.assertFalse(qs&used);used.update(qs)
 def test_esg_reconciles(self):
  e=self.s.get_esg('MH');self.assertAlmostEqual(sum(r['co2_saved_kg'] for r in e['by_depot']),e['co2_saved_kg'],places=1)
 def test_lost_found_unrelated_and_potential(self):
  self.s.lost_found=[];self.s.add_lost_found('Lost',self.b['id'],'Red backpack','A');f=self.s.add_lost_found('Found',self.b['id'],'Gold watch','B');self.assertEqual(f['status'],'In Depot Custody')
  f=self.s.add_lost_found('Found',self.b['id'],'Red backpack','C');self.assertEqual(f['status'],'Potential Match')
 def test_closed_job_cannot_consume_stock(self):
  j=self.s.add_jobcard(self.b['id'],'Test','High');self.s.update_jobcard(j['id'],'Closed');part=self.s.parts[self.b['depot']][0];qty=part['qty']
  with self.assertRaises(ValueError):self.s.issue_part(self.b['depot'],j['id'],part['sku'],1)
  self.assertEqual(qty,part['qty'])
 def test_leave_requires_decision_and_updates_roster(self):
  c=next(c for c in self.s.crew[self.b['depot']] if c['id']==self.b['driver']['id']);before=c['leave_status'];day=now().date().isoformat();lv=self.s.submit_crew_leave(self.b['depot'],c['id'],day,day,'Personal')
  self.assertEqual(before,c['leave_status']);self.s.decide_crew_leave(lv['id'],'Approved');self.assertEqual(c['attendance'],'Leave')
  with self.assertRaises(ValueError):self.s.decide_crew_leave(lv['id'],'Rejected')
 def test_all_report_formats(self):
  for kind in KINDS:
   csv=report_csv(self.s,kind,'MH');self.assertTrue(csv.strip());self.assertIn('<table>',report_html(kind,'MH',csv))
   with zipfile.ZipFile(io.BytesIO(report_xlsx(csv))) as z:self.assertIsNone(z.testzip());self.assertIn('xl/worksheets/sheet1.xml',z.namelist())
 def test_sla_escalates_once(self):
  g=self.s.submit_grievance(self.b['id'],'Skipped Stop','Test');record=next(x for x in self.s.grievances if x['id']==g['id']);record['sla_due']=iso(now()-timedelta(days=1));self.s._lifecycle_sweep();stamp=record['escalated_at'];self.s._lifecycle_sweep();self.assertEqual(stamp,record['escalated_at'])
 def test_forecast_reject_is_atomic(self):
  before=copy.deepcopy(self.s.trips)
  with self.assertRaises(ValueError):self.s.apply_forecast_trips('MH-01',17,100)
  self.assertEqual(before,self.s.trips)
 def test_whatif_reject_is_atomic(self):
  before=copy.deepcopy(self.s.buses)
  with self.assertRaises(ValueError):self.s.simulate_whatif('MH-01',100,18,20,True)
  self.assertEqual(before,self.s.buses)

 def free_route_resources(self):
  for t in self.s.trips.values():
   if t['route']==self.r['code']:t['status']='Cancelled'
  for c in self.s.crew[self.b['depot']]:c.update(licence_expiry='2099-01-01',medical_expiry='2099-01-01',breath='Pass',attendance='Present',leave_status='None',rest_hours=12,weekly_hours=0,skills=['E-bus certified'])
 def test_forecast_success_has_real_crew_and_blocks(self):
  self.free_route_resources();out=self.s.apply_forecast_trips(self.r['code'],17,1);t=out['added'][0];self.assertIn(t['id'],self.s.trips);self.assertTrue(t['driver_id']);self.assertIn(self.s.trips[t['id']]['block_id'],self.s.duty_blocks)
 def test_whatif_success_applies_fare(self):
  self.s.simulate_whatif(self.r['code'],0,120,20,True);self.assertEqual(self.s.routes[self.r['code']]['fare_delta_pct'],20)
 def test_festival_reservation_and_group_duplicate(self):
  e=next(e for e in self.s.events.values() if any(a['depot']==self.b['depot'] for a in e['allocations']));self.free_route_resources();self.b['status']='depot'
  self.s.allocate_festival_resources(e['id'],self.b['depot'],1,2);self.assertEqual(self.b['festival_event'],e['id']);out=self.s.add_festival_booking(e['id'],'Test group',5,'Depot');g=out['group_bookings'][0];self.assertTrue(self.s.validate_qr(g['qr'])['valid']);self.assertFalse(self.s.validate_qr(g['qr'])['valid']);self.assertTrue(e['fraud_checks'])
 def test_gcc_uses_period_ledger(self):
  c=next(c for c in self.s.contracts.values() if self.s._contract_buses(c));b=self.s._contract_buses(c)[0]
  self.s.operation_ledger=[{'ts':'2026-11-02T10:00:00+05:30','bus_id':b['id'],'route':b['route'],'state':b['state'],'km':12,'eligible':True,'vlt_ok':True},{'ts':'2026-12-02T10:00:00+05:30','bus_id':b['id'],'route':b['route'],'state':b['state'],'km':99,'eligible':True,'vlt_ok':True}]
  bill=self.s.generate_gcc_bill(c['id'],'2026-11');self.assertEqual(bill['billable_km'],12);self.assertEqual(bill['net_payable'],bill['gross_amount']-bill['penalties']['total']);self.assertEqual(bill['assured_km'],len(self.s._contract_buses(c))*c['assured_km_day']*30)
 def test_stale_draft_cannot_overwrite_dispatch(self):
  code=self.r['code'];self.s.generate_timetable(code,'05:30','22:30',120,120);t=next(t for t in self.s.trips.values() if t['route']==code);t['status']='Cancelled'
  with self.assertRaises(ValueError):self.s.publish_timetable(code)
 def test_new_wallet_does_not_create_money(self):
  self.assertEqual(self.s.get_wallet('NEW-CARD')['balance'],0)
  with self.assertRaises(ValueError):self.s.wallet_action('NEW-CARD','topup',-100)

 def test_ticks_keep_healthy_telemetry_fresh(self):
  self.b['devices']['vlt']='ok';self.b['vlt'].update(packet_rate_s=10,last_packet_ts=iso(now()-timedelta(minutes=5)))
  for _ in range(3):self.s.tick()
  self.assertLess((now()-__import__('datetime').datetime.fromisoformat(self.b['vlt']['last_packet_ts'])).total_seconds(),10)

if __name__=='__main__':unittest.main()
