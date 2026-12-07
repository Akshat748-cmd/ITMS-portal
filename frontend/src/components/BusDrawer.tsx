"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { BatteryCharging, Fuel, Phone, Siren, ShieldAlert, Wrench, X } from "lucide-react";
import { Alert, ago, get, inr, num, send } from "@/lib/api";
import { useLive } from "@/lib/live";
import { AdhBadge, Btn, Pill } from "./ui";

type BusFull = {
  id: string; reg: string; route: string; route_name: string; cls: string; capacity: number; occ: number; speed: number;
  delay: number; adh: string; status: string; towards: string; next_stop_name: string | null; progress: number;
  driver: { id: string; name: string; score: number; events: number }; conductor: { id: string; name: string };
  devices: Record<string, string>; today_km: number; today_revenue: number; today_pax: number; cash: number; digital: number;
  depot_name: string; fuel: string; soc: number | null; alerts: Alert[]; trip_tickets: number; trip_apc: number;
  route_stops: { id: string; name: string }[]; dir: number; lat: number; lng: number; dispatch_instruction?: string | null;
};

const DEVICE_LABEL: Record<string, string> = { vlt: "VLT tracker", etim: "ETIM", nvr: "AI NVR", dms: "DMS camera", pis: "PIS display" };
const CAMS = ["CAM 1 · Road", "CAM 2 · Front door", "CAM 3 · Saloon", "CAM 4 · Driver (DMS)"];

function CamTile({ label, bus, alert }: { label: string; bus: string; alert?: boolean }) {
  const [t, setT] = useState("");
  useEffect(() => {
    const f = () => setT(new Date().toLocaleTimeString("en-IN", { hour12: false, timeZone: "Asia/Kolkata" }));
    f();
    const id = setInterval(f, 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className={clsx("cam-noise relative aspect-video overflow-hidden rounded-xl border", alert ? "border-rose-500 ring-2 ring-rose-400/40" : "border-slate-700/60")}>
      <div className="absolute left-2 top-1.5 text-[10px] font-mono text-white/85">{label}</div>
      <div className="absolute right-2 top-1.5 flex items-center gap-1 text-[10px] font-mono text-rose-400"><span className="h-1.5 w-1.5 rounded-full bg-rose-500" />REC</div>
      <div className="absolute bottom-1.5 left-2 text-[10px] font-mono text-white/70">{bus} · {t}</div>
      <div className="absolute inset-0 grid place-items-center text-[10px] text-white/35">simulated feed</div>
    </div>
  );
}

export default function BusDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const [b, setB] = useState<BusFull | null>(null);
  const [err, setErr] = useState("");
  const [toast, setToast] = useState<{ msg: string; bad?: boolean } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { pushAlert } = useLive();

  const flash = (msg: string, bad = false) => {
    setToast({ msg, bad });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  useEffect(() => {
    let alive = true;
    const ctrl = new AbortController();
    const load = () => get<BusFull>(`/api/buses/${id}`, ctrl.signal)
      .then((x) => {
        if (alive) {
          setB(x);
          setErr("");
        }
      })
      .catch((e) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        if (alive) setErr("Unable to load bus telemetry.");
      });
    load();
    const t = setInterval(load, 2500);
    return () => {
      alive = false;
      ctrl.abort();
      clearInterval(t);
    };
  }, [id]);

  async function trigger(kind: string) {
    try {
      const a = await send<Alert>(`/api/buses/${id}/trigger`, { kind });
      pushAlert(a);
      flash(kind === "panic" ? "Panic alert raised · simulated ERSS alert — not connected" : `${a.title} raised`);
    } catch (e) {
      flash(e instanceof Error ? e.message : "Failed to raise alert", true);
    }
  }
  async function jobcard() {
    try {
      await send("/api/jobcards", { bus_id: id, issue: "Raised from CCC: inspect on return", priority: "High" });
      flash("Job card created at depot");
    } catch (e) {
      flash(e instanceof Error ? e.message : "Failed to create job card", true);
    }
  }

  if (err && !b) return <div className="p-6 text-[13px] text-rose-600">{err}</div>;
  if (!b) return <div className="p-6 text-[13px] text-slate-400">Loading bus details…</div>;
  const load = Math.round((b.occ / b.capacity) * 100);
  const stops = b.dir === 1 ? b.route_stops : [...b.route_stops].reverse();
  const hasPanic = b.alerts.some((a) => a.type === "panic" && a.status !== "closed");

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-3 border-b border-slate-900/[0.06] p-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-[18px] font-bold tracking-tight text-slate-900">{b.id}</h2>
            <AdhBadge adh={b.adh} />
          </div>
          <p className="mt-0.5 text-[12px] text-slate-500">{b.reg} · {b.cls} · {b.depot_name}</p>
          <p className="mt-0.5 text-[12.5px] font-medium text-slate-700 truncate">{b.route} · {b.route_name}</p>
          {b.dispatch_instruction && (
            <p className="mt-1 inline-block rounded-lg bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
              Cab dispatch: {b.dispatch_instruction}
            </p>
          )}
        </div>
        <Btn tone="ghost" onClick={onClose} aria-label="Close bus details"><X size={18} /></Btn>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-slate-50/90 p-2.5 ring-1 ring-slate-900/[0.05]">
            <div className="text-[11px] text-slate-400">Speed</div>
            <div className="text-[18px] font-semibold tabular text-slate-900">{Math.round(b.speed)}<span className="text-[11px] text-slate-400"> km/h</span></div>
          </div>
          <div className="rounded-xl bg-slate-50/90 p-2.5 ring-1 ring-slate-900/[0.05]">
            <div className="text-[11px] text-slate-400">Schedule</div>
            <div className={clsx("text-[18px] font-semibold tabular", b.delay > 5 ? "text-amber-600" : b.delay < -3 ? "text-sky-600" : "text-emerald-600")}>
              {b.delay > 0 ? "+" : ""}{Math.round(b.delay)}<span className="text-[11px] text-slate-400"> min</span>
            </div>
          </div>
          <div className="rounded-xl bg-slate-50/90 p-2.5 ring-1 ring-slate-900/[0.05]">
            <div className="text-[11px] text-slate-400">Load</div>
            <div className={clsx("text-[18px] font-semibold tabular", load > 110 ? "text-rose-600" : "text-slate-900")}>
              {b.occ}<span className="text-[11px] text-slate-400">/{b.capacity}</span>
            </div>
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex justify-between text-[12px] text-slate-500"><span>Towards {b.towards}</span><span>Next: {b.next_stop_name}</span></div>
          <div className="relative h-1.5 rounded-full bg-slate-200"><div className="h-1.5 rounded-full bg-blue-600" style={{ width: `${b.progress}%` }} /></div>
          <div className="mt-1.5 flex justify-between gap-1 text-[10px] text-slate-400">{stops.map((s) => <span key={s.id} className="truncate">{s.name}</span>)}</div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Onboard cameras</h3>
            {hasPanic && <Pill tone="bad">Live stream opened</Pill>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {CAMS.map((c, i) => <CamTile key={c} label={c} bus={b.id} alert={hasPanic && i === 2} />)}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-[12.5px]">
          <div className="rounded-xl bg-slate-50/80 p-3 ring-1 ring-slate-900/[0.05]">
            <div className="text-[11px] text-slate-400">Driver</div>
            <div className="font-semibold text-slate-900">{b.driver.name}</div>
            <div className="mt-0.5 text-[11.5px] text-slate-500">Score <span className={b.driver.score < 70 ? "font-semibold text-amber-600" : "font-semibold text-emerald-600"}>{b.driver.score}</span> · {b.driver.events} AI events</div>
          </div>
          <div className="rounded-xl bg-slate-50/80 p-3 ring-1 ring-slate-900/[0.05]">
            <div className="text-[11px] text-slate-400">Conductor</div>
            <div className="font-semibold text-slate-900">{b.conductor.name}</div>
            <div className="mt-0.5 text-[11.5px] text-slate-500">Trip: {b.trip_tickets} tix / {b.trip_apc} APC</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 text-[12px]">
          {Object.entries(b.devices).map(([k, v]) => (
            <div key={k} className="flex items-center justify-between rounded-xl bg-slate-50/80 px-3 py-1.5 ring-1 ring-slate-900/[0.04]">
              <span className="text-slate-600">{DEVICE_LABEL[k]}</span>
              <span className={v === "ok" ? "font-medium text-emerald-600" : "font-semibold text-rose-600"}>{v === "ok" ? "OK" : "Fault"}</span>
            </div>
          ))}
          <div className="flex items-center justify-between rounded-xl bg-slate-50/80 px-3 py-1.5 ring-1 ring-slate-900/[0.04]">
            <span className="flex items-center gap-1 text-slate-600">{b.soc !== null ? <BatteryCharging size={13} /> : <Fuel size={13} />}{b.fuel}</span>
            <span className="text-slate-700 font-medium">{b.soc !== null ? `${Math.round(b.soc)}% SoC` : "—"}</span>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2 rounded-xl bg-slate-50/80 p-3 text-center text-[11.5px] ring-1 ring-slate-900/[0.04]">
          <div><div className="text-slate-400">Km today</div><div className="font-semibold text-slate-900 tabular">{num(b.today_km)}</div></div>
          <div><div className="text-slate-400">Pax</div><div className="font-semibold text-slate-900 tabular">{num(b.today_pax)}</div></div>
          <div><div className="text-slate-400">Cash</div><div className="font-semibold text-slate-900 tabular">{inr(b.cash)}</div></div>
          <div><div className="text-slate-400">Digital</div><div className="font-semibold text-slate-900 tabular">{inr(b.digital)}</div></div>
        </div>

        {b.alerts.length > 0 && (
          <div>
            <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Recent alerts</h3>
            <ul className="space-y-1">
              {b.alerts.slice(0, 4).map((a) => (
                <li key={a.id} className="flex justify-between gap-2 text-[12px]">
                  <span className="truncate text-slate-700">{a.title}</span>
                  <span className="shrink-0 text-slate-400">{ago(a.ts)} · {a.status}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="space-y-2 border-t border-slate-900/[0.06] p-4">
        {toast && (
          <div className={clsx("rounded-xl px-3 py-2 text-[12px] font-medium ring-1 slide-in",
            toast.bad ? "bg-rose-50 text-rose-700 ring-rose-200/70" : "bg-blue-50 text-blue-700 ring-blue-200/70")}>
            {toast.msg}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Btn tone="danger" onClick={() => trigger("panic")}><Siren size={14} /> Simulate panic</Btn>
          <Btn onClick={() => trigger("fatigue")}><ShieldAlert size={14} /> Simulate fatigue</Btn>
          <Btn onClick={() => flash(`Calling ${b.driver.name} via VoIP (demo)`)}><Phone size={14} /> Call driver</Btn>
          <Btn onClick={jobcard}><Wrench size={14} /> Raise job card</Btn>
        </div>
      </div>
    </div>
  );
}
