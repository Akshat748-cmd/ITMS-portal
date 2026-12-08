"use client";
import {useState} from 'react';
import PlanComparison from '@/components/PlanComparison';
import {PageHead} from '@/components/ui';
import {useLive,usePoll} from '@/lib/live';
export default function ComparePlans(){const {region}=useLive();const [routes]=usePoll<{code:string;name:string}[]>(`/api/routes?state=${region}`,0);const [route,setRoute]=useState('');const active=route||routes?.[0]?.code||'';return <div className="space-y-6"><PageHead eyebrow="PLANNER · CHANGE REVIEW" title="Review before you publish." sub="Compare the actual live schedule and saved draft, including trips, assigned buses, kilometres and headways." right={<label className="personal-field">Route<select className="module-input" value={active} onChange={e=>setRoute(e.target.value)}>{routes?.map(r=><option key={r.code} value={r.code}>{r.code} · {r.name}</option>)}</select></label>}/><PlanComparison key={active} route={active}/></div>;}
