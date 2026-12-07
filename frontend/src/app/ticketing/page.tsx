"use client";
import ResponsiveTable from "@/components/ResponsiveTable";

import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  Banknote, CheckCircle2, CreditCard, Download, Info, Printer, QrCode, Search, ShieldAlert, Smartphone, Ticket as TicketIcon,
} from "lucide-react";
import { Btn, Card, Notice, PageHead, Pill, Stat, td, th } from "@/components/ui";
import { API, CHART_TIP, Ticket, clock, estimateFare, inr, istDateTime, istHour, num, send } from "@/lib/api";
import { useLive, usePoll } from "@/lib/live";
import { useRegionGeo } from "@/lib/useRegionGeo";

type Rev = {
  total: number; gross_total?: number; discount_total?: number;
  modes: { mode: string; amount: number }[];
  channels?: { channel: string; amount: number }[];
  hourly: { hour: string; amount: number }[];
  routes: { route: string; name: string; revenue: number; pax: number; apc: number; km: number; epkm: number; leakage_pct: number; cls: string }[];
  reconciliation: { depot: string; name: string; etim_cash: number; remitted_cash: number; cash_diff: number; digital_expected: number; bank_settled: number; digital_diff: number; status: string }[];
  waybills: { bus: string; conductor: string; route: string; tickets: number; cash: number; digital: number; status: string }[];
  recent: Ticket[];
};

type ConcessionScheme = {
  id: string; name: string; category: string; discount_pct: number; requires_ncmc: boolean;
  active: boolean; policy_note: string; tickets_pax: number; gross: number; forgone: number; net: number;
};
type ConcessionsRes = {
  schemes: ConcessionScheme[];
  summary: { gross_value: number; claimable_forgone: number; net_collected: number; misuse_flags: number };
  misuse: { kind: string; target: string; detail: string; severity: string }[];
  concession_tickets: Ticket[];
};
type InspectorTarget = {
  bus_id: string; reg: string; route: string; depot: string; conductor: string;
  risk_score: number; leak_pct: number; apc: number; tickets: number; reasons: string[];
};
type InspectorsRes = {
  targets: InspectorTarget[];
  logs: { id: string; ts: string; bus_id: string; route: string; conductor: string; finding: string; shortage_inr: number; inspector: string; note: string }[];
};

const MODE_COLOR: Record<string, string> = { Cash: "#64748b", UPI: "#2563eb", NCMC: "#0ea5e9", Pass: "#8b5cf6", "App QR": "#10b981" };
const ROUTE_BAR_COLORS = ["bg-blue-500", "bg-emerald-500", "bg-violet-500", "bg-sky-500", "bg-amber-500"];

function Etim({ onIssued }: { onIssued: (t: Ticket) => void }) {
  const { buses } = useLive();
  const { routes, stops } = useRegionGeo();
  const running = useMemo(() => buses.filter((b) => b.st === "running").sort((a, b) => a.id.localeCompare(b.id)), [buses]);
  const stopLookup = useMemo(() => new Map(stops.map((s) => [s.id, s])), [stops]);
  const [busId, setBusId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [mode, setMode] = useState("Cash");
  const [concessionId, setConcessionId] = useState("GEN");
  const [cardId, setCardId] = useState("");
  const [age, setAge] = useState("");
  const [eligible, setEligible] = useState(false);
  const [pax, setPax] = useState(1);
  const [last, setLast] = useState<Ticket | null>(null);
  const [err, setErr] = useState("");

  const activeBusId = running.some((b) => b.id === busId) ? busId : (running[0]?.id ?? "");
  const bus = running.find((b) => b.id === activeBusId) ?? buses.find((b) => b.id === activeBusId);
  const route = routes.find((r) => r.code === bus?.route);
  const name = (id: string) => stopLookup.get(id)?.name ?? id;

  const activeFrom = route && route.stops.includes(from) ? from : (route?.stops[0] ?? "");
  const activeTo = route && route.stops.includes(to) ? to : (route?.stops[route.stops.length - 1] ?? "");
  const basePreview = bus && route && activeFrom && activeTo && activeFrom !== activeTo
    ? estimateFare(bus.cls, route.stops, stopLookup, activeFrom, activeTo, pax, mode)
    : null;
  const discPct = concessionId === "SR75" ? 100 : concessionId === "STUDENT" ? 67 : (concessionId === "MAHILA" || concessionId === "SR65") ? 50 : 0;
  const preview = basePreview && mode !== "Pass" ? {
    ...basePreview,
    fare: discPct === 100 ? 0 : Math.round((basePreview.fare * (100 - discPct) / 100) / 5) * 5,
    amount: (discPct === 100 ? 0 : Math.round((basePreview.fare * (100 - discPct) / 100) / 5) * 5) * pax,
  } : basePreview;

  async function issue() {
    if (!activeBusId || !activeFrom || !activeTo) {
      setErr("Select a running bus and stops first.");
      return;
    }
    setErr("");
    try {
      const t = await send<Ticket>("/api/tickets", {
        bus_id: activeBusId, from_stop: activeFrom, to_stop: activeTo, mode, pax,
        channel: "ETIM", concession_id: concessionId, card_id: cardId.trim() || undefined, age: age ? Number(age) : undefined, eligibility_confirmed: eligible,
      });
      setLast(t);
      onIssued(t);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Pick two different stops on this route.");
    }
  }

  const field = "mt-1 block min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-[13px] text-slate-900 outline-none focus:border-blue-500";
  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <label className="block text-[12px] font-medium text-slate-500">Assigned bus
          <select className={field} value={activeBusId} onChange={(e) => { setBusId(e.target.value); setFrom(""); setTo(""); setErr(""); }}>
            {running.map((b) => <option key={b.id} value={b.id}>{b.id} · {b.cls}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-[12px] font-medium text-slate-500">Boarding stop
            <select className={field} value={activeFrom} onChange={(e) => { setFrom(e.target.value); setErr(""); }}>
              {route?.stops.map((s) => <option key={s} value={s}>{name(s)}</option>)}
            </select>
          </label>
          <label className="block text-[12px] font-medium text-slate-500">Destination
            <select className={field} value={activeTo} onChange={(e) => { setTo(e.target.value); setErr(""); }}>
              {route?.stops.map((s) => <option key={s} value={s}>{name(s)}</option>)}
            </select>
          </label>
        </div>
        <div className="flex items-center justify-between rounded-xl bg-slate-50/90 px-3 py-2 ring-1 ring-slate-900/[0.05]">
          <span className="text-[12.5px] font-medium text-slate-600">Passengers</span>
          <div className="flex items-center gap-2">
            <Btn aria-label="Fewer passengers" onClick={() => setPax(Math.max(1, pax - 1))}>−</Btn>
            <span className="w-6 text-center font-semibold tabular text-slate-900">{pax}</span>
            <Btn aria-label="More passengers" onClick={() => setPax(Math.min(9, pax + 1))}>+</Btn>
          </div>
        </div>
        <div>
          <div className="mb-1.5 text-[12px] font-medium text-slate-500">Payment mode</div>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
            {["Cash", "UPI", "NCMC", "Pass", "App QR"].map((m) => (
              <button key={m} onClick={() => setMode(m)} aria-pressed={mode === m}
                className={clsx("min-h-10 cursor-pointer rounded-xl border text-[11.5px] font-medium transition-all",
                  mode === m ? "border-blue-500 bg-blue-50 text-blue-700" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50")}>
                {m}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-[12px] font-medium text-slate-500">Concession scheme
            <select className={field} value={concessionId} onChange={(e) => setConcessionId(e.target.value)}>
              <option value="GEN">General Full Fare</option>
              <option value="MAHILA">Mahila Sanman (50%)</option>
              <option value="SR65">Senior 65–75 (50%)</option>
              <option value="SR75">Amrit Senior 75+ (Free)</option>
              <option value="STUDENT">Student Pass (67%)</option>
            </select>
          </label>
          <label className="block text-[12px] font-medium text-slate-500">NCMC / Card ID (opt)
            <input className={field} value={cardId} onChange={(e) => setCardId(e.target.value)} placeholder="e.g. NCMC-4402" />
          </label>
        </div>
        {concessionId !== "GEN" && <div className="grid gap-2"><label className="text-sm">Passenger age (required for senior schemes)<input type="number" min="0" max="120" value={age} onChange={(e) => setAge(e.target.value)} className={field} /></label><label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={eligible} onChange={(e) => setEligible(e.target.checked)} />I checked eligibility / ID for this concession (demo)</label></div>}
        {preview ? (
          <div className="flex items-center justify-between rounded-xl bg-slate-100/80 px-3 py-2 text-[12px] text-slate-600">
            <span>Est. fare · {preview.km} km · {pax} pax</span>
            <span className="font-semibold tabular text-slate-900">
              {mode === "Pass" ? "Pass (₹0)" : `${inr(preview.amount, false)} (${inr(preview.fare, false)} × ${pax})`}
            </span>
          </div>
        ) : (
          <div className="text-[11.5px] text-amber-600">Pick two different stops to calculate fare.</div>
        )}
        {err && <div className="text-[12px] text-rose-600">{err}</div>}
        <Btn tone="primary" className="w-full min-h-11" onClick={issue} disabled={!preview}><Printer size={15} /> Create ticket</Btn>
      </div>

      {last && (
        <div className="slide-in rounded-xl border border-dashed border-slate-300 bg-amber-50/50 p-3.5 font-mono text-[11.5px] leading-relaxed text-slate-800">
          <div className="flex justify-between font-bold"><span>CYGNEX ITMS · {last.route}</span><span>{last.id}</span></div>
          <div className="mt-1 text-slate-600">{last.from} → {last.to}</div>
          <div className="text-slate-500">{last.km} km · {last.pax} pax · {last.mode} · {clock(last.ts)}</div>
          <div className="mt-1.5 border-t border-dashed border-slate-300 pt-1.5 text-[13px] font-bold text-slate-900">
            TOTAL {inr(last.amount, false)}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Ticketing() {
  const { region, ticketFeed, role } = useLive();
  const [rev, reload] = usePoll<Rev>(`/api/revenue?state=${region}`, 6000);
  const [mine, setMine] = useState<Ticket[]>([]);
  const [tab, setTab] = useState<"ledger" | "analytics" | "concessions" | "inspectors" | "conductor">("ledger");
  const [conc, reloadConc] = usePoll<ConcessionsRes>(tab === "concessions" ? `/api/concessions?state=${region}` : null, 8000);
  const [insp, reloadInsp] = usePoll<InspectorsRes>(tab === "inspectors" ? `/api/inspectors?state=${region}` : null, 8000);
  const [qrInput, setQrInput] = useState("");
  const [qrResult, setQrResult] = useState<{ valid: boolean; status: string; reason: string } | null>(null);
  const [raidBus, setRaidBus] = useState("");
  const [raidFinding, setRaidFinding] = useState<"Clear" | "Warning Issued" | "Shortage Confirmed">("Warning Issued");
  const [raidShortage, setRaidShortage] = useState(0);
  const [note, setNote] = useState("");

  const stream = useMemo(() => {
    const seen = new Set<string>();
    return [...mine, ...ticketFeed, ...(rev?.recent ?? [])].filter((t) => !seen.has(t.id) && seen.add(t.id)).slice(0, 40);
  }, [mine, ticketFeed, rev]);

  const cashAmt = rev?.modes.find((m) => m.mode === "Cash")?.amount ?? 0;
  const digital = rev ? rev.total - cashAmt : 0;
  const mismatches = rev?.reconciliation.filter((r) => r.status !== "Matched").length ?? 0;
  const [nowH, setNowH] = useState(23);
  useEffect(() => {
    const sync = () => setNowH(istHour());
    const raf = requestAnimationFrame(sync);
    const id = setInterval(sync, 60000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(id);
    };
  }, []);
  const maxRouteRev = Math.max(1, ...(rev?.routes.slice(0, 5).map((r) => r.revenue) ?? [1]));

  async function validateQr(e: React.FormEvent) {
    e.preventDefault();
    if (!qrInput.trim()) return;
    try {
      const r = await send<{ valid: boolean; status: string; reason: string }>("/api/tickets/validate", { code: qrInput });
      setQrResult(r);
    } catch (ex) {
      setQrResult({ valid: false, status: "error", reason: ex instanceof Error ? ex.message : "Validation failed" });
    }
  }

  async function simulateOndc() {
    const first = rev?.waybills[0];
    if (!first) return;
    try {
      const busesRes = await send<Ticket>("/api/ondc/book", {
        buyer_app: "Google Pay", bus_id: first.bus, from_stop: "MUM", to_stop: "SWG", pax: 1, concession_id: "GEN",
      });
      setMine((p) => [busesRes, ...p]);
      setQrInput(busesRes.qr ?? busesRes.id);
      setNote(`Simulated ONDC:Google Pay order ${busesRes.id} (${busesRes.qr ?? ""})`);
      reload();
    } catch (ex) {
      setNote(ex instanceof Error ? ex.message : "ONDC simulation needs MH-01 active corridor");
    }
  }

  async function logRaid(e: React.FormEvent) {
    e.preventDefault();
    const target = raidBus || insp?.targets[0]?.bus_id;
    if (!target) return;
    await send("/api/inspectors/logs", {
      bus_id: target, finding: raidFinding, shortage_inr: Number(raidShortage), note: "Logged from Inspector console",
    });
    setNote(`Logged ${raidFinding} on ${target}.`);
    reloadInsp();
  }

  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="Revenue & reconciliation"
        title="Every fare, accounted for."
        sub="A shared record of ticket sales, payment modes, APC leakage checks, and daily cash/bank settlement."
        right={
          <div className="page-tabs glass-soft flex w-full gap-1 overflow-x-auto rounded-xl p-1">
            {([
              ["ledger", "Reconciliation"],
              ["analytics", "Analytics & Channels"],
              ["concessions", "Concessions & ONDC"],
              ["inspectors", "Inspectors"],
              ["conductor", "Conductor ETIM"],
            ] as const).map(([k, label]) => (
              <button key={k} onClick={() => setTab(k)}
                className={clsx("shrink-0 cursor-pointer rounded-lg px-2.5 py-2.5 text-center text-[11.5px] font-medium whitespace-nowrap transition-colors sm:flex-initial sm:px-3 sm:text-[12.5px]",
                  tab === k ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500 hover:text-slate-800")}>
                {label}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
        <Stat label="Recorded paid value" value={rev ? inr(rev.total) : "—"} sub="All routes today" />
        <Stat label="Cash collected" value={rev ? inr(cashAmt) : "—"} sub="Expected conductor remittance" />
        <Stat label="Digital payments" tone="info" value={rev ? inr(digital) : "—"} sub="UPI · NCMC · App QR · Pass" />
        <Stat label="Depots with mismatch" tone={mismatches ? "warn" : "ok"} value={rev ? mismatches : "—"} sub="T+1 bank settlement audit" />
      </div>

      <Notice icon={<Info size={15} className="text-slate-400 shrink-0" />}>
        Banking and NPCI settlements are simulated. Pass value is tracked separately from cash remittance.
      </Notice>

      {tab === "ledger" && (
        <div className="space-y-5">
          <Card title="Conductor remittance & daily reconciliation (T+1)" subtitle="ETIM cash vs. depot remittance and expected digital vs. bank settlement" pad={false}>
            <div className="overflow-x-auto">
              <ResponsiveTable className="w-full">
                <thead className="border-b border-slate-900/[0.06]">
                  <tr>
                    <th className={th}>Depot</th><th className={th}>ETIM cash</th><th className={th}>Remitted</th><th className={th}>Cash diff</th>
                    <th className={th}>Digital expected</th><th className={th}>Bank settled</th><th className={th}>Digital diff</th><th className={th}>Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/[0.04]">
                  {rev?.reconciliation.map((r) => (
                    <tr key={r.depot} className="hover:bg-slate-900/[0.02]">
                      <td className={clsx(td, "font-semibold text-slate-900")}>{r.name}</td>
                      <td className={clsx(td, "tabular")}>{inr(r.etim_cash, false)}</td>
                      <td className={clsx(td, "tabular")}>{inr(r.remitted_cash, false)}</td>
                      <td className={clsx(td, "tabular font-medium", r.cash_diff < 0 && "text-rose-600")}>{r.cash_diff ? inr(r.cash_diff, false) : "—"}</td>
                      <td className={clsx(td, "tabular")}>{inr(r.digital_expected, false)}</td>
                      <td className={clsx(td, "tabular")}>{inr(r.bank_settled, false)}</td>
                      <td className={clsx(td, "tabular font-medium", r.digital_diff < 0 && "text-amber-600")}>{r.digital_diff ? inr(r.digital_diff, false) : "—"}</td>
                      <td className={td}><Pill tone={r.status === "Matched" ? "ok" : "warn"}>{r.status}</Pill></td>
                    </tr>
                  ))}
                </tbody>
              </ResponsiveTable>
            </div>
          </Card>

          <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
            <Card title="Conductor waybills" subtitle="Active and closed duties today" pad={false}>
              <div className="max-h-80 overflow-auto">
                <ResponsiveTable className="w-full">
                  <thead className="sticky top-0 bg-white/95 backdrop-blur border-b border-slate-900/[0.06]">
                    <tr><th className={th}>Bus</th><th className={th}>Conductor</th><th className={th}>Route</th><th className={th}>Tickets</th><th className={th}>Cash</th><th className={th}>Digital</th><th className={th}>Duty</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/[0.04]">
                    {rev?.waybills.map((w) => (
                      <tr key={w.bus} className="hover:bg-slate-900/[0.02]">
                        <td className={clsx(td, "font-semibold text-slate-900")}>{w.bus}</td>
                        <td className={td}>{w.conductor}</td>
                        <td className={td}>{w.route}</td>
                        <td className={clsx(td, "tabular")}>{num(w.tickets)}</td>
                        <td className={clsx(td, "tabular")}>{inr(w.cash, false)}</td>
                        <td className={clsx(td, "tabular")}>{inr(w.digital, false)}</td>
                        <td className={td}><Pill tone={w.status === "Open" ? "info" : "ok"}>{w.status}</Pill></td>
                      </tr>
                    ))}
                  </tbody>
                </ResponsiveTable>
              </div>
            </Card>

            <Card title="Ticket ledger" subtitle="Live feed from ETIMs and App QR" pad={false}>
              <ul className="max-h-80 divide-y divide-slate-900/[0.04] overflow-y-auto">
                {stream.map((t) => (
                  <li key={t.id} className="slide-in flex items-center gap-3 px-4 py-2.5">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: MODE_COLOR[t.mode] }} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-medium text-slate-800">{t.from} → {t.to}</div>
                      <div className="text-[11px] text-slate-400">{t.id} · {t.bus_id} · {t.mode} · {clock(t.ts)}</div>
                    </div>
                    <span className="text-[13px] font-semibold tabular text-slate-900">{t.amount ? inr(t.amount, false) : "Pass"}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      )}

      {tab === "analytics" && (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            <Card title="Revenue by route" subtitle="Top corridors by daily collection">
              <div className="space-y-3.5">
                {rev?.routes.slice(0, 5).map((r, i) => (
                  <div key={r.route}>
                    <div className="flex items-baseline justify-between gap-3 text-[13px]">
                      <span className="min-w-0 truncate font-semibold text-slate-800">{r.route} <span className="font-normal text-slate-500">· {r.name}</span></span>
                      <span className="shrink-0 whitespace-nowrap font-semibold tabular text-slate-900">{inr(r.revenue)}</span>
                    </div>
                    <div className="mt-1.5 h-2 rounded-full bg-slate-100">
                      <div className={clsx("h-2 rounded-full", ROUTE_BAR_COLORS[i % ROUTE_BAR_COLORS.length])}
                        style={{ width: `${Math.max(8, (r.revenue / maxRouteRev) * 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card title="Payment mix" subtitle="Share by Cash, UPI, NCMC, Pass & App QR">
              <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-6">
                <div className="h-40 w-40 shrink-0">
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={rev?.modes ?? []} dataKey="amount" nameKey="mode" innerRadius={44} outerRadius={68} stroke="var(--surface-solid)" strokeWidth={3}>
                        {(rev?.modes ?? []).map((m) => <Cell key={m.mode} fill={MODE_COLOR[m.mode]} />)}
                      </Pie>
                      <Tooltip {...CHART_TIP} formatter={(v) => inr(Number(v), false)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="w-full min-w-0 flex-1 space-y-2 text-[13px]">
                  {(rev?.modes ?? []).map((m) => (
                    <li key={m.mode} className="flex items-center gap-2.5 rounded-xl bg-slate-50/80 px-3 py-1.5">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: MODE_COLOR[m.mode] }} />
                      <span className="text-slate-600">{m.mode}</span>
                      <span className="ml-auto font-semibold tabular text-slate-900">{inr(m.amount)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Card>
          </div>

          <Card title="Revenue by hour (today)">
            <div className="h-56">
              <ResponsiveContainer>
                <AreaChart data={(rev?.hourly ?? []).slice(4, Math.max(nowH + 1, 6))}>
                  <defs>
                    <linearGradient id="revGrad" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="#2563eb" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#2563eb" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="hour" tick={{ fill: "#64748b", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v) => inr(v)} tick={{ fill: "#64748b", fontSize: 11 }} axisLine={false} tickLine={false} width={78} />
                  <Tooltip {...CHART_TIP} formatter={(v) => inr(Number(v), false)} />
                  <Area dataKey="amount" stroke="#2563eb" strokeWidth={2.5} fill="url(#revGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card title="Route EPKM & APC leakage audit" pad={false}>
            <div className="max-h-80 overflow-auto">
              <ResponsiveTable className="w-full">
                <thead className="sticky top-0 bg-white/95 backdrop-blur border-b border-slate-900/[0.06]">
                  <tr><th className={th}>Route</th><th className={th}>Class</th><th className={th}>Revenue</th><th className={th}>Tickets</th><th className={th}>Counted (APC)</th><th className={th}>Leakage</th><th className={th}>EPKM</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-900/[0.04]">
                  {rev?.routes.map((r) => (
                    <tr key={r.route} className="hover:bg-slate-900/[0.02]">
                      <td className={td}><span className="font-semibold text-slate-900">{r.route}</span> <span className="text-slate-400">{r.name}</span></td>
                      <td className={td}>{r.cls}</td>
                      <td className={clsx(td, "tabular font-semibold text-slate-900")}>{inr(r.revenue)}</td>
                      <td className={clsx(td, "tabular")}>{num(r.pax)}</td>
                      <td className={clsx(td, "tabular")}>{num(r.apc)}</td>
                      <td className={td}><Pill tone={r.leakage_pct > 6 ? "bad" : r.leakage_pct > 3 ? "warn" : "ok"}>{r.leakage_pct}%</Pill></td>
                      <td className={clsx(td, "tabular font-medium")}>₹{r.epkm}</td>
                    </tr>
                  ))}
                </tbody>
              </ResponsiveTable>
            </div>
          </Card>

          {!!rev?.channels?.length && (
            <Card title="Sales by channel (ETIM · App QR · ONDC Buyer Apps)">
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {rev.channels.map((ch) => (
                  <div key={ch.channel} className="glass-soft rounded-xl p-3">
                    <div className="text-[11px] font-medium text-slate-400 truncate">{ch.channel}</div>
                    <div className="mt-1 text-[16px] font-bold tabular text-slate-900">{inr(ch.amount)}</div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {tab === "concessions" && (
        <div className="space-y-5">
          {note && <div className="rounded-xl bg-blue-50 px-4 py-2 text-[12.5px] font-medium text-blue-700">{note}</div>}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
            <Stat label="Gross fare value" value={conc ? inr(conc.summary.gross_value) : "—"} sub="Before Maharashtra rebates" />
            <Stat label="Govt reimbursement claim" tone="info" value={conc ? inr(conc.summary.claimable_forgone) : "—"} sub="Receivable from State" />
            <Stat label="Net fare collected" tone="ok" value={conc ? inr(conc.summary.net_collected) : "—"} sub="Cash + Digital + ONDC" />
            <Stat label="Misuse alerts" tone={(conc?.summary.misuse_flags ?? 0) > 0 ? "warn" : "ok"} value={conc ? conc.summary.misuse_flags : "—"} sub="Repeat cards / ratio outliers" />
          </div>

          <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
            <Card
              title="Concession schemes & monthly state claim"
              subtitle="Configurable Maharashtra rebate slabs & exportable claim ledger"
              action={
                <a href={`${API}/api/concessions/export?demo_role=${role}&state=${region}`} download
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-3 text-[12px] font-medium text-white hover:bg-blue-700">
                  <Download size={13} /> Export claim CSV
                </a>
              }
              pad={false}
            >
              <div className="overflow-x-auto">
                <ResponsiveTable className="w-full">
                  <thead className="border-b border-slate-900/[0.06]">
                    <tr><th className={th}>Scheme</th><th className={th}>Rebate</th><th className={th}>Pax</th><th className={th}>Forgone claim</th><th className={th}>NCMC req</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/[0.04]">
                    {conc?.schemes.map((s) => (
                      <tr key={s.id}>
                        <td className={td}><div className="font-semibold text-slate-900">{s.name}</div><div className="text-[11px] text-slate-400">{s.policy_note}</div></td>
                        <td className={clsx(td, "tabular")}>{s.discount_pct}%</td>
                        <td className={clsx(td, "tabular")}>{num(s.tickets_pax)}</td>
                        <td className={clsx(td, "tabular font-semibold text-blue-600")}>{inr(s.forgone)}</td>
                        <td className={td}>
                          <button type="button" onClick={() => send(`/api/concessions/schemes/${s.id}`, { requires_ncmc: !s.requires_ncmc }, "PATCH").then(reloadConc)}
                            className="cursor-pointer rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50">
                            {s.requires_ncmc ? "Mandatory" : "Optional"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </ResponsiveTable>
              </div>
            </Card>

            <div className="space-y-5">
              <Card title="Unified single-use QR validator (#15)" subtitle="Validates ETIM, App QR & ONDC tickets atomically">
                <form onSubmit={validateQr} className="space-y-2.5">
                  <input value={qrInput} onChange={(e) => setQrInput(e.target.value)} placeholder="Scan / paste ITMS|T5000... or Ticket ID"
                    className="min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-[13px] text-slate-900 outline-none focus:border-blue-500" />
                  <div className="flex gap-2">
                    <Btn type="submit" tone="primary"><Search size={13} /> Validate QR</Btn>
                    <Btn onClick={simulateOndc}>Simulate ONDC GPay</Btn>
                  </div>
                </form>
                {qrResult && (
                  <div className={clsx("mt-3 rounded-xl px-3 py-2 text-[12px] font-medium ring-1",
                    qrResult.valid ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-rose-50 text-rose-700 ring-rose-200")}>
                    {qrResult.valid ? <CheckCircle2 size={13} className="inline mr-1" /> : <ShieldAlert size={13} className="inline mr-1" />}
                    {qrResult.status.toUpperCase()}: {qrResult.reason}
                  </div>
                )}
              </Card>

              <Card title="Misuse & anomaly alerts">
                <ul className="space-y-2 text-[12px]">
                  {conc?.misuse.slice(0, 5).map((m, i) => (
                    <li key={i} className="rounded-xl bg-amber-50/70 px-3 py-2 ring-1 ring-amber-200/70">
                      <div className="font-semibold text-amber-900">{m.kind} · {m.target}</div>
                      <div className="text-amber-700">{m.detail}</div>
                    </li>
                  ))}
                  {conc?.misuse.length === 0 && <li className="text-slate-400">No concession card anomalies detected.</li>}
                </ul>
              </Card>
            </div>
          </div>
        </div>
      )}

      {tab === "inspectors" && (
        <div className="space-y-5">
          {note && <div className="rounded-xl bg-blue-50 px-4 py-2 text-[12.5px] font-medium text-blue-700">{note}</div>}
          <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
            <Card title="Top-10 inspection targets (#11)" subtitle="Ranked by APC-vs-ticket delta, live trip gap & concession outlier ratio" pad={false}>
              <div className="overflow-x-auto">
                <ResponsiveTable className="w-full">
                  <thead className="border-b border-slate-900/[0.06]">
                    <tr><th className={th}>Bus · Route</th><th className={th}>Conductor</th><th className={th}>APC / Tkt</th><th className={th}>Risk reasons</th><th className={th}>Score</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/[0.04]">
                    {insp?.targets.map((t) => (
                      <tr key={t.bus_id} className="hover:bg-slate-900/[0.02] cursor-pointer" onClick={() => setRaidBus(t.bus_id)}>
                        <td className={td}><div className="font-semibold text-slate-900">{t.bus_id}</div><div className="text-[11px] text-slate-400">{t.route} · {t.reg}</div></td>
                        <td className={td}>{t.conductor}</td>
                        <td className={clsx(td, "tabular")}>{t.apc} / {t.tickets} ({t.leak_pct}%)</td>
                        <td className={td}><div className="max-w-52 truncate text-[11.5px] text-slate-600">{t.reasons.join(" · ")}</div></td>
                        <td className={td}><Pill tone={t.risk_score >= 45 ? "bad" : t.risk_score >= 25 ? "warn" : "mute"}>{t.risk_score}</Pill></td>
                      </tr>
                    ))}
                  </tbody>
                </ResponsiveTable>
              </div>
            </Card>

            <div className="space-y-5">
              <Card title="Log flying-squad inspection">
                <form onSubmit={logRaid} className="space-y-3">
                  <label className="block text-[12px] font-medium text-slate-500">Target bus
                    <select value={raidBus || insp?.targets[0]?.bus_id || ""} onChange={(e) => setRaidBus(e.target.value)}
                      className="mt-1 min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-[13px] text-slate-900">
                      {insp?.targets.map((t) => <option key={t.bus_id} value={t.bus_id}>{t.bus_id} · {t.conductor}</option>)}
                    </select>
                  </label>
                  <label className="block text-[12px] font-medium text-slate-500">Outcome
                    <select value={raidFinding} onChange={(e) => setRaidFinding(e.target.value as "Clear" | "Warning Issued" | "Shortage Confirmed")}
                      className="mt-1 min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-[13px] text-slate-900">
                      <option>Clear</option><option>Warning Issued</option><option>Shortage Confirmed</option>
                    </select>
                  </label>
                  <label className="block text-[12px] font-medium text-slate-500">Shortage assessed (₹)
                    <input type="number" min={0} value={raidShortage} onChange={(e) => setRaidShortage(Number(e.target.value))}
                      className="mt-1 min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-[13px] text-slate-900" />
                  </label>
                  <Btn type="submit" tone="primary" className="w-full">Save inspection result</Btn>
                </form>
              </Card>

              <Card title="Recent inspection log">
                <ul className="space-y-2 text-[12px]">
                  {insp?.logs.slice(0, 6).map((l) => (
                    <li key={l.id} className="flex items-center justify-between gap-2 border-b border-slate-900/[0.04] pb-1.5">
                      <span><strong className="text-slate-900">{l.bus_id}</strong> ({l.finding}) · ₹{l.shortage_inr}</span>
                      <span className="text-slate-400">{istDateTime(l.ts)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          </div>
        </div>
      )}

      {tab === "conductor" && (
        <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
          <Card title="Issue a ticket" subtitle="Fare is calculated live from route stages and pushed to revenue & waybills">
            <Etim onIssued={(t) => { setMine((p) => [t, ...p]); reload(); }} />
          </Card>

          <div className="space-y-5">
            <Card title="Payment rails supported">
              <div className="grid grid-cols-2 gap-3 text-[12.5px]">
                {[
                  { icon: Banknote, label: "Cash", desc: "Tracked against conductor waybill" },
                  { icon: Smartphone, label: "UPI", desc: "Instant dynamic QR confirmation" },
                  { icon: CreditCard, label: "NCMC", desc: "National Common Mobility Card" },
                  { icon: QrCode, label: "App QR / Pass", desc: "Validated commuter passes" },
                ].map(({ icon: Icon, label, desc }) => (
                  <div key={label} className="rounded-xl bg-slate-50/90 p-3 ring-1 ring-slate-900/[0.05]">
                    <div className="flex items-center gap-2 font-semibold text-slate-800"><Icon size={15} className="text-blue-600" />{label}</div>
                    <div className="mt-0.5 text-[11.5px] text-slate-500">{desc}</div>
                  </div>
                ))}
              </div>
            </Card>

            <Card title="Recent tickets" pad={false}>
              <ul className="max-h-72 divide-y divide-slate-900/[0.04] overflow-y-auto">
                {stream.slice(0, 12).map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-[12.5px]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <TicketIcon size={14} className="shrink-0 text-slate-400" />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-slate-800">{t.id} · {t.from} → {t.to}</div>
                        <div className="text-[11px] text-slate-400">{t.pax} pax · {t.mode} · {clock(t.ts)}</div>
                      </div>
                    </div>
                    <Pill tone="ok">{t.amount ? inr(t.amount, false) : "Pass"}</Pill>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
