"use client";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Bus, Clock3, MapPinned, Radio, ShieldAlert, Ticket, TrendingUp } from "lucide-react";
import { Pill, Btn } from "@/components/ui";
import { Alert, inr, send } from "@/lib/api";
import { useLive, usePoll } from "@/lib/live";
import { useRegionGeo } from "@/lib/useRegionGeo";
import { Action, Feedback, Hero, Metric, Panel, Shortcut } from "./shared";
const FleetMap = dynamic(() => import("@/components/FleetMap"), { ssr: false, loading: () => <div className="workspace-map-loading">Connecting to fleet map…</div> });
export default function OperatorHome() {
  const router = useRouter();
  const { region, regions, buses, kpis, connected } = useLive();
  const { routes, stops, view } = useRegionGeo();
  const [alerts, reload, error] = usePoll<Alert[]>(`/api/alerts?state=${region}&status=open&limit=200`,4000);
  const [message,setMessage] = useState(""); const [failure,setFailure] = useState(""); const [busy,setBusy] = useState("");
  const queue = [...(alerts ?? [])].sort((a,b)=>({critical:0,high:1,medium:2,low:3}[a.severity]-{critical:0,high:1,medium:2,low:3}[b.severity]));
  const critical=queue.filter(a=>a.severity==='critical').length;
  async function acknowledge(a: Alert) { setBusy(a.id);setFailure("");try { await send(`/api/alerts/${a.id}/action`,{action:"ack",by:"CCC Operator",note:"Acknowledged from control room dashboard"});setMessage(`${a.bus_id}: incident acknowledged. Continue the SOP in Safety centre.`);reload(); } catch(e){setFailure(e instanceof Error?e.message:"Could not acknowledge incident");}finally{setBusy("");} }
  return <div className="workspace workspace-operator space-y-5">
    <Hero eyebrow={`CCC OPERATIONS · ${regions.find(r=>r.code===region)?.name ?? region}`} title="Your network. In control." description="A live operating picture, with the decisions that need you next." visual={<div className="operator-signal"><Radio size={38}/><strong>{buses.length}</strong><span>vehicles on your radar</span><Pill tone={connected?"ok":"warn"}>{connected?"Telemetry connected":"Connecting telemetry"}</Pill></div>}><Action href="/fleet">Open dispatch map</Action><Action secondary href="/safety">Incident centre · {queue.length}</Action></Hero>
    <div className="workspace-metrics"><Metric label="On the road" value={kpis?.in_service ?? "—"} detail={`${kpis?.buses ?? "—"} vehicles in the network`} icon={Bus}/><Metric label="On-time running" value={kpis?`${kpis.on_time_pct}%`:"—"} detail={`${kpis?.late ?? "—"} vehicles behind schedule`} icon={Clock3} color="teal" percent={kpis?.on_time_pct}/><Metric label="Critical incidents" value={alerts?critical:"—"} detail="Prioritised for operator response" icon={ShieldAlert} color="rose"/><Metric label="Revenue today" value={kpis?inr(kpis.revenue_today):"—"} detail={`${kpis?.digital_pct ?? "—"}% through digital channels`} icon={Ticket} color="violet"/></div>
    <Feedback error={failure || error} message={message}/>
    <div className="workspace-ops-grid"><section className="workspace-map glass"><div className="workspace-map-caption"><span className="flex items-center gap-2"><span className="live-dot"/>Live network</span><a href="/fleet">Expand map <ArrowRight size={14}/></a></div><FleetMap buses={buses} routes={routes} stops={stops} alerts={queue} center={view.center} zoom={view.zoom} onSelect={id=>router.push(`/fleet?bus=${encodeURIComponent(id)}&drawer=1`)} className="absolute inset-0"/><div className="workspace-map-legend"><span className="live-dot"/> On time <span className="h-2 w-2 rounded-full bg-amber-400"/> Delayed <span className="h-2 w-2 rounded-full bg-rose-500"/> Incident</div></section>
    <Panel eyebrow="RESPONSE DESK" title="Needs your attention" action={<Pill tone={critical?"bad":"ok"}>{critical} critical</Pill>}><div className="workspace-incident-list">{!alerts&&<p className="text-sm text-slate-500">Loading incident queue…</p>}{alerts?.length===0&&<div className="workspace-empty"><ShieldAlert size={28}/><h3>Clear for now</h3><p>New incidents will appear here automatically.</p></div>}{queue.slice(0,4).map(a=><article className="workspace-incident" key={a.id}><div className={`incident-dot ${a.severity}`}/><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><strong>{a.title}</strong><Pill tone={a.severity==='critical'?"bad":"warn"}>{a.severity}</Pill></div><p>{a.bus_id} · {a.route}</p><div className="mt-2 flex gap-2">{a.status==='new'?<Btn disabled={busy===a.id} onClick={()=>acknowledge(a)}>{busy===a.id?"Saving…":"Acknowledge"}</Btn>:<Pill tone="info">{a.status}</Pill>}<a className="workspace-text-link" href="/safety">Open SOP</a></div></div></article>)}</div></Panel></div>
    <div className="workspace-shortcuts"><Shortcut href="/fleet" title="Fleet & dispatch" description="Vehicle positions and headway actions" icon={MapPinned}/><Shortcut href="/ticketing" title="Revenue desk" description="Ticket ledger and reconciliation" icon={TrendingUp} color="teal"/><Shortcut href="/compliance" title="Device readiness" description="Telemetry, certificates and device checks" icon={ShieldAlert} color="violet"/></div>
  </div>;
}
