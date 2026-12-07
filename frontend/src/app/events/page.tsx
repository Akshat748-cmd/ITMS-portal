"use client";
import ResponsiveTable from "@/components/ResponsiveTable";

import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import clsx from "clsx";
import { AlertTriangle, Plus, ShieldAlert, Sparkles, Users } from "lucide-react";
import { Btn, Card, PageHead, Pill, Stat, td, th } from "@/components/ui";
import { num, send } from "@/lib/api";
import { useLive, usePoll } from "@/lib/live";

type EventAlloc = {
  depot: string; depot_name: string; buses_available: number; buses_allocated: number;
  crew_available: number; crew_allocated: number; shortfall_buses: number; shortfall_crew: number;
};

type FestivalEvent = {
  id: string; name: string; state: string; dates: string; destination: string;
  expected_pax: number; target_buses: number; target_crew: number; corridors: string[];
  seat_capacity_total: number; seats_booked: number;
  allocations: EventAlloc[];
  hotspots: { stand: string; crowd: string; occupancy_pct: number; waiting_pax: number }[];
  group_bookings: { id: string; org: string; seats: number; origin: string; status: string; qr?: string }[];
  fraud_checks: { id: string; qr_token: string; issue: string; severity: string; status: string }[];
};

const field = "min-h-10 rounded-xl border border-slate-200/90 bg-white px-3 text-[13px] text-slate-900 outline-none focus:border-blue-500";

export default function EventsPage() {
  const { region } = useLive();
  const [events, reload] = usePoll<FestivalEvent[]>(`/api/events?state=${region === "ALL" ? "ALL" : "MH"}`, 8000);
  const [pickId, setPickId] = useState("");
  const active = events?.find((e) => e.id === pickId) ?? events?.[0] ?? null;

  const [org, setOrg] = useState("");
  const [seats, setSeats] = useState(40);
  const [origin, setOrigin] = useState("Pune Swargate");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ msg: string; err?: boolean } | null>(null);

  const allocBuses = active?.allocations.reduce((s, a) => s + a.buses_allocated, 0) ?? 0;
  const allocCrew = active?.allocations.reduce((s, a) => s + a.crew_allocated, 0) ?? 0;
  const totalShortfall = active?.allocations.reduce((s, a) => s + a.shortfall_buses + a.shortfall_crew, 0) ?? 0;

  async function allocateMore(depot: string, busesAdd: number, crewAdd: number) {
    if (!active) return;
    setBusy(true);
    setNote(null);
    try {
      await send(`/api/events/${active.id}/allocate`, { depot, buses_add: busesAdd, crew_add: crewAdd });
      setNote({ msg: `Updated festival pool allocation for ${depot}.` });
      reload();
    } catch (ex) {
      setNote({ msg: ex instanceof Error ? ex.message : "Allocation failed", err: true });
    } finally {
      setBusy(false);
    }
  }

  async function submitGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!active || !org.trim()) return;
    setBusy(true);
    setNote(null);
    try {
      await send(`/api/events/${active.id}/bookings`, { org, seats: Number(seats), origin });
      setOrg("");
      setNote({ msg: `Reserved ${seats} festival seats for ${org}.` });
      reload();
    } catch (ex) {
      setNote({ msg: ex instanceof Error ? ex.message : "Group booking failed", err: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="Maharashtra special festival command"
        title="Wari & Ganeshotsav operations."
        sub="Coordinate extra depot buses, crew quotas, holding bays, group charters, and special ticket QR fraud screening."
        right={
          <select aria-label="Festival Event" value={active?.id ?? ""} onChange={(e) => setPickId(e.target.value)} className={clsx(field, "w-full sm:w-72")}>
            {events?.map((ev) => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
          </select>
        }
      />

      {active && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
            <Stat label="Expected pilgrims / riders" value={num(active.expected_pax)} sub={`${active.dates} · ${active.destination}`} />
            <Stat label="Buses & crew allocated" tone="info" value={`${allocBuses} / ${allocCrew}`} sub={`Target ${active.target_buses} buses · ${active.target_crew} crew`} />
            <Stat label="Shortfall warnings" tone={totalShortfall > 0 ? "warn" : "ok"} value={totalShortfall} sub="Unfilled depot resource slots" />
            <Stat label="Special seats booked" tone="ok" value={`${num(active.seats_booked)}/${num(active.seat_capacity_total)}`} sub={`Corridors ${active.corridors.join(", ")}`} />
          </div>

          {note && (
            <div className={clsx("rounded-xl px-4 py-2.5 text-[12.5px] font-medium ring-1 slide-in",
              note.err ? "bg-rose-50 text-rose-700 ring-rose-200/80" : "bg-blue-50 text-blue-700 ring-blue-200/80")}>
              {note.msg}
            </div>
          )}

          {/* Stand Hotspots & Fraud Flags */}
          <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
            <Card title="Depot quota & shortfall planner" subtitle="Adjust extra festival buses & crew against depot availability" pad={false}>
              <div className="overflow-x-auto">
                <ResponsiveTable className="w-full">
                  <thead className="border-b border-slate-900/[0.06]">
                    <tr><th className={th}>Depot</th><th className={th}>Buses</th><th className={th}>Crew</th><th className={th}>Shortfall</th><th className={th}>Adjust</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/[0.04]">
                    {active.allocations.map((a) => (
                      <tr key={a.depot}>
                        <td className={clsx(td, "font-semibold text-slate-900")}>{a.depot_name}</td>
                        <td className={clsx(td, "tabular")}>{a.buses_allocated}/{a.buses_available}</td>
                        <td className={clsx(td, "tabular")}>{a.crew_allocated}/{a.crew_available}</td>
                        <td className={td}>
                          {a.shortfall_buses + a.shortfall_crew > 0 ? (
                            <Pill tone="warn"><AlertTriangle size={11} className="mr-1" />-{a.shortfall_buses} bus / -{a.shortfall_crew} crew</Pill>
                          ) : <Pill tone="ok">Covered</Pill>}
                        </td>
                        <td className={td}>
                          <div className="flex gap-1.5">
                            <Btn onClick={() => allocateMore(a.depot, 1, 2)} disabled={busy}>+1 Bus / +2 Crew</Btn>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </ResponsiveTable>
              </div>
            </Card>

            <Card title="Holding bay crowd hotspots" subtitle="Live pressure across departure terminals">
              <div className="space-y-3">
                {active.hotspots.map((h) => (
                  <div key={h.stand} className="glass-soft rounded-xl p-3">
                    <div className="flex items-center justify-between gap-2 text-[13px]">
                      <span className="font-semibold text-slate-900">{h.stand}</span>
                      <Pill tone={h.crowd === "Critical" ? "bad" : h.crowd === "High" ? "warn" : "info"}>{h.crowd} · {h.waiting_pax} waiting</Pill>
                    </div>
                    <div className="mt-2 h-1.5 rounded-full bg-slate-200/80">
                      <div className={clsx("h-1.5 rounded-full", h.occupancy_pct > 90 ? "bg-rose-500" : "bg-amber-500")} style={{ width: `${h.occupancy_pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* Group Bookings + QR Resale Fraud Checks */}
          <div className="grid gap-5 lg:grid-cols-2">
            <Card title="Group bookings & special charters" subtitle="Bulk pilgrim mandal & commuter group intake">
              <form onSubmit={submitGroup} className="mb-4 flex flex-wrap gap-2">
                <input required value={org} onChange={(e) => setOrg(e.target.value)} placeholder="Group / Mandal name…" className={clsx(field, "flex-1 min-w-44")} />
                <input type="number" min={1} max={180} value={seats} onChange={(e) => setSeats(Number(e.target.value))} className={clsx(field, "w-24")} />
                <input required value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="Origin stand" className={clsx(field, "w-40")} />
                <Btn type="submit" tone="primary" disabled={busy}><Plus size={14} /> Reserve</Btn>
              </form>
              <ul className="divide-y divide-slate-900/[0.04] rounded-xl border border-slate-900/[0.06]">
                {active.group_bookings.map((g) => (
                  <li key={g.id} className="flex items-center justify-between gap-2 px-3.5 py-2 text-[12.5px]">
                    <span><strong className="text-slate-900">{g.org}{g.qr && <div className="mt-2"><QRCodeSVG value={g.qr} size={80} title="Single-use group entry QR" /></div>}</strong> · {g.origin}</span>
                    <span className="flex items-center gap-2"><Users size={12} className="text-slate-400" /> {g.seats} seats <Pill tone="ok">{g.status}</Pill></span>
                  </li>
                ))}
              </ul>
            </Card>

            <Card title="Festival ticket fraud screening" subtitle="Duplicate QR scans & bulk resale checks">
              <div className="space-y-2">
                {active.fraud_checks.map((f) => (
                  <div key={f.id} className="flex items-start justify-between gap-2 rounded-xl bg-rose-50/75 p-3 ring-1 ring-rose-200/80 text-[12.5px]">
                    <div>
                      <div className="font-semibold text-rose-950"><ShieldAlert size={14} className="inline mr-1" />{f.qr_token}</div>
                      <div className="text-rose-700">{f.issue}</div>
                    </div>
                    <Pill tone="bad">{f.status}</Pill>
                  </div>
                ))}
                <div className="flex items-center gap-2 pt-2 text-[12px] text-slate-400">
                  <Sparkles size={13} className="text-blue-500" /> Single-use QR locks (#15) block duplicate boarding across special stalls.
                </div>
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
