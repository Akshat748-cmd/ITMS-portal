"use client";

import Link from "next/link";
import LoginScreen from "@/components/LoginScreen";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import clsx from "clsx";
import {
  Radio, Wrench, Package, BatteryCharging, SlidersHorizontal, CreditCard, Heart, BarChart3, Bell, Bus, CalendarClock, FileCheck2, FileSpreadsheet, Globe2, LayoutGrid, LogOut, Settings2, UserRound, Menu, MessageSquareWarning, Moon, ShieldCheck, Siren, Smartphone, Sparkles, Sun, Ticket, Users, X,
} from "lucide-react";
import { Alert, RoleId } from "@/lib/api";
import { useLive, usePoll } from "@/lib/live";
import { canAccessPage, ROLE_HOME } from "@/lib/permissions";

type NavItem = { href: string; label: string; icon: typeof LayoutGrid; badge?: boolean };
type NavGroup = { title: string; roles: RoleId[]; items: NavItem[] };

const NAV_GROUPS: NavGroup[] = [
 {title:"Control room",roles:["operator"],items:[
  {href:"/workspace",label:"Dashboard",icon:LayoutGrid},{href:"/fleet",label:"Live Fleet & Dispatch",icon:Bus},{href:"/safety",label:"Safety & Incidents",icon:ShieldCheck,badge:true},{href:"/compliance",label:"Device Compliance",icon:FileCheck2},{href:"/ticketing",label:"Revenue Monitor",icon:Ticket},{href:"/grievances",label:"Passenger Complaints",icon:MessageSquareWarning},{href:"/broadcasts",label:"Broadcasts",icon:Radio},{href:"/reports",label:"Reports",icon:BarChart3}]},
 {title:"Depot operations",roles:["depot"],items:[
  {href:"/workspace",label:"Dashboard",icon:LayoutGrid},{href:"/depot/vehicles",label:"Vehicles & Readiness",icon:Bus},{href:"/depot/inspections",label:"Pre-dispatch Inspection",icon:FileCheck2},{href:"/depot/dispatch",label:"Dispatch Board",icon:Radio},{href:"/depot/maintenance",label:"Maintenance",icon:Wrench},{href:"/depot/stores",label:"Stores & Inventory",icon:Package},{href:"/depot/crew",label:"Crew & Roster",icon:Users},{href:"/depot/leave",label:"Leave Approvals",icon:CalendarClock},{href:"/depot/energy",label:"Fuel & Charging",icon:BatteryCharging},{href:"/grievances",label:"Depot Complaints",icon:MessageSquareWarning},{href:"/depot/reports",label:"Depot Reports",icon:FileSpreadsheet},{href:"/crew",label:"Crew Reports & Uploads",icon:Smartphone}]},
 {title:"Network planning",roles:["planner"],items:[
  {href:"/workspace",label:"Dashboard",icon:LayoutGrid},{href:"/network",label:"Route Network",icon:Globe2},{href:"/planning/timetables",label:"Timetables",icon:CalendarClock},{href:"/planning/comparison",label:"Plan Comparison",icon:FileCheck2},{href:"/planning/duties",label:"Duty Blocks",icon:Bus},{href:"/planning/demand",label:"Demand & Forecast",icon:BarChart3},{href:"/planning/scenarios",label:"What-if Scenarios",icon:SlidersHorizontal},{href:"/events",label:"Festival Planning",icon:Sparkles},{href:"/reports",label:"Planning Reports",icon:FileSpreadsheet}]},
 {title:"My travel",roles:["commuter"],items:[
  {href:"/workspace",label:"Home",icon:LayoutGrid},{href:"/passenger",label:"Find a Bus",icon:Bus},{href:"/my-tickets",label:"My Tickets",icon:Ticket},{href:"/wallet",label:"Travel Card & Passes",icon:CreditCard},{href:"/favourite-journeys",label:"Favourite Journeys",icon:Heart},{href:"/saved-stops",label:"Saved Stops",icon:Heart},{href:"/my-complaints",label:"My Complaints",icon:MessageSquareWarning},{href:"/lost-found",label:"Lost & Found",icon:Package},{href:"/travel-help",label:"Help & Safety",icon:ShieldCheck}]},
];

const ALL_NAV: NavItem[] = [...NAV_GROUPS.flatMap(g => g.items), {href:"/account",label:"Account",icon:UserRound}, {href:"/settings",label:"Settings",icon:Settings2}];

const ROLE_META: Record<RoleId, { label: string; abbr: string; sub: string }> = {
  operator: { label: "CCC Operator", abbr: "OP", sub: "Shift B · Pune CCC" },
  depot: { label: "Depot Manager", abbr: "DM", sub: "Swargate · Fleet & Crew" },
  planner: { label: "Network Planner", abbr: "NP", sub: "Scheduling & Routes" },
  commuter: { label: "Commuter", abbr: "CM", sub: "Public portal view" },
};

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { region, setRegion, regions, connected, kpis, alertFeed, theme, toggleTheme, role, setRole, roleReady, signedOut, logout } = useLive();
  const [time, setTime] = useState("");
  const [openPath, setOpenPath] = useState<string | null>(null);
  const [dismissedId, setDismissedId] = useState<string | null>(null);
  const [mountMs, setMountMs] = useState(0);
  const menuOpen = openPath === path;

  const isCommuterPage = path.startsWith("/passenger") || path.startsWith("/track");
  const isOperatorSurface = !isCommuterPage && role === "operator" && roleReady && !signedOut;
  const [openAlerts] = usePoll<Alert[]>(isOperatorSurface ? `/api/alerts?state=${region}&status=open&limit=25` : null, 8000);

  useEffect(() => {
    const f = () => setTime(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }));
    const raf = requestAnimationFrame(() => {
      setMountMs(Date.now());
      f();
    });
    const id = setInterval(f, 15000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const drawer = document.querySelector<HTMLElement>(".app-drawer");
    drawer?.querySelector<HTMLButtonElement>("button")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenPath(null);
      if (event.key !== "Tab" || !drawer) return;
      const items = Array.from(drawer.querySelectorAll<HTMLElement>('a[href],button,select,input,[tabindex="0"]')).filter((item) => !item.hasAttribute("disabled"));
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = oldOverflow; document.removeEventListener("keydown", onKey); previous?.focus(); };
  }, [menuOpen]);

  const currentNav = [...NAV_GROUPS.filter(g => g.roles.includes(role)).flatMap(g => g.items), ...ALL_NAV.filter(n => ["/account", "/settings"].includes(n.href))].sort((a,b) => b.href.length-a.href.length).find(n => path === n.href || path.startsWith(n.href+"/")) ?? ALL_NAV[0];
  const visibleGroups = NAV_GROUPS.filter(g=>g.roles.includes(role)).map((group) => ({ ...group, items: group.items.filter((item) => canAccessPage(role, item.href)) })).filter((group) => group.items.length > 0);
  const roleInfo = ROLE_META[role];

  const openAlertMap = new Map((openAlerts ?? []).map((a) => [a.id, a]));
  const candidateBanner = isOperatorSurface
    ? [...alertFeed, ...(openAlerts ?? [])].find((a) => {
        if (a.severity !== "critical" || a.status !== "new" || a.id === dismissedId) return false;
        const fresh = openAlertMap.get(a.id);
        if (fresh && fresh.status !== "new") return false;
        return mountMs > 0 && new Date(a.ts).getTime() >= mountMs - 60000;
      }) ?? null
    : null;

  function onRoleChange(next: RoleId) {
    setRole(next);
    setOpenPath(null);
    // A full navigation also discards previous persona data, open drawers and cached polls.
    window.location.assign(ROLE_HOME[next]);
  }

  function renderNavItem({href,label,icon:Icon,badge}:NavItem):React.ReactNode {
    const active=path===href || path.startsWith(href+'/');
    return <a key={href} href={href} aria-current={active?'page':undefined} onClick={()=>setOpenPath(null)} className={clsx('sidebar-nav-link',active&&'is-active')}>
      <Icon size={17}/><span>{label}</span>
      {badge&&isOperatorSurface&&!!kpis?.open_alerts&&<span className="sidebar-count">{kpis.open_alerts}</span>}
    </a>;
  }
  const navLinks = <nav className="flex flex-1 flex-col gap-3 px-3 pb-3" aria-label="Main">{visibleGroups.map(group=><div key={group.title}><div className="px-3 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">{group.title}</div><div className="flex flex-col gap-1">{group.items.map(item=>renderNavItem(item))}</div></div>)}</nav>;

  const sidebarFooter = (
    <div className="sidebar-account-footer border-t border-slate-200/60 p-4 space-y-3">
      <div className="account-footer-actions">
        <a href="/account" aria-label="Account"><UserRound size={17}/><span>Account</span></a>
        <a href="/settings" aria-label="Settings"><Settings2 size={17}/><span>Settings</span></a>
        <button onClick={logout} aria-label="Log out"><LogOut size={17}/><span>Log out</span></button>
      </div>

      <div className="space-y-1.5 px-0.5">
        <label className="block text-[10px] font-semibold uppercase tracking-[0.09em] text-slate-400">
          Demo role · access controlled
          <select
            aria-label="Active persona"
            value={role}
            onChange={(e) => onRoleChange(e.target.value as RoleId)}
            className="mt-1 min-h-8 w-full cursor-pointer rounded-lg border border-slate-200/80 bg-white/85 px-2 text-[12px] font-medium text-slate-700 outline-none focus:border-blue-500"
          >
            {Object.entries(ROLE_META).map(([id, meta]) => (
              <option key={id} value={id}>{meta.label}</option>
            ))}
          </select>
        </label>

        <div className="flex items-center gap-2.5 pt-1">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-blue-50 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200/70">
            {roleInfo.abbr}
          </div>
          <div className="min-w-0 text-[12px] leading-tight">
            <div className="truncate font-semibold text-slate-800">{roleInfo.label}</div>
            <div className="truncate text-[11px] text-slate-400">{roleInfo.sub}</div>
          </div>
        </div>
      </div>
    </div>
  );

  if (roleReady && (path === "/login" || (signedOut && !path.startsWith("/track/")))) {
    return path === "/login" ? (
      <>{children}</>
    ) : (
      <>
        <LoginScreen />
        <div hidden aria-hidden="true">{children}</div>
      </>
    );
  }

  return (
    <div className="flex min-h-screen w-full overflow-x-clip flex-col md:flex-row">
      {/* Desktop Sticky Frosted Glass Sidebar */}
      <aside className="app-sidebar hidden md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:overflow-y-auto md:border-r md:border-slate-200/70 md:bg-white/65 md:backdrop-blur-2xl">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-sm shadow-blue-600/25">
            <Bus size={18} />
          </div>
          <div>
            <div className="text-[16px] font-bold tracking-tight text-slate-900 leading-tight">Cygnex</div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">Transport, in sync</div>
          </div>
        </div>
        {navLinks}
        {sidebarFooter}
      </aside>

      {/* Mobile Slide-Over Navigation Drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-slate-900/25 backdrop-blur-xs" onClick={() => setOpenPath(null)} />
          <aside role="dialog" aria-modal="true" aria-label="Navigation" className="app-drawer relative z-10 flex h-full w-72 max-w-[82vw] flex-col border-r border-slate-200/70 bg-white/95 backdrop-blur-2xl shadow-2xl">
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
                onClick={() => setOpenPath(null)}
                className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl text-slate-500 hover:bg-slate-900/5"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto pt-2">{navLinks}</div>
            {sidebarFooter}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="app-topbar sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-slate-200/60 bg-white/65 px-4 py-2.5 backdrop-blur-xl sm:px-6 sm:py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              aria-label="Open navigation menu"
              onClick={() => setOpenPath(path)}
              className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-xl bg-white/80 text-slate-700 ring-1 ring-slate-900/[0.06] md:hidden"
            >
              <Menu size={18} />
            </button>
            <div className="app-breadcrumb flex items-center gap-1.5 text-[12.5px] text-slate-400 truncate">
              <span className="hidden sm:inline">{roleInfo.label}</span>
              <span className="hidden sm:inline">/</span>
              <span className="font-semibold text-slate-800 truncate">{currentNav.label}</span>
            </div>
          </div>

          <div className="app-topbar-actions flex min-w-0 items-center gap-2 sm:gap-3">
            <label className="app-region flex min-w-0 items-center rounded-full bg-white/85 px-2.5 py-1.5 text-[12px] text-slate-500 ring-1 ring-slate-900/[0.06] shadow-2xs sm:px-3">
              <select
                aria-label="Region"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="max-w-[125px] cursor-pointer truncate bg-transparent text-[12px] font-medium text-slate-700 outline-none sm:max-w-none sm:text-[12.5px]"
              >
                {role === "commuter" && <option value="ALL">All India</option>}
                {regions.filter(r=>role==="commuter" || r.code==="MH").map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.name} · {r.status === "live" ? "Live" : r.status === "pilot" ? "Pilot" : "Onboarding"}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to Light theme" : "Switch to CCC Dark Wall theme"}
              title={theme === "dark" ? "Light theme" : "CCC Dark Wall theme"}
              className="flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-1 text-[12px] font-medium text-slate-700 ring-1 ring-slate-900/[0.06] transition-colors hover:bg-white sm:px-3"
            >
              {theme === "dark" ? <Sun size={14} className="text-amber-400" /> : <Moon size={14} className="text-slate-600" />}
              <span className="hidden sm:inline">{theme === "dark" ? "Light" : "CCC Dark"}</span>
            </button>

            {isOperatorSurface ? (
              <span
                title={connected ? "Live feed connected" : "Reconnecting"}
                className="app-connection hidden sm:flex items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-1.5 text-[12px] font-medium text-slate-600 ring-1 ring-slate-900/[0.06] sm:px-3"
              >
                <span className={clsx("h-2 w-2 rounded-full", connected ? "bg-emerald-500" : "bg-rose-500")} />
                <span className="hidden sm:inline">{connected ? "Connected" : "Reconnecting…"}</span>
              </span>
            ) : (
              <span className="hidden items-center gap-1.5 rounded-full bg-white/85 px-3 py-1.5 text-[12px] font-medium text-slate-600 ring-1 ring-slate-900/[0.06] sm:flex">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                {role === "commuter" ? "Live ETA" : "Workspace ready"}
              </span>
            )}

            {time && (
              <span className="hidden font-mono text-[12px] text-slate-500 tabular lg:inline" aria-label="India Standard Time">
                {time} IST
              </span>
            )}

            {isOperatorSurface && (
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
            )}
          </div>
        </header>

        <main className="app-main mx-auto w-full max-w-[1380px] min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-7">
          {candidateBanner && path !== "/workspace" && (
            <div
              role="alert"
              className="app-alert glass mb-5 flex flex-wrap items-center gap-3 rounded-2xl border-rose-200 bg-rose-50/85 px-4 py-3 slide-in"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-600 text-white pulse-red">
                <Siren size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-semibold text-rose-950">
                  {candidateBanner.title} · {candidateBanner.bus_id} ({candidateBanner.reg})
                </div>
                <div className="text-[12px] text-rose-700">
                  {candidateBanner.detail} · Route {candidateBanner.route}
                  {candidateBanner.erss ? " · simulated ERSS alert — not connected" : ""}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/fleet?bus=${encodeURIComponent(candidateBanner.bus_id)}&drawer=1`}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-[13px] font-medium text-white shadow-sm shadow-rose-600/20 hover:bg-rose-700"
                >
                  Open live video
                </Link>
                <Link
                  href="/safety"
                  className="inline-flex min-h-9 items-center rounded-xl border border-rose-200/80 bg-white/85 px-3 text-[12.5px] font-medium text-rose-700 hover:bg-white"
                >
                  Safety queue
                </Link>
                <button
                  type="button"
                  onClick={() => setDismissedId(candidateBanner.id)}
                  className="min-h-9 cursor-pointer rounded-xl px-2.5 text-[12.5px] font-medium text-slate-500 hover:bg-slate-900/5 hover:text-slate-900"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {!roleReady && <div className="glass rounded-2xl p-6 text-sm" role="status">Loading your workspace…</div>}
          {roleReady && !canAccessPage(role, path) && (
            <section className="glass rounded-2xl p-6 sm:p-10" role="alert">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">Access restricted</p>
              <h1 className="mt-3 text-2xl font-semibold text-slate-900">This screen is outside your role.</h1>
              <p className="mt-3 text-sm text-slate-600">{roleInfo.label} has access to its assigned workspace. Use the persona selector to try another demo role.</p>
              <a href={ROLE_HOME[role]} className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white">Open {roleInfo.label} workspace</a>
            </section>
          )}
          <div key={role} hidden={!roleReady || !canAccessPage(role, path)} aria-hidden={!roleReady || !canAccessPage(role, path) || undefined}>
            {children}
          </div>

        </main>

        <footer className="mx-auto flex w-full max-w-[1380px] flex-wrap items-center justify-between gap-2 px-4 pb-5 pt-2 text-[11px] text-slate-400 sm:px-6">
          <span>Cygnex · Intelligent transport operations</span>
          <span>Local prototype · GPS, AI &amp; banking simulated</span>
        </footer>
      </div>
    </div>
  );
}
