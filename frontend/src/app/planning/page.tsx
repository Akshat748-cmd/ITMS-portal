"use client";
import ResponsiveTable from "@/components/ResponsiveTable";

import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { CalendarClock, CheckCircle2, Flame, Play, Plus, Radio, RefreshCw, Repeat, SkipForward, Sliders, TimerReset, TrendingUp, XCircle } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from "recharts";
import FleetMap from "@/components/FleetMap";
import PlanComparison from "@/components/PlanComparison";
import { Btn, Card, PageHead, Pill, Stat, td, th } from "@/components/ui";
import { CHART_TIP, inr, istDateTime, num, send } from "@/lib/api";
import { useLive, usePoll } from "@/lib/live";
import { useRegionGeo } from "@/lib/useRegionGeo";

type Timetable = {
  route: string; first_dep: string; last_dep: string;
  peak_headway_min: number; offpeak_headway_min: number; trip_duration_min: number;
  published_at: string; version: number;
};

type Trip = {
  id: string; block_id: string; route: string; bus_id: string; driver: string; conductor: string;
  dir: number; from_stop: string; to_stop: string; sched_dep: string; sched_arr: string;
  sched_dep_min: number; sched_arr_min: number; act_dep: string | null; delay_min: number; status: string; km: number;
};

type StringlineBus = {
  bus_id: string;
  planned: { t: number; km: number; label: string }[];
  actual: { t: number; km: number }[];
};

type PlanningRes = {
  selected_route: string | null;
  timetable: Timetable | null;
  timetables: Timetable[];
  trips: Trip[];
  route_buses: { id: string; reg: string; cls: string; status: string; driver: string }[];
  route_length: number;
  stringlines: StringlineBus[];
  kpis: { total_trips: number; completed: number; active: number; scheduled: number; delayed: number; cancelled: number; headway_otp_pct: number };
};

type BunchingIssue = {
  id: string; kind: string; severity: string; route: string; lead_bus: string; trail_bus: string;
  stop_id: string; stop_name: string; target_headway_min: number; actual_headway_min: number;
  action_kind: "HOLD" | "EXPRESS_SKIP" | "SHORT_TURN"; duration_min: number;
  recommendation: string; predicted_effect: string; active_instruction: string | null;
};

type BunchingRes = {
  issues: BunchingIssue[];
  recent_actions: { id: string; ts: string; bus_id: string; route: string; kind: string; stop: string; instruction: string; by: string }[];
  summary: { bunched: number; gaps: number; interventions_today: number };
};
type ProfitRes = {
  routes: { route: string; name: string; cls: string; pax: number; km: number; revenue: number; cost_per_km: number; est_cost: number; profit: number; margin_pct: number; epkm: number; quadrant: string; recommendation: string }[];
  summary: { profitable_count: number; loss_making_count: number; total_profit: number };
};
type HeatmapRes = {
  stops: { id: string; name: string; lat: number; lng: number; boardings: number }[];
  top_od: { from: string; to: string; route: string; pax: number; revenue: number }[];
};
type ForecastRes = {
  route: string;
  hourly: { hour: string; predicted: number; capacity: number; trips: number; gap: number }[];
  shortfalls: { hour: number; label: string; gap_pax: number; suggest_trips: number }[];
};
type WhatIfRes = {
  route: string; applied: boolean;
  before: { buses: number; headway_min: number; otp_pct: number; avg_load_pct: number; revenue: number };
  after: { buses: number; headway_min: number; otp_pct: number; avg_load_pct: number; revenue: number };
};

const field = "min-h-10 rounded-xl border border-slate-200/90 bg-white px-3 text-[13px] text-slate-900 outline-none focus:border-blue-500";
const LINE_COLORS = ["#2563eb", "#10b981", "#f59e0b", "#8b5cf6", "#0ea5e9", "#ec4899", "#14b8a6", "#f97316"];

const STATUS_TONE: Record<string, "ok" | "warn" | "bad" | "info" | "mute"> = {
  Completed: "ok", Dispatched: "info", Scheduled: "mute", Delayed: "warn", Cancelled: "bad",
};

export default function PlanningPage() {
  const { region, buses } = useLive();
  const pathname=usePathname();
  const sections:Record<string,{view:typeof tab;title:string}>={"/planning/timetables": {"view": "trips", "title": "Timetable builder"}, "/planning/duties": {"view": "trips", "title": "Vehicle duty blocks"}, "/planning/demand": {"view": "forecast", "title": "Demand & capacity forecast"}, "/planning/scenarios": {"view": "whatif", "title": "What-if scenario studio"}};
  const activeSection=sections[pathname];
  const { routes, view } = useRegionGeo();
  const [routePick, setRoutePick] = useState<string>("");
  const [tab, setTab] = useState<"trips" | "stringline" | "bunching" | "profitability" | "heatmap" | "forecast" | "whatif">("trips");
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const frame = requestAnimationFrame(() => {
      if (q.get("route")) setRoutePick(q.get("route")!);
      const view = activeSection?.view ?? q.get("view");
      if (view && ["trips","stringline","bunching","profitability","heatmap","forecast","whatif"].includes(view)) setTab(view as typeof tab);
    });
    return () => cancelAnimationFrame(frame);
  }, [activeSection?.view]);

  const path = `/api/planning?state=${region}${routePick ? `&route=${encodeURIComponent(routePick)}` : ""}`;
  const [data, reload] = usePoll<PlanningRes>(path, 5000);
  const activeRoute = routePick && data?.timetables.some((t) => t.route === routePick)
    ? routePick
    : (data?.selected_route ?? "");
  const [bunching, reloadBunching] = usePoll<BunchingRes>(`/api/bunching?state=${region}${activeRoute ? `&route=${encodeURIComponent(activeRoute)}` : ""}`, 4000);
  const [prof] = usePoll<ProfitRes>(tab === "profitability" ? `/api/planning/profitability?state=${region}` : null, 10000);
  const [heatBand, setHeatBand] = useState<"all" | "peak">("all");
  const [heatmap] = usePoll<HeatmapRes>(tab === "heatmap" ? `/api/planning/demand-heatmap?state=${region}&band=${heatBand}` : null, 10000);
  const [forecast, reloadForecast] = usePoll<ForecastRes>(tab === "forecast" && activeRoute ? `/api/planning/forecast?route=${encodeURIComponent(activeRoute)}` : null, 10000);

  const [simBuses, setSimBuses] = useState(2);
  const [simHw, setSimHw] = useState(12);
  const [simFare, setSimFare] = useState(0);
  const [simRes, setSimRes] = useState<WhatIfRes | null>(null);

  const [form, setForm] = useState<{ first: string; last: string; peak: number; offpeak: number } | null>(null);
  const [reassignBus, setReassignBus] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const tt = data?.timetable ?? null;
  const effFirst = form?.first ?? tt?.first_dep ?? "05:30";
  const effLast = form?.last ?? tt?.last_dep ?? "22:30";
  const effPeak = form?.peak ?? tt?.peak_headway_min ?? 15;
  const effOff = form?.offpeak ?? tt?.offpeak_headway_min ?? 25;

  const groupedBlocks = useMemo(() => {
    const map: Record<string, Trip[]> = {};
    for (const t of data?.trips ?? []) {
      (map[t.bus_id] ??= []).push(t);
    }
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  }, [data?.trips]);

  async function generateTrips(e: React.FormEvent) {
    e.preventDefault();
    if (!activeRoute) return;
    setBusy(true);
    setMsg(null);
    try {
      await send("/api/planning/timetables", {
        route: activeRoute, first_dep: effFirst, last_dep: effLast,
        peak_headway_min: Number(effPeak), offpeak_headway_min: Number(effOff),
      });
      setForm(null);
      setMsg({ text: `Validated draft for ${activeRoute}. Publish to apply it to live operations.` });
      reload();
    } catch (ex) {
      setMsg({ text: ex instanceof Error ? ex.message : "Failed to generate timetable", err: true });
    } finally {
      setBusy(false);
    }
  }

  async function publishPlan() {
    if (!activeRoute) return;
    setBusy(true);
    setMsg(null);
    try {
      const updated = await send<Timetable>("/api/planning/publish", { route: activeRoute });
      setMsg({ text: `Published ${activeRoute} v${updated.version} -> AVLS adherence, ETIM stages & Passenger ETAs updated.` });
      reload();
    } catch (ex) {
      setMsg({ text: ex instanceof Error ? ex.message : "Failed to publish plan", err: true });
    } finally {
      setBusy(false);
    }
  }

  async function tripAction(tripId: string, action: "dispatch" | "reassign" | "cancel", busId?: string) {
    setBusy(true);
    setMsg(null);
    try {
      await send(`/api/planning/trips/${tripId}`, { action, bus_id: busId }, "PATCH");
      setMsg({ text: `Trip ${tripId} updated (${action}).` });
      reload();
    } catch (ex) {
      setMsg({ text: ex instanceof Error ? ex.message : "Trip update failed", err: true });
    } finally {
      setBusy(false);
    }
  }

  async function triggerHold(issue: BunchingIssue, kind: "HOLD" | "EXPRESS_SKIP" | "SHORT_TURN" = issue.action_kind) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await send<{ instruction: string }>("/api/bunching/action", {
        bus_id: issue.trail_bus, kind, stop_id: issue.stop_id, duration_min: issue.duration_min || 4,
      });
      setMsg({ text: `Instruction sent to ${issue.trail_bus}: ${res.instruction}` });
      reloadBunching();
    } catch (ex) {
      setMsg({ text: ex instanceof Error ? ex.message : "Failed to send dispatch instruction", err: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="Vehicle planning, scheduling & dispatch"
        title={activeSection?.title ?? "Schedule once. Run everywhere."}
        sub="Build time-band timetables, inspect duty blocks & stringlines, and publish directly to AVLS adherence, ETIMs and live passenger ETAs."
        right={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <select
              aria-label="Route"
              value={activeRoute}
              onChange={(e) => { setRoutePick(e.target.value); setForm(null); setMsg(null); }}
              className={clsx(field, "w-full sm:w-44")}
            >
              {data?.timetables.map((t) => <option key={t.route} value={t.route}>{t.route} (v{t.version})</option>)}
            </select>
            <Btn tone="primary" onClick={publishPlan} disabled={busy || !activeRoute} className="w-full sm:w-auto">
              <Radio size={14} /> Publish plan {tt ? `v${tt.version}` : ""}
            </Btn>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
        <Stat label="Scheduled trips" value={data ? data.kpis.total_trips : "—"} sub={data ? `${data.kpis.completed} completed · ${data.kpis.active} live` : ""} />
        <Stat label="Headway OTP" tone="ok" value={data ? `${data.kpis.headway_otp_pct}%` : "—"} sub="Within ±5 min of timetable" />
        <Stat label="Delayed / Cancelled" tone={(data?.kpis.delayed ?? 0) > 0 ? "warn" : "ok"} value={data ? `${data.kpis.delayed} / ${data.kpis.cancelled}` : "—"} sub="Schedule deviations" />
        <Stat label="Bunching & gaps" tone={(bunching?.summary.bunched ?? 0) > 0 ? "bad" : "ok"} value={bunching ? `${bunching.summary.bunched} / ${bunching.summary.gaps}` : "—"} sub={bunching ? `${bunching.summary.interventions_today} actions sent today` : ""} />
      </div>

      {msg && (
        <div className={clsx("rounded-xl px-4 py-2.5 text-[12.5px] font-medium ring-1 slide-in",
          msg.err ? "bg-rose-50 text-rose-700 ring-rose-200/80" : "bg-blue-50 text-blue-700 ring-blue-200/80")}>
          {msg.text}
        </div>
      )}

      {/* Timetable Generator */}
      {activeRoute && <PlanComparison key={activeRoute} route={activeRoute}/>}
      <Card
        title={`Timetable rules · ${activeRoute || "—"}`}
        subtitle={tt ? `Trip run ~${tt.trip_duration_min} min · Last published ${istDateTime(tt.published_at)}` : "Select corridor"}
      >
        <form onSubmit={generateTrips} className="grid grid-cols-2 gap-3 sm:grid-cols-5 sm:items-end">
          <label className="text-[12px] font-medium text-slate-500">First trip
            <input type="time" value={effFirst} onChange={(e) => setForm({ first: e.target.value, last: effLast, peak: effPeak, offpeak: effOff })}
              className={clsx(field, "mt-1 block w-full")} />
          </label>
          <label className="text-[12px] font-medium text-slate-500">Last trip
            <input type="time" value={effLast} onChange={(e) => setForm({ first: effFirst, last: e.target.value, peak: effPeak, offpeak: effOff })}
              className={clsx(field, "mt-1 block w-full")} />
          </label>
          <label className="text-[12px] font-medium text-slate-500">Peak headway (min)
            <input type="number" min={5} max={120} value={effPeak} onChange={(e) => setForm({ first: effFirst, last: effLast, peak: Number(e.target.value), offpeak: effOff })}
              className={clsx(field, "mt-1 block w-full")} />
          </label>
          <label className="text-[12px] font-medium text-slate-500">Off-peak (min)
            <input type="number" min={5} max={180} value={effOff} onChange={(e) => setForm({ first: effFirst, last: effLast, peak: effPeak, offpeak: Number(e.target.value) })}
              className={clsx(field, "mt-1 block w-full")} />
          </label>
          <Btn type="submit" disabled={busy || !activeRoute} className="col-span-2 w-full sm:col-span-1">
            <RefreshCw size={14} /> Generate trips
          </Btn>
        </form>
      </Card>

      {/* Main Workspace Tabs */}
      <Card pad={false}>
        <div className="flex gap-1 overflow-x-auto whitespace-nowrap border-b border-slate-900/[0.06] px-4 sm:px-5" role="tablist">
          {([
            ["trips", "Duty Blocks"],
            ["stringline", "Stringline"],
            ["bunching", `Bunching (${bunching?.issues.length ?? 0})`],
            ["profitability", "Profitability (#26)"],
            ["heatmap", "Demand Map (#27)"],
            ["forecast", "Forecast (#10)"],
            ["whatif", "What-If (#28)"],
          ] as const).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
              className={clsx("min-h-11 cursor-pointer border-b-2 px-3 text-[13px] font-medium transition-colors",
                tab === id ? "border-blue-600 text-blue-600" : "border-transparent text-slate-500 hover:text-slate-900")}>
              {label}
            </button>
          ))}
        </div>

        {tab === "trips" && (
          <div className="space-y-4 p-4 sm:p-5">
            {/* Compact Duty Block Strip */}
            <div className="space-y-2">
              <div className="text-[12px] font-semibold uppercase tracking-wider text-slate-400">Vehicle duty blocks (05:30 – 23:00)</div>
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {groupedBlocks.map(([bid, trips]) => (
                  <div key={bid} className="flex flex-col gap-1.5 rounded-xl bg-slate-50/80 px-3 py-2 sm:flex-row sm:items-center sm:gap-3">
                    <span className="w-28 shrink-0 font-mono text-[12px] font-semibold text-slate-800">{bid}</span>
                    <div className="flex flex-wrap gap-1.5">
                      {trips.map((t) => (
                        <span key={t.id} title={`${t.id}: ${t.sched_dep}-${t.sched_arr} (${t.status})`}
                          className={clsx("rounded-lg px-2 py-0.5 font-mono text-[11px] font-medium border",
                            t.status === "Completed" ? "bg-emerald-50 border-emerald-200/80 text-emerald-700" :
                            t.status === "Dispatched" ? "bg-blue-50 border-blue-200/80 text-blue-700" :
                            t.status === "Delayed" ? "bg-amber-50 border-amber-200/80 text-amber-700" :
                            t.status === "Cancelled" ? "bg-rose-50 border-rose-200/80 text-rose-700 line-through" :
                            "bg-white border-slate-200 text-slate-600")}>
                          {t.sched_dep} {t.dir === 1 ? "→" : "←"}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Editable Trip Ledger */}
            <div className="max-h-[420px] overflow-auto rounded-xl border border-slate-900/[0.06]">
              <ResponsiveTable className="w-full">
                <thead className="sticky top-0 bg-white/95 backdrop-blur border-b border-slate-900/[0.06]">
                  <tr>
                    <th className={th}>Trip</th><th className={th}>Dir</th><th className={th}>Sched</th>
                    <th className={th}>Bus</th><th className={th}>Crew</th><th className={th}>Status</th><th className={th}>Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/[0.04]">
                  {data?.trips.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-900/[0.02]">
                      <td className={clsx(td, "font-mono font-semibold text-slate-900")}>{t.id}</td>
                      <td className={td}>{t.from_stop} → {t.to_stop}</td>
                      <td className={clsx(td, "font-mono tabular")}>{t.sched_dep}–{t.sched_arr}</td>
                      <td className={td}>
                        {t.status !== "Completed" && t.status !== "Cancelled" ? (
                          <div className="flex items-center gap-1.5">
                            <select
                              aria-label={`Bus for ${t.id}`}
                              value={reassignBus[t.id] ?? t.bus_id}
                              onChange={(e) => setReassignBus((m) => ({ ...m, [t.id]: e.target.value }))}
                              className="min-h-8 rounded-lg border border-slate-200 bg-white px-2 text-[12px] text-slate-800"
                            >
                              {data.route_buses.map((rb) => <option key={rb.id} value={rb.id}>{rb.id}</option>)}
                            </select>
                            {(reassignBus[t.id] ?? t.bus_id) !== t.bus_id && (
                              <button type="button" onClick={() => tripAction(t.id, "reassign", reassignBus[t.id])}
                                className="cursor-pointer rounded-lg bg-blue-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-blue-700">
                                Move
                              </button>
                            )}
                          </div>
                        ) : t.bus_id}
                      </td>
                      <td className={td}>{t.driver}</td>
                      <td className={td}>
                        <Pill tone={STATUS_TONE[t.status] ?? "mute"}>
                          {t.status}{t.delay_min > 0 && t.status === "Delayed" ? ` (+${Math.round(t.delay_min)}m)` : ""}
                        </Pill>
                      </td>
                      <td className={td}>
                        <div className="flex items-center gap-1.5">
                          {t.status === "Scheduled" && (
                            <button type="button" onClick={() => tripAction(t.id, "dispatch")}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11.5px] font-medium text-emerald-700 hover:bg-emerald-100">
                              <Play size={11} /> Dispatch
                            </button>
                          )}
                          {(t.status === "Scheduled" || t.status === "Dispatched" || t.status === "Delayed") && (
                            <button type="button" onClick={() => tripAction(t.id, "cancel")}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[11.5px] font-medium text-rose-700 hover:bg-rose-100">
                              <XCircle size={11} /> Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </ResponsiveTable>
            </div>
          </div>
        )}

        {tab === "stringline" && (
          <div className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-slate-500">
              <span>Dashed = Planned schedule ({activeRoute}) · Solid = Actual trajectory</span>
              <div className="flex flex-wrap gap-3">
                {data?.stringlines.map((s, i) => (
                  <span key={s.bus_id} className="inline-flex items-center gap-1.5 font-mono text-[11.5px]">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: LINE_COLORS[i % LINE_COLORS.length] }} />
                    {s.bus_id}
                  </span>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <svg viewBox="0 0 860 300" className="w-full">
                {/* Grid & time axis (05:00 = 300 to 23:00 = 1380) */}
                {[360, 480, 600, 720, 840, 960, 1080, 1200, 1320].map((m) => {
                  const x = 52 + ((m - 300) / 1080) * 785;
                  return (
                    <g key={m}>
                      <line x1={x} y1={20} x2={x} y2={265} stroke="var(--chart-grid)" strokeWidth={1} />
                      <text x={x} y={284} textAnchor="middle" fill="#94a3b8" fontSize={10}>{`${String(Math.floor(m / 60)).padStart(2, "0")}:00`}</text>
                    </g>
                  );
                })}
                {[0, 0.5, 1].map((frac) => {
                  const y = 265 - frac * 240;
                  const km = Math.round((data?.route_length ?? 100) * frac);
                  return (
                    <g key={frac}>
                      <line x1={52} y1={y} x2={837} y2={y} stroke="var(--chart-grid)" strokeWidth={1} />
                      <text x={44} y={y + 4} textAnchor="end" fill="#94a3b8" fontSize={10}>{km} km</text>
                    </g>
                  );
                })}
                {data?.stringlines.map((s, idx) => {
                  const color = LINE_COLORS[idx % LINE_COLORS.length];
                  const maxKm = Math.max(1, data.route_length);
                  const toPath = (pts: { t: number; km: number }[]) =>
                    pts.map((pt, i) => {
                      const x = 52 + (Math.max(300, Math.min(1380, pt.t)) - 300) / 1080 * 785;
                      const y = 265 - (pt.km / maxKm) * 240;
                      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
                    }).join(" ");
                  return (
                    <g key={s.bus_id}>
                      {s.planned.length > 1 && <path d={toPath(s.planned)} fill="none" stroke={color} strokeWidth={1.5} strokeDasharray="4 4" opacity={0.55} />}
                      {s.actual.length > 1 && <path d={toPath(s.actual)} fill="none" stroke={color} strokeWidth={2.2} />}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        )}

        {tab === "bunching" && (
          <div className="p-4 sm:p-5 space-y-4">
            {bunching?.issues.length === 0 && (
              <div className="rounded-xl bg-emerald-50 p-4 text-[13px] font-medium text-emerald-700 ring-1 ring-emerald-200/80">
                <CheckCircle2 size={15} className="inline mr-1.5" /> Headways on {activeRoute} are evenly spaced within tolerance.
              </div>
            )}
            <div className="grid gap-3 md:grid-cols-2">
              {bunching?.issues.map((iss) => (
                <div key={iss.id} className="glass-soft rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Pill tone={iss.severity === "critical" ? "bad" : iss.severity === "high" ? "warn" : "info"}>{iss.kind}</Pill>
                      <span className="font-semibold text-slate-900 text-[13.5px]">{iss.route} · {iss.trail_bus}</span>
                    </div>
                    <span className="font-mono text-[11.5px] text-slate-500">Gap {iss.actual_headway_min}m / Target {iss.target_headway_min}m</span>
                  </div>
                  <div className="text-[12.5px] font-medium text-slate-800">{iss.recommendation}</div>
                  <div className="text-[11.5px] text-slate-500">{iss.predicted_effect} · Lead {iss.lead_bus}</div>
                  {iss.active_instruction && (
                    <div className="rounded-lg bg-blue-50 px-2.5 py-1.5 text-[11.5px] font-medium text-blue-700">
                      Active on cab console: {iss.active_instruction}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Btn tone="primary" onClick={() => triggerHold(iss)} disabled={busy}>
                      <CalendarClock size={13} /> Approve {iss.action_kind === "HOLD" ? `Hold ${iss.duration_min}m` : "Express Skip"}
                    </Btn>
                    <Btn onClick={() => triggerHold(iss, "HOLD")} disabled={busy}><TimerReset size={13} /> Hold 4m</Btn>
                    <Btn onClick={() => triggerHold(iss, "SHORT_TURN")} disabled={busy}><Repeat size={13} /> Short-turn</Btn>
                  </div>
                </div>
              ))}
            </div>

            {!!bunching?.recent_actions.length && (
              <div>
                <div className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-slate-400">Logged dispatch interventions today</div>
                <ul className="divide-y divide-slate-900/[0.04] rounded-xl border border-slate-900/[0.06]">
                  {bunching.recent_actions.slice(0, 8).map((a) => (
                    <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-[12px]">
                      <span><strong className="text-slate-900">{a.bus_id}</strong> ({a.route}) · <span className="text-slate-700">{a.instruction}</span></span>
                      <span className="text-slate-400 font-mono">{istDateTime(a.ts)} · <SkipForward size={11} className="inline" /> {a.by}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {tab === "profitability" && prof && (
          <div className="p-4 sm:p-5 space-y-5">
            <div className="h-56">
              <ResponsiveContainer>
                <ScatterChart margin={{ left: 10, right: 16 }}>
                  <CartesianGrid stroke="var(--chart-grid)" />
                  <XAxis type="number" dataKey="pax" name="Passengers" tick={{ fill: "#64748b", fontSize: 11 }} />
                  <YAxis type="number" dataKey="profit" name="Profit (₹)" tick={{ fill: "#64748b", fontSize: 11 }} tickFormatter={(v) => inr(v)} />
                  <ZAxis type="number" dataKey="revenue" range={[60, 260]} />
                  <Tooltip {...CHART_TIP} />
                  <Scatter name="Routes" data={prof.routes} fill="#2563eb" />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-900/[0.06]">
              <ResponsiveTable className="w-full">
                <thead className="border-b border-slate-900/[0.06]">
                  <tr><th className={th}>Route</th><th className={th}>Revenue · Cost</th><th className={th}>EPKM / Cost</th><th className={th}>Profit</th><th className={th}>Quadrant &amp; Action</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-900/[0.04]">
                  {prof.routes.map((r) => (
                    <tr key={r.route}>
                      <td className={td}><div className="font-semibold text-slate-900">{r.route}</div><div className="text-[11px] text-slate-400">{r.name}</div></td>
                      <td className={clsx(td, "tabular")}>{inr(r.revenue)} · {inr(r.est_cost)}</td>
                      <td className={clsx(td, "tabular")}>₹{r.epkm} / ₹{r.cost_per_km}</td>
                      <td className={clsx(td, "tabular font-bold", r.profit >= 0 ? "text-emerald-600" : "text-rose-600")}>{inr(r.profit)}</td>
                      <td className={td}><Pill tone={r.profit >= 0 ? "ok" : "warn"}>{r.quadrant}</Pill> <span className="text-[11.5px] text-slate-500 ml-1">{r.recommendation}</span></td>
                    </tr>
                  ))}
                </tbody>
              </ResponsiveTable>
            </div>
          </div>
        )}

        {tab === "heatmap" && (
          <div className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[13px] font-semibold text-slate-800"><Flame size={14} className="inline mr-1 text-amber-600" />Origin–destination boarding density</div>
              <div className="flex gap-1.5">
                <Btn onClick={() => setHeatBand("all")} tone={heatBand === "all" ? "primary" : "default"}>All day</Btn>
                <Btn onClick={() => setHeatBand("peak")} tone={heatBand === "peak" ? "primary" : "default"}>Peak hours</Btn>
              </div>
            </div>
            <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
              <div className="glass relative h-[320px] overflow-hidden rounded-xl p-1">
                <FleetMap
                  buses={buses} routes={routes} center={view.center} zoom={view.zoom}
                  heatmap={(heatmap?.stops ?? []).map((s) => ({ lat: s.lat, lng: s.lng, weight: s.boardings }))}
                  className="h-full w-full"
                />
              </div>
              <div className="overflow-auto max-h-80 rounded-xl border border-slate-900/[0.06]">
                <ResponsiveTable className="w-full">
                  <thead className="border-b border-slate-900/[0.06]"><tr><th className={th}>Top OD Pair</th><th className={th}>Route</th><th className={th}>Demand</th></tr></thead>
                  <tbody className="divide-y divide-slate-900/[0.04]">
                    {heatmap?.top_od.map((o, i) => (
                      <tr key={i}><td className={td}>{o.from} → {o.to}</td><td className={td}>{o.route}</td><td className={clsx(td, "tabular font-semibold")}>{num(o.pax)}</td></tr>
                    ))}
                  </tbody>
                </ResponsiveTable>
              </div>
            </div>
          </div>
        )}

        {tab === "forecast" && forecast && (
          <div className="p-4 sm:p-5 space-y-4">
            <div className="h-56">
              <ResponsiveContainer>
                <AreaChart data={forecast.hourly}>
                  <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="hour" tick={{ fill: "#64748b", fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "#64748b", fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip {...CHART_TIP} />
                  <Area dataKey="predicted" name="Predicted Demand" stroke="#f59e0b" fill="rgba(245,158,11,0.18)" strokeWidth={2} />
                  <Area dataKey="capacity" name="Scheduled Capacity" stroke="#2563eb" fill="rgba(37,99,235,0.12)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {forecast.shortfalls.map((s) => (
                <div key={s.hour} className="glass-soft rounded-xl p-3 flex items-center justify-between gap-2 text-[12px]">
                  <div>
                    <div className="font-semibold text-slate-900">{s.label} shortfall</div>
                    <div className="text-slate-500">+{s.gap_pax} excess demand · add {s.suggest_trips} trip(s)</div>
                  </div>
                  <Btn tone="primary" onClick={async () => {
                    try { await send("/api/planning/forecast/apply", { route: activeRoute, hour: s.hour, count: s.suggest_trips });
                    setMsg({ text: `Inserted ${s.suggest_trips} extra trip(s) @ ${s.hour}:00 into #1 timetable!` });
                    reloadForecast();
                    reload(); } catch (e) { setMsg({ text: e instanceof Error ? e.message : "Trip insertion failed", err: true }); }
                  }}><Plus size={12} /> Insert to #1</Btn>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "whatif" && (
          <div className="p-4 sm:p-5 space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-[12px] font-medium text-slate-500">Delta buses ({simBuses >= 0 ? `+${simBuses}` : simBuses})
                <input type="range" min={-3} max={6} value={simBuses} onChange={(e) => setSimBuses(Number(e.target.value))} className="mt-2 w-full accent-blue-600" />
              </label>
              <label className="text-[12px] font-medium text-slate-500">Peak headway ({simHw} min)
                <input type="range" min={8} max={45} value={simHw} onChange={(e) => setSimHw(Number(e.target.value))} className="mt-2 w-full accent-blue-600" />
              </label>
              <label className="text-[12px] font-medium text-slate-500">Fare adjustment ({simFare >= 0 ? `+${simFare}%` : `${simFare}%`})
                <input type="range" min={-25} max={25} step={5} value={simFare} onChange={(e) => setSimFare(Number(e.target.value))} className="mt-2 w-full accent-blue-600" />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <Btn tone="primary" onClick={async () => {
                try { const res = await send<WhatIfRes>("/api/planning/simulate", { route: activeRoute, delta_buses: simBuses, peak_headway_min: simHw, fare_delta_pct: simFare, apply_to_plan: false });
                setSimRes(res); } catch (e) { setMsg({ text: e instanceof Error ? e.message : "Simulation failed", err: true }); }
              }}><Sliders size={14} /> Run simulation</Btn>
              {simRes && (
                <Btn onClick={async () => {
                  try { const res = await send<WhatIfRes>("/api/planning/simulate", { route: activeRoute, delta_buses: simBuses, peak_headway_min: simHw, fare_delta_pct: simFare, apply_to_plan: true });
                  setSimRes(res);
                  setMsg({ text: `Applied validated fleet, fare and headway scenario (${simHw}m) to ${activeRoute} live schedule (#1)!` });
                  reload(); } catch (e) { setMsg({ text: e instanceof Error ? e.message : "Scenario was not applied", err: true }); }
                }}><TrendingUp size={14} /> Apply scenario to #1</Btn>
              )}
            </div>
            {simRes && (
              <div className="grid gap-3 sm:grid-cols-2">
                {(["before", "after"] as const).map((k) => {
                  const d = simRes[k];
                  return (
                    <Card key={k} title={k === "before" ? "Current baseline" : "Predicted outcome"}>
                      <div className="grid grid-cols-2 gap-3 text-[12.5px]">
                        <div>Buses: <strong>{d.buses}</strong></div><div>Headway: <strong>{d.headway_min}m</strong></div>
                        <div>OTP: <strong>{d.otp_pct}%</strong></div><div>Avg Load: <strong>{d.avg_load_pct}%</strong></div>
                        <div className="col-span-2">Est. Revenue: <strong className="text-blue-600">{inr(d.revenue)}</strong></div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
