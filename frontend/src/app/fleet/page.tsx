"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import clsx from "clsx";
import { Bus as BusIcon, Download, History, Pause, Play, Repeat, Search, ShieldAlert, Siren, TimerReset, Video } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import FleetMap from "@/components/FleetMap";
import BusDrawer from "@/components/BusDrawer";
import { AdhBadge, Btn, Card, PageHead, Pill } from "@/components/ui";
import { ADH_LABEL, Alert, Bus, BusLite, CHART_TIP, clock, inr, num, send } from "@/lib/api";
import { useLive, usePoll } from "@/lib/live";
import { useRegionGeo } from "@/lib/useRegionGeo";

type ReplayWindow = {
  count: number; timestamps: string[]; start_ts: string | null; end_ts: string | null;
  incidents: { id: string; ts: string; bus_id: string; title: string; severity: string }[];
};
type ReplayFrame = {
  index: number; total: number; ts: string | null;
  buses: BusLite[]; series: { ts: string; spd: number; delay: number; occ: number }[];
};
type BunchingIssue = {
  id: string; kind: string; severity: string; route: string; lead_bus: string; trail_bus: string;
  stop_id: string; stop_name: string; target_headway_min: number; actual_headway_min: number;
  action_kind: "HOLD" | "EXPRESS_SKIP" | "SHORT_TURN"; duration_min: number;
  recommendation: string; predicted_effect: string; active_instruction: string | null;
};
type BunchingRes = {
  issues: BunchingIssue[];
  summary: { bunched: number; gaps: number; interventions_today: number };
};

const FILTERS = ["all", "on_time", "late", "depot"] as const;

function FleetContent() {
  const searchParams = useSearchParams();
  const queryBus = searchParams.get("bus");
  const queryDrawer = searchParams.get("drawer") === "1";

  const { region, buses: liveBuses, pushAlert } = useLive();
  const { routes, stops, view } = useRegionGeo();
  const [paused, setPaused] = useState(false);
  const [pausedSnapshot, setPausedSnapshot] = useState<{ buses: Bus[]; mapBuses: BusLite[] } | null>(null);
  const [busesRaw] = usePoll<Bus[]>(`/api/buses?state=${region}`, paused ? 0 : 3000);
  const [q, setQ] = useState("");
  const [f, setF] = useState<string>("all");
  const [sel, setSel] = useState<string | null>(null);
  const [focusCoords, setFocusCoords] = useState<[number, number] | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; err?: boolean } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handledQuery = useRef<string>("");

  const [replayMode, setReplayMode] = useState(false);
  const [replayIdx, setReplayIdx] = useState(0);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [replaySpeed, setReplaySpeed] = useState<1 | 2 | 4 | 8>(2);
  const [replayWin] = usePoll<ReplayWindow>(replayMode ? `/api/replay/window?state=${region}` : null, 15000);
  const maxReplayIdx = Math.max(0, (replayWin?.count ?? 1) - 1);
  const clampedReplayIdx = Math.min(replayIdx, maxReplayIdx);
  const [replayFrame] = usePoll<ReplayFrame>(
    replayMode ? `/api/replay/frame?state=${region}&index=${clampedReplayIdx}${sel ? `&bus_id=${encodeURIComponent(sel)}` : ""}` : null,
    0,
  );
  const [bunching, reloadBunching] = usePoll<BunchingRes>(`/api/bunching?state=${region}`, 5000);

  useEffect(() => {
    if (!replayMode || !replayPlaying || maxReplayIdx <= 0) return;
    const stepMs = Math.max(180, Math.round(900 / replaySpeed));
    const id = setInterval(() => {
      setReplayIdx((cur) => (cur >= maxReplayIdx ? 0 : cur + 1));
    }, stepMs);
    return () => clearInterval(id);
  }, [replayMode, replayPlaying, replaySpeed, maxReplayIdx]);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  const buses = useMemo(
    () => (paused && pausedSnapshot ? pausedSnapshot.buses : (busesRaw ?? [])),
    [paused, pausedSnapshot, busesRaw],
  );
  const mapBuses = paused && pausedSnapshot ? pausedSnapshot.mapBuses : liveBuses;

  useEffect(() => {
    if (!queryBus) return;
    const key = `${queryBus}|${queryDrawer ? "1" : "0"}`;
    if (handledQuery.current === key) return;
    const target = buses.find((b) => b.id === queryBus);
    if (!target) return;
    handledQuery.current = key;
    const raf = requestAnimationFrame(() => {
      setSel(target.id);
      setFocusCoords([target.lat, target.lng]);
      setF("all");
      setQ("");
      if (queryDrawer) setDrawerOpen(true);
    });
    return () => cancelAnimationFrame(raf);
  }, [queryBus, queryDrawer, buses]);

  const list = useMemo(() => {
    let x = buses;
    if (f !== "all") x = x.filter((b) => b.adh === f);
    if (q) {
      const s = q.toLowerCase();
      x = x.filter((b) => [b.id, b.reg, b.driver, b.route_name, b.depot].some((v) => v.toLowerCase().includes(s)));
    }
    return [...x].sort((a, b) => b.delay - a.delay);
  }, [buses, f, q]);

  const activeSel = list.some((b) => b.id === sel) ? sel : (list[0]?.id ?? null);
  const activeBus = buses.find((b) => b.id === activeSel) ?? null;

  function pickBus(id: string) {
    setSel(id);
    const target = buses.find((b) => b.id === id);
    if (target) setFocusCoords([target.lat, target.lng]);
  }

  function togglePause() {
    if (paused) {
      setPaused(false);
      setPausedSnapshot(null);
    } else {
      setPausedSnapshot({ buses: busesRaw ?? [], mapBuses: liveBuses });
      setPaused(true);
    }
  }

  function showToast(msg: string, err = false) {
    setToast({ msg, err });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }

  const routeStats = useMemo(() => {
    const m: Record<string, { route: string; name: string; n: number; onTime: number; load: number; late: number }> = {};
    for (const b of buses) {
      const r = (m[b.route] ??= { route: b.route, name: b.route_name, n: 0, onTime: 0, load: 0, late: 0 });
      r.n++;
      if (b.adh === "on_time") r.onTime++;
      if (b.adh === "late") r.late++;
      r.load += b.occ / b.cap;
    }
    return Object.values(m);
  }, [buses]);

  async function triggerEvent(kind: string) {
    if (!activeBus) return;
    try {
      const a = await send<Alert>(`/api/buses/${activeBus.id}/trigger`, { kind });
      pushAlert(a);
      showToast(`${a.title} raised for ${activeBus.id}`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Failed to trigger event", true);
    }
  }

  async function applyBunching(issue: BunchingIssue, kind: "HOLD" | "EXPRESS_SKIP" | "SHORT_TURN" = issue.action_kind) {
    try {
      const res = await send<{ instruction: string }>("/api/bunching/action", {
        bus_id: issue.trail_bus, kind, stop_id: issue.stop_id, duration_min: issue.duration_min || 4,
      });
      showToast(`Sent to ${issue.trail_bus}: ${res.instruction}`);
      reloadBunching();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Failed to dispatch headway action", true);
    }
  }

  function exportReplayReport() {
    if (!replayFrame) return;
    const payload = {
      exported_at: new Date().toISOString(),
      state: region,
      replay_timestamp: replayFrame.ts,
      selected_bus: activeSel,
      bus_speed_series: replayFrame.series,
      incidents_in_window: replayWin?.incidents ?? [],
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fleet_replay_${region.toLowerCase()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="Fleet intelligence"
        title="Every bus, in view."
        sub="Follow journeys, rewind historical telemetry, and fix route bunching across every AIS-140 tracked vehicle."
        right={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Btn
              onClick={() => {
                setReplayMode((v) => !v);
                setReplayPlaying(false);
                setReplayIdx(0);
              }}
              tone={replayMode ? "primary" : "default"}
              className="w-full sm:w-auto"
            >
              <History size={14} /> {replayMode ? "Exit replay" : "Replay past"}
            </Btn>
            {!replayMode && (
              <Btn onClick={togglePause} className="w-full sm:w-auto">
                {paused ? <Play size={14} /> : <Pause size={14} />}
                {paused ? "Resume GPS" : "Pause GPS"}
              </Btn>
            )}
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[310px_1fr] lg:gap-5">
        {/* Left Glass Vehicle Selector List (ordered below map/active card on mobile) */}
        <aside className="glass order-2 flex h-[340px] sm:h-[400px] lg:order-1 lg:h-[640px] flex-col overflow-hidden rounded-2xl">
          <div className="space-y-3 border-b border-slate-900/[0.06] p-3.5">
            <label className="relative block">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                aria-label="Search buses"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search bus, reg or route…"
                className="min-h-9 w-full rounded-xl border border-slate-200/80 bg-white/80 pl-8 pr-3 text-[13px] text-slate-900 outline-none focus:border-blue-500"
              />
            </label>
            <div className="flex flex-wrap gap-1">
              {FILTERS.map((x) => (
                <button
                  key={x}
                  onClick={() => setF(x)}
                  aria-pressed={f === x}
                  className={clsx(
                    "cursor-pointer rounded-lg px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                    f === x ? "bg-slate-900 text-white" : "text-slate-500 hover:bg-slate-900/5 hover:text-slate-800",
                  )}
                >
                  {x === "all" ? "All" : ADH_LABEL[x]}
                </button>
              ))}
            </div>
          </div>

          <ul className="min-h-0 flex-1 divide-y divide-slate-900/[0.04] overflow-y-auto p-1.5">
            {list.map((b) => {
              const active = activeSel === b.id;
              return (
                <li key={b.id}>
                  <button
                    onClick={() => pickBus(b.id)}
                    className={clsx(
                      "flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors",
                      active ? "bg-blue-50/90 ring-1 ring-blue-200/80" : "hover:bg-slate-900/[0.03]",
                    )}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className={clsx("grid h-8 w-8 shrink-0 place-items-center rounded-lg", active ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-500")}>
                        <BusIcon size={15} />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-semibold text-slate-900">{b.id}</span>
                        <span className="block truncate text-[11px] text-slate-500">{b.route} · {b.route_name}</span>
                      </span>
                    </span>
                    <AdhBadge adh={b.adh} />
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="border-t border-slate-900/[0.06] px-4 py-2.5 text-center text-[11.5px] text-slate-400">
            {list.length} vehicles · {buses.filter((b) => b.st === "running").length} running
          </div>
        </aside>

        {/* Right Map + Replay Scrubber + Selected Vehicle Card */}
        <div className="order-1 min-w-0 space-y-4 lg:order-2">
          {replayMode && (
            <Card className="slide-in space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Btn tone="primary" onClick={() => setReplayPlaying((p) => !p)}>
                    {replayPlaying ? <Pause size={14} /> : <Play size={14} />}
                    {replayPlaying ? "Pause" : "Play"}
                  </Btn>
                  {([1, 2, 4, 8] as const).map((sp) => (
                    <button key={sp} type="button" onClick={() => setReplaySpeed(sp)}
                      className={clsx("min-h-8 cursor-pointer rounded-lg px-2.5 text-[11.5px] font-semibold",
                        replaySpeed === sp ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600")}>
                      {sp}x
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[12px] font-semibold text-slate-800">
                    {replayFrame?.ts ? `${clock(replayFrame.ts)} IST` : "Loading…"}
                  </span>
                  <Btn onClick={exportReplayReport}><Download size={13} /> Replay report</Btn>
                </div>
              </div>
              <input
                type="range"
                aria-label="Replay timeline slider"
                min={0}
                max={maxReplayIdx}
                value={clampedReplayIdx}
                onChange={(e) => { setReplayPlaying(false); setReplayIdx(Number(e.target.value)); }}
                className="w-full cursor-pointer accent-blue-600"
              />
              {!!replayWin?.incidents.length && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-slate-400">Incident markers:</span>
                  {replayWin.incidents.slice(0, 5).map((inc) => (
                    <button key={inc.id} type="button"
                      onClick={() => { pickBus(inc.bus_id); setReplayIdx(Math.max(0, maxReplayIdx - 8)); setReplayPlaying(false); }}
                      className="cursor-pointer rounded-full bg-rose-50 px-2 py-0.5 font-medium text-rose-700 hover:bg-rose-100">
                      {inc.bus_id} · {inc.title} ({clock(inc.ts)})
                    </button>
                  ))}
                </div>
              )}
              {!!replayFrame?.series.length && (
                <div className="h-28 pt-1">
                  <ResponsiveContainer>
                    <AreaChart data={replayFrame.series}>
                      <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                      <XAxis dataKey="ts" tick={{ fill: "#64748b", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: "#64748b", fontSize: 10 }} axisLine={false} tickLine={false} width={36} unit=" km/h" />
                      <Tooltip {...CHART_TIP} />
                      <Area dataKey="spd" stroke="#2563eb" fill="rgba(37,99,235,0.16)" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          )}

          <div className="glass relative h-[260px] sm:h-[350px] overflow-hidden rounded-2xl p-1.5">
            <div className="relative h-full w-full overflow-hidden rounded-[14px]">
              <FleetMap
                buses={replayMode && replayFrame ? replayFrame.buses : mapBuses}
                routes={routes}
                stops={stops}
                selected={activeSel}
                onSelect={pickBus}
                center={view.center}
                zoom={view.zoom}
                focus={focusCoords}
                className="absolute inset-0"
              />
              <div className="glass absolute left-3 top-3 flex items-center gap-2 rounded-full px-3 py-1 text-[11.5px] font-medium text-slate-700">
                <span className={clsx("h-2 w-2 rounded-full", replayMode ? "bg-amber-500" : paused ? "bg-slate-400" : "bg-emerald-500")} />
                {replayMode ? `Replay · ${replayFrame?.ts ? clock(replayFrame.ts) : "…"} IST` : paused ? "GPS paused" : "Live GPS telemetry"}
              </div>
            </div>
          </div>

          {activeBus && (
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-600">
                    <BusIcon size={18} />
                  </span>
                  <div>
                    <div className="text-[16px] font-bold text-slate-900">{activeBus.id} · {activeBus.reg}</div>
                    <div className="text-[12px] text-slate-500">{activeBus.cls} · Depot {activeBus.depot} · Driver {activeBus.driver}</div>
                  </div>
                </div>
                <AdhBadge adh={activeBus.adh} />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-4 border-y border-slate-900/[0.06] py-3.5 sm:grid-cols-4">
                <div>
                  <div className="text-[11px] text-slate-400">Route</div>
                  <div className="mt-0.5 truncate text-[13.5px] font-semibold text-slate-900">{activeBus.route} · {activeBus.route_name}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Speed</div>
                  <div className="mt-0.5 text-[14px] font-semibold tabular text-slate-900">{activeBus.spd} km/h</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Next stop · Delay</div>
                  <div className="mt-0.5 truncate text-[13.5px] font-semibold text-slate-900">
                    {activeBus.next_stop ?? "—"} ({activeBus.delay > 0 ? "+" : ""}{Math.round(activeBus.delay)} min)
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Today&apos;s output</div>
                  <div className="mt-0.5 text-[13.5px] font-semibold tabular text-slate-900">
                    {num(activeBus.today_km)} km · {inr(activeBus.today_revenue)}
                  </div>
                </div>
              </div>

              {toast && (
                <div className={clsx("mt-3 rounded-xl px-3 py-2 text-[12px] font-medium ring-1 slide-in",
                  toast.err ? "bg-rose-50 text-rose-700 ring-rose-200/80" : "bg-blue-50 text-blue-700 ring-blue-200/70")}>
                  {toast.msg}
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Btn tone="primary" onClick={() => setDrawerOpen(true)}><Video size={14} /> Cameras &amp; diagnostics</Btn>
                <Btn onClick={() => triggerEvent("fatigue")}><ShieldAlert size={14} /> Simulate fatigue</Btn>
                <Btn tone="danger" onClick={() => triggerEvent("panic")}><Siren size={14} /> Simulate panic</Btn>
                <span className={clsx("w-full pt-1 text-[12px] font-medium sm:ml-auto sm:w-auto sm:pt-0", activeBus.devices_ok ? "text-emerald-600" : "text-rose-600")}>
                  Onboard hardware: {activeBus.devices_ok ? "All OK" : "Fault detected"}
                </span>
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Bunching & Headway Control (#8) */}
      {!!bunching?.issues.length && (
        <Card
          title={`Live headway & bunching interventions (${bunching.issues.length})`}
          subtitle="Recommended schedule holds, express skips & short-turns calculated from #1 timetable headways"
        >
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {bunching.issues.slice(0, 6).map((iss) => (
              <div key={iss.id} className="glass-soft rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Pill tone={iss.severity === "critical" ? "bad" : iss.severity === "high" ? "warn" : "info"}>{iss.kind}</Pill>
                  <span className="font-mono text-[11px] text-slate-500">{iss.actual_headway_min}m / {iss.target_headway_min}m</span>
                </div>
                <div className="text-[13px] font-semibold text-slate-900">{iss.recommendation}</div>
                <div className="text-[11.5px] text-slate-500">{iss.predicted_effect}</div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <Btn tone="primary" onClick={() => applyBunching(iss)}>
                    <TimerReset size={13} /> {iss.action_kind === "HOLD" ? `Hold ${iss.duration_min}m` : "Express"}
                  </Btn>
                  <Btn onClick={() => applyBunching(iss, "SHORT_TURN")}><Repeat size={13} /> Short-turn</Btn>
                  <Btn tone="ghost" onClick={() => pickBus(iss.trail_bus)}>Focus</Btn>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Route Adherence Summary */}
      <Card title="Route adherence summary" subtitle="Live on-time percentage and average occupancy by corridor" pad={false}>
        <div className="grid gap-px bg-slate-900/[0.05] sm:grid-cols-2 lg:grid-cols-4">
          {routeStats.map((r) => {
            const pct = Math.round((r.onTime / Math.max(1, r.n)) * 100);
            return (
              <div key={r.route} className="bg-white/75 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-slate-900">{r.route}</span>
                  <span className="text-[11.5px] text-slate-400 tabular">{r.n} buses</span>
                </div>
                <div className="mt-0.5 truncate text-[12px] text-slate-500">{r.name}</div>
                <div className="mt-2.5 flex items-center gap-2">
                  <div className="h-1.5 flex-1 rounded-full bg-slate-200/80">
                    <div className="h-1.5 rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="text-[12px] font-semibold tabular text-slate-700">{pct}%</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-400">{r.late} late · {Math.round((r.load / Math.max(1, r.n)) * 100)}% avg load</div>
              </div>
            );
          })}
        </div>
      </Card>

      {drawerOpen && activeSel && (
        <div className="fixed inset-0 z-50 flex items-end justify-end bg-slate-900/25 backdrop-blur-xs sm:items-stretch">
          <div className="glass h-[88vh] w-full rounded-t-2xl shadow-2xl sm:h-full sm:max-w-[420px] sm:rounded-l-2xl sm:rounded-tr-none">
            <BusDrawer id={activeSel} onClose={() => setDrawerOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}

export default function Fleet() {
  return (
    <Suspense fallback={<div className="p-6 text-[13px] text-slate-400">Loading live fleet…</div>}>
      <FleetContent />
    </Suspense>
  );
}
