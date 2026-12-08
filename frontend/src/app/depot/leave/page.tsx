"use client";
import LeaveCoverage from "@/components/LeaveCoverage";
import {useState} from 'react';
import Link from 'next/link';
import {ArrowRight, Check, X, CalendarClock, Search} from 'lucide-react';
import {Btn, Card, PageHead, Pill, Stat} from '@/components/ui';
import {send} from '@/lib/api';
import {usePoll} from '@/lib/live';
type Request={id:string;name:string;crew_id:string;from_date:string;to_date:string;reason:string;status:'Pending'|'Approved'|'Rejected';decided_by?:string};
type Workspace={leave_requests:Request[];members:{id:string;name:string;role:string;attendance:string}[]};
const FILTERS=['Pending','Approved','Rejected','All'] as const;
export default function LeaveApprovals(){
 const [data,reload,error]=usePoll<Workspace>('/api/crew/MH-SWG',5000);
 const [coverage,setCoverage]=useState<string|null>(null);
 const [filter,setFilter]=useState<(typeof FILTERS)[number]>('Pending');const [query,setQuery]=useState('');const [busy,setBusy]=useState<string|null>(null);const [notice,setNotice]=useState('');const [failure,setFailure]=useState('');
 const requests=data?.leave_requests??[];
 const visible=requests.filter(row=>(filter==='All'||row.status===filter)&&`${row.name} ${row.id} ${row.reason}`.toLowerCase().includes(query.toLowerCase()));
 async function decide(row:Request,status:'Approved'|'Rejected'){
  setBusy(row.id);setFailure('');setNotice('');
  try{await send(`/api/crew/leave/${row.id}`,{status,by:'Swargate Depot Manager'},'PATCH');setNotice(`${row.name}’s request ${status.toLowerCase()}. The crew roster will reflect the decision for the leave dates.`);reload();}catch(e){setFailure(e instanceof Error?e.message:'Decision could not be saved.');}finally{setBusy(null);}
 }
 return <div className="space-y-6"><PageHead eyebrow="DEPOT · PEOPLE DESK" title="Leave approval desk" sub="Review leave dates and reasons, approve or reject pending requests, and track every decision for Swargate depot." right={<Link href="/depot/crew" className="workspace-action secondary">Open crew roster <ArrowRight size={16}/></Link>}/>
 <div className="grid gap-4 sm:grid-cols-3">{(['Pending','Approved','Rejected'] as const).map(status=><Stat key={status} label={`${status} requests`} value={String(requests.filter(r=>r.status===status).length)} sub={status==='Pending'?'Awaiting your decision':'Decision history'}/>)}</div>
 {(failure||error)&&<p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{failure||error}</p>}{notice&&<p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700">{notice}</p>}
 <Card title="Leave requests" subtitle="Decisions update the same staff records used for duty eligibility."><div className="leave-toolbar"><div role="tablist" aria-label="Leave request status" className="flex flex-wrap gap-2">{FILTERS.map(status=><button key={status} role="tab" aria-selected={filter===status} onClick={()=>setFilter(status)} className={`leave-filter ${filter===status?'selected':''}`}>{status} <span>{status==='All'?requests.length:requests.filter(r=>r.status===status).length}</span></button>)}</div><label className="leave-search"><Search size={16}/><input aria-label="Search leave requests" placeholder="Search staff or reason" value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
 <div className="space-y-4">{visible.map(row=><article key={row.id} className="leave-request"><div className="leave-request-copy"><div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold text-slate-900">{row.name}</h2><Pill tone={row.status==='Pending'?'warn':row.status==='Approved'?'ok':'bad'}>{row.status}</Pill></div><p className="mt-1 text-xs text-slate-500">{row.id} · {data?.members.find(m=>m.id===row.crew_id)?.role??'Crew member'}</p><div className="mt-4 flex items-center gap-2 text-sm text-slate-700"><CalendarClock size={16}/><span>{row.from_date} — {row.to_date}</span></div><p className="mt-3 text-sm leading-relaxed text-slate-600">{row.reason}</p></div><div className="leave-request-actions"><Btn disabled={busy!==null} onClick={()=>setCoverage(coverage===row.id?null:row.id)}>{coverage===row.id?'Hide coverage':'Preview coverage'}</Btn>{row.status==='Pending'?<><Btn tone="primary" disabled={busy!==null} onClick={()=>decide(row,'Approved')}><Check size={16}/>{busy===row.id?'Saving decision…':'Approve leave'}</Btn><Btn disabled={busy!==null} onClick={()=>decide(row,'Rejected')}><X size={16}/>Reject request</Btn></>:<p className="text-xs text-slate-500">Decision recorded{row.decided_by?` by ${row.decided_by}`:''}</p>}</div>{coverage===row.id&&<div className="w-full"><LeaveCoverage id={row.id}/></div>}</article>)}{!data&&!error&&<p role="status" className="p-6 text-sm text-slate-500">Loading leave requests…</p>}{data&&visible.length===0&&<div className="workspace-empty"><CalendarClock size={28}/><h2>No {filter==='All'?'matching':filter.toLowerCase()} requests</h2><p>{query?'Try another search.':'New staff leave requests will appear here.'}</p></div>}</div></Card></div>;
}
