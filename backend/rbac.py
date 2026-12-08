"""Prototype persona authorization. The selector is deliberately switchable, not authentication.
Replace the asserted demo role with a verified server session before production use.
"""
import re
from starlette.responses import JSONResponse

ROLES=frozenset(('operator','depot','planner','commuter'))
STAFF=frozenset(('operator','depot','planner'))
PUBLIC_GET=(r'/api/uploads/[a-f0-9]{32}/content',r'/api/health',r'/api/regions',r'/api/routes',r'/api/stops',r'/api/eta/[^/]+',r'/api/weather',r'/api/broadcasts',r'/api/track/[^/]+')
READ_RULES=(
 (r'/api/crew/leave/[^/]+/coverage|/api/depots/[^/]+/inspections',{'depot'}),
 (r'/api/planning/comparison',{'planner'}),
 (r'/api/uploads/[a-f0-9]{32}', {'operator','depot','commuter'}),
 (r'/api/commuter/.*', {'commuter'}),
 (r'/api/overview|/api/revenue|/api/safety|/api/inspectors|/api/concessions(?:/export)?',{'operator'}),
 (r'/api/buses(?:/[^/]+)?|/api/depots',STAFF),
 (r'/api/alerts(?:/[^/]+/sop)?|/api/replay/(?:window|frame)',{'operator'}),
 (r'/api/compliance(?:/export)?',{'operator','depot'}),
 (r'/api/depots/[^/]+(?:/(?:charging|stores|predictive|report))?|/api/crew/[^/]+(?:/(?:spares|workspace))?|/api/jobcards',{'depot'}),
 (r'/api/grievances',{'operator','depot'}),
 (r'/api/planning(?:/(?:profitability|demand-heatmap|forecast))?|/api/events|/api/contracts',{'planner'}),
 (r'/api/bunching',{'operator','planner'}),
 (r'/api/reports/(?:summary|export|document)|/api/briefing',{'operator','planner'}),
 (r'/api/audit',{'operator','planner'}),
 (r'/api/lost-found',{'commuter','depot'}),
 (r'/api/wallet/[^/]+',{'commuter'}),
 (r'/api/passenger/assist-pings/[^/]+',{'depot'}),
)
WRITE_RULES=(
 (r'/api/depots/[^/]+/inspections',{'depot'}),
 (r'/api/uploads', {'operator','depot','commuter'}),
 (r'/api/jobcards', {'operator','depot'}),
 (r'/api/buses/[^/]+/trigger|/api/alerts/[^/]+/(?:action|sop/[^/]+)|/api/inspectors/logs|/api/concessions/schemes/[^/]+|/api/broadcasts(?:/[^/]+)?|/api/weather/[^/]+/toggle',{'operator'}),
 (r'/api/jobcards(?:/[^/]+)?|/api/crew(?:/.*)?|/api/depots/[^/]+/(?:charging/optimize|stores/(?:issue|indent)|predictive/jobcard)',{'depot'}),
 (r'/api/planning(?:/.*)?|/api/contracts/bills(?:/[^/]+)?|/api/events/[^/]+/(?:allocate|bookings)',{'planner'}),
 (r'/api/compliance/[^/]+/panic-test',{'operator','depot'}),
 (r'/api/bunching/action',{'operator','planner'}),
 (r'/api/grievances/[^/]+',{'operator','depot'}),
 (r'/api/grievances|/api/ondc/book|/api/passenger/(?:share-trip|sos|assist)|/api/wallet/[^/]+/action',{'commuter'}),
 (r'/api/tickets',{'operator','commuter'}),
 (r'/api/tickets/validate',{'operator','depot'}),
 (r'/api/lost-found',{'depot','commuter'}),
 (r'/api/reports/schedules',{'operator','planner'}),
)
EXPORT_PATHS={'/api/reports/export','/api/reports/document','/api/concessions/export','/api/compliance/export'}

def allowed_roles(method,path):
 path=path.rstrip('/')
 if method=='GET' and any(re.fullmatch(p,path) for p in PUBLIC_GET):return ROLES
 for pattern,roles in READ_RULES if method in ('GET','HEAD') else WRITE_RULES:
  if re.fullmatch(pattern,path):return frozenset(roles)
 return frozenset()

class DemoRBACMiddleware:
 def __init__(self,app,sim_provider=None):self.app=app;self.sim_provider=sim_provider
 async def __call__(self,scope,receive,send):
  if scope['type']!='http' or not scope['path'].startswith('/api/') or scope['method']=='OPTIONS':
   return await self.app(scope,receive,send)
  from urllib.parse import parse_qs
  headers=dict(scope.get('headers',[]));raw=headers.get(b'x-demo-role')
  query=parse_qs(scope.get('query_string',b'').decode())
  role=raw.decode() if raw else query.get('demo_role',['commuter'])[0] if scope['method']=='GET' and (scope['path'] in EXPORT_PATHS or scope['path'].startswith('/api/depots/') and scope['path'].endswith('/report')) else 'commuter'
  if role not in ROLES:
   return await JSONResponse({'detail':'Unknown demo role'},status_code=403)(scope,receive,send)
  scope.setdefault('state',{})['demo_role']=role
  if role not in allowed_roles(scope['method'],scope['path']):
   return await JSONResponse({'detail':f'Access denied: {role} cannot perform this action','role':role},status_code=403)(scope,receive,send)
  from scope_rules import current_scope,scope_error
  body={};buffer=None
  if role in STAFF and scope['method'] not in ('GET','HEAD') and b'application/json' in headers.get(b'content-type',b''):
   chunks=[]
   while True:
    message=await receive();chunks.append(message.get('body',b''))
    if sum(map(len,chunks))>12*1024*1024:return await JSONResponse({'detail':'Request too large'},status_code=413)(scope,receive,send)
    if not message.get('more_body'):break
   buffer=b''.join(chunks)
   try:body=__import__('json').loads(buffer)
   except (ValueError,TypeError):body={}
   if not isinstance(body,dict):body={}
  if self.sim_provider:
   error=scope_error(self.sim_provider(),role,scope['path'],query,body)
   if error:return await JSONResponse({'detail':error},status_code=403)(scope,receive,send)
  original_receive=receive
  if buffer is not None:
   sent=False
   async def replay():
    nonlocal sent
    if not sent:sent=True;return {'type':'http.request','body':buffer,'more_body':False}
    return await original_receive()
   receive=replay
  token=current_scope.set({'role':role})
  try:return await self.app(scope,receive,send)
  finally:current_scope.reset(token)
