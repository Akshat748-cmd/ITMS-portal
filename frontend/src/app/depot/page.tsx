"use client";
import { AttachmentView, type Attachment } from "@/components/AttachmentUpload";
import ResponsiveTable from "@/components/ResponsiveTable";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BatteryCharging, CheckCircle2, Package, Plus, ShieldAlert, UserCheck, Users, Wrench, X, Zap } from "lucide-react";
import { AdhBadge, Btn, Card, PageHead, Pill, Stat, td, th } from "@/components/ui";
import { CHART_TIP, Depot, get, inr, istDate, istDateTime, num, send } from "@/lib/api";
import { useLive, usePoll } from "@/lib/live";

type CrewDetail = {
  id: string; name: string; role: string; bus: string; route: string; shift: string;
  attendance: string; breath: string; licence_expiry: string; medical_expiry?: string;
  overtime_h: number; rest_hours?: number; weekly_hours?: number; leave_status?: string;
  home_km?: number; skills?: string[]; violations?: string[]; eligible?: boolean;
};

type CrewTrip = {
  id: string; route: string; bus_id: string; driver: string; conductor: string;
  sched_dep: string; sched_arr: string; status: string;
};

type CrewPlannerRes = {
  depot: string;
  members: CrewDetail[];
  leave_requests?: { id: string; name: string; from_date: string; to_date: string; reason: string; status: string }[];
  trips: CrewTrip[];
  summary: { total: number; eligible: number; flagged: number; expired_docs: number; rest_or_overtime: number; breath_fail: number; on_leave: number };
};

type ChargingRes = {
  depot: string; ebus_count: number; limit_mw: number;
  chargers: { id: string; rated_kw: number; bus_id: string | null; soc: number | null; status: string; finish_hhmm: string | null }[];
  slots: { bus_id: string; reg: string; soc: number; est_range_km: number; next_duty_km: number; range_alert: boolean; charger_id: string; slot_hour: string; tariff_band: string; cost_inr: number }[];
  load_curve: { hour: string; kw: number; limit_kw: number; band: string }[];
  summary: { peak_cost_inr: number; scheduled_cost_inr: number; savings_inr: number; range_alerts: number; max_load_kw: number; optimized: boolean };
};

type StoresRes = {
  depot: string;
  parts: { sku: string; name: string; component: string; unit_cost: number; reorder: number; qty: number }[];
  indents: { id: string; ts: string; sku: string; name: string; qty: number; est_cost: number; status: string }[];
  summary: { total_skus: number; low_stock: number; stock_value: number };
};

type PredictiveRes = {
  high_risk_count: number; medium_risk_count: number;
  items: {
    bus_id: string; reg: string; route: string; today_km: number;
    health: Record<string, number>; worst_component: string; worst_score: number;
    risk_7d: string; suggested_sku: string; suggested_part: string; in_stock: number; has_jobcard: boolean;
  }[];
};

type Detail = Depot & {
  in_depot: number; breakdown: number; availability: number; km_operated: number; km_scheduled: number; revenue: number;
  epkm: number; cost_per_km: number; mdbf: number;
  crew: CrewDetail[];
  jobcards: { id: string; bus_id: string; reg: string; issue: string; priority: string; status: string; opened: string; source: string; mechanic: string | null; parts_cost?: number; attachments?: Attachment[] }[];
  fuel: { bus: string; type: string; qty: number; efficiency: number; unit: string; anomaly: boolean }[];
  dispatch: { bus: string; reg: string; route: string; driver: string; conductor: string; gate_out: string | null; status: string; adh: string; fuel: string; soc: number | null; devices_ok: boolean }[];
};

const TABS = ["Maintenance", "Stores", "Dispatch", "Crew", "Crew Planner", "Fuel & energy"] as const;
const field = "min-h-10 rounded-xl border border-slate-200/90 bg-white px-3 text-[13px] text-slate-900 outline-none focus:border-blue-500";

export default function DepotPage() {
  const { region } = useLive();
  const pathname=usePathname();
  const sections:Record<string,{tab:(typeof TABS)[number];title:string}>={"/depot/vehicles": {"tab": "Dispatch", "title": "Vehicles & readiness"}, "/depot/dispatch": {"tab": "Dispatch", "title": "Depot dispatch board"}, "/depot/maintenance": {"tab": "Maintenance", "title": "Maintenance workshop"}, "/depot/stores": {"tab": "Stores", "title": "Stores & inventory"}, "/depot/crew": {"tab": "Crew Planner", "title": "Crew & duty roster"}, "/depot/leave": {"tab": "Crew Planner", "title": "Leave approval desk"}, "/depot/energy": {"tab": "Fuel & energy", "title": "Fuel & charging"}};
  const activeSection=sections[pathname];
  const [depots, reloadDepots] = usePoll<Depot[]>(`/api/depots?state=${region}`, 0);
  const [code, setCode] = useState("");
  const [tab, setTab] = useState<(typeof TABS)[number]>(activeSection?.tab ?? "Maintenance");
  const activeCode = depots?.some((x) => x.code === code) ? code : (depots?.[0]?.code ?? "");
  const [d, reload] = usePoll<Detail>(activeCode ? `/api/depots/${activeCode}` : null, 5000);
  const [planner, reloadPlanner] = usePoll<CrewPlannerRes>(activeCode && tab === "Crew Planner" ? `/api/crew/${activeCode}` : null, 8000);
  const [charging, reloadCharging] = usePoll<ChargingRes>(activeCode && tab === "Fuel & energy" ? `/api/depots/${activeCode}/charging` : null, 8000);
  const [stores, reloadStores] = usePoll<StoresRes>(activeCode && tab === "Stores" ? `/api/depots/${activeCode}/stores` : null, 8000);
  const [predictive, reloadPredictive] = usePoll<PredictiveRes>(activeCode && tab === "Maintenance" ? `/api/depots/${activeCode}/predictive` : null, 8000);
  const [showNew, setShowNew] = useState(false);
  const [jc, setJc] = useState({ bus_id: "", issue: "", priority: "Medium" });
  const [issueSku, setIssueSku] = useState("SP-BRK");
  const [issueJc, setIssueJc] = useState("");
  const [issueQty, setIssueQty] = useState(1);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [spareFor, setSpareFor] = useState<string | null>(null);
  const [spares, setSpares] = useState<CrewDetail[]>([]);
  const [overrideReason, setOverrideReason] = useState("");
  const [dates, setDates] = useState<{ today: string; soon: string }>({ today: "", soon: "" });

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const frame = requestAnimationFrame(() => {
      if (q.get("depot")) setCode(q.get("depot")!);
      const tab = activeSection?.tab ?? q.get("tab");
      if (TABS.some(t => t === tab)) setTab(tab as (typeof TABS)[number]);
    });
    return () => cancelAnimationFrame(frame);
  }, [activeSection?.tab]);

  async function autoAllot() {
    if (!activeCode) return;
    setErr("");
    setNote("");
    try {
      const r = await send<{ allotted: number; skipped: number; warnings: string[] }>("/api/crew/allot", { depot: activeCode });
      setNote(`Auto-allotted ${r.allotted} scheduled duties (${r.skipped} skipped due to rules).`);
      reloadPlanner();
      reload();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Auto-allotment failed");
    }
  }

  async function openSpares(tripId: string) {
    if (!activeCode) return;
    setSpareFor(tripId);
    setOverrideReason("");
    try {
      const list = await get<CrewDetail[]>(`/api/crew/${activeCode}/spares?trip_id=${encodeURIComponent(tripId)}&role=Driver`);
      setSpares(list);
    } catch {
      setSpares([]);
    }
  }

  async function assignCrewMember(tripId: string, crewId: string) {
    if (!activeCode) return;
    setErr("");
    try {
      await send("/api/crew/allot", { depot: activeCode, trip_id: tripId, crew_id: crewId, override_reason: overrideReason });
      setSpareFor(null);
      setNote(`Crew member allotted cleanly to ${tripId}.`);
      reloadPlanner();
      reload();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Allotment blocked by rule");
    }
  }

  async function toggleCrewCheck(crewId: string, patch: { breath?: string; leave_status?: string }) {
    if (!activeCode) return;
    setErr("");
    try {
      await send(`/api/crew/${activeCode}/${crewId}`, patch, "PATCH");
      reloadPlanner();
      reload();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Failed to update crew status");
    }
  }

  useEffect(() => {
    const raf = requestAnimationFrame(() => setDates({ today: istDate(0), soon: istDate(30) }));
    return () => cancelAnimationFrame(raf);
  }, []);

  async function addJob(e: React.FormEvent) {
    e.preventDefault();
    if (!jc.bus_id || !jc.issue) return;
    setErr("");
    try {
      await send("/api/jobcards", jc);
      setJc({ ...jc, issue: "" });
      setShowNew(false);
      setTab("Maintenance");
      reload();
      reloadDepots();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Failed to save job card");
    }
  }
  async function setStatus(id: string, status: string) {
    setErr("");
    try {
      await send(`/api/jobcards/${id}`, { status }, "PATCH");
      reload();
      reloadDepots();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Failed to update job card");
    }
  }

  const { today, soon } = dates;
  const openJobs = d?.jobcards.filter((j) => j.status !== "Closed").length ?? 0;

  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="Depot operations"
        title={activeSection?.title ?? "Ready for the road."}
        sub="Keep buses fit, crew organised and resources accounted for—fed live by tracking, ticketing and camera data."
        right={
          <div className="flex w-full flex-col items-stretch gap-2.5 sm:w-auto sm:flex-row sm:items-center">
            <select aria-label="Depot" value={activeCode} onChange={(e) => { setCode(e.target.value); setJc((cur) => ({ ...cur, bus_id: "" })); setErr(""); }} className={clsx(field, "w-full min-w-0 sm:w-auto")}>
              {depots?.map((x) => <option key={x.code} value={x.code}>{x.name} ({x.buses} buses)</option>)}
            </select>
            {(!activeSection || tab === "Maintenance") && <Btn tone="primary" onClick={() => { setShowNew((v) => !v); setTab("Maintenance"); }} className="w-full sm:w-auto">
              {showNew ? <X size={15} /> : <Plus size={15} />}
              {showNew ? "Close form" : "New job card"}
            </Btn>}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
        <Stat label="Service-ready" tone="ok" value={d ? `${d.availability}%` : "—"} sub={d ? `${d.in_service} in service · ${d.in_depot} in depot` : ""} />
        <Stat label="Open job cards" tone={openJobs > 0 ? "warn" : "ok"} value={d ? openJobs : "—"} sub="Tracked to completion" />
        <Stat label="Crew members" value={d ? d.crew.length : "—"} sub="Drivers & conductors rostered" />
        <Stat label="EPKM · Revenue" tone="info" value={d ? `₹${d.epkm}` : "—"} sub={d ? `${inr(d.revenue)} today · Cost ₹${d.cost_per_km}/km` : ""} />
      </div>

      {err && (
        <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-[12.5px] font-medium text-rose-700 ring-1 ring-rose-200/80 slide-in">
          {err}
        </div>
      )}
      {note && (
        <div className="rounded-xl bg-blue-50 px-3.5 py-2.5 text-[12.5px] font-medium text-blue-700 ring-1 ring-blue-200/80 slide-in">
          {note}
        </div>
      )}

      {showNew && (
        <Card title="Create maintenance job card" className="slide-in">
          <form onSubmit={addJob} className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <label className="w-full text-[12px] font-medium text-slate-500 sm:w-auto">Bus
              <select required value={jc.bus_id} onChange={(e) => setJc({ ...jc, bus_id: e.target.value })} className={clsx(field, "mt-1 block w-full sm:w-auto")}>
                <option value="">Select…</option>
                {d?.dispatch.map((x) => <option key={x.bus} value={x.bus}>{x.bus} · {x.reg}</option>)}
              </select>
            </label>
            <label className="w-full text-[12px] font-medium text-slate-500 sm:min-w-64 sm:flex-1">Issue description
              <input required value={jc.issue} onChange={(e) => setJc({ ...jc, issue: e.target.value })}
                placeholder="e.g. Brake pad wear, rear door sensor" className={clsx(field, "mt-1 block w-full")} />
            </label>
            <label className="w-full text-[12px] font-medium text-slate-500 sm:w-auto">Priority
              <select value={jc.priority} onChange={(e) => setJc({ ...jc, priority: e.target.value })} className={clsx(field, "mt-1 block w-full sm:w-auto")}>
                <option>High</option><option>Medium</option><option>Low</option>
              </select>
            </label>
            <Btn type="submit" tone="primary" className="w-full sm:w-auto"><Plus size={15} /> Save job card</Btn>
          </form>
        </Card>
      )}

      <Card
        title={activeSection?.title ?? "Depot workspace"}
        subtitle={d ? `${d.name} · ${num(d.km_operated)} / ${num(d.km_scheduled)} km · MDBF ${num(d.mdbf)} km` : "Loading depot…"}
        pad={false}
      >
        {!activeSection && <div className="flex gap-1 overflow-x-auto whitespace-nowrap border-b border-slate-900/[0.06] px-4 sm:px-5" role="tablist">
          {TABS.map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={clsx("min-h-11 cursor-pointer border-b-2 px-3 text-[13px] font-medium transition-colors",
                tab === t ? "border-blue-600 text-blue-600" : "border-transparent text-slate-500 hover:text-slate-900")}>
              {t}
            </button>
          ))}
        </div>}

        {tab === "Maintenance" && (
          <div className="space-y-5">
            {!!predictive?.items.length && (
              <div className="border-b border-slate-900/[0.06] bg-slate-50/50 p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[13px] font-semibold text-slate-900"><Wrench size={14} className="inline mr-1 text-amber-600" />Predictive 7-day failure risk (#9)</div>
                    <div className="text-[11.5px] text-slate-500">High risk: {predictive.high_risk_count} · Medium: {predictive.medium_risk_count}</div>
                  </div>
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  {predictive.items.slice(0, 6).map((p) => (
                    <div key={p.bus_id} className="glass-soft rounded-xl p-3 space-y-2 text-[12px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">{p.bus_id} · {p.route}</span>
                        <Pill tone={p.risk_7d === "High" ? "bad" : p.risk_7d === "Medium" ? "warn" : "ok"}>{p.risk_7d} risk</Pill>
                      </div>
                      <div className="text-slate-600">
                        Weakest: <strong className="capitalize text-slate-900">{p.worst_component}</strong> ({p.worst_score}/100) · Part: {p.suggested_part} ({p.in_stock} in stores)
                      </div>
                      <Btn
                        tone="primary"
                        disabled={p.has_jobcard}
                        onClick={async () => {
                          setErr("");
                          try {
                            await send(`/api/depots/${activeCode}/predictive/jobcard`, { bus_id: p.bus_id, component: p.worst_component });
                            setNote(`Raised predictive job card & pre-reserved ${p.suggested_sku} for ${p.bus_id}.`);
                            reload();
                            reloadPredictive();
                          } catch (ex) {
                            setErr(ex instanceof Error ? ex.message : "Failed to create predictive job card");
                          }
                        }}
                      >
                        {p.has_jobcard ? "Job card active" : "Auto-raise job card"}
                      </Btn>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <ResponsiveTable className="w-full">
                <thead className="border-b border-slate-900/[0.06]">
                  <tr>
                    <th className={th}>Job card</th><th className={th}>Bus</th><th className={th}>Priority</th>
                    <th className={th}>Parts cost</th><th className={th}>Technician</th><th className={th}>Opened</th><th className={th}>Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/[0.04]">
                  {d?.jobcards.map((j) => (
                    <tr key={j.id} className="hover:bg-slate-900/[0.02]">
                      <td className={td}>
                        <div className="font-semibold text-slate-900">{j.id} <span className="text-[11px] font-normal text-slate-400">({j.source})</span></div>
                        <div className="text-[12px] text-slate-500">{j.issue}</div>{j.attachments?.map(a=><AttachmentView key={a.id} attachment={a}/>)}
                      </td>
                      <td className={td}>{j.bus_id}</td>
                      <td className={td}><Pill tone={j.priority === "High" ? "bad" : j.priority === "Medium" ? "warn" : "mute"}>{j.priority}</Pill></td>
                      <td className={clsx(td, "tabular")}>{j.parts_cost ? inr(j.parts_cost, false) : "—"}</td>
                      <td className={td}>{j.mechanic ?? <span className="text-slate-400">Unassigned</span>}</td>
                      <td className={td}>{istDateTime(j.opened)}</td>
                      <td className={td}>
                        <select aria-label={`Status of ${j.id}`} value={j.status} onChange={(e) => setStatus(j.id, e.target.value)}
                          className={clsx("min-h-8 cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 text-[12px] font-medium outline-none",
                            j.status === "Closed" ? "text-emerald-700" : j.status === "Open" ? "text-amber-700" : "text-blue-700")}>
                          <option>Open</option><option>In progress</option><option>Closed</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </ResponsiveTable>
            </div>
          </div>
        )}

        {tab === "Stores" && (
          <div className="p-4 sm:p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <Pill tone="info"><Package size={12} className="mr-1" />{stores?.summary.total_skus ?? 0} SKUs</Pill>
                <Pill tone={(stores?.summary.low_stock ?? 0) > 0 ? "bad" : "ok"}>Low stock: {stores?.summary.low_stock ?? 0}</Pill>
                <Pill tone="mute">Inventory value: {stores ? inr(stores.summary.stock_value) : "—"}</Pill>
              </div>
            </div>

            <div className="glass-soft rounded-xl p-4 space-y-3">
              <div className="text-[13px] font-semibold text-slate-900">Issue spare part to open job card (#29)</div>
              <div className="flex flex-wrap gap-2 items-center">
                <select value={issueJc || d?.jobcards[0]?.id || ""} onChange={(e) => setIssueJc(e.target.value)} className={field}>
                  {d?.jobcards.map((j) => <option key={j.id} value={j.id}>{j.id} · {j.bus_id} ({j.status})</option>)}
                </select>
                <select value={issueSku} onChange={(e) => setIssueSku(e.target.value)} className={field}>
                  {stores?.parts.map((p) => <option key={p.sku} value={p.sku}>{p.name} ({p.qty} avail)</option>)}
                </select>
                <input type="number" min={1} max={10} value={issueQty} onChange={(e) => setIssueQty(Number(e.target.value))} className={clsx(field, "w-20")} />
                <Btn tone="primary" onClick={async () => {
                  const targetJc = issueJc || d?.jobcards[0]?.id;
                  if (!targetJc) return;
                  setErr("");
                  try {
                    await send(`/api/depots/${activeCode}/stores/issue`, { jobcard_id: targetJc, sku: issueSku, qty: Number(issueQty) });
                    setNote(`Issued ${issueQty}x ${issueSku} to ${targetJc}.`);
                    reloadStores();
                    reload();
                  } catch (ex) {
                    setErr(ex instanceof Error ? ex.message : "Issue failed");
                  }
                }}>Issue part</Btn>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-900/[0.06]">
              <ResponsiveTable className="w-full">
                <thead className="border-b border-slate-900/[0.06]">
                  <tr><th className={th}>SKU</th><th className={th}>Part</th><th className={th}>Unit cost</th><th className={th}>On hand</th><th className={th}>Status</th><th className={th}>Action</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-900/[0.04]">
                  {stores?.parts.map((p) => (
                    <tr key={p.sku}>
                      <td className={clsx(td, "font-mono font-semibold text-slate-900")}>{p.sku}</td>
                      <td className={td}>{p.name}</td>
                      <td className={clsx(td, "tabular")}>{inr(p.unit_cost, false)}</td>
                      <td className={clsx(td, "tabular font-semibold")}>{p.qty} / min {p.reorder}</td>
                      <td className={td}>{p.qty <= p.reorder ? <Pill tone="bad">Reorder</Pill> : <Pill tone="ok">In stock</Pill>}</td>
                      <td className={td}>
                        <Btn onClick={async () => {
                          await send(`/api/depots/${activeCode}/stores/indent`, { sku: p.sku, qty: 10 });
                          setNote(`Submitted Purchase Indent for 10x ${p.name}.`);
                          reloadStores();
                        }}>Indent +10</Btn>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </ResponsiveTable>
            </div>
          </div>
        )}

        {tab === "Dispatch" && (
          <div className="overflow-x-auto">
            <ResponsiveTable className="w-full">
              <thead className="border-b border-slate-900/[0.06]">
                <tr>
                  <th className={th}>Bus</th><th className={th}>Route</th><th className={th}>Driver</th><th className={th}>Conductor</th>
                  <th className={th}>Gate out (RFID)</th><th className={th}>Live status</th><th className={th}>Energy</th><th className={th}>Devices</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/[0.04]">
                {d?.dispatch.map((x) => (
                  <tr key={x.bus} className="hover:bg-slate-900/[0.02]">
                    <td className={td}><div className="font-semibold text-slate-900">{x.bus}</div><div className="text-[11px] text-slate-400">{x.reg}</div></td>
                    <td className={td}>{x.route}</td><td className={td}>{x.driver}</td><td className={td}>{x.conductor}</td>
                    <td className={clsx(td, "font-mono")}>{x.gate_out ?? <span className="text-slate-400">In depot</span>}</td>
                    <td className={td}><AdhBadge adh={x.adh} /></td>
                    <td className={td}>{x.soc !== null ? <span className={x.soc < 25 ? "font-semibold text-amber-600" : ""}>{Math.round(x.soc)}% SoC</span> : x.fuel}</td>
                    <td className={clsx(td, "font-medium", x.devices_ok ? "text-emerald-600" : "text-rose-600")}>{x.devices_ok ? "OK" : "Fault"}</td>
                  </tr>
                ))}
              </tbody>
            </ResponsiveTable>
          </div>
        )}

        {tab === "Crew" && (
          <div className="max-h-[540px] overflow-auto">
            <ResponsiveTable className="w-full">
              <thead className="sticky top-0 bg-white/95 backdrop-blur border-b border-slate-900/[0.06]">
                <tr>
                  <th className={th}>Name</th><th className={th}>Role</th><th className={th}>Bus · route</th><th className={th}>Shift</th>
                  <th className={th}>Biometric</th><th className={th}>Breath test</th><th className={th}>Licence expiry</th><th className={th}>Overtime</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/[0.04]">
                {d?.crew.map((c) => {
                  const exp = !today ? "mute" : c.licence_expiry < today ? "bad" : c.licence_expiry < soon ? "warn" : "mute";
                  return (
                    <tr key={c.id + c.role} className="hover:bg-slate-900/[0.02]">
                      <td className={clsx(td, "font-medium text-slate-900")}>{c.name}</td><td className={td}>{c.role}</td>
                      <td className={td}>{c.bus} · {c.route}</td><td className={clsx(td, "font-mono")}>{c.shift}</td>
                      <td className={td}><Pill tone={c.attendance === "Present" ? "ok" : "mute"}>{c.attendance}</Pill></td>
                      <td className={td}><Pill tone={c.breath === "Pass" ? "ok" : "bad"}>{c.breath}</Pill></td>
                      <td className={td}>{exp === "mute" ? c.licence_expiry : <Pill tone={exp}>{exp === "bad" ? "Expired " : "Due "}{c.licence_expiry}</Pill>}</td>
                      <td className={clsx(td, "tabular")}>{c.overtime_h} h</td>
                    </tr>
                  );
                })}
              </tbody>
            </ResponsiveTable>
          </div>
        )}

        {tab === "Crew Planner" && (
          <div className="p-4 sm:p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <Pill tone="ok"><CheckCircle2 size={12} className="mr-1" /> {planner?.summary.eligible ?? 0} Eligible</Pill>
                <Pill tone={(planner?.summary.flagged ?? 0) > 0 ? "warn" : "ok"}><ShieldAlert size={12} className="mr-1" /> {planner?.summary.flagged ?? 0} Flagged</Pill>
                <Pill tone="mute">Expired docs: {planner?.summary.expired_docs ?? 0}</Pill>
                <Pill tone="mute">Rest/OT: {planner?.summary.rest_or_overtime ?? 0}</Pill>
                <Pill tone="mute">Breath retest: {planner?.summary.breath_fail ?? 0}</Pill>
              </div>
              <Btn tone="primary" onClick={autoAllot}>
                <UserCheck size={14} /> Auto-allot scheduled trips
              </Btn>
            </div>

            {spareFor && (
              <div className="glass-soft rounded-xl p-4 space-y-3 slide-in">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[13px] font-semibold text-slate-900">Ranked spare drivers for trip {spareFor}</div>
                  <button type="button" onClick={() => setSpareFor(null)} className="text-[12px] text-slate-500 hover:text-slate-900 cursor-pointer">Close</button>
                </div>
                <input value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Optional emergency override reason (if assigning flagged staff)…"
                  className={clsx(field, "w-full")} />
                <div className="grid gap-2 sm:grid-cols-2">
                  {spares.map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-900/[0.06] bg-white/80 px-3 py-2 text-[12px]">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{s.name}</div>
                        <div className="text-[11px] text-slate-400">{s.home_km ?? 5} km away · {s.weekly_hours ?? 32}h/wk · Rest {s.rest_hours ?? 12}h</div>
                        {!!s.violations?.length && <div className="text-[11px] text-rose-600">{s.violations.join(", ")}</div>}
                      </div>
                      <Btn onClick={() => assignCrewMember(spareFor, s.id)} tone={s.eligible ? "primary" : "default"}>Assign</Btn>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-900/[0.06] overflow-hidden">
                <div className="border-b border-slate-900/[0.06] bg-slate-50/80 px-3.5 py-2 text-[12px] font-semibold text-slate-700">
                  Upcoming scheduled duties ({planner?.trips.length ?? 0})
                </div>
                <div className="max-h-80 overflow-auto">
                  <ResponsiveTable className="w-full">
                    <thead className="sticky top-0 bg-white/95 border-b border-slate-900/[0.06]">
                      <tr><th className={th}>Trip</th><th className={th}>Time</th><th className={th}>Driver</th><th className={th}>Action</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900/[0.04]">
                      {planner?.trips.map((t) => (
                        <tr key={t.id}>
                          <td className={td}><div className="font-semibold text-slate-900">{t.route}</div><div className="text-[11px] text-slate-400">{t.bus_id}</div></td>
                          <td className={clsx(td, "font-mono")}>{t.sched_dep}–{t.sched_arr}</td>
                          <td className={td}>{t.driver}</td>
                          <td className={td}><Btn onClick={() => openSpares(t.id)}><Users size={12} /> Spare</Btn></td>
                        </tr>
                      ))}
                    </tbody>
                  </ResponsiveTable>
                </div>
              </div>

              <div className="rounded-xl border border-slate-900/[0.06] overflow-hidden">
                <div className="border-b border-slate-900/[0.06] bg-slate-50/80 px-3.5 py-2 text-[12px] font-semibold text-slate-700">
                  Rule eligibility &amp; quick overrides
                </div>
                <div className="max-h-80 overflow-auto">
                  <ResponsiveTable className="w-full">
                    <thead className="sticky top-0 bg-white/95 border-b border-slate-900/[0.06]">
                      <tr><th className={th}>Crew</th><th className={th}>Skills &amp; hours</th><th className={th}>Compliance</th><th className={th}>Update</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900/[0.04]">
                      {planner?.members.map((m) => (
                        <tr key={m.id + m.role}>
                          <td className={td}><div className="font-semibold text-slate-900">{m.name}</div><div className="text-[11px] text-slate-400">{m.role} · Med {m.medical_expiry ?? "—"}</div></td>
                          <td className={td}><div className="text-[11.5px] text-slate-700">{(m.skills ?? []).join(", ")}</div><div className="text-[11px] text-slate-400">Rest {m.rest_hours}h · Wk {m.weekly_hours}h</div></td>
                          <td className={td}>
                            {m.eligible ? <Pill tone="ok">Eligible</Pill> : <div className="space-y-0.5"><Pill tone="bad">Blocked</Pill><div className="text-[10.5px] text-rose-600">{m.violations?.join(", ")}</div></div>}
                          </td>
                          <td className={td}>
                            <div className="flex gap-1">
                              {m.breath !== "Pass" && (
                                <button type="button" onClick={() => toggleCrewCheck(m.id, { breath: "Pass" })}
                                  className="cursor-pointer rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100">
                                  Pass breath
                                </button>
                              )}
                              <button type="button" onClick={() => toggleCrewCheck(m.id, { leave_status: m.leave_status === "None" ? "Sick" : "None" })}
                                className="cursor-pointer rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-200">
                                {m.leave_status === "None" ? "Mark sick" : "Mark fit"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </ResponsiveTable>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === "Fuel & energy" && (
          <div className="space-y-6 p-4 sm:p-5">
            {charging && (
              <div className="space-y-4 border-b border-slate-900/[0.06] pb-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[14.5px] font-semibold text-slate-900"><BatteryCharging size={16} className="inline mr-1.5 text-emerald-600" />Smart E-Bus Charging Scheduler (#13)</div>
                    <div className="text-[12px] text-slate-500">
                      {charging.ebus_count} e-buses · Depot limit {charging.limit_mw} MW · Off-peak tariff 23:00–06:00 (Save {inr(charging.summary.savings_inr)})
                    </div>
                  </div>
                  <Btn tone="primary" onClick={async () => {
                    const res = await send<ChargingRes>(`/api/depots/${activeCode}/charging/optimize`, {});
                    setNote(`Off-peak schedule optimized (${res.summary.savings_inr ? `Saved ₹${res.summary.savings_inr}` : "Ready"}).`);
                    reloadCharging();
                  }}><Zap size={14} /> Optimize off-peak plan</Btn>
                </div>

                {charging.ebus_count > 0 ? (
                  <>
                    <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                      {charging.chargers.slice(0, 8).map((c) => (
                        <div key={c.id} className="glass-soft rounded-xl p-3 text-[12px]">
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-semibold text-slate-900">{c.id} ({c.rated_kw} kW)</span>
                            <Pill tone={c.status === "Charging" ? "ok" : "mute"}>{c.status}</Pill>
                          </div>
                          <div className="mt-1 text-slate-600">{c.bus_id ? `${c.bus_id} · ${Math.round(c.soc ?? 0)}% SoC · Ready ${c.finish_hhmm}` : "Bay available"}</div>
                        </div>
                      ))}
                    </div>

                    <div className="h-44">
                      <ResponsiveContainer>
                        <BarChart data={charging.load_curve}>
                          <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                          <XAxis dataKey="hour" tick={{ fill: "#64748b", fontSize: 10 }} axisLine={false} tickLine={false} />
                          <YAxis tick={{ fill: "#64748b", fontSize: 10 }} axisLine={false} tickLine={false} unit=" kW" width={54} />
                          <Tooltip {...CHART_TIP} />
                          <ReferenceLine y={charging.limit_mw * 1000} stroke="#dc2626" strokeDasharray="4 4" />
                          <Bar dataKey="kw" fill="#10b981" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-slate-900/[0.06]">
                      <ResponsiveTable className="w-full">
                        <thead className="border-b border-slate-900/[0.06]">
                          <tr><th className={th}>E-Bus</th><th className={th}>SoC · Range</th><th className={th}>Next #1 Duty</th><th className={th}>Slot · Tariff</th><th className={th}>Cost</th></tr>
                        </thead>
                        <tbody className="divide-y divide-slate-900/[0.04]">
                          {charging.slots.map((s) => (
                            <tr key={s.bus_id}>
                              <td className={clsx(td, "font-semibold text-slate-900")}>{s.bus_id} ({s.charger_id})</td>
                              <td className={td}>{s.soc}% · {s.est_range_km} km</td>
                              <td className={td}>
                                {s.next_duty_km} km{" "}
                                {s.range_alert && <Pill tone="bad">Range alert</Pill>}
                              </td>
                              <td className={clsx(td, "font-mono")}>{s.slot_hour} · {s.tariff_band}</td>
                              <td className={clsx(td, "tabular font-semibold")}>{inr(s.cost_inr, false)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </ResponsiveTable>
                    </div>
                  </>
                ) : (
                  <div className="text-[12.5px] text-slate-400">No e-buses stationed at this depot yet (grid headroom {charging.limit_mw} MW reserved).</div>
                )}
              </div>
            )}

            <div className="overflow-x-auto">
              <ResponsiveTable className="w-full">
                <thead className="border-b border-slate-900/[0.06]">
                  <tr><th className={th}>Bus</th><th className={th}>Type</th><th className={th}>Dispensed</th><th className={th}>Efficiency</th><th className={th}>Check</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-900/[0.04]">
                  {d?.fuel.map((f) => (
                    <tr key={f.bus} className="hover:bg-slate-900/[0.02]">
                      <td className={clsx(td, "font-semibold text-slate-900")}>{f.bus}</td><td className={td}>{f.type}</td>
                      <td className={clsx(td, "tabular")}>{f.qty} {f.type === "kWh" ? "kWh" : "L"}</td>
                      <td className={clsx(td, "tabular")}>{f.efficiency} {f.unit}</td>
                      <td className={td}>{f.anomaly ? <Pill tone="bad">Low mileage · possible theft</Pill> : <Pill tone="ok">Normal</Pill>}</td>
                    </tr>
                  ))}
                </tbody>
              </ResponsiveTable>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
