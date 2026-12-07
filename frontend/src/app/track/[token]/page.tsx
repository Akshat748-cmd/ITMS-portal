"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import FleetMap from "@/components/FleetMap";
import { AdhBadge, Card, PageHead, Pill } from "@/components/ui";
import { BusLite, istDateTime } from "@/lib/api";
import { usePoll } from "@/lib/live";

type TrackRes = {
  token: string; bus_id: string; route: string; from_stop: string; to_stop: string; expires_at: string;
  reg: string; cls: string; lat: number; lng: number; heading: number; speed: number; adh: string;
  next_stop: string | null; towards: string;
  safety: { cctv_ok: boolean; panic_ok: boolean; woman_conductor: boolean };
};

function TrackShareInner() {
  const params = useParams<{ token: string }>();
  const token = params?.token ?? "";
  const [data, , err] = usePoll<TrackRes>(token ? `/api/track/${encodeURIComponent(token)}` : null, 3000);

  if (err && !data) {
    return (
      <div className="mx-auto max-w-xl py-10">
        <Card title="Share link expired or unavailable" subtitle="Ask the passenger to generate a fresh Safe Ride link from their active ticket.">
          <p className="text-[13px] text-rose-600">{err}</p>
        </Card>
      </div>
    );
  }

  const buses: BusLite[] = data ? [{
    id: data.bus_id, lat: data.lat, lng: data.lng, h: data.heading, st: "running",
    adh: data.adh, occ: 24, cap: 44, spd: data.speed, route: data.route, state: "MH", cls: data.cls, delay: 0,
  }] : [];

  return (
    <div className="mx-auto max-w-3xl space-y-5 py-2">
      <PageHead
        eyebrow="Safe Ride live trip share"
        title={data ? `Bus ${data.bus_id} · To ${data.towards}` : "Connecting to Safe Ride…"}
        sub={data ? `${data.route} · ${data.reg} · Share valid until ${istDateTime(data.expires_at)} IST` : "Public read-only commuter tracking view"}
      />

      {data && (
        <>
          <div className="glass relative h-[320px] sm:h-[400px] overflow-hidden rounded-2xl p-1.5">
            <div className="relative h-full w-full overflow-hidden rounded-[14px]">
              <FleetMap
                buses={buses}
                selected={data.bus_id}
                center={[data.lat, data.lng]}
                zoom={11}
                className="absolute inset-0"
              />
            </div>
          </div>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[15px] font-bold text-slate-900">Next stop: {data.next_stop ?? "En route"}</div>
                <div className="text-[12.5px] text-slate-500">Speed {data.speed} km/h · From {data.from_stop} to {data.to_stop}</div>
              </div>
              <AdhBadge adh={data.adh} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Pill tone={data.safety.cctv_ok ? "ok" : "warn"}><ShieldCheck size={12} className="mr-1" /> CCTV {data.safety.cctv_ok ? "Active" : "Checking"}</Pill>
              <Pill tone={data.safety.panic_ok ? "ok" : "warn"}>Panic test · simulated</Pill>
              {data.safety.woman_conductor && <Pill tone="brand">Woman Conductor Onboard</Pill>}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

export default function TrackSharePage() {
  return (
    <Suspense fallback={<div className="p-6 text-[13px] text-slate-400">Connecting to Safe Ride…</div>}>
      <TrackShareInner />
    </Suspense>
  );
}
