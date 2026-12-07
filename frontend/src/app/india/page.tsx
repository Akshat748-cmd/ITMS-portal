"use client";
import ResponsiveTable from "@/components/ResponsiveTable";

import { useRouter } from "next/navigation";
import clsx from "clsx";
import { ArrowRight, CheckCircle2, CircleDashed, FlaskConical } from "lucide-react";
import FleetMap from "@/components/FleetMap";
import { Card, PageHead, Pill, Stat, td, th } from "@/components/ui";
import { BusLite, inr, num } from "@/lib/api";
import { useLive, usePoll } from "@/lib/live";
import { INDIA_VIEW } from "@/lib/useRegionGeo";

const STATUS = {
  live: { color: "#10b981", label: "Live", tone: "ok" as const, icon: CheckCircle2 },
  pilot: { color: "#f59e0b", label: "Pilot", tone: "warn" as const, icon: FlaskConical },
  onboarding: { color: "#64748b", label: "Onboarding", tone: "mute" as const, icon: CircleDashed },
};

const PHASES = [
  { n: 1, title: "Phase 1 · Maharashtra", body: "Full fleet live: 11 depots, 16 inter-city routes, AVLS, AFCS, video AI, depot system and the Pune CCC.", status: "live" as const },
  { n: 2, title: "Phase 2 · Pilot states", body: "Goa, Karnataka, Gujarat and Delhi NCR run a pilot on priority corridors to validate ticketing, tracking and video.", status: "pilot" as const },
  { n: 3, title: "Phase 3 · National rollout", body: "Tamil Nadu, Uttar Pradesh, Rajasthan, Telangana, West Bengal and Kerala onboard onto the same cloud platform.", status: "onboarding" as const },
];

export default function India() {
  const { regions, setRegion } = useLive();
  const router = useRouter();
  const [buses] = usePoll<BusLite[]>("/api/buses?state=ALL", 4000);

  const totals = regions.reduce(
    (a, r) => ({ buses: a.buses + r.buses, live: a.live + r.in_service, rev: a.rev + r.revenue_today, depots: a.depots + r.depots, alerts: a.alerts + r.open_alerts }),
    { buses: 0, live: 0, rev: 0, depots: 0, alerts: 0 },
  );

  function open(code: string) {
    setRegion(code);
    router.push("/");
  }

  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="National expansion"
        title="One platform. Every state."
        sub="Maharashtra goes live first, then the same platform scales state by state across one cloud, one data model, and one control-room workflow."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
        <Stat label="States on platform" value={regions.length} sub={`${regions.filter((r) => r.status === "live").length} live · ${regions.filter((r) => r.status === "pilot").length} pilot`} />
        <Stat label="Buses tracked" value={num(totals.buses)} sub={`${num(totals.live)} in service · ${totals.depots} depots`} />
        <Stat label="Revenue today (all India)" tone="ok" value={inr(totals.rev)} sub="Unified AFCS ledger" />
        <Stat label="Open incidents" tone={totals.alerts > 0 ? "warn" : "ok"} value={totals.alerts} sub="Across all states" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr] lg:gap-5">
        <div className="glass relative h-[320px] sm:h-[460px] overflow-hidden rounded-2xl p-1.5">
          <div className="relative h-full w-full overflow-hidden rounded-[14px]">
            <FleetMap
              buses={buses ?? []}
              center={INDIA_VIEW.center}
              zoom={INDIA_VIEW.zoom}
              className="absolute inset-0"
              markers={regions.map((r) => ({
                id: r.code, lat: r.center[0], lng: r.center[1], label: r.name,
                color: STATUS[r.status].color, size: 8 + Math.sqrt(r.buses) * 1.35,
              }))}
              onMarker={open}
              onSelect={() => {}}
            />
            <div className="glass absolute left-2.5 top-2.5 sm:left-3 sm:top-3 flex max-w-[calc(100%-60px)] flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-1.5 sm:px-3.5 sm:py-2 text-[11px] sm:text-[12px] text-slate-700">
              {Object.values(STATUS).map((s) => (
                <span key={s.label} className="flex items-center gap-1.5 font-medium">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />{s.label}
                </span>
              ))}
              <span className="hidden text-slate-400 sm:inline">· click a state to open its control room</span>
            </div>
          </div>
        </div>

        <div className="space-y-3.5">
          {PHASES.map((p) => {
            const S = STATUS[p.status];
            return (
              <div key={p.n} className="glass flex gap-3.5 rounded-2xl p-5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: S.color + "1A", color: S.color }}>
                  <S.icon size={20} />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-[14.5px] font-semibold text-slate-900">{p.title}</h3>
                    <Pill tone={S.tone}>{S.label}</Pill>
                  </div>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500">{p.body}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <Card title="State rollout directory" subtitle="Click Control room on any state to switch live telemetry" pad={false}>
        <div className="overflow-x-auto">
          <ResponsiveTable className="w-full">
            <thead className="border-b border-slate-900/[0.06]">
              <tr>
                <th className={th}>State</th><th className={th}>Phase</th><th className={th}>Status</th><th className={th}>Depots</th>
                <th className={th}>Routes</th><th className={th}>Buses</th><th className={th}>In service</th><th className={th}>On-time</th>
                <th className={th}>Revenue today</th><th className={th}>Alerts</th><th className={th}></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/[0.04]">
              {regions.map((r) => (
                <tr key={r.code} className="hover:bg-slate-900/[0.02]">
                  <td className={clsx(td, "font-semibold text-slate-900")}>{r.name}</td>
                  <td className={td}>{r.phase}</td>
                  <td className={td}><Pill tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Pill></td>
                  <td className={clsx(td, "tabular")}>{r.depots}</td>
                  <td className={clsx(td, "tabular")}>{r.routes}</td>
                  <td className={clsx(td, "tabular")}>{r.buses}</td>
                  <td className={clsx(td, "tabular")}>{r.in_service}</td>
                  <td className={clsx(td, "tabular font-medium", r.on_time_pct < 60 ? "text-amber-600" : "text-emerald-600")}>{r.on_time_pct}%</td>
                  <td className={clsx(td, "tabular font-medium text-slate-800")}>{inr(r.revenue_today)}</td>
                  <td className={clsx(td, "tabular font-medium", r.open_alerts > 5 && "text-rose-600")}>{r.open_alerts}</td>
                  <td className={td}>
                    <button onClick={() => open(r.code)} className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-[12px] font-medium text-blue-600 hover:bg-blue-50">
                      Control room <ArrowRight size={13} />
                    </button>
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
