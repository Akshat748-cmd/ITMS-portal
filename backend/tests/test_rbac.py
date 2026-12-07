"""Demo persona authorization checks. Roles are selected, not authenticated identities."""
import unittest,asyncio
from test_api import request
from rbac import allowed_roles

class RBACTests(unittest.TestCase):
 def test_read_matrix(self):
  expectations={'/api/revenue':{'operator'},'/api/planning':{'planner'},'/api/crew/MH-SWG':{'depot'},'/api/wallet/NCMC-4401':{'commuter'},'/api/compliance':{'operator','depot'}}
  for path,roles in expectations.items():
   for role in ('operator','depot','planner','commuter'):
    with self.subTest(path=path,role=role):
     code,_=asyncio.run(request(path,role=role));self.assertEqual(code==200,role in roles)
 def test_every_role_rejected_from_other_role_mutations(self):
  actions={'/api/planning/publish':{'planner'},'/api/crew/allot':{'depot'},'/api/broadcasts':{'operator'},'/api/wallet/NCMC-4401/action':{'commuter'}}
  for path,roles in actions.items():
   for role in ('operator','depot','planner','commuter'):
    code,_=asyncio.run(request(path,'POST',{},role=role))
    self.assertEqual(code,422 if role in roles else 403,(path,role,code))
 def test_invalid_role_and_query_cannot_escalate_mutation(self):
  self.assertEqual(asyncio.run(request('/api/planning','GET',role='admin'))[0],403)
  self.assertEqual(asyncio.run(request('/api/planning/publish','POST',{},query={'demo_role':'planner'},role='commuter'))[0],403)
 def test_export_role_policy(self):
  self.assertEqual(asyncio.run(request('/api/reports/document',query={'kind':'ops'},role='commuter'))[0],403)
  self.assertEqual(asyncio.run(request('/api/reports/document',query={'kind':'ops'},role='planner'))[0],200)
 def test_commuter_cannot_issue_etim_cash(self):
  code,_=asyncio.run(request('/api/tickets','POST',{'bus_id':'MH-01-01','from_stop':'X','to_stop':'Y','mode':'Cash','channel':'ETIM'},role='commuter'))
  self.assertEqual(code,403)
 def test_unknown_api_default_denies(self):
  self.assertEqual(allowed_roles('POST','/api/new-admin-feature'),frozenset())

if __name__=='__main__':unittest.main()
