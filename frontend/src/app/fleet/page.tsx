"use client";

import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { Bus as BusIcon, Pause, Play, Search, ShieldAlert, Siren, Video } from "lucide-react";
import FleetMap from "@/components/FleetMap";
import BusDrawer from "@/components/BusDrawer";
import { AdhBadge, Btn, Card, PageHead } from "@/components/ui";
import { ADH_LABEL, Alert, Bus, inr, num, send } from "@/lib/api";
import { useLive, usePoll } from "@/lib/live";
import { useRegionGeo } from "@/lib/useRegionGeo";

const FILTERS = ["all", "on_time", "late", "depot"] as const;

export default function Fleet() {
  const { region, buses: liveBuses, pushAlert } = useLive();
  const { routes, stops, view } = useRegionGeo();
  const [paused, setPaused] = useState(false);
  const [busesRaw] = usePoll<Bus[]>(`/api/buses?state=${region}`, paused ? 0 : 3000);
  const [snapshot, setSnapshot] = useState<Bus[]>([]);
  const [q, setQ] = useState("");
  const [f, setF] = useState<string>("all");
  const [sel, setSel] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (busesRaw && !paused) setSnapshot(busesRaw);
  }, [busesRaw, paused]);

  const buses = snapshot.length ? snapshot : (busesRaw ?? []);

  const list = useMemo(() => {
    let x = buses;
    if (f !== "all") x = x.filter((b) => b.adh === f);
    if (q) {
      const s = q.toLowerCase();
      x = x.filter((b) => [b.id, b.reg, b.driver, b.route_name, b.depot].some((v) => v.toLowerCase().includes(s)));
    }
    return [...x].sort((a, b) => b.delay - a.delay);
  }, [buses, f, q]);

  useEffect(() => {
    if (list.length && (!sel || !list.some((b) => b.id === sel))) {
      setSel(list[0].id);
    }
  }, [list, sel]);

  const activeBus = buses.find((b) => b.id === sel) ?? null;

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
    const a = await send<Alert>(`/api/buses/${activeBus.id}/trigger`, { kind });
    pushAlert(a);
    setToast(`${a.title} raised for ${activeBus.id}`);
    setTimeout(() => setToast(""), 3000);
  }

  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="Fleet intelligence"
        title="Every bus, in view."
        sub="Follow journeys, understand delays, and keep operations moving across every AIS-140 tracked vehicle."
        right={
          <Btn onClick={() => setPaused((p) => !p)} className="w-full sm:w-auto">
            {paused ? <Play size={14} /> : <Pause size={14} />}
            {paused ? "Resume GPS" : "Pause GPS"}
          </Btn>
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
              const active = sel === b.id;
              return (
                <li key={b.id}>
                  <button
                    onClick={() => setSel(b.id)}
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

        {/* Right Map + Selected Vehicle Card */}
        <div className="order-1 min-w-0 space-y-4 lg:order-2">
          <div className="glass relative h-[260px] sm:h-[350px] overflow-hidden rounded-2xl p-1.5">
            <div className="relative h-full w-full overflow-hidden rounded-[14px]">
              <FleetMap
                buses={liveBuses}
                routes={routes}
                stops={stops}
                selected={sel}
                onSelect={(id) => setSel(id)}
                center={view.center}
                zoom={view.zoom}
                focus={activeBus ? [activeBus.lat, activeBus.lng] : null}
                className="absolute inset-0"
              />
              <div className="glass absolute left-3 top-3 flex items-center gap-2 rounded-full px-3 py-1 text-[11.5px] font-medium text-slate-700">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Live GPS telemetry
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
                <div className="mt-3 rounded-xl bg-blue-50 px-3 py-2 text-[12px] font-medium text-blue-700 ring-1 ring-blue-200/70 slide-in">
                  {toast}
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

      {drawerOpen && sel && (
        <div className="fixed inset-0 z-50 flex items-end justify-end bg-slate-900/25 backdrop-blur-xs sm:items-stretch">
          <div className="glass h-[88vh] w-full rounded-t-2xl shadow-2xl sm:h-full sm:max-w-[420px] sm:rounded-l-2xl sm:rounded-tr-none">
            <BusDrawer id={sel} onClose={() => setDrawerOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
