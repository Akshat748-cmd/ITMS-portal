"use client";
import ResponsiveTable from "@/components/ResponsiveTable";

import { useState } from "react";
import clsx from "clsx";
import { CheckCircle2, FileSpreadsheet, Plus, ShieldAlert } from "lucide-react";
import { Btn, Card, PageHead, Pill, Stat, td, th } from "@/components/ui";
import { inr, istDateTime, num, send } from "@/lib/api";
import { useLive, usePoll } from "@/lib/live";

type Contract = {
  id: string; name: string; state: string; cls_match: string[];
  rate_km: number; assured_km_day: number; min_otp: number; min_vlt: number; max_credit_cap_pct: number;
};

type GccBill = {
  id: string; contract_id: string; operator: string; state: string; period: string; fleet_size: number;
  rate_km: number; assured_km: number; gross_km: number; dead_km: number; invalid_vlt_km: number; billable_km: number;
  gross_amount: number; net_payable: number; status: string; note: string; generated_at: string;
  penalties: { missed_trips: number; late_starts: number; breakdowns: number; vlt_downtime: number; cap_applied: number; total: number };
  sla: { otp_pct: number; min_otp: number; vlt_uptime_pct: number; min_vlt: number; missed_trips: number; breakdowns: number };
};

type ContractsRes = {
  contracts: Contract[];
  live_cycles: GccBill[];
  bills: GccBill[];
  summary: { operators: number; billable_km_today: number; payable_today: number; penalties_today: number };
};

export default function ContractsPage() {
  const { region } = useLive();
  const [data, reload] = usePoll<ContractsRes>(`/api/contracts?state=${region}`, 8000);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ msg: string; err?: boolean } | null>(null);
  const [disputeNote, setDisputeNote] = useState<Record<string, string>>({});

  async function generateMonthly(contractId: string) {
    setBusy(true);
    setNote(null);
    const ym = new Date().toISOString().slice(0, 7);
    try {
      const b = await send<GccBill>("/api/contracts/bills", { contract_id: contractId, period: ym });
      setNote({ msg: `Generated monthly GCC draft bill ${b.id} (${b.operator}) · Net ${inr(b.net_payable)}.` });
      reload();
    } catch (ex) {
      setNote({ msg: ex instanceof Error ? ex.message : "Failed to generate bill", err: true });
    } finally {
      setBusy(false);
    }
  }

  async function setBillStatus(billId: string, status: "Approved" | "Disputed") {
    setBusy(true);
    setNote(null);
    try {
      await send(`/api/contracts/bills/${billId}`, { status, note: disputeNote[billId] ?? "" }, "PATCH");
      setNote({ msg: `Bill ${billId} marked ${status}.` });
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
        eyebrow="Gross cost contract (GCC) & SLA billing"
        title="Verify every kilometre. Settle cleanly."
        sub="Compute private operator billing directly from AVLS billable km and AIS-140 uptime logs with transparent SLA penalty deductions."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
        <Stat label="Active operators" value={data ? data.summary.operators : "—"} sub="GCC / O&M SPVs in region" />
        <Stat label="Billable km (today)" tone="info" value={data ? `${num(data.summary.billable_km_today)} km` : "—"} sub="Excludes dead & invalid VLT km" />
        <Stat label="Accrued payable (today)" tone="ok" value={data ? inr(data.summary.payable_today) : "—"} sub="Net of SLA penalties" />
        <Stat label="SLA penalties (today)" tone={(data?.summary.penalties_today ?? 0) > 0 ? "warn" : "ok"} value={data ? inr(data.summary.penalties_today) : "—"} sub="Capped per O&M agreement" />
      </div>

      {note && (
        <div className={clsx("rounded-xl px-4 py-2.5 text-[12.5px] font-medium ring-1 slide-in",
          note.err ? "bg-rose-50 text-rose-700 ring-rose-200/80" : "bg-blue-50 text-blue-700 ring-blue-200/80")}>
          {note.msg}
        </div>
      )}

      {/* Live Daily Operator Cycle Previews */}
      <div className="grid gap-4 lg:grid-cols-2">
        {data?.live_cycles.map((c) => {
          const contract = data.contracts.find((x) => x.id === c.contract_id);
          return (
            <Card
              key={c.contract_id}
              title={c.operator}
              subtitle={`${c.fleet_size} buses · ₹${c.rate_km}/km · Assured ${num(c.assured_km)} km/day · Max cap ${contract?.max_credit_cap_pct ?? 10}%`}
              action={
                <Btn tone="primary" onClick={() => generateMonthly(c.contract_id)} disabled={busy}>
                  <Plus size={13} /> Generate monthly bill
                </Btn>
              }
            >
              <div className="grid grid-cols-2 gap-3 text-[12.5px] sm:grid-cols-4">
                <div><div className="text-slate-400 text-[11px]">Billable km</div><div className="font-semibold tabular text-slate-900">{num(c.billable_km)} km</div><div className="text-[11px] text-slate-400">-{c.dead_km} dead · -{c.invalid_vlt_km} VLT</div></div>
                <div><div className="text-slate-400 text-[11px]">OTP SLA</div><div className={clsx("font-semibold tabular", c.sla.otp_pct >= c.sla.min_otp ? "text-emerald-600" : "text-amber-600")}>{c.sla.otp_pct}%</div><div className="text-[11px] text-slate-400">Min {c.sla.min_otp}%</div></div>
                <div><div className="text-slate-400 text-[11px]">VLT uptime</div><div className={clsx("font-semibold tabular", c.sla.vlt_uptime_pct >= c.sla.min_vlt ? "text-emerald-600" : "text-rose-600")}>{c.sla.vlt_uptime_pct}%</div><div className="text-[11px] text-slate-400">Min {c.sla.min_vlt}%</div></div>
                <div><div className="text-slate-400 text-[11px]">Today net</div><div className="font-semibold tabular text-slate-900">{inr(c.net_payable)}</div><div className="text-[11px] text-rose-600">-{inr(c.penalties.total, false)} SLA</div></div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Billing Ledger */}
      <Card title="Operator settlement ledger" subtitle="Monthly / period GCC bills generated from AVLS & compliance telemetry" pad={false}>
        <div className="overflow-x-auto">
          <ResponsiveTable className="w-full">
            <thead className="border-b border-slate-900/[0.06]">
              <tr>
                <th className={th}>Bill ID</th><th className={th}>Operator · Period</th><th className={th}>Billable km</th>
                <th className={th}>Gross</th><th className={th}>Penalties breakdown</th><th className={th}>Net payable</th>
                <th className={th}>Status</th><th className={th}>Review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/[0.04]">
              {data?.bills.map((b) => (
                <tr key={b.id} className="hover:bg-slate-900/[0.02]">
                  <td className={clsx(td, "font-mono font-semibold text-slate-900")}>
                    <FileSpreadsheet size={13} className="inline mr-1 text-slate-400" />{b.id}
                  </td>
                  <td className={td}>
                    <div className="font-semibold text-slate-900">{b.operator}</div>
                    <div className="text-[11px] text-slate-400">{b.period} · {istDateTime(b.generated_at)}</div>
                  </td>
                  <td className={clsx(td, "tabular")}>{num(b.billable_km)} km</td>
                  <td className={clsx(td, "tabular")}>{inr(b.gross_amount)}</td>
                  <td className={td}>
                    <div className="font-semibold tabular text-rose-600">-{inr(b.penalties.total, false)}</div>
                    <div className="text-[11px] text-slate-400">Missed ₹{num(b.penalties.missed_trips)} · BD ₹{num(b.penalties.breakdowns)} · VLT ₹{num(b.penalties.vlt_downtime)}</div>
                  </td>
                  <td className={clsx(td, "tabular font-bold text-slate-900")}>{inr(b.net_payable)}</td>
                  <td className={td}>
                    <Pill tone={b.status === "Approved" ? "ok" : b.status === "Disputed" ? "bad" : "warn"}>{b.status}</Pill>
                    {b.note && <div className="mt-0.5 max-w-44 truncate text-[11px] text-slate-400">{b.note}</div>}
                  </td>
                  <td className={td}>
                    {b.status !== "Approved" ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          value={disputeNote[b.id] ?? ""}
                          onChange={(e) => setDisputeNote((m) => ({ ...m, [b.id]: e.target.value }))}
                          placeholder="Remark…"
                          className="min-h-8 w-28 rounded-lg border border-slate-200 bg-white px-2 text-[11.5px] text-slate-800 outline-none"
                        />
                        <button type="button" onClick={() => setBillStatus(b.id, "Approved")} disabled={busy}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-emerald-700">
                          <CheckCircle2 size={12} /> Approve
                        </button>
                        <button type="button" onClick={() => setBillStatus(b.id, "Disputed")} disabled={busy}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-[11.5px] font-medium text-rose-700 hover:bg-rose-100">
                          <ShieldAlert size={12} /> Dispute
                        </button>
                      </div>
                    ) : <span className="text-[11.5px] text-slate-400">Locked</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </ResponsiveTable>
        </div>
      </Card>
    </div>
  );
}
