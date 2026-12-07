"""Prototype persona authorization. The selector is deliberately switchable, not authentication.
Replace the asserted demo role with a verified server session before production use.
"""
import re
from starlette.responses import JSONResponse

ROLES=frozenset(('operator','depot','planner','commuter'))
STAFF=frozenset(('operator','depot','planner'))
PUBLIC_GET=(r'/api/health',r'/api/regions',r'/api/routes',r'/api/stops',r'/api/eta/[^/]+',r'/api/weather',r'/api/broadcasts',r'/api/track/[^/]+')
READ_RULES=(
 (r'/api/overview|/api/revenue|/api/safety|/api/inspectors|/api/concessions(?:/export)?',{'operator'}),
 (r'/api/buses(?:/[^/]+)?|/api/depots',STAFF),
 (r'/api/alerts(?:/[^/]+/sop)?|/api/replay/(?:window|frame)',{'operator'}),
 (r'/api/compliance(?:/export)?',{'operator','depot'}),
 (r'/api/depots/[^/]+(?:/(?:charging|stores|predictive))?|/api/crew/[^/]+(?:/(?:spares|workspace))?|/api/jobcards',{'depot'}),
 (r'/api/grievances',{'operator','depot'}),
 (r'/api/planning(?:/(?:profitability|demand-heatmap|forecast))?|/api/events|/api/contracts',{'planner'}),
 (r'/api/bunching',{'operator','planner'}),
 (r'/api/reports/(?:summary|export|document)|/api/briefing',{'operator','planner'}),
 (r'/api/audit',STAFF),
 (r'/api/lost-found',{'commuter','depot'}),
 (r'/api/wallet/[^/]+',{'commuter'}),
 (r'/api/passenger/assist-pings/[^/]+',{'depot'}),
)
WRITE_RULES=(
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
 def __init__(self,app):self.app=app
 async def __call__(self,scope,receive,send):
  if scope['type']!='http' or not scope['path'].startswith('/api/') or scope['method']=='OPTIONS':
   return await self.app(scope,receive,send)
  from urllib.parse import parse_qs
  headers=dict(scope.get('headers',[]));raw=headers.get(b'x-demo-role')
  query=parse_qs(scope.get('query_string',b'').decode())
  role=raw.decode() if raw else query.get('demo_role',['commuter'])[0] if scope['method']=='GET' and scope['path'] in EXPORT_PATHS else 'commuter'
  if role not in ROLES:
   return await JSONResponse({'detail':'Unknown demo role'},status_code=403)(scope,receive,send)
  scope.setdefault('state',{})['demo_role']=role
  if role not in allowed_roles(scope['method'],scope['path']):
   return await JSONResponse({'detail':f'Access denied: {role} cannot perform this action','role':role},status_code=403)(scope,receive,send)
  return await self.app(scope,receive,send)
