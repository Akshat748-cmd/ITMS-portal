"use client";

import { useState } from "react";
import clsx from "clsx";
import { Bus, Calendar, CheckCircle2, Megaphone, ShieldCheck, Smartphone, Wrench } from "lucide-react";
import { Btn, Card, PageHead, Pill } from "@/components/ui";
import { Depot, send } from "@/lib/api";
import { useLive, usePoll } from "@/lib/live";

type CrewWorkspace = {
  depot: string; depot_name: string;
  roster: { id: string; name: string; role: string; bus: string }[];
  member: { id: string; name: string; role: string; bus: string; route: string; shift: string; rest_hours?: number; weekly_hours?: number };
  trips: { id: string; sched_dep: string; sched_arr: string; from_stop: string; to_stop: string; status: string }[];
  dispatch_instruction: string | null;
  broadcasts: { id: string; title: string; msg_en: string }[];
  safety_score: number; coaching_tip: string;
  leaves: { id: string; from_date: string; to_date: string; reason: string; status: string }[];
};

type AssistPing = { id: string; bus_id: string; route: string; stop: string; need: string; status: string };
const field = "min-h-10 w-full rounded-xl border border-slate-200/90 bg-white px-3 text-[13px] text-slate-900 outline-none focus:border-blue-500";

export default function CrewAppPage() {
  const { region } = useLive();
  const [depots] = usePoll<Depot[]>(`/api/depots?state=${region}`, 0);
  const [depotPick, setDepotPick] = useState("");
  const activeDepot = depots?.some((d) => d.code === depotPick) ? depotPick : (depots?.[0]?.code ?? "MH-SWG");
  const [crewPick, setCrewPick] = useState("");
  const path = `/api/crew/${activeDepot}/workspace${crewPick ? `?crew_id=${encodeURIComponent(crewPick)}` : ""}`;
  const [ws, reload] = usePoll<CrewWorkspace>(activeDepot ? path : null, 5000);

  const [bdIssue, setBdIssue] = useState("");
  const [bdPhoto, setBdPhoto] = useState("engine_check.jpg");
  const [lvFrom, setLvFrom] = useState("2026-12-14");
  const [lvTo, setLvTo] = useState("2026-12-15");
  const [lvReason, setLvReason] = useState("");
  const [foundItem, setFoundItem] = useState("");
  const [note, setNote] = useState<{ msg: string; err?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [assistPings] = usePoll<AssistPing[]>(ws?.member.bus ? `/api/passenger/assist-pings/${ws.member.bus}` : null, 5000);

  async function reportBreakdown(e: React.FormEvent) {
    e.preventDefault();
    if (!ws || !bdIssue.trim()) return;
    setBusy(true);
    setNote(null);
    try {
      await send("/api/crew/breakdown", { depot: ws.depot, crew_id: ws.member.id, issue: bdIssue, photo_name: bdPhoto });
      setBdIssue("");
      setNote({ msg: `Breakdown sent to CCC (#3) & Depot job card opened for ${ws.member.bus}.` });
      reload();
    } catch (ex) {
      setNote({ msg: ex instanceof Error ? ex.message : "Failed to submit breakdown", err: true });
    } finally {
      setBusy(false);
    }
  }

  async function requestLeave(e: React.FormEvent) {
    e.preventDefault();
    if (!ws || !lvReason.trim()) return;
    setBusy(true);
    setNote(null);
    try {
      await send("/api/crew/leave", { depot: ws.depot, crew_id: ws.member.id, from_date: lvFrom, to_date: lvTo, reason: lvReason });
      setLvReason("");
      setNote({ msg: `Leave request submitted to ${ws.depot_name} roster (#2).` });
      reload();
    } catch (ex) {
      setNote({ msg: ex instanceof Error ? ex.message : "Leave request failed", err: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="Driver & conductor mobile console (#30)"
        title="Staff app, synced live."
        sub="Consolidated duty card (#1), CCC dispatch holds (#8), breakdown alerts (#3/#29), leave requests (#2), and safety coaching."
        right={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <select aria-label="Depot" value={activeDepot} onChange={(e) => { setDepotPick(e.target.value); setCrewPick(""); }} className={clsx(field, "sm:w-52")}>
              {depots?.map((d) => <option key={d.code} value={d.code}>{d.name}</option>)}
            </select>
            <select aria-label="Crew member" value={ws?.member.id ?? crewPick} onChange={(e) => setCrewPick(e.target.value)} className={clsx(field, "sm:w-56")}>
              {ws?.roster.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.role} · {m.bus})</option>)}
            </select>
          </div>
        }
      />

      {note && (
        <div className={clsx("rounded-xl px-4 py-2.5 text-[12.5px] font-medium ring-1 slide-in",
          note.err ? "bg-rose-50 text-rose-700 ring-rose-200/80" : "bg-blue-50 text-blue-700 ring-blue-200/80")}>
          {note.msg}
        </div>
      )}

      {ws && (
        <div className="mx-auto max-w-md space-y-4 rounded-3xl border border-slate-300/60 bg-slate-100/60 p-3.5 shadow-xl dark:border-slate-700/60 dark:bg-slate-900/60">
          <div className="flex items-center justify-between px-1 text-[11px] font-mono text-slate-500">
            <span><Smartphone size={12} className="inline mr-1" />CYGNEX CREW OS</span>
            <span>{ws.depot_name}</span>
          </div>

          {ws.dispatch_instruction && (
            <div className="rounded-2xl bg-rose-600 p-4 text-white shadow-md slide-in space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-100">CCC Headway Instruction (#8)</div>
              <div className="text-[14.5px] font-bold">{ws.dispatch_instruction}</div>
              <button
                type="button"
                onClick={() => send("/api/crew/ack-instruction", { bus_id: ws.member.bus, crew_id: ws.member.id }).then(reload)}
                className="min-h-9 cursor-pointer rounded-xl bg-white px-3 text-[12px] font-semibold text-rose-700 hover:bg-rose-50"
              >
                <CheckCircle2 size={13} className="inline mr-1" /> Acknowledge instruction
              </button>
            </div>
          )}

          {!!ws.broadcasts.length && (
            <div className="rounded-2xl bg-amber-50 p-3 text-[12px] text-amber-800 ring-1 ring-amber-200/70">
              <Megaphone size={13} className="inline mr-1 text-amber-600" />
              <strong>{ws.broadcasts[0].title}:</strong> {ws.broadcasts[0].msg_en}
            </div>
          )}

          <Card title={`Today's duty · ${ws.member.name}`} subtitle={`${ws.member.role} · Bus ${ws.member.bus} · Route ${ws.member.route}`}>
            <div className="flex items-center justify-between text-[12.5px] mb-3">
              <span><Bus size={13} className="inline mr-1 text-blue-600" />Shift {ws.member.shift}</span>
              <Pill tone="ok">Score {ws.safety_score}/100</Pill>
            </div>
            <ul className="space-y-1.5 text-[12px]">
              {ws.trips.slice(0, 4).map((t) => (
                <li key={t.id} className="flex items-center justify-between rounded-xl bg-slate-50/90 px-3 py-2">
                  <span><strong className="font-mono">{t.sched_dep}–{t.sched_arr}</strong> · {t.from_stop} → {t.to_stop}</span>
                  <Pill tone={t.status === "Dispatched" ? "info" : t.status === "Completed" ? "ok" : "mute"}>{t.status}</Pill>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="Safety & coaching" subtitle={ws.coaching_tip}>
            <div className="flex items-center gap-2 text-[12.5px] text-slate-600">
              <ShieldCheck size={16} className="text-emerald-600 shrink-0" />
              <span>Rest {ws.member.rest_hours ?? 12}h · Weekly duty {ws.member.weekly_hours ?? 32}h</span>
            </div>
          </Card>

          <Card title="Report breakdown / incident">
            <form onSubmit={reportBreakdown} className="space-y-2.5">
              <input required value={bdIssue} onChange={(e) => setBdIssue(e.target.value)} placeholder="Describe mechanical fault or incident…" className="min-h-10 w-full rounded-xl border border-slate-200/90 bg-white px-3 text-[13px] text-slate-900 outline-none focus:border-blue-500" />
              <div className="flex gap-2">
                <input value={bdPhoto} onChange={(e) => setBdPhoto(e.target.value)} aria-label="Attachment name" className="min-h-10 flex-1 rounded-xl border border-slate-200/90 bg-white px-3 font-mono text-[12px] text-slate-900 outline-none focus:border-blue-500" />
                <Btn type="submit" tone="danger" disabled={busy}><Wrench size={14} /> Send alert</Btn>
              </div>
            </form>
          </Card>

          {!!assistPings?.length && (
            <div className="rounded-2xl bg-sky-50 p-3 text-[12px] text-sky-800 ring-1 ring-sky-200">
              <strong>Accessibility Alert (#17):</strong> {assistPings[0].need} requested at <strong>{assistPings[0].stop}</strong>
            </div>
          )}

          <Card title="Log found item (#19)" subtitle="Auto-matches commuter Lost & Found reports">
            <form onSubmit={async (e) => {
              e.preventDefault();
              if (!foundItem.trim()) return;
              const r = await send<{ status: string }>("/api/lost-found", { kind: "Found", bus_id: ws.member.bus, item: foundItem, contact: ws.member.name });
              setFoundItem("");
              setNote({ msg: `Found item logged (${r.status}).` });
            }} className="flex gap-2">
              <input required value={foundItem} onChange={(e) => setFoundItem(e.target.value)} placeholder="Item found on seat…"
                className="min-h-10 flex-1 rounded-xl border border-slate-200/90 bg-white px-3 text-[13px] text-slate-900 outline-none" />
              <Btn type="submit" tone="primary">Log found</Btn>
            </form>
          </Card>

          <Card title="Apply for leave">
            <form onSubmit={requestLeave} className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <input type="date" value={lvFrom} onChange={(e) => setLvFrom(e.target.value)} className="min-h-10 w-full rounded-xl border border-slate-200/90 bg-white px-3 text-[13px] text-slate-900 outline-none" />
                <input type="date" value={lvTo} onChange={(e) => setLvTo(e.target.value)} className="min-h-10 w-full rounded-xl border border-slate-200/90 bg-white px-3 text-[13px] text-slate-900 outline-none" />
              </div>
              <input required value={lvReason} onChange={(e) => setLvReason(e.target.value)} placeholder="Leave reason…" className="min-h-10 w-full rounded-xl border border-slate-200/90 bg-white px-3 text-[13px] text-slate-900 outline-none" />
              <Btn type="submit" tone="primary" className="w-full" disabled={busy}><Calendar size={14} /> Submit leave request</Btn>
            </form>
            {!!ws.leaves.length && (
              <ul className="mt-3 space-y-1.5 text-[11.5px]">
                {ws.leaves.map((l) => (
                  <li key={l.id} className="flex items-center justify-between text-slate-600">
                    <span>{l.from_date} → {l.to_date} ({l.reason})</span>
                    <Pill tone={l.status === "Approved" ? "ok" : "warn"}>{l.status}</Pill>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
