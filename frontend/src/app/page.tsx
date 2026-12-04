"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertTriangle, ArrowRight, ChevronRight, MapPin, ShieldCheck, Siren, Ticket, Waypoints } from "lucide-react";
import FleetMap from "@/components/FleetMap";
import BusDrawer from "@/components/BusDrawer";
import { Btn, PageHead, Stat } from "@/components/ui";
import { Alert, inr, num } from "@/lib/api";
import { useLive, usePoll } from "@/lib/live";
import { useRegionGeo } from "@/lib/useRegionGeo";

export default function CommandCentre() {
  const { region, regions, buses, kpis, alertFeed } = useLive();
  const { routes, stops, view } = useRegionGeo();
  const [alerts] = usePoll<Alert[]>(`/api/alerts?state=${region}&limit=50`, 4000);
  const [selected, setSelected] = useState<string | null>(null);
  const [focus, setFocus] = useState<[number, number] | null>(null);
  const [banner, setBanner] = useState<Alert | null>(null);
  const [todayLabel, setTodayLabel] = useState("");

  useEffect(() => {
    setTodayLabel(new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }));
  }, []);

  useEffect(() => {
    const crit = alertFeed.find((a) => a.severity === "critical" && a.status === "new");
    if (crit && crit.id !== banner?.id && Date.now() - new Date(crit.ts).getTime() < 20000) {
      setBanner(crit);
    }
  }, [alertFeed]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => setSelected(null), [region]);

  const regionName = regions.find((r) => r.code === region)?.name ?? "All India";
  const criticalOpen = (alerts ?? []).filter((a) => a.status !== "closed" && (a.severity === "critical" || a.severity === "high"));

  function locate(id: string, lat: number, lng: number) {
    setSelected(id);
    setFocus([lat, lng]);
  }

  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="Your city, moving well"
        title="A clear view. A smoother day."
        sub={todayLabel ? `${todayLabel} · ${regionName} operations` : `${regionName} operations`}
        right={
          <Link
            href="/fleet"
            className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-[13px] font-medium text-white shadow-sm shadow-blue-600/20 transition-colors hover:bg-blue-700 sm:w-auto"
          >
            Open live fleet <ArrowRight size={15} />
          </Link>
        }
      />

      {banner && (
        <div role="alert" className="glass flex flex-wrap items-center gap-3 rounded-2xl border-rose-200 bg-rose-50/85 px-4 py-3 slide-in">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-rose-600 text-white pulse-red"><Siren size={18} /></span>
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-semibold text-rose-950">{banner.title} · {banner.bus_id} ({banner.reg})</div>
            <div className="text-[12px] text-rose-700">{banner.detail} · Route {banner.route} · forwarded to ERSS 112</div>
          </div>
          <Btn tone="danger" onClick={() => locate(banner.bus_id, banner.lat, banner.lng)}>Open live video</Btn>
          <Btn tone="ghost" onClick={() => setBanner(null)}>Dismiss</Btn>
        </div>
      )}

      {/* 3 Clean Primary KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <Stat
          label="Buses on the move"
          value={kpis ? <>{num(kpis.in_service)}<span className="text-[16px] font-normal text-slate-400">/{num(kpis.buses)}</span></> : "—"}
          sub={kpis ? `${kpis.depot} in depot · ${kpis.moving} actively running` : "Connecting to live telemetry…"}
        />
        <Stat
          label="On-time performance"
          tone="ok"
          value={kpis ? `${kpis.on_time_pct}%` : "—"}
          sub={kpis ? `Running trips within 5 min schedule (${kpis.late} late)` : ""}
        />
        <Stat
          label="Collected today"
          value={kpis ? inr(kpis.revenue_today) : "—"}
          sub={kpis ? `${kpis.digital_pct}% digital · ${num(kpis.pax_today)} passengers` : ""}
        />
      </div>

      {/* Clean Hero Map + Optional Slide-in Drawer */}
      <div className="flex flex-col gap-4 lg:flex-row">
        <div className="glass relative h-[320px] w-full shrink-0 overflow-hidden rounded-2xl p-1.5 sm:h-[430px] lg:w-auto lg:flex-1">
          <div className="relative h-full w-full overflow-hidden rounded-[14px]">
            <FleetMap
              buses={buses}
              routes={routes}
              stops={stops}
              alerts={criticalOpen}
              selected={selected}
              onSelect={(id) => setSelected(id)}
              center={view.center}
              zoom={view.zoom}
              focus={focus}
              className="absolute inset-0"
            />
            <div className="glass absolute left-2.5 top-2.5 sm:left-3 sm:top-3 flex max-w-[calc(100%-60px)] items-center gap-2 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 text-[11.5px] sm:text-[12px]">
              <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
              <div className="min-w-0">
                <div className="font-semibold text-slate-800 leading-tight">Fleet overview</div>
                <div className="truncate text-[10.5px] sm:text-[11px] text-slate-500">{buses.length} live vehicles · tap any bus</div>
              </div>
            </div>
            <div className="glass absolute bottom-2.5 left-2.5 sm:bottom-3 sm:left-3 flex max-w-[calc(100%-24px)] sm:max-w-md items-center gap-2.5 rounded-xl px-3 py-1.5 sm:px-3.5 sm:py-2 text-[11.5px] sm:text-[12px]">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-600"><Waypoints size={15} /></span>
              <div className="min-w-0">
                <div className="truncate font-semibold text-slate-800 leading-tight">{kpis?.routes ?? "—"} routes. One connected fleet.</div>
                <div className="truncate text-[10.5px] sm:text-[11px] text-slate-500">Live operations across {regionName}</div>
              </div>
            </div>
          </div>
        </div>

        {selected && (
          <div className="fixed inset-0 z-50 flex items-end bg-slate-900/25 backdrop-blur-xs lg:static lg:inset-auto lg:z-auto lg:block lg:bg-transparent lg:backdrop-blur-none">
            <aside className="glass flex h-[85vh] w-full flex-col overflow-hidden rounded-t-2xl shadow-2xl lg:h-[430px] lg:w-[390px] lg:rounded-2xl lg:shadow-none">
              <BusDrawer id={selected} onClose={() => setSelected(null)} />
            </aside>
          </div>
        )}
      </div>

      {/* Compact Attention Strip */}
      <Link
        href="/safety"
        className="glass-soft flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-[13px] transition-colors hover:bg-white/80"
      >
        <div className="flex items-center gap-2.5">
          <AlertTriangle size={16} className={kpis?.critical_open ? "text-rose-600" : "text-amber-600"} />
          <span className="font-semibold text-slate-800">
            {kpis ? `${kpis.open_alerts} items need attention` : "Checking active alerts…"}
          </span>
          {kpis && (
            <span className="text-slate-400">
              {kpis.critical_open} critical · {kpis.new_alerts} new · avg response {kpis.avg_ack_s ?? "—"}s
            </span>
          )}
        </div>
        <span className="inline-flex items-center gap-1 font-medium text-blue-600">
          Review <ChevronRight size={15} />
        </span>
      </Link>

      {/* 3 Quick-Navigation Cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {[
          { href: "/fleet", title: "Live fleet & dispatch", sub: "Assign buses, monitor adherence & devices", icon: MapPin },
          { href: "/ticketing", title: "Revenue centre", sub: "ETIM tickets, EPKM & T+1 reconciliation", icon: Ticket },
          { href: "/safety", title: "Safety centre", sub: "AI incidents, 12s clips & evidence export", icon: ShieldCheck },
        ].map(({ href, title, sub, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="glass flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5 transition-all hover:-translate-y-0.5 hover:bg-white/90"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100/90 text-slate-600">
                <Icon size={17} />
              </span>
              <div className="min-w-0">
                <div className="text-[13.5px] font-semibold text-slate-900">{title}</div>
                <div className="truncate text-[12px] text-slate-500">{sub}</div>
              </div>
            </div>
            <ChevronRight size={16} className="shrink-0 text-slate-400" />
          </Link>
        ))}
      </div>
    </div>
  );
}
