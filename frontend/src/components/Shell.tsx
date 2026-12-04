"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import clsx from "clsx";
import {
  Bell, Bus, Globe2, LayoutGrid, ShieldCheck, Sparkles, Ticket, Users, Warehouse,
} from "lucide-react";
import { useLive } from "@/lib/live";

const NAV = [
  { href: "/", label: "Overview", icon: LayoutGrid },
  { href: "/fleet", label: "Live fleet", icon: Bus },
  { href: "/india", label: "All-India", icon: Globe2 },
  { href: "/ticketing", label: "Revenue", icon: Ticket },
  { href: "/safety", label: "Safety centre", icon: ShieldCheck, badge: true },
  { href: "/depot", label: "Depot", icon: Warehouse },
  { href: "/passenger", label: "Passenger", icon: Users },
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { region, setRegion, regions, connected, kpis } = useLive();
  const [time, setTime] = useState("");

  useEffect(() => {
    const f = () => setTime(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }));
    f();
    const id = setInterval(f, 15000);
    return () => clearInterval(id);
  }, []);

  const current = regions.find((r) => r.code === region);
  const currentNav = NAV.find((n) => (n.href === "/" ? path === "/" : path.startsWith(n.href))) ?? NAV[0];

  return (
    <div className="flex min-h-screen flex-wrap md:flex-nowrap">
      {/* Frosted Glass Sidebar */}
      <aside className="flex w-full flex-col border-b border-slate-200/70 bg-white/65 backdrop-blur-2xl md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:overflow-y-auto md:border-b-0 md:border-r">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-sm shadow-blue-600/25">
            <Bus size={18} />
          </div>
          <div>
            <div className="text-[16px] font-bold tracking-tight text-slate-900 leading-tight">Cygnex</div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">Transport, in sync</div>
          </div>
        </div>

        <div className="hidden px-5 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400 md:block">
          Workspace
        </div>

        <nav className="flex flex-1 gap-1 overflow-x-auto px-3 pb-3 md:flex-col" aria-label="Main">
          {NAV.map(({ href, label, icon: Icon, badge }) => {
            const active = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={clsx(
                  "flex min-h-10 items-center justify-between gap-2.5 rounded-xl px-3 text-[13px] font-medium whitespace-nowrap transition-all",
                  active
                    ? "bg-blue-600/10 text-blue-700 shadow-[inset_0_0_0_1px_rgba(37,99,235,0.14)]"
                    : "text-slate-600 hover:bg-slate-900/[0.04] hover:text-slate-900",
                )}
              >
                <span className="flex items-center gap-3">
                  <Icon size={17} className={active ? "text-blue-600" : "text-slate-400"} />
                  {label}
                </span>
                {badge && !!kpis?.open_alerts && (
                  <span className={clsx(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular",
                    kpis.critical_open > 0 ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-700",
                  )}>
                    {kpis.open_alerts}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="hidden border-t border-slate-200/60 p-4 md:block">
          <div className="rounded-xl bg-white/70 p-3 ring-1 ring-slate-900/[0.05]">
            <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-slate-600">
              <Sparkles size={13} className="text-blue-500" />
              Prototype workspace
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              {current ? `Phase ${current.phase} · ${current.depots} depots · ${current.routes} routes` : "All-India network"}
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2.5 px-1">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-blue-50 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200/70">
              OP
            </div>
            <div className="min-w-0 text-[12px] leading-tight">
              <div className="truncate font-semibold text-slate-800">CCC Operator 1</div>
              <div className="truncate text-[11px] text-slate-400">Shift B · Pune CCC</div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/60 bg-white/55 px-6 py-3 backdrop-blur-xl">
          <div className="flex items-center gap-2 text-[12.5px] text-slate-400">
            <span>Workspace</span>
            <span>/</span>
            <span className="font-medium text-slate-700">{currentNav.label}</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 rounded-full bg-white/80 px-3 py-1.5 text-[12px] text-slate-500 ring-1 ring-slate-900/[0.06] shadow-2xs">
              <select
                aria-label="Region"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="cursor-pointer bg-transparent text-[12.5px] font-medium text-slate-700 outline-none"
              >
                <option value="ALL">All India operations</option>
                {regions.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.name} · {r.status === "live" ? "Live" : r.status === "pilot" ? "Pilot" : "Onboarding"}
                  </option>
                ))}
              </select>
            </label>

            <span className="flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1.5 text-[12px] font-medium text-slate-600 ring-1 ring-slate-900/[0.06]">
              <span className={clsx("h-2 w-2 rounded-full", connected ? "bg-emerald-500" : "bg-rose-500")} />
              {connected ? "Connected" : "Reconnecting…"}
            </span>

            {time && (
              <span className="hidden font-mono text-[12px] text-slate-500 tabular sm:inline" aria-label="India Standard Time">
                {time} IST
              </span>
            )}

            <Link
              href="/safety"
              aria-label={`${kpis?.new_alerts ?? 0} new alerts`}
              className="relative grid h-9 w-9 place-items-center rounded-full bg-white/80 text-slate-600 ring-1 ring-slate-900/[0.06] transition-colors hover:bg-white hover:text-slate-900"
            >
              <Bell size={16} />
              {!!kpis?.new_alerts && (
                <span className={clsx(
                  "absolute -right-1 -top-1 min-w-4.5 rounded-full bg-rose-600 px-1 text-center text-[10px] font-bold text-white",
                  kpis.critical_open > 0 && "pulse-red",
                )}>
                  {kpis.new_alerts}
                </span>
              )}
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1380px] min-w-0 flex-1 px-6 py-7">
          {children}
        </main>

        <footer className="mx-auto flex w-full max-w-[1380px] flex-wrap items-center justify-between gap-2 px-6 pb-5 pt-2 text-[11px] text-slate-400">
          <span>Cygnex · Intelligent transport operations</span>
          <span>Local prototype · GPS, AI &amp; banking simulated</span>
        </footer>
      </div>
    </div>
  );
}
