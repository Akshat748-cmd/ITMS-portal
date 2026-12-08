"use client";

import { AttachmentView, type Attachment } from "@/components/AttachmentUpload";
import { useState } from "react";
import clsx from "clsx";
import { CheckCircle2, MessageSquareWarning, Video } from "lucide-react";
import { Btn, Card, PageHead, Pill, Stat } from "@/components/ui";
import { istDateTime, send } from "@/lib/api";
import { useLive, usePoll } from "@/lib/live";

type Grievance = {
  id: string; ts: string; sla_due: string; state: string; depot: string; bus_id: string;
  route: string; trip_id: string; driver: string; clip_ref: string; category: string;
  description: string; reporter: string; status: "Open" | "Assigned" | "Resolved";
  assignee: string | null; reply: string; attachments?: Attachment[];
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
          <div className="flex flex-wrap gap-1">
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
        <div className="grievance-cards">
          {!data && <p className="p-5 text-sm text-slate-500">Loading passenger cases…</p>}
          {data?.items.length === 0 && <p className="p-6 text-sm text-slate-500">No grievances match this filter.</p>}
          {data?.items.map((g) => <article key={g.id} className="grievance-case">
            <div className="grievance-case-main">
              <div className="flex flex-wrap items-center gap-3"><span className="font-mono text-xs font-semibold text-slate-600"><MessageSquareWarning size={13} className="mr-1 inline"/>{g.id}</span><Pill tone={g.status === "Resolved" ? "ok" : g.status === "Assigned" ? "warn" : "bad"}>{g.status}</Pill></div>
              <h3 className="mt-3 text-base font-semibold text-slate-900">{g.category}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{g.description}</p>
              {g.attachments?.map(a=><AttachmentView key={a.id} attachment={a}/>)}
              <dl className="grievance-metadata"><div><dt>Filed by</dt><dd>{g.reporter}<span>{istDateTime(g.ts)}</span></dd></div><div><dt>Vehicle / crew</dt><dd>{g.bus_id} · {g.route}<span>{g.driver}</span></dd></div><div><dt>Resolution due</dt><dd>{istDateTime(g.sla_due)}<span>{g.assignee || "Awaiting assignment"}</span></dd></div></dl>
              <div className="mt-3 flex items-start gap-2 text-xs text-blue-600"><Video size={14} className="shrink-0"/><span className="break-words">{g.trip_id} · Clip {g.clip_ref}</span></div>
            </div>
            <div className="grievance-case-actions">{g.status !== "Resolved" ? <>
              <label htmlFor={`reply-${g.id}`} className="text-xs font-semibold text-slate-600">Reply to passenger</label>
              <textarea id={`reply-${g.id}`} rows={3} value={replyDraft[g.id] ?? ""} onChange={(e) => setReplyDraft(m => ({...m,[g.id]:e.target.value}))} placeholder="Add investigation findings and a reply…" className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-800"/>
              <div className="mt-3 flex flex-wrap gap-2">{g.status === "Open" && <Btn disabled={busy} onClick={() => updateGrievance(g.id,"Assigned")}>Assign for review</Btn>}<Btn tone="primary" disabled={busy} onClick={() => updateGrievance(g.id,"Resolved")}><CheckCircle2 size={14}/>Resolve case</Btn></div>
            </> : <div className="rounded-xl border border-emerald-200/70 bg-emerald-50 p-4"><p className="flex items-center gap-2 text-sm font-semibold text-emerald-700"><CheckCircle2 size={17}/>Case resolved</p><p className="mt-2 text-sm leading-relaxed text-slate-600">{g.reply || "Resolution recorded."}</p></div>}</div>
          </article>)}
        </div>
      </Card>
    </div>
  );
}
