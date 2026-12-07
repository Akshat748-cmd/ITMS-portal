"""Report-specific CSV/HTML/XLSX generation and explicit delivery outbox."""
import csv,io,html,zipfile
from datetime import datetime
from xml.sax.saxutils import escape
KINDS=('ops','gcc','leakage','profitability','esg','concessions','compliance','crew_hours','headway','inventory','briefing')

def report_csv(sim,kind,state,period=None):
    if kind not in KINDS:raise ValueError('Unknown report kind')
    out=io.StringIO();w=csv.writer(out)
    if kind=='gcc' and period:
        from datetime import date
        date.fromisoformat(period+'-01' if len(period)==7 else period)
        w.writerow(['operator','period','billable_km','gross_inr','penalties_inr','net_payable_inr','status'])
        for c in sim.contracts.values():
            if state not in ('ALL',c['state']):continue
            bill=sim._compute_gcc_bill_obj(c,period)
            if bill:w.writerow([bill['operator'],bill['period'],bill['billable_km'],bill['gross_amount'],bill['penalties']['total'],bill['net_payable'],'Recorded preview'])
    elif kind=='concessions':
        w.writerow(['scheme','period','passengers','gross','discount','net'])
        for r in sim.get_concessions(state,period)['schemes']:w.writerow([r['name'],period or 'current month',r['tickets_pax'],r['gross'],r['forgone'],r['net']])
    elif kind=='compliance':
        w.writerow(['bus','depot','certificate_expiry','packet_rate_s','compliant','reasons'])
        for r in sim.get_compliance(state)['devices']:w.writerow([r['bus_id'],r['depot'],r['cert_expiry'],r['packet_rate_s'],r['compliant'],'; '.join(r['reasons'])])
    elif kind=='crew_hours':
        w.writerow(['depot','crew','scheduled_hours','weekly_total','overtime'])
        for d in sim.depots.values():
            if state not in ('ALL',d['state']):continue
            for r in sim.get_crew_planner(d['code'])['hours_report']:w.writerow([d['code'],r['name'],r['scheduled_hours'],r['weekly_total'],r['overtime']])
    elif kind=='inventory':
        w.writerow(['depot','sku','part','quantity','reorder','unit_cost'])
        for d,parts in sim.parts.items():
            if state not in ('ALL',sim.depots[d]['state']):continue
            for p in parts:w.writerow([d,p['sku'],p['name'],p['qty'],p['reorder'],p['unit_cost']])
    elif kind=='headway':
        w.writerow(['date','route','bus','action','instruction','operator'])
        for a in sim.bunching_actions:
            if state in ('ALL',a['state']):w.writerow([a['ts'],a['route'],a['bus_id'],a['kind'],a['instruction'],a['by']])
    elif kind=='briefing':
        w.writerow(['section','summary']);b=sim.get_briefing(state)
        for row in b['bullets']:w.writerow([b.get('period','live'),row])
    else:return sim.export_report_csv(kind,state)
    return out.getvalue()

def report_html(kind,state,csv_text):
    rows=list(csv.reader(io.StringIO(csv_text)));head=rows[0] if rows else [];body=rows[1:]
    return '<!doctype html><html><head><meta charset="utf-8"><title>Cygnex '+html.escape(kind)+'</title><style>body{font:14px system-ui;color:#23344d;margin:36px}table{border-collapse:collapse;width:100%;font-size:12px}td,th{border:1px solid #dbe3ef;padding:9px;text-align:left}th{background:#edf3fc}h1{font-size:24px}@media print{button{display:none}tr{break-inside:avoid}}</style></head><body><button onclick="print()">Print / Save PDF</button><h1>Cygnex '+html.escape(kind.replace('_',' ').title())+'</h1><p>'+html.escape(state)+' · Selected report only · Simulated operational data</p><table><thead><tr>'+''.join('<th>'+html.escape(c)+'</th>' for c in head)+'</tr></thead><tbody>'+''.join('<tr>'+''.join('<td>'+html.escape(c)+'</td>' for c in r)+'</tr>' for r in body)+'</tbody></table></body></html>'

def report_xlsx(csv_text):
    buf=io.BytesIO();rows=list(csv.reader(io.StringIO(csv_text)))
    with zipfile.ZipFile(buf,'w',zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>')
        z.writestr('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')
        z.writestr('xl/workbook.xml','<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Report" sheetId="1" r:id="rId1"/></sheets></workbook>')
        z.writestr('xl/_rels/workbook.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>')
        xml='<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'
        for i,row in enumerate(rows,1):
            xml+=f'<row r="{i}">'
            for j,v in enumerate(row,1):
                col='';n=j
                while n:n,r=divmod(n-1,26);col=chr(65+r)+col
                xml+=f'<c r="{col}{i}" t="inlineStr"><is><t xml:space="preserve">{escape(v)}</t></is></c>'
            xml+='</row>'
        z.writestr('xl/worksheets/sheet1.xml',xml+'</sheetData></worksheet>')
    return buf.getvalue()
