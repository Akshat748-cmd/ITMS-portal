"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { AlertTriangle, Bus, Camera, CheckCircle2, ChevronRight, Gauge, PhoneForwarded, ShieldAlert, Siren, UserCheck, Video, Wrench } from "lucide-react";
import { Alert, SEV_COLOR, ago, clock, send } from "@/lib/api";
import { Btn, SevBadge } from "./ui";

const ICON: Record<string, React.ElementType> = {
  panic: Siren, breakdown: Wrench, overspeed: Gauge, fatigue: ShieldAlert, distraction: ShieldAlert,
  collision_warning: AlertTriangle, overcrowding: Bus, route_deviation: AlertTriangle, late_running: Bus,
  camera_tamper: Camera, revenue_leakage: AlertTriangle,
};
const SEV_RANK = { critical: 0, high: 1, medium: 2, low: 3 };
const ASSIGNEES = ["Depot supervisor", "Highway patrol unit", "Maintenance van", "Women's safety cell", "Traffic controller"];

function Countdown({ due }: { due: string }) {
  const [, force] = useState(0);
  useEffect(() => {
    const id = setInterval(() => force((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const s = Math.round((new Date(due).getTime() - Date.now()) / 1000);
  const over = s < 0;
  const a = Math.abs(s);
  const txt = a >= 60 ? `${Math.floor(a / 60)}m ${a % 60}s` : `${a}s`;
  return <span className={clsx("font-mono text-[11px] tabular", over ? "text-rose-600 font-medium" : "text-amber-600")}>{over ? `SLA breached ${txt}` : `SLA ${txt}`}</span>;
}

export default function AlertInbox({ alerts, onBus, onChanged, compact }: {
  alerts: Alert[]; onBus?: (id: string, lat: number, lng: number) => void; onChanged?: () => void; compact?: boolean;
}) {
  const [tab, setTab] = useState<"open" | "all" | "closed">("open");
  const [open, setOpen] = useState<string | null>(null);
  const [assignee, setAssignee] = useState(ASSIGNEES[0]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const list = alerts
    .filter((a) => (tab === "open" ? a.status !== "closed" : tab === "closed" ? a.status === "closed" : true))
    .sort((a, b) => (tab === "closed" ? 0 : SEV_RANK[a.severity] - SEV_RANK[b.severity]) || b.ts.localeCompare(a.ts));

  async function act(a: Alert, action: string) {
    setBusy(true);
    try {
      await send(`/api/alerts/${a.id}/action`, { action, note, assignee, by: "CCC Operator 1" });
      setNote("");
      onChanged?.();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex gap-1 border-b border-slate-900/[0.06] px-4 py-2.5" role="tablist">
        {(["open", "closed", "all"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={clsx("min-h-8 cursor-pointer rounded-full px-3 text-[12px] font-medium capitalize transition-colors",
              tab === t ? "bg-slate-900 text-white" : "text-slate-500 hover:bg-slate-900/5 hover:text-slate-800")}>
            {t === "closed" ? "Resolved" : t}
          </button>
        ))}
      </div>
      <ul className="min-h-0 flex-1 divide-y divide-slate-900/[0.05] overflow-y-auto">
        {list.length === 0 && <li className="p-8 text-center text-[13px] text-slate-400">No alerts in this queue.</li>}
        {list.map((a) => {
          const Icon = ICON[a.type] ?? AlertTriangle;
          const isOpen = open === a.id;
          return (
            <li key={a.id} className={clsx("slide-in transition-colors", a.severity === "critical" && a.status === "new" && "bg-rose-50/70")}>
              <button onClick={() => { setOpen(isOpen ? null : a.id); setNote(""); }} aria-expanded={isOpen}
                className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left hover:bg-slate-900/[0.02] sm:gap-3.5 sm:px-5 sm:py-3.5">
                <span className={clsx("grid h-9 w-9 shrink-0 place-items-center rounded-xl", a.severity === "critical" && a.status === "new" && "pulse-red")}
                  style={{ background: SEV_COLOR[a.severity] + "18", color: SEV_COLOR[a.severity] }}>
                  <Icon size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] sm:text-[13.5px] font-semibold text-slate-900">{a.title}</span>
                  <span className="block truncate text-[11.5px] sm:text-[12px] text-slate-500">{a.reg} · {a.bus_id} · {a.detail}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2 sm:gap-2.5">
                  {!compact && <SevBadge sev={a.severity} />}
                  <span className="hidden text-right sm:block">
                    <span className="block text-[11px] font-medium capitalize text-slate-700">{a.status}</span>
                    <span className="block text-[10.5px] text-slate-400">{ago(a.ts)}</span>
                  </span>
                  <ChevronRight size={15} className={clsx("text-slate-400 transition-transform", isOpen && "rotate-90")} />
                </span>
              </button>
              {isOpen && (
                <div className="space-y-3 border-t border-slate-900/[0.04] bg-slate-50/70 px-4 pb-4 pt-3 sm:px-5 sm:pl-16">
                  <div className="flex flex-wrap items-center gap-2">
                    {onBus && <Btn onClick={() => onBus(a.bus_id, a.lat, a.lng)}><Bus size={14} /> Locate bus</Btn>}
                    {onBus && a.has_clip && <Btn onClick={() => onBus(a.bus_id, a.lat, a.lng)}><Video size={14} /> Live video</Btn>}
                    {a.status === "new" && <Countdown due={a.sla_due} />}
                    {a.erss && <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">ERSS 112 forwarded</span>}
                  </div>
                  <ol className="space-y-1 border-l-2 border-slate-200 pl-3">
                    {a.timeline.map((t, i) => (
                      <li key={i} className="text-[12px] text-slate-500">
                        <span className="font-mono text-slate-700">{clock(t.ts)}</span> · <span className="capitalize font-medium text-slate-700">{t.action}</span> by {t.by}
                        {t.note && <span> — {t.note}</span>}
                      </li>
                    ))}
                  </ol>
                  {a.status !== "closed" && (
                    <div className="space-y-2 pt-1">
                      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add decision note or action taken…"
                        className="block min-h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-[13px] text-slate-900 outline-none focus:border-blue-500" />
                      <div className="flex flex-wrap items-center gap-2">
                        {a.status === "new" && <Btn tone="primary" disabled={busy} onClick={() => act(a, "ack")}><UserCheck size={14} /> Acknowledge</Btn>}
                        <select aria-label="Assign to" value={assignee} onChange={(e) => setAssignee(e.target.value)}
                          className="min-h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-[12px] text-slate-700 outline-none">
                          {ASSIGNEES.map((x) => <option key={x}>{x}</option>)}
                        </select>
                        <Btn disabled={busy} onClick={() => act(a, "assign")}>Assign</Btn>
                        <Btn disabled={busy} onClick={() => act(a, "escalate")}><PhoneForwarded size={14} /> Escalate</Btn>
                        <Btn disabled={busy} onClick={() => act(a, "close")}><CheckCircle2 size={14} /> Close</Btn>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
