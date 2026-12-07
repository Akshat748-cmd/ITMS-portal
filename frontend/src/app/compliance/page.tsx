"use client";
import ResponsiveTable from "@/components/ResponsiveTable";

import { useState } from "react";
import clsx from "clsx";
import { CheckCircle2, Download, ShieldAlert, Siren } from "lucide-react";
import { Btn, Card, PageHead, Pill, Stat, td, th } from "@/components/ui";
import { API, istDateTime, send } from "@/lib/api";
import { useLive, usePoll } from "@/lib/live";

type DeviceRow = {
  bus_id: string; reg: string; route: string; depot: string; state: string; cls: string;
  compliant: boolean; reasons: string[]; imei: string; model: string; esim: string;
  cert_expiry: string; packet_rate_s: number; last_packet_ts: string; erss_registered: boolean;
  panic_tested_ts: string; panic_test_ok: boolean;
};

type ComplianceRes = {
  summary: { total: number; compliant: number; non_compliant: number; compliance_pct: number; expiring_30d: number; erss_linked: number };
  depots: { depot: string; name: string; total: number; compliant: number; pct: number }[];
  devices: DeviceRow[];
};

export default function CompliancePage() {
  const { region, role } = useLive();
  const [depotFilter, setDepotFilter] = useState("");
  const [onlyBad, setOnlyBad] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const [note, setNote] = useState<{ msg: string; err?: boolean } | null>(null);

  const path = `/api/compliance?state=${region}${depotFilter ? `&depot=${encodeURIComponent(depotFilter)}` : ""}`;
  const [data, reload] = usePoll<ComplianceRes>(path, 8000);

  const list = (data?.devices ?? []).filter((d) => !onlyBad || !d.compliant);

  async function panicTest(busId: string) {
    setTesting(busId);
    setNote(null);
    try {
      await send(`/api/compliance/${busId}/panic-test`, {});
      setNote({ msg: `AIS-140 panic heartbeat & ERSS 112 sync verified for ${busId}.` });
      reload();
    } catch (ex) {
      setNote({ msg: ex instanceof Error ? ex.message : "Test failed", err: true });
    } finally {
      setTesting(null);
    }
  }

  const exportUrl = `${API}/api/compliance/export?demo_role=${role}&state=${region}${depotFilter ? `&depot=${encodeURIComponent(depotFilter)}` : ""}`;

  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="Regulatory & hardware audit"
        title="AIS-140 compliance dashboard."
        sub="Track IRNSS/NavIC VLT certificates, packet telemetry health, and ERSS 112 panic connectivity across every bus."
        right={
          <a href={exportUrl} download
            className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-[13px] font-medium text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700 sm:w-auto">
            <Download size={15} /> Export RTO CSV
          </a>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
        <Stat label="Fleet compliant" tone="ok" value={data ? `${data.summary.compliance_pct}%` : "—"} sub={data ? `${data.summary.compliant} of ${data.summary.total} VLTs` : ""} />
        <Stat label="Non-compliant buses" tone={(data?.summary.non_compliant ?? 0) > 0 ? "bad" : "ok"} value={data ? data.summary.non_compliant : "—"} sub="Action required before dispatch" />
        <Stat label="Cert expiring < 30d" tone={(data?.summary.expiring_30d ?? 0) > 0 ? "warn" : "ok"} value={data ? data.summary.expiring_30d : "—"} sub="Renewal alerts" />
        <Stat label="ERSS 112 registered" tone="info" value={data ? data.summary.erss_linked : "—"} sub="State emergency backend ready" />
      </div>

      {note && (
        <div className={clsx("rounded-xl px-4 py-2.5 text-[12.5px] font-medium ring-1 slide-in",
          note.err ? "bg-rose-50 text-rose-700 ring-rose-200/80" : "bg-emerald-50 text-emerald-700 ring-emerald-200/80")}>
          {note.msg}
        </div>
      )}

      <Card title="Compliance by depot" subtitle="Click any depot card to filter VLT audit table">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {data?.depots.map((d) => (
            <button key={d.depot} onClick={() => setDepotFilter((cur) => (cur === d.depot ? "" : d.depot))}
              className={clsx("cursor-pointer rounded-xl border p-3 text-left transition-all",
                depotFilter === d.depot ? "border-blue-500 bg-blue-50/70" : "border-slate-900/[0.06] bg-white/75 hover:bg-white")}>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[13px] font-semibold text-slate-900">{d.name}</span>
                <Pill tone={d.pct >= 98 ? "ok" : d.pct >= 90 ? "warn" : "bad"}>{d.pct}%</Pill>
              </div>
              <div className="mt-1.5 h-1.5 rounded-full bg-slate-200/80">
                <div className={clsx("h-1.5 rounded-full", d.pct >= 98 ? "bg-emerald-500" : d.pct >= 90 ? "bg-amber-500" : "bg-rose-500")} style={{ width: `${d.pct}%` }} />
              </div>
              <div className="mt-1 text-[11px] text-slate-400">{d.compliant}/{d.total} compliant</div>
            </button>
          ))}
        </div>
      </Card>

      <Card
        title={`VLT device audit (${list.length})`}
        subtitle="AIS-140 hardware status & simulated ERSS 112 panic verification"
        action={
          <div className="flex items-center gap-2">
            {depotFilter && <Btn onClick={() => setDepotFilter("")}>Clear depot</Btn>}
            <Btn onClick={() => setOnlyBad((v) => !v)} tone={onlyBad ? "danger" : "default"}>
              <ShieldAlert size={14} /> {onlyBad ? "Showing non-compliant" : "Non-compliant only"}
            </Btn>
          </div>
        }
        pad={false}
      >
        <div className="max-h-[460px] overflow-auto">
          <ResponsiveTable className="w-full">
            <thead className="sticky top-0 bg-white/95 backdrop-blur border-b border-slate-900/[0.06]">
              <tr>
                <th className={th}>Bus</th><th className={th}>IMEI · Hardware</th><th className={th}>Cert expiry</th>
                <th className={th}>Packet rate</th><th className={th}>ERSS 112</th><th className={th}>Last panic test</th>
                <th className={th}>Status</th><th className={th}>Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/[0.04]">
              {list.map((d) => (
                <tr key={d.bus_id} className="hover:bg-slate-900/[0.02]">
                  <td className={td}><div className="font-semibold text-slate-900">{d.bus_id}</div><div className="text-[11px] text-slate-400">{d.reg} · {d.route}</div></td>
                  <td className={td}><div className="font-mono text-[12px] text-slate-800">{d.imei}</div><div className="text-[11px] text-slate-400">{d.model} · {d.esim}</div></td>
                  <td className={clsx(td, "font-mono")}>{d.cert_expiry}</td>
                  <td className={clsx(td, "tabular")}>{d.packet_rate_s > 0 ? `${d.packet_rate_s}s` : "Offline"}</td>
                  <td className={td}><Pill tone={d.erss_registered ? "ok" : "bad"}>{d.erss_registered ? "Linked" : "Missing"}</Pill></td>
                  <td className={td}>{istDateTime(d.panic_tested_ts)}</td>
                  <td className={td}>
                    {d.compliant ? (
                      <Pill tone="ok"><CheckCircle2 size={11} className="mr-1" /> Compliant</Pill>
                    ) : (
                      <div className="space-y-0.5">
                        <Pill tone="bad">Non-compliant</Pill>
                        <div className="text-[11px] text-rose-600">{d.reasons.join(" · ")}</div>
                      </div>
                    )}
                  </td>
                  <td className={td}>
                    <Btn onClick={() => panicTest(d.bus_id)} disabled={testing === d.bus_id}>
                      <Siren size={13} /> {testing === d.bus_id ? "Testing…" : "Test panic"}
                    </Btn>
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
