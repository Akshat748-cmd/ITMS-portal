"use client";
import ResponsiveTable from "@/components/ResponsiveTable";

import { useState } from "react";
import clsx from "clsx";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Calendar, Download, FileSpreadsheet, Leaf, Printer } from "lucide-react";
import { Btn, Card, PageHead, Pill, Stat, td, th } from "@/components/ui";
import { API, CHART_TIP, Kpis, inr, num, send } from "@/lib/api";
import { useLive, usePoll } from "@/lib/live";

type SummaryRes = {
  kpis: Kpis;
  briefing: { bullets: string[]; top_route: string; worst_route: string };
  esg: {
    ebus_count: number; ebus_km: number; diesel_km: number; diesel_avoided_l: number;
    co2_saved_kg: number; trees_equivalent: number; co2_per_pax_kg: number;
    by_depot: { depot: string; name: string; ebus_km: number; co2_saved_kg: number }[];
  };
  profitability: { profitable_count: number; loss_making_count: number; total_profit: number; total_cost: number };
  concessions: { gross_value: number; claimable_forgone: number; net_collected: number; misuse_flags: number };
  compliance: { compliance_pct: number; non_compliant: number };
  contracts: { payable_today: number; penalties_today: number };
  schedules: { id: string; kind: string; frequency: string; recipients: string; active: boolean; status?: string }[];
};

const REPORTS = [
  { kind: "concessions", title: "Concession Claim Ledger", desc: "Issued-ticket discounts for the selected month" },
  { kind: "compliance", title: "AIS-140 Device Evidence", desc: "Certificate, telemetry and simulated test status" },
  { kind: "crew_hours", title: "Crew Duty Hours", desc: "Scheduled hours, weekly totals and overtime" },
  { kind: "headway", title: "Headway Interventions", desc: "Route/time-band operator action records" },
  { kind: "ops", title: "Daily Operations KPI Summary", desc: "Punctuality, active buses, load factor & alert SLAs" },
  { kind: "profitability", title: "Route Profitability & EPKM", desc: "Cost/km, EPKM, corridor P&L & rationalization tags" },
  { kind: "gcc", title: "GCC Operator Settlement Ledger", desc: "Billable km vs dead km, penalties & net payable" },
  { kind: "leakage", title: "Revenue Protection & APC Audit", desc: "Conductor risk scores & passenger count deltas" },
  { kind: "esg", title: "PM e-Bus Carbon & ESG Statement", desc: "E-bus km, diesel displaced & net CO₂ avoided" },
] as const;

export default function ReportsPage() {
  const { region, role } = useLive();
  const [data, reload] = usePoll<SummaryRes>(`/api/reports/summary?state=${region}`, 10000);
  const [tab, setTab] = useState<"md" | "esg">("md");
  const [email, setEmail] = useState("director-ops@msrtc-demo.in");
  const [repKind, setRepKind] = useState("ops");
  const [freq, setFreq] = useState("Daily 07:30 IST");
  const [note, setNote] = useState("");
  const [period, setPeriod] = useState("");

  async function saveSchedule(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    try { await send("/api/reports/schedules", { kind: repKind, frequency: freq, recipients: email });
    setNote("Schedule saved as inactive. Email delivery requires provider configuration.");
    reload(); } catch (e) { setNote(e instanceof Error ? e.message : "Could not save schedule"); }
  }

  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="Executive MIS & sustainability"
        title="MD summary, exports & ESG."
        sub="Unified management KPIs, filterable CSV/print-PDF reports, and PM e-Drive carbon accounting across every state."
        right={
          <div className="flex flex-wrap gap-2">
            <Btn onClick={() => setTab("md")} tone={tab === "md" ? "primary" : "default"}>Executive Reports (#25)</Btn>
            <Btn onClick={() => setTab("esg")} tone={tab === "esg" ? "primary" : "default"}><Leaf size={14} /> Carbon &amp; ESG (#14)</Btn>
          </div>
        }
      />

      {note && <div className="rounded-xl bg-blue-50 px-4 py-2 text-[12.5px] font-medium text-blue-700">{note}</div>}

      {tab === "md" && data && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-5 sm:gap-4">
            <Stat label="Fleet OTP" tone="ok" value={`${data.kpis.on_time_pct}%`} sub={`${data.kpis.in_service}/${data.kpis.buses} active`} />
            <Stat label="Net revenue today" value={inr(data.kpis.revenue_today)} sub={`${data.kpis.digital_pct}% digital`} />
            <Stat label="Net corridor P&L" tone={data.profitability.total_profit >= 0 ? "ok" : "warn"} value={inr(data.profitability.total_profit)} sub={`${data.profitability.profitable_count} profitable routes`} />
            <Stat label="State claim forgone" tone="info" value={inr(data.concessions.claimable_forgone)} sub="Reimbursement total" />
            <Stat label="AIS-140 compliance" tone={data.compliance.compliance_pct >= 95 ? "ok" : "warn"} value={`${data.compliance.compliance_pct}%`} sub={`${data.compliance.non_compliant} attention needed`} />
          </div>

          <Card title="Automated daily executive brief (#12)">
            <ul className="space-y-2 text-[13px] text-slate-700">
              {data.briefing.bullets.map((b, i) => <li key={i} className="flex items-start gap-2"><span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-blue-600 shrink-0" />{b}</li>)}
            </ul>
          </Card>

          <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
            <label className="flex flex-wrap items-center gap-3 text-sm">Claim / settlement month (blank = current)<input type="month" value={period} onChange={(e) => setPeriod(e.target.value)} className="min-h-10 rounded-lg border p-2" /></label>
          <Card title="Downloadable report library" subtitle="Instant CSV feeds & browser print-to-PDF snapshots" pad={false}>
              <div className="divide-y divide-slate-900/[0.04]">
                {REPORTS.map((r) => (
                  <div key={r.kind} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                    <div>
                      <div className="font-semibold text-[13.5px] text-slate-900"><FileSpreadsheet size={14} className="inline mr-1.5 text-blue-600" />{r.title}</div>
                      <div className="text-[12px] text-slate-500">{r.desc}</div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <a href={`${API}/api/reports/export?kind=${r.kind}&demo_role=${role}&state=${region}${period ? `&period=${period}` : ""}`} download
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-blue-600 px-3 text-[12px] font-medium text-white hover:bg-blue-700">
                        <Download size={12} /> CSV
                      </a>
                      <a href={`${API}/api/reports/document?kind=${r.kind}&demo_role=${role}&state=${region}${period ? `&period=${period}` : ""}&format=xlsx`} className="inline-flex min-h-9 items-center rounded-lg border px-3 text-xs">Excel</a>
                      <a href={`${API}/api/reports/document?kind=${r.kind}&demo_role=${role}&state=${region}${period ? `&period=${period}` : ""}`} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center rounded-lg border px-3 text-xs"><Printer size={12} /> Print PDF</a>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card title="Scheduled email delivery (stub)" subtitle="Configure automated daily/monthly management digests">
              <form onSubmit={saveSchedule} className="space-y-2.5 mb-4">
                <select value={repKind} onChange={(e) => setRepKind(e.target.value)} className="min-h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-[12.5px] text-slate-900">
                  {REPORTS.map((r) => <option key={r.kind} value={r.kind}>{r.title}</option>)}
                </select>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input value={freq} onChange={(e) => setFreq(e.target.value)} className="min-h-9 rounded-xl border border-slate-200 bg-white px-3 text-[12.5px] text-slate-900" />
                  <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="min-h-9 rounded-xl border border-slate-200 bg-white px-3 text-[12.5px] text-slate-900" />
                </div>
                <Btn type="submit" tone="primary" className="w-full"><Calendar size={13} /> Save digest schedule</Btn>
              </form>
              <ul className="space-y-1.5 text-[12px]">
                {data.schedules.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50/90 px-3 py-1.5">
                    <span><strong className="uppercase">{s.kind}</strong> · {s.frequency} · {s.recipients}</span>
                    <Pill tone={s.active ? "ok" : "warn"}>{s.active ? "Active" : "Awaiting provider"}</Pill>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      )}

      {tab === "esg" && data && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
            <Stat label="Net CO₂ avoided today" tone="ok" value={`${num(data.esg.co2_saved_kg)} kg`} sub={`E-bus km: ${num(data.esg.ebus_km)} km`} />
            <Stat label="Diesel displaced" tone="info" value={`${num(data.esg.diesel_avoided_l)} L`} sub={`${data.esg.ebus_count} electric buses active`} />
            <Stat label="Trees planted eq." tone="ok" value={num(data.esg.trees_equivalent)} sub="Annualized sink equivalent" />
            <Stat label="Emissions / passenger" value={`${data.esg.co2_per_pax_kg} kg`} sub="Includes simulated grid mix" />
          </div>

          <Card title="CO₂ avoided by electric bus depot (kg)" subtitle="Derived from live e-bus km minus regional grid emission baseline">
            <div className="h-56">
              <ResponsiveContainer>
                <BarChart data={data.esg.by_depot}>
                  <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: "#64748b", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "#64748b", fontSize: 11 }} axisLine={false} tickLine={false} unit=" kg" width={60} />
                  <Tooltip {...CHART_TIP} />
                  <Bar dataKey="co2_saved_kg" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-4 overflow-x-auto">
              <ResponsiveTable className="w-full">
                <thead className="border-b border-slate-900/[0.06]">
                  <tr><th className={th}>Depot</th><th className={th}>E-bus km</th><th className={th}>Net CO₂ avoided</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-900/[0.04]">
                  {data.esg.by_depot.map((d) => (
                    <tr key={d.depot}>
                      <td className={clsx(td, "font-semibold text-slate-900")}>{d.name}</td>
                      <td className={clsx(td, "tabular")}>{num(d.ebus_km)} km</td>
                      <td className={clsx(td, "tabular font-semibold text-emerald-600")}>{num(d.co2_saved_kg)} kg</td>
                    </tr>
                  ))}
                </tbody>
              </ResponsiveTable>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
