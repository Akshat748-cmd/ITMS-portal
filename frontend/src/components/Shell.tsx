"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import clsx from "clsx";
import {
  Bell, Bus, Globe2, LayoutGrid, Menu, ShieldCheck, Sparkles, Ticket, Users, Warehouse, X,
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
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const f = () => setTime(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }));
    f();
    const id = setInterval(f, 15000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [path]);

  const current = regions.find((r) => r.code === region);
  const currentNav = NAV.find((n) => (n.href === "/" ? path === "/" : path.startsWith(n.href))) ?? NAV[0];

  const navLinks = (
    <nav className="flex flex-1 flex-col gap-1 px-3 pb-3" aria-label="Main">
      {NAV.map(({ href, label, icon: Icon, badge }) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={clsx(
              "flex min-h-11 items-center justify-between gap-2.5 rounded-xl px-3 text-[13.5px] font-medium whitespace-nowrap transition-all",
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
  );

  const sidebarFooter = (
    <div className="border-t border-slate-200/60 p-4">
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
  );

  return (
    <div className="flex min-h-screen w-full overflow-x-clip flex-col md:flex-row">
      {/* Desktop Sticky Frosted Glass Sidebar */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:overflow-y-auto md:border-r md:border-slate-200/70 md:bg-white/65 md:backdrop-blur-2xl">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-sm shadow-blue-600/25">
            <Bus size={18} />
          </div>
          <div>
            <div className="text-[16px] font-bold tracking-tight text-slate-900 leading-tight">Cygnex</div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">Transport, in sync</div>
          </div>
        </div>
        <div className="px-5 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
          Workspace
        </div>
        {navLinks}
        {sidebarFooter}
      </aside>

      {/* Mobile Slide-Over Navigation Drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-slate-900/25 backdrop-blur-xs" onClick={() => setMenuOpen(false)} />
          <aside className="relative z-10 flex h-full w-72 max-w-[82vw] flex-col border-r border-white/80 bg-white/90 backdrop-blur-2xl shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/60">
              <div className="flex items-center gap-2.5">
                <div className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 text-white">
                  <Bus size={16} />
                </div>
                <div>
                  <div className="text-[15px] font-bold text-slate-900 leading-tight">Cygnex</div>
                  <div className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-slate-400">Transport, in sync</div>
                </div>
              </div>
              <button
                aria-label="Close navigation menu"
                onClick={() => setMenuOpen(false)}
                className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl text-slate-500 hover:bg-slate-900/5"
              >
                <X size={18} />
              </button>
            </div>
            <div className="px-5 pb-2 pt-3 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
              Workspace
            </div>
            <div className="flex-1 overflow-y-auto">{navLinks}</div>
            {sidebarFooter}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-slate-200/60 bg-white/65 px-4 py-2.5 backdrop-blur-xl sm:px-6 sm:py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              aria-label="Open navigation menu"
              onClick={() => setMenuOpen(true)}
              className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-xl bg-white/80 text-slate-700 ring-1 ring-slate-900/[0.06] md:hidden"
            >
              <Menu size={18} />
            </button>
            <div className="flex items-center gap-1.5 text-[12.5px] text-slate-400 truncate">
              <span className="hidden sm:inline">Workspace</span>
              <span className="hidden sm:inline">/</span>
              <span className="font-semibold text-slate-800 truncate">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <label className="flex items-center rounded-full bg-white/85 px-2.5 py-1.5 text-[12px] text-slate-500 ring-1 ring-slate-900/[0.06] shadow-2xs sm:px-3">
              <select
                aria-label="Region"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="max-w-[130px] cursor-pointer truncate bg-transparent text-[12px] font-medium text-slate-700 outline-none sm:max-w-none sm:text-[12.5px]"
              >
                <option value="ALL">All India</option>
                {regions.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.name} · {r.status === "live" ? "Live" : r.status === "pilot" ? "Pilot" : "Onboarding"}
                  </option>
                ))}
              </select>
            </label>

            <span
              title={connected ? "Live feed connected" : "Reconnecting"}
              className="flex items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-1.5 text-[12px] font-medium text-slate-600 ring-1 ring-slate-900/[0.06] sm:px-3"
            >
              <span className={clsx("h-2 w-2 rounded-full", connected ? "bg-emerald-500" : "bg-rose-500")} />
              <span className="hidden sm:inline">{connected ? "Connected" : "Reconnecting…"}</span>
            </span>

            {time && (
              <span className="hidden font-mono text-[12px] text-slate-500 tabular lg:inline" aria-label="India Standard Time">
                {time} IST
              </span>
            )}

            <Link
              href="/safety"
              aria-label={`${kpis?.new_alerts ?? 0} new alerts`}
              className="relative grid h-9 w-9 place-items-center rounded-full bg-white/85 text-slate-600 ring-1 ring-slate-900/[0.06] transition-colors hover:bg-white hover:text-slate-900"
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

        <main className="mx-auto w-full max-w-[1380px] min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-7">
          {children}
        </main>

        <footer className="mx-auto flex w-full max-w-[1380px] flex-wrap items-center justify-between gap-2 px-4 pb-5 pt-2 text-[11px] text-slate-400 sm:px-6">
          <span>Cygnex · Intelligent transport operations</span>
          <span>Local prototype · GPS, AI &amp; banking simulated</span>
        </footer>
      </div>
    </div>
  );
}
