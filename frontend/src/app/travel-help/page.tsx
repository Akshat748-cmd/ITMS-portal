"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Megaphone, MessageSquareWarning, ShieldCheck, Siren } from "lucide-react";
import { Btn, Card, Notice, PageHead } from "@/components/ui";
import { send } from "@/lib/api";
import { useLive, usePoll } from "@/lib/live";

type Bus = { id: string; route: string; route_name: string };
type BroadcastRes = { items: { id: string; title: string; msg_en: string; msg_mr: string; msg_hi: string; routes: string[] }[] };

export default function TravelHelpPage() {
  const { region } = useLive();
  const [buses, , busErr] = usePoll<Bus[]>(`/api/commuter/buses?state=${region}`, 10000);
  const [broadcasts] = usePoll<BroadcastRes>(`/api/broadcasts?state=${region}&channel=App`, 10000);
  const [busId, setBusId] = useState("");
  const [compDesc, setCompDesc] = useState("");
  const [sosSent, setSosSent] = useState("");
  const [compNote, setCompNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const selectedBus = busId || buses?.[0]?.id || "";

  async function triggerSos() {
    if (!selectedBus) return;
    setBusy(true);
    setErr("");
    try {
      await send("/api/passenger/sos", {
        bus_id: selectedBus,
        note: "Urgent women safety SOS via Help & Safety",
      });
      setSosSent(`Demo SOS sent to the control-room simulator; ERSS 112 is not connected for Bus ${selectedBus}.`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not send SOS alert.");
    } finally {
      setBusy(false);
    }
  }

  async function submitIssue(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBus || !compDesc.trim()) return;
    setBusy(true);
    setErr("");
    try {
      const res = await send<{ id: string }>("/api/grievances", {
        bus_id: selectedBus,
        category: "Passenger Feedback",
        description: compDesc.trim(),
        reporter: "Demo Commuter",
      });
      setCompNote(`Complaint ${res.id} filed and linked to Bus ${selectedBus} & NVR clip.`);
      setCompDesc("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not submit complaint.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="PASSENGER SUPPORT"
        title="Help & safety."
        sub="Emergency SOS 112 demo alert, active service advisories, and quick trip issue reporting."
        right={
          <Link href="/passenger" className="workspace-action secondary">
            Find a bus <ArrowRight size={16} />
          </Link>
        }
      />

      {!!broadcasts?.items.length && (
        <div className="glass-soft flex items-start gap-2.5 rounded-2xl border-amber-200 bg-amber-50/70 px-4 py-3 text-[12.5px] text-amber-800">
          <Megaphone size={16} className="mt-0.5 shrink-0 text-amber-600" />
          <div>
            <strong>{broadcasts.items[0].title}:</strong> {broadcasts.items[0].msg_en}
          </div>
        </div>
      )}

      {(err || busErr) && (
        <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 ring-1 ring-rose-200">
          {err || busErr}
        </p>
      )}
      {sosSent && (
        <p role="status" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 ring-1 ring-rose-200">
          {sosSent}
        </p>
      )}
      {compNote && (
        <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 ring-1 ring-emerald-200">
          {compNote}
        </p>
      )}

      <div className="personal-grid">
        <Card title="Women’s safety & SOS (#16)" subtitle="Send a priority alert to the CCC incident desk with vehicle telemetry">
          <div className="space-y-4">
            <label className="personal-field">
              Current bus
              <select
                className="module-input"
                value={selectedBus}
                onChange={(e) => setBusId(e.target.value)}
                disabled={!buses?.length}
              >
                {buses?.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.id} · {b.route} · {b.route_name}
                  </option>
                ))}
              </select>
            </label>
            <Btn tone="danger" className="w-full sm:w-auto" disabled={busy || !selectedBus} onClick={triggerSos}>
              <Siren size={15} /> Trigger Demo SOS 112
            </Btn>
            <p className="text-xs leading-relaxed text-slate-500">
              Also check <Link href="/my-tickets" className="font-medium text-blue-600 underline">My Tickets</Link> or book via{" "}
              <Link href="/passenger" className="font-medium text-blue-600 underline">Find a Bus</Link> to share live Safe Ride trip tracking links.
            </p>
          </div>
        </Card>

        <Card title="Report a trip issue (#18)" subtitle="Auto-links your selected bus and CCTV clip reference">
          <form onSubmit={submitIssue} className="space-y-4">
            <label className="personal-field">
              Issue details
              <textarea
                required
                minLength={5}
                maxLength={400}
                rows={3}
                value={compDesc}
                onChange={(e) => setCompDesc(e.target.value)}
                placeholder="Describe issue (e.g. skipped stop, overcrowding, AC issue)…"
                className="module-input"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <Btn type="submit" tone="primary" disabled={busy || !selectedBus}>
                <MessageSquareWarning size={15} /> Submit complaint
              </Btn>
              <Link href="/my-complaints" className="workspace-action secondary">
                My complaints <ArrowRight size={15} />
              </Link>
            </div>
          </form>
        </Card>
      </div>

      <Notice icon={<ShieldCheck size={15} className="shrink-0 text-blue-600" />}>
        Women&apos;s safety: panic and CCTV status below are simulated; emergency services are not connected.
      </Notice>
    </div>
  );
}
