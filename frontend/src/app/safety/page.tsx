"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download, Lock, Play, ShieldCheck, Sparkles } from "lucide-react";
import AlertInbox from "@/components/AlertInbox";
import { Btn, Card, Notice, PageHead, Pill, Stat } from "@/components/ui";
import { AI_LABEL, Alert, ago, clock, send } from "@/lib/api";
import { useLive, usePoll } from "@/lib/live";

type Safety = {
  counts: { type: string; count: number }[];
  events: { ts: string; type: string; bus_id: string; route: string; driver: string }[];
  drivers_low: { name: string; id: string; bus: string; route: string; score: number; events: number }[];
  drivers_top: { name: string; id: string; bus: string; route: string; score: number; events: number }[];
  avg_score: number;
  camera_faults: { bus: string; reg: string; nvr: string; dms: string }[];
  clips: Alert[];
};

const tip = {
  contentStyle: { background: "rgba(255,255,255,0.95)", border: "1px solid rgba(15,23,42,0.08)", borderRadius: 12, fontSize: 12, color: "#0f172a" },
  labelStyle: { color: "#64748b" },
};

function Clip({ a, onOpen }: { a: Alert; onOpen: () => void }) {
  return (
    <button onClick={onOpen} className="group cursor-pointer text-left">
      <div className="cam-noise relative aspect-video overflow-hidden rounded-xl border border-slate-200/80 shadow-xs transition-all group-hover:border-blue-500 group-hover:shadow-md">
        <span className="absolute left-2 top-1.5 font-mono text-[10px] text-white/85">{a.bus_id}</span>
        <span className="absolute right-2 top-1.5 font-mono text-[10px] text-white/70">{clock(a.ts)}</span>
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-white/20 text-white backdrop-blur-sm transition-transform group-hover:scale-105">
            <Play size={15} />
          </span>
        </span>
        <span className="absolute bottom-1.5 left-2 font-mono text-[10px] text-white/75">00:12 clip</span>
      </div>
      <div className="mt-1.5 truncate text-[12.5px] font-semibold text-slate-900">{a.title}</div>
      <div className="text-[11px] text-slate-400">{a.route} · {ago(a.ts)}</div>
    </button>
  );
}

export default function SafetyPage() {
  const { region, buses, kpis, pushAlert } = useLive();
  const [s, reloadSafety] = usePoll<Safety>(`/api/safety?state=${region}`, 5000);
  const [alerts, reloadAlerts] = usePoll<Alert[]>(`/api/alerts?state=${region}&limit=150`, 4000);
  const [clip, setClip] = useState<Alert | null>(null);
  const [exported, setExported] = useState("");
  const [simNote, setSimNote] = useState("");

  const total = s?.counts.reduce((a, c) => a + c.count, 0) ?? 0;

  async function simulateEvent() {
    const target = buses.find((b) => b.st === "running") ?? buses[0];
    if (!target) return;
    const kinds = ["fatigue", "distraction", "collision_warning", "overspeed"];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const a = await send<Alert>(`/api/buses/${target.id}/trigger`, { kind });
    pushAlert(a);
    reloadAlerts();
    reloadSafety();
    setSimNote(`Simulated "${a.title}" on ${target.id}`);
    setTimeout(() => setSimNote(""), 3500);
  }

  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="Safety & response"
        title="Clarity when it matters."
        sub="Prioritise incidents. Record decisions. Close the loop. Only alerts and 12-second clips travel over 4G."
        right={
          <Btn onClick={simulateEvent} className="w-full sm:w-auto">
            <Sparkles size={14} className="text-blue-600" /> Simulate event
          </Btn>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 sm:gap-4">
        <Stat label="Critical" tone="bad" value={kpis?.critical_open ?? 0} sub="Immediate operator attention" />
        <Stat label="Open incidents" value={kpis?.open_alerts ?? 0} sub="Awaiting resolution" />
        <Stat label="AI events today" value={total} sub="Edge NVR & DMS detections" />
        <Stat label="Avg driver score" tone="ok" value={s?.avg_score ?? "—"} sub="Fleet safety index (of 100)" />
      </div>

      <Notice icon={<ShieldCheck size={15} className="text-slate-400 shrink-0" />}>
        All events are simulated. No emergency service is connected; video evidence is an integration placeholder.
      </Notice>

      {simNote && (
        <div className="rounded-xl bg-blue-50 px-4 py-2.5 text-[12.5px] font-medium text-blue-700 ring-1 ring-blue-200/80 slide-in">
          {simNote}
        </div>
      )}

      {/* Primary Incident Queue */}
      <Card title="Incident queue" subtitle="Select an incident to inspect its timeline, assign a response unit, or close" pad={false}>
        <div className="max-h-[420px] flex flex-col">
          <AlertInbox alerts={alerts ?? []} onChanged={reloadAlerts} />
        </div>
      </Card>

      {/* Clips & AI Breakdown */}
      <div className="grid gap-5 xl:grid-cols-[1.45fr_1fr]">
        <Card title="Event clips (from AI alerts)" subtitle="12-second edge NVR clips pulled on exception">
          {clip ? (
            <div className="space-y-3">
              <div className="cam-noise relative aspect-video overflow-hidden rounded-xl border border-rose-500">
                <span className="absolute left-3 top-2 font-mono text-[12px] text-white/90">{clip.bus_id} · {clip.reg} · CAM 4 DMS</span>
                <span className="absolute right-3 top-2 font-mono text-[12px] text-rose-400">● EVENT</span>
                <span className="absolute bottom-2 left-3 font-mono text-[12px] text-white/75">{new Date(clip.ts).toLocaleString("en-IN")} · watermark CYGNEX-ITMS</span>
                <span className="absolute inset-0 grid place-items-center text-[13px] text-white/40">Simulated clip playback</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[14px] font-semibold text-slate-900">{clip.title}</div>
                  <div className="text-[12px] text-slate-500">{clip.detail} · driver {clip.driver}</div>
                </div>
                <div className="flex gap-2">
                  <Btn tone="primary" onClick={() => { setExported(`Evidence ${clip.id} exported with watermark · audit log entry created`); setTimeout(() => setExported(""), 3500); }}>
                    <Download size={14} /> Export evidence
                  </Btn>
                  <Btn onClick={() => setClip(null)}>Back to clips</Btn>
                </div>
              </div>
              {exported && (
                <div className="slide-in flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-[12px] font-medium text-emerald-700 ring-1 ring-emerald-200/80">
                  <Lock size={13} /> {exported}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3.5 md:grid-cols-4">
              {(s?.clips ?? []).slice(0, 8).map((a) => <Clip key={a.id} a={a} onOpen={() => setClip(a)} />)}
            </div>
          )}
        </Card>

        <Card title="Events by type" subtitle="Today&apos;s edge AI distribution">
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={(s?.counts ?? []).map((c) => ({ ...c, label: AI_LABEL[c.type] ?? c.type }))} layout="vertical" margin={{ left: 16 }}>
                <CartesianGrid stroke="rgba(15,23,42,0.06)" horizontal={false} />
                <XAxis type="number" tick={{ fill: "#64748b", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="label" tick={{ fill: "#334155", fontSize: 12 }} axisLine={false} tickLine={false} width={110} />
                <Tooltip {...tip} cursor={{ fill: "rgba(37,99,235,0.05)" }} />
                <Bar dataKey="count" fill="#2563eb" radius={[0, 6, 6, 0]} barSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Driver Scorecards & AI Feed */}
      <div className="grid gap-5 xl:grid-cols-3">
        <Card title="Drivers needing coaching" pad={false}>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-slate-900/[0.06]"><tr><th className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">Driver</th><th className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">Bus</th><th className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">Events</th><th className="px-3 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-400">Score</th></tr></thead>
              <tbody className="divide-y divide-slate-900/[0.04]">
                {s?.drivers_low.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-900/[0.02]">
                    <td className="px-3 py-2.5 text-[12.5px] font-medium text-slate-900 whitespace-nowrap">{d.name}</td>
                    <td className="px-3 py-2.5 text-[12.5px] text-slate-600 whitespace-nowrap">{d.bus}</td>
                    <td className="px-3 py-2.5 text-[12.5px] text-slate-600 tabular whitespace-nowrap">{d.events}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap"><Pill tone={d.score < 65 ? "bad" : d.score < 75 ? "warn" : "ok"}>{d.score}</Pill></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="Top-scoring drivers" pad={false}>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-slate-900/[0.06]"><tr><th className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">Driver</th><th className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">Route</th><th className="px-3 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-400">Score</th></tr></thead>
              <tbody className="divide-y divide-slate-900/[0.04]">
                {s?.drivers_top.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-900/[0.02]">
                    <td className="px-3 py-2.5 text-[12.5px] font-medium text-slate-900 whitespace-nowrap">{d.name}</td>
                    <td className="px-3 py-2.5 text-[12.5px] text-slate-600 whitespace-nowrap">{d.route}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap"><Pill tone="ok">{d.score}</Pill></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="AI event stream" pad={false}>
          <ul className="max-h-96 divide-y divide-slate-900/[0.04] overflow-y-auto">
            {s?.events.slice(0, 30).map((e, i) => (
              <li key={i} className="flex items-center justify-between gap-2 px-4 py-2.5 text-[12px]">
                <span className="min-w-0 truncate">
                  <span className="font-semibold text-slate-900">{AI_LABEL[e.type] ?? e.type}</span>
                  <span className="text-slate-400"> · {e.bus_id} · {e.driver}</span>
                </span>
                <span className="shrink-0 text-slate-400">{ago(e.ts)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title={`Camera health · ${s?.camera_faults.length ?? 0} buses with a fault`}>
        <div className="flex flex-wrap gap-2">
          {s?.camera_faults.length === 0 && <span className="text-[13px] text-slate-500">All onboard NVR &amp; DMS cameras recording normally.</span>}
          {s?.camera_faults.map((c) => (
            <span key={c.bus} className="rounded-xl border border-rose-200/80 bg-rose-50/70 px-3 py-1.5 text-[12px] text-slate-700">
              <strong className="text-slate-900">{c.bus}</strong> · {c.reg} · <span className="font-medium text-rose-700">{c.nvr !== "ok" ? "NVR fault" : "DMS camera fault"}</span>
            </span>
          ))}
        </div>
      </Card>
    </div>
  );
}
