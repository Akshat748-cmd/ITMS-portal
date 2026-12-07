"use client";
import ResponsiveTable from "@/components/ResponsiveTable";

import { useEffect, useMemo, useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download, Lock, Megaphone, Play, ShieldCheck, Sparkles, X } from "lucide-react";
import AlertInbox from "@/components/AlertInbox";
import { Btn, Card, Notice, PageHead, Pill, Stat } from "@/components/ui";
import { AI_LABEL, Alert, CHART_TIP, ago, clock, istDateTime, send } from "@/lib/api";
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

function Clip({ a, nowMs, onOpen }: { a: Alert; nowMs?: number; onOpen: () => void }) {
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
      <div className="text-[11px] text-slate-400">{a.route} · {ago(a.ts, nowMs)}</div>
    </button>
  );
}

export default function SafetyPage() {
  const { region, buses, kpis, pushAlert } = useLive();
  const [s, reloadSafety] = usePoll<Safety>(`/api/safety?state=${region}`, 5000);
  const [openAlerts, reloadOpen] = usePoll<Alert[]>(`/api/alerts?state=${region}&status=open&limit=500`, 4000);
  const [closedAlerts, reloadClosed] = usePoll<Alert[]>(`/api/alerts?state=${region}&status=closed&limit=100`, 10000);
  const [clip, setClip] = useState<Alert | null>(null);
  const [exported, setExported] = useState("");
  const [simNote, setSimNote] = useState<{ msg: string; err?: boolean } | null>(null);
  const [nowMs, setNowMs] = useState<number>(0);
  const [showBroadcaster, setShowBroadcaster] = useState(false);
  const [brdTitle, setBrdTitle] = useState("NH-48 Corridor Delay");
  const [brdEn, setBrdEn] = useState("NH-48 slow near Lonavala Ghat. Expect 20 min delay.");
  const [brdMr, setBrdMr] = useState("एनएच-४८ लोणावळा घाटात वाहतूक संथ आहे. २० मिनिटे विलंब.");
  const [brdHi, setBrdHi] = useState("एनएच-48 लोनावला घाट के पास यातायात धीमा है। 20 मिनट देरी।");
  const [brdRoutes, setBrdRoutes] = useState("MH-01, MH-04");
  const [broadcasts, reloadBroadcasts] = usePoll<{ items: { id: string; title: string; msg_en: string; msg_mr: string; channels: string[]; routes: string[] }[]; templates: { id: string; label: string; routes: string[]; msg_en: string; msg_mr: string; msg_hi: string }[] }>(`/api/broadcasts?state=${region}`, 10000);
  const exportTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const simTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setNowMs(Date.now()));
    const id = setInterval(() => setNowMs(Date.now()), 15000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(id);
      if (exportTimer.current) clearTimeout(exportTimer.current);
      if (simTimer.current) clearTimeout(simTimer.current);
    };
  }, []);

  const alerts = useMemo(() => {
    const merged: Alert[] = [];
    const seen = new Set<string>();
    for (const a of [...(openAlerts ?? []), ...(closedAlerts ?? [])]) {
      if (!seen.has(a.id)) {
        seen.add(a.id);
        merged.push(a);
      }
    }
    return merged;
  }, [openAlerts, closedAlerts]);

  function reloadAlerts() {
    reloadOpen();
    reloadClosed();
  }

  const total = s?.counts.reduce((a, c) => a + c.count, 0) ?? 0;

  async function simulateEvent() {
    const target = buses.find((b) => b.st === "running") ?? buses[0];
    if (!target) return;
    const kinds = ["fatigue", "distraction", "collision_warning", "overspeed"];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    try {
      const a = await send<Alert>(`/api/buses/${target.id}/trigger`, { kind });
      pushAlert(a);
      reloadAlerts();
      reloadSafety();
      setSimNote({ msg: `Simulated "${a.title}" on ${target.id}` });
    } catch (e) {
      setSimNote({ msg: e instanceof Error ? e.message : "Failed to simulate event", err: true });
    }
    if (simTimer.current) clearTimeout(simTimer.current);
    simTimer.current = setTimeout(() => setSimNote(null), 3500);
  }

  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="Safety & response"
        title="Clarity when it matters."
        sub="Prioritise incidents. Record decisions. Close the loop. Only alerts and 12-second clips travel over 4G."
        right={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Btn onClick={() => setShowBroadcaster((v) => !v)} tone={showBroadcaster ? "primary" : "default"} className="w-full sm:w-auto">
              <Megaphone size={14} /> Disruption broadcast
            </Btn>
            <Btn onClick={simulateEvent} className="w-full sm:w-auto">
              <Sparkles size={14} className="text-blue-600" /> Simulate event
            </Btn>
          </div>
        }
      />

      {showBroadcaster && (
        <Card
          title="Multi-channel disruption broadcast (#22)"
          subtitle="Push one synchronized notice to Passenger App, Bus-Stop LED Boards, Onboard PIS & ETIMs"
          action={<Btn tone="ghost" onClick={() => setShowBroadcaster(false)}><X size={15} /></Btn>}
          className="slide-in"
        >
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {broadcasts?.templates.map((tpl) => (
                <button key={tpl.id} type="button"
                  onClick={() => { setBrdTitle(tpl.label); setBrdEn(tpl.msg_en); setBrdMr(tpl.msg_mr); setBrdHi(tpl.msg_hi); setBrdRoutes(tpl.routes.join(", ")); }}
                  className="cursor-pointer rounded-full bg-slate-100 px-3 py-1 text-[11.5px] font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700">
                  Template: {tpl.label}
                </button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input value={brdTitle} onChange={(e) => setBrdTitle(e.target.value)} placeholder="Title"
                className="min-h-9 rounded-xl border border-slate-200 bg-white px-3 text-[13px] text-slate-900" />
              <input value={brdRoutes} onChange={(e) => setBrdRoutes(e.target.value)} placeholder="Target routes (e.g. MH-01, MH-04)"
                className="min-h-9 rounded-xl border border-slate-200 bg-white px-3 text-[13px] text-slate-900" />
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <textarea rows={2} value={brdEn} onChange={(e) => setBrdEn(e.target.value)} placeholder="English"
                className="rounded-xl border border-slate-200 bg-white p-2.5 text-[12px] text-slate-900" />
              <textarea rows={2} value={brdMr} onChange={(e) => setBrdMr(e.target.value)} placeholder="Marathi (मराठी)"
                className="rounded-xl border border-slate-200 bg-white p-2.5 text-[12px] text-slate-900" />
              <textarea rows={2} value={brdHi} onChange={(e) => setBrdHi(e.target.value)} placeholder="Hindi (हिंदी)"
                className="rounded-xl border border-slate-200 bg-white p-2.5 text-[12px] text-slate-900" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {["App", "Stop LED", "Bus PIS", "ETIM"].map((c) => <Pill key={c} tone="info">{c}</Pill>)}
              </div>
              <Btn tone="primary" onClick={async () => {
                await send("/api/broadcasts", {
                  state: region === "ALL" ? "MH" : region,
                  routes: brdRoutes.split(",").map((x) => x.trim()).filter(Boolean),
                  stops: [], channels: ["App", "Stop LED", "Bus PIS", "ETIM"],
                  title: brdTitle, msg_en: brdEn, msg_mr: brdMr, msg_hi: brdHi,
                });
                reloadBroadcasts();
                setSimNote({ msg: `Published multi-channel broadcast "${brdTitle}"` });
              }}>Publish to all channels</Btn>
            </div>
            {!!broadcasts?.items.length && (
              <ul className="divide-y divide-slate-900/[0.04] rounded-xl border border-slate-900/[0.06] text-[12px]">
                {broadcasts.items.map((b) => (
                  <li key={b.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <div><strong className="text-slate-900">{b.title}</strong> · {b.msg_en} <span className="text-slate-400">({b.routes.join(", ") || "All routes"})</span></div>
                    <button type="button" onClick={() => send(`/api/broadcasts/${b.id}`, {}, "DELETE").then(reloadBroadcasts)}
                      className="cursor-pointer text-rose-600 hover:underline">Clear</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
        <Stat label="Critical" tone="bad" value={kpis?.critical_open ?? 0} sub="Immediate operator attention" />
        <Stat label="Open incidents" value={kpis?.open_alerts ?? 0} sub="Awaiting resolution" />
        <Stat label="AI events today" value={total} sub="Edge NVR & DMS detections" />
        <Stat label="Avg driver score" tone="ok" value={s?.avg_score ?? "—"} sub="Fleet safety index (of 100)" />
      </div>

      <Notice icon={<ShieldCheck size={15} className="text-slate-400 shrink-0" />}>
        All events are simulated. No emergency service is connected; video evidence is an integration placeholder.
      </Notice>

      {simNote && (
        <div className={`rounded-xl px-4 py-2.5 text-[12.5px] font-medium ring-1 slide-in ${simNote.err ? "bg-rose-50 text-rose-700 ring-rose-200/80" : "bg-blue-50 text-blue-700 ring-blue-200/80"}`}>
          {simNote.msg}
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
                <span className="absolute bottom-2 left-3 font-mono text-[12px] text-white/75">{istDateTime(clip.ts)} · watermark CYGNEX-ITMS</span>
                <span className="absolute inset-0 grid place-items-center text-[13px] text-white/40">Simulated clip playback</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[14px] font-semibold text-slate-900">{clip.title}</div>
                  <div className="text-[12px] text-slate-500">{clip.detail} · driver {clip.driver}</div>
                </div>
                <div className="flex gap-2">
                  <Btn tone="primary" onClick={() => {
                    setExported(`Evidence ${clip.id} exported with watermark · audit log entry created`);
                    if (exportTimer.current) clearTimeout(exportTimer.current);
                    exportTimer.current = setTimeout(() => setExported(""), 3500);
                  }}>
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
              {(s?.clips ?? []).slice(0, 8).map((a) => <Clip key={a.id} a={a} nowMs={nowMs || undefined} onOpen={() => setClip(a)} />)}
            </div>
          )}
        </Card>

        <Card title="Events by type" subtitle="Today&apos;s edge AI distribution">
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={(s?.counts ?? []).map((c) => ({ ...c, label: AI_LABEL[c.type] ?? c.type }))} layout="vertical" margin={{ left: 16 }}>
                <CartesianGrid stroke="var(--chart-grid)" horizontal={false} />
                <XAxis type="number" tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="label" tick={{ fill: "var(--ink-soft)", fontSize: 12 }} axisLine={false} tickLine={false} width={110} />
                <Tooltip {...CHART_TIP} cursor={{ fill: "rgba(37,99,235,0.08)" }} />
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
            <ResponsiveTable className="w-full">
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
            </ResponsiveTable>
          </div>
        </Card>

        <Card title="Top-scoring drivers" pad={false}>
          <div className="overflow-x-auto">
            <ResponsiveTable className="w-full">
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
            </ResponsiveTable>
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
                <span className="shrink-0 text-slate-400">{ago(e.ts, nowMs || undefined)}</span>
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
