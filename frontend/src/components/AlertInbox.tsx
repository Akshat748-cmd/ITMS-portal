"use client";

import { AttachmentView } from "@/components/AttachmentUpload";
import { useEffect, useState } from "react";
import clsx from "clsx";
import {
  AlertTriangle, Bus, Camera, CheckCircle2, ChevronRight, FileText, Gauge,
  MapPin, Phone, PhoneForwarded, ShieldAlert, Siren, UserCheck, Video, Wrench,
} from "lucide-react";
import { Alert, SEV_COLOR, ago, clock, get, istDateTime, send } from "@/lib/api";
import { Btn, SevBadge } from "./ui";

type SopStep = {
  id: string; order: number; label: string; sla_sec: number;
  done: boolean; by: string | null; ts: string | null; note: string; overdue?: boolean;
};
type Responder = { id: string; kind: string; name: string; phone: string; km: number; eta_min: number };
type SopRes = { alert: Alert; sop: { name: string; steps: SopStep[] }; elapsed_s: number; responders: Responder[] };

const ICON: Record<string, React.ElementType> = {
  panic: Siren, breakdown: Wrench, overspeed: Gauge, fatigue: ShieldAlert, distraction: ShieldAlert,
  collision_warning: AlertTriangle, overcrowding: Bus, route_deviation: AlertTriangle, late_running: Bus,
  camera_tamper: Camera, revenue_leakage: AlertTriangle,
};
const SEV_RANK = { critical: 0, high: 1, medium: 2, low: 3 };
const ASSIGNEES = ["Depot supervisor", "Highway patrol unit", "Maintenance van", "Women's safety cell", "Traffic controller"];

function Countdown({ due, nowMs }: { due: string; nowMs: number | null }) {
  if (nowMs === null) return <span className="font-mono text-[11px] text-slate-400">SLA —</span>;
  const s = Math.round((new Date(due).getTime() - nowMs) / 1000);
  const over = s < 0;
  const a = Math.abs(s);
  const txt = a >= 60 ? `${Math.floor(a / 60)}m ${a % 60}s` : `${a}s`;
  return <span className={clsx("font-mono text-[11px] tabular", over ? "text-rose-600 font-medium" : "text-amber-600")}>{over ? `SLA breached ${txt}` : `SLA ${txt}`}</span>;
}

function downloadDossier(a: Alert, sopData: SopRes | null) {
  const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c] ?? c));
  const stepsHtml = (sopData?.sop.steps ?? [])
    .map((s) => `<li><strong>[${s.done ? "DONE" : "OPEN"}] Step ${s.order}:</strong> ${esc(s.label)} ${s.by ? `— <em>${esc(s.by)} @ ${esc(istDateTime(s.ts!))}</em>` : ""}</li>`)
    .join("");
  const respHtml = (sopData?.responders ?? [])
    .map((r) => `<li><strong>${esc(r.kind.toUpperCase())}:</strong> ${esc(r.name)} · ${r.km} km (~${r.eta_min} min) · ${esc(r.phone)}</li>`)
    .join("");
  const tlHtml = a.timeline
    .map((t) => `<li><code>${esc(istDateTime(t.ts))}</code> · <strong>${esc(t.action)}</strong> by ${esc(t.by)} ${t.note ? `— ${esc(t.note)}` : ""}</li>`)
    .join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Incident Dossier ${esc(a.id)}</title>
  <style>body{font-family:system-ui,sans-serif;max-width:760px;margin:28px auto;color:#0f172a;line-height:1.5}
  h1{font-size:20px;margin:0 0 4px}h2{font-size:14px;text-transform:uppercase;color:#475569;margin-top:20px;border-bottom:1px solid #cbd5e1;padding-bottom:4px}
  .meta{background:#f8fafc;border:1px solid #e2e8f0;padding:12px;border-radius:8px;font-size:13px}
  @media print{.noprint{display:none}}</style></head><body>
  <button class="noprint" onclick="window.print()" style="float:right;padding:6px 12px">Print / Save PDF</button>
  <h1>Cygnex ITMS Incident Dossier · ${esc(a.id)}</h1>
  <div class="meta"><strong>${esc(a.title)}</strong> (${esc(a.severity.toUpperCase())})<br/>
  Bus: ${esc(a.bus_id)} (${esc(a.reg)}) · Route ${esc(a.route)} · Driver: ${esc(a.driver)}<br/>
  Raised: ${esc(istDateTime(a.ts))} IST · Status: ${esc(a.status)} · Clip Ref: ${a.has_clip ? `CAM4-${esc(a.id)} (12s Watermarked)` : "None"}</div>
  <h2>SOP Playbook: ${esc(sopData?.sop.name ?? "Standard")}</h2><ul>${stepsHtml || "<li>No SOP steps recorded</li>"}</ul>
  <h2>Nearest Emergency Responders</h2><ul>${respHtml || "<li>Unavailable</li>"}</ul>
  <h2>Audit Timeline</h2><ul>${tlHtml}</ul></body></html>`;
  const blob = new Blob([html], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const w = window.open(url, "_blank", "noopener,noreferrer");
  if (!w) {
    const link = document.createElement("a");
    link.href = url;
    link.download = `incident_${a.id}.html`;
    link.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export default function AlertInbox({ alerts, onBus, onChanged, compact }: {
  alerts: Alert[]; onBus?: (id: string, lat: number, lng: number) => void; onChanged?: () => void; compact?: boolean;
}) {
  const [tab, setTab] = useState<"open" | "all" | "closed">("open");
  const [open, setOpen] = useState<string | null>(null);
  const [sopMap, setSopMap] = useState<Record<string, SopRes>>({});
  const [assignee, setAssignee] = useState(ASSIGNEES[0]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    queueMicrotask(tick);
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    get<SopRes>(`/api/alerts/${open}/sop`, ctrl.signal)
      .then((res) => {
        if (!ctrl.signal.aborted) setSopMap((m) => ({ ...m, [open]: res }));
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [open, alerts]);

  const list = alerts
    .filter((a) => (tab === "open" ? a.status !== "closed" : tab === "closed" ? a.status === "closed" : true))
    .sort((a, b) => (tab === "closed" ? 0 : SEV_RANK[a.severity] - SEV_RANK[b.severity]) || b.ts.localeCompare(a.ts));

  async function act(a: Alert, action: string) {
    setBusy(true);
    setErr("");
    try {
      await send(`/api/alerts/${a.id}/action`, { action, note, assignee, by: "CCC Operator 1" });
      setNote("");
      onChanged?.();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Action failed");
      onChanged?.();
    } finally {
      setBusy(false);
    }
  }

  async function completeSopStep(a: Alert, stepId: string) {
    setBusy(true);
    setErr("");
    try {
      const updated = await send<SopRes>(`/api/alerts/${a.id}/sop/${stepId}`, { by: "CCC Operator 1", note });
      setSopMap((m) => ({ ...m, [a.id]: updated }));
      setNote("");
      onChanged?.();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Unable to log SOP step");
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
      {err && (
        <div className="mx-4 mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700 ring-1 ring-rose-200/80">
          {err}
        </div>
      )}
      <ul className="min-h-0 flex-1 divide-y divide-slate-900/[0.05] overflow-y-auto">
        {list.length === 0 && <li className="p-8 text-center text-[13px] text-slate-400">No alerts in this queue.</li>}
        {list.map((a) => {
          const Icon = ICON[a.type] ?? AlertTriangle;
          const isOpen = open === a.id;
          const sopData = sopMap[a.id] ?? null;
          return (
            <li key={a.id} className={clsx("slide-in transition-colors", a.severity === "critical" && a.status === "new" && "bg-rose-50/70")}>
              <button onClick={() => { setOpen(isOpen ? null : a.id); setNote(""); setErr(""); }} aria-expanded={isOpen}
                className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left hover:bg-slate-900/[0.02] sm:gap-3.5 sm:px-5 sm:py-3.5">
                <span className={clsx("grid h-9 w-9 shrink-0 place-items-center rounded-xl", a.severity === "critical" && a.status === "new" && "pulse-red")}
                  style={{ background: SEV_COLOR[a.severity] + "18", color: SEV_COLOR[a.severity] }}>
                  <Icon size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] sm:text-[13.5px] font-semibold text-slate-900">{a.title}</span>
                  <span className="block truncate text-[11.5px] sm:text-[12px] text-slate-500">{a.reg} · {a.bus_id} · {a.detail}</span>{a.attachments?.map(file=><AttachmentView key={file.id} attachment={file}/>)}
                </span>
                <span className="flex shrink-0 items-center gap-2 sm:gap-2.5">
                  {!compact && <SevBadge sev={a.severity} />}
                  <span className="hidden text-right sm:block">
                    <span className="block text-[11px] font-medium capitalize text-slate-700">{a.status}</span>
                    <span className="block text-[10.5px] text-slate-400">{nowMs !== null ? ago(a.ts, nowMs) : "—"}</span>
                  </span>
                  <ChevronRight size={15} className={clsx("text-slate-400 transition-transform", isOpen && "rotate-90")} />
                </span>
              </button>
              {isOpen && (
                <div className="space-y-3 border-t border-slate-900/[0.04] bg-slate-50/70 px-4 pb-4 pt-3 sm:px-5 sm:pl-16">
                  <div className="flex flex-wrap items-center gap-2">
                    {onBus && <Btn onClick={() => onBus(a.bus_id, a.lat, a.lng)}><Bus size={14} /> Locate bus</Btn>}
                    {onBus && a.has_clip && <Btn onClick={() => onBus(a.bus_id, a.lat, a.lng)}><Video size={14} /> Live video</Btn>}
                    <Btn onClick={() => downloadDossier(a, sopData)}><FileText size={14} /> Incident dossier PDF</Btn>
                    {a.status === "new" && <Countdown due={a.sla_due} nowMs={nowMs} />}
                    {a.erss && <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">Simulated ERSS forwarding</span>}
                  </div>

                  {/* Interactive SOP Playbook */}
                  {sopData && !compact && (
                    <div className="rounded-xl border border-slate-900/[0.06] bg-white/75 p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11.5px] font-semibold uppercase tracking-wider text-slate-500">
                        <span>SOP: {sopData.sop.name}</span>
                        <span>{sopData.sop.steps.filter((s) => s.done).length}/{sopData.sop.steps.length} complete</span>
                      </div>
                      <ul className="space-y-1.5">
                        {sopData.sop.steps.map((s) => (
                          <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50/80 px-2.5 py-1.5 text-[12px]">
                            <button type="button" disabled={busy || s.done || a.status === "closed"} onClick={() => completeSopStep(a, s.id)}
                              className="flex cursor-pointer items-center gap-2 text-left disabled:cursor-default">
                              <span className={clsx("grid h-4 w-4 place-items-center rounded border text-[10px]",
                                s.done ? "border-emerald-600 bg-emerald-600 text-white" : s.overdue ? "border-rose-500 text-rose-600" : "border-slate-300 bg-white")}>
                                {s.done ? "✓" : s.order}
                              </span>
                              <span className={s.done ? "line-through text-slate-400" : "font-medium text-slate-800"}>{s.label}</span>
                            </button>
                            <span className="font-mono text-[10.5px] text-slate-400">
                              {s.done && s.ts ? `${s.by} · ${clock(s.ts)}` : s.overdue ? <span className="font-semibold text-rose-600">Escalation SLA exceeded</span> : `Target ${s.sla_sec}s`}
                            </span>
                          </li>
                        ))}
                      </ul>

                      {/* Nearest Responders */}
                      <div className="pt-1">
                        <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Nearest responders to bus</div>
                        <div className="grid gap-1.5 sm:grid-cols-2">
                          {sopData.responders.map((r) => (
                            <div key={r.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-900/[0.05] bg-white px-2.5 py-1.5 text-[11.5px]">
                              <div className="min-w-0">
                                <div className="truncate font-semibold text-slate-800"><MapPin size={11} className="inline mr-1 text-blue-600" />{r.name}</div>
                                <div className="text-[10.5px] text-slate-400 uppercase">{r.kind} · {r.km} km (~{r.eta_min} min)</div>
                              </div>
                              <span className="shrink-0 font-mono text-[11px] text-slate-600"><Phone size={10} className="inline mr-0.5" />{r.phone}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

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
