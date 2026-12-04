"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { Plus, X } from "lucide-react";
import { AdhBadge, Btn, Card, PageHead, Pill, Stat, td, th } from "@/components/ui";
import { Depot, inr, num, send } from "@/lib/api";
import { useLive, usePoll } from "@/lib/live";

type Detail = Depot & {
  in_depot: number; breakdown: number; availability: number; km_operated: number; km_scheduled: number; revenue: number;
  epkm: number; cost_per_km: number; mdbf: number;
  crew: { id: string; name: string; role: string; bus: string; route: string; shift: string; attendance: string; breath: string; licence_expiry: string; overtime_h: number }[];
  jobcards: { id: string; bus_id: string; reg: string; issue: string; priority: string; status: string; opened: string; source: string; mechanic: string | null }[];
  fuel: { bus: string; type: string; qty: number; efficiency: number; unit: string; anomaly: boolean }[];
  dispatch: { bus: string; reg: string; route: string; driver: string; conductor: string; gate_out: string | null; status: string; adh: string; fuel: string; soc: number | null; devices_ok: boolean }[];
};

const TABS = ["Maintenance", "Dispatch", "Crew", "Fuel & energy"] as const;
const field = "min-h-10 rounded-xl border border-slate-200/90 bg-white px-3 text-[13px] text-slate-900 outline-none focus:border-blue-500";

export default function DepotPage() {
  const { region } = useLive();
  const [depots] = usePoll<Depot[]>(`/api/depots?state=${region}`, 0);
  const [code, setCode] = useState("");
  const [tab, setTab] = useState<(typeof TABS)[number]>("Maintenance");
  const [d, reload] = usePoll<Detail>(code ? `/api/depots/${code}` : null, 5000);
  const [showNew, setShowNew] = useState(false);
  const [jc, setJc] = useState({ bus_id: "", issue: "", priority: "Medium" });

  useEffect(() => {
    if (depots?.length && !depots.some((x) => x.code === code)) setCode(depots[0].code);
  }, [depots, code]);

  async function addJob(e: React.FormEvent) {
    e.preventDefault();
    if (!jc.bus_id || !jc.issue) return;
    await send("/api/jobcards", jc);
    setJc({ ...jc, issue: "" });
    setShowNew(false);
    setTab("Maintenance");
    reload();
  }
  async function setStatus(id: string, status: string) {
    await send(`/api/jobcards/${id}`, { status }, "PATCH");
    reload();
  }

  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
  const openJobs = d?.jobcards.filter((j) => j.status !== "Closed").length ?? 0;

  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="Depot operations"
        title="Ready for the road."
        sub="Keep buses fit, crew organised and resources accounted for—fed live by tracking, ticketing and camera data."
        right={
          <div className="flex w-full flex-col items-stretch gap-2.5 sm:w-auto sm:flex-row sm:items-center">
            <select aria-label="Depot" value={code} onChange={(e) => setCode(e.target.value)} className={clsx(field, "w-full min-w-0 sm:w-auto")}>
              {depots?.map((x) => <option key={x.code} value={x.code}>{x.name} ({x.buses} buses)</option>)}
            </select>
            <Btn tone="primary" onClick={() => { setShowNew((v) => !v); setTab("Maintenance"); }} className="w-full sm:w-auto">
              {showNew ? <X size={15} /> : <Plus size={15} />}
              {showNew ? "Close form" : "New job card"}
            </Btn>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 sm:gap-4">
        <Stat label="Service-ready" tone="ok" value={d ? `${d.availability}%` : "—"} sub={d ? `${d.in_service} in service · ${d.in_depot} in depot` : ""} />
        <Stat label="Open job cards" tone={openJobs > 0 ? "warn" : "ok"} value={d ? openJobs : "—"} sub="Tracked to completion" />
        <Stat label="Crew members" value={d ? d.crew.length : "—"} sub="Drivers & conductors rostered" />
        <Stat label="EPKM · Revenue" tone="info" value={d ? `₹${d.epkm}` : "—"} sub={d ? `${inr(d.revenue)} today · Cost ₹${d.cost_per_km}/km` : ""} />
      </div>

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
        title="Depot workspace"
        subtitle={d ? `${d.name} · ${num(d.km_operated)} / ${num(d.km_scheduled)} km · MDBF ${num(d.mdbf)} km` : "Loading depot…"}
        pad={false}
      >
        <div className="flex gap-1 overflow-x-auto whitespace-nowrap border-b border-slate-900/[0.06] px-4 sm:px-5" role="tablist">
          {TABS.map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={clsx("min-h-11 cursor-pointer border-b-2 px-3 text-[13px] font-medium transition-colors",
                tab === t ? "border-blue-600 text-blue-600" : "border-transparent text-slate-500 hover:text-slate-900")}>
              {t}
            </button>
          ))}
        </div>

        {tab === "Maintenance" && (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-slate-900/[0.06]">
                <tr>
                  <th className={th}>Job card</th><th className={th}>Bus</th><th className={th}>Priority</th>
                  <th className={th}>Technician</th><th className={th}>Opened</th><th className={th}>Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/[0.04]">
                {d?.jobcards.map((j) => (
                  <tr key={j.id} className="hover:bg-slate-900/[0.02]">
                    <td className={td}>
                      <div className="font-semibold text-slate-900">{j.id}</div>
                      <div className="text-[12px] text-slate-500">{j.issue}</div>
                    </td>
                    <td className={td}>{j.bus_id}</td>
                    <td className={td}><Pill tone={j.priority === "High" ? "bad" : j.priority === "Medium" ? "warn" : "mute"}>{j.priority}</Pill></td>
                    <td className={td}>{j.mechanic ?? <span className="text-slate-400">Unassigned</span>}</td>
                    <td className={td}>{new Date(j.opened).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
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
            </table>
          </div>
        )}

        {tab === "Dispatch" && (
          <div className="overflow-x-auto">
            <table className="w-full">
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
            </table>
          </div>
        )}

        {tab === "Crew" && (
          <div className="max-h-[540px] overflow-auto">
            <table className="w-full">
              <thead className="sticky top-0 bg-white/95 backdrop-blur border-b border-slate-900/[0.06]">
                <tr>
                  <th className={th}>Name</th><th className={th}>Role</th><th className={th}>Bus · route</th><th className={th}>Shift</th>
                  <th className={th}>Biometric</th><th className={th}>Breath test</th><th className={th}>Licence expiry</th><th className={th}>Overtime</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/[0.04]">
                {d?.crew.map((c) => {
                  const exp = c.licence_expiry < today ? "bad" : c.licence_expiry < soon ? "warn" : "mute";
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
            </table>
          </div>
        )}

        {tab === "Fuel & energy" && (
          <div className="overflow-x-auto">
            <table className="w-full">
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
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
