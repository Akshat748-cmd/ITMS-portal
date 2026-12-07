"use client";

import { useState } from "react";
import clsx from "clsx";
import { CheckCircle2, MessageSquareWarning, Video } from "lucide-react";
import { Btn, Card, PageHead, Pill, Stat, td, th } from "@/components/ui";
import { istDateTime, send } from "@/lib/api";
import { useLive, usePoll } from "@/lib/live";

type Grievance = {
  id: string; ts: string; sla_due: string; state: string; depot: string; bus_id: string;
  route: string; trip_id: string; driver: string; clip_ref: string; category: string;
  description: string; reporter: string; status: "Open" | "Assigned" | "Resolved";
  assignee: string | null; reply: string;
};

type GrievancesRes = {
  items: Grievance[];
  summary: { total: number; open: number; assigned: number; resolved: number };
};

export default function GrievancesPage() {
  const { region } = useLive();
  const [filter, setFilter] = useState<string>("all");
  const path = `/api/grievances?state=${region}${filter !== "all" ? `&status=${filter}` : ""}`;
  const [data, reload] = usePoll<GrievancesRes>(path, 6000);
  const [replyDraft, setReplyDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ msg: string; err?: boolean } | null>(null);

  async function updateGrievance(id: string, status: "Assigned" | "Resolved") {
    setBusy(true);
    setNote(null);
    try {
      await send(`/api/grievances/${id}`, {
        status,
        assignee: status === "Assigned" ? "Depot Traffic Inspector" : undefined,
        reply: replyDraft[id] || (status === "Resolved" ? "Verified CCTV & counselled crew." : "Assigned for depot review."),
      }, "PATCH");
      setNote({ msg: `Grievance ${id} updated to ${status}.` });
      reload();
    } catch (ex) {
      setNote({ msg: ex instanceof Error ? ex.message : "Update failed", err: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="Passenger grievance redressal"
        title="Complaints linked to proof."
        sub="Every complaint auto-attaches to its trip, driver, depot & onboard NVR clip reference with strict SLA resolution tracking."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
        <Stat label="Total logged" value={data ? data.summary.total : "—"} sub="Filtered region" />
        <Stat label="Open (Awaiting triage)" tone={(data?.summary.open ?? 0) > 0 ? "bad" : "ok"} value={data ? data.summary.open : "—"} sub="Needs depot assignment" />
        <Stat label="Assigned in review" tone="warn" value={data ? data.summary.assigned : "—"} sub="Depot investigating" />
        <Stat label="Resolved" tone="ok" value={data ? data.summary.resolved : "—"} sub="Closed with passenger reply" />
      </div>

      {note && (
        <div className={clsx("rounded-xl px-4 py-2.5 text-[12.5px] font-medium ring-1 slide-in",
          note.err ? "bg-rose-50 text-rose-700 ring-rose-200/80" : "bg-blue-50 text-blue-700 ring-blue-200/80")}>
          {note.msg}
        </div>
      )}

      <Card
        title="Grievance queue"
        subtitle="Filter and resolve commuter tickets & service feedback"
        action={
          <div className="flex gap-1">
            {(["all", "Open", "Assigned", "Resolved"] as const).map((s) => (
              <button key={s} onClick={() => setFilter(s)}
                className={clsx("min-h-8 cursor-pointer rounded-full px-3 text-[12px] font-medium capitalize",
                  filter === s ? "bg-slate-900 text-white" : "text-slate-500 hover:bg-slate-900/5")}>
                {s}
              </button>
            ))}
          </div>
        }
        pad={false}
      >
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-slate-900/[0.06]">
              <tr>
                <th className={th}>ID · Filed</th><th className={th}>Category &amp; Detail</th>
                <th className={th}>Trip · Driver · Evidence</th><th className={th}>SLA Due</th>
                <th className={th}>Status</th><th className={th}>Action / Reply</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/[0.04]">
              {data?.items.map((g) => (
                <tr key={g.id} className="hover:bg-slate-900/[0.02]">
                  <td className={td}>
                    <div className="font-mono font-semibold text-slate-900"><MessageSquareWarning size={13} className="inline mr-1 text-slate-400" />{g.id}</div>
                    <div className="text-[11px] text-slate-400">{istDateTime(g.ts)} · {g.reporter}</div>
                  </td>
                  <td className={td}>
                    <div className="font-semibold text-slate-900">{g.category}</div>
                    <div className="max-w-xs truncate text-[12px] text-slate-500" title={g.description}>{g.description}</div>
                  </td>
                  <td className={td}>
                    <div className="font-medium text-slate-800">{g.bus_id} · {g.route} · {g.driver}</div>
                    <div className="text-[11px] text-blue-600"><Video size={11} className="inline mr-1" />{g.trip_id} · Clip {g.clip_ref}</div>
                  </td>
                  <td className={clsx(td, "font-mono text-[12px]")}>{istDateTime(g.sla_due)}</td>
                  <td className={td}>
                    <Pill tone={g.status === "Resolved" ? "ok" : g.status === "Assigned" ? "warn" : "bad"}>{g.status}</Pill>
                    {g.reply && <div className="mt-1 max-w-44 truncate text-[11px] text-slate-400">{g.reply}</div>}
                  </td>
                  <td className={td}>
                    {g.status !== "Resolved" ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          value={replyDraft[g.id] ?? ""}
                          onChange={(e) => setReplyDraft((m) => ({ ...m, [g.id]: e.target.value }))}
                          placeholder="Reply to rider…"
                          className="min-h-8 w-36 rounded-lg border border-slate-200 bg-white px-2 text-[11.5px] text-slate-800 outline-none"
                        />
                        {g.status === "Open" && (
                          <Btn onClick={() => updateGrievance(g.id, "Assigned")} disabled={busy}>Assign</Btn>
                        )}
                        <Btn tone="primary" onClick={() => updateGrievance(g.id, "Resolved")} disabled={busy}>
                          <CheckCircle2 size={13} /> Resolve
                        </Btn>
                      </div>
                    ) : <span className="text-[11px] text-slate-400">Closed</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
