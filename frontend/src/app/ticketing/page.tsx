"use client";

import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Banknote, CreditCard, Info, Printer, QrCode, Smartphone, Ticket as TicketIcon } from "lucide-react";
import { Btn, Card, Notice, PageHead, Pill, Stat, td, th } from "@/components/ui";
import { Ticket, clock, inr, num, send } from "@/lib/api";
import { useLive, usePoll } from "@/lib/live";
import { useRegionGeo } from "@/lib/useRegionGeo";

type Rev = {
  total: number; modes: { mode: string; amount: number }[]; hourly: { hour: string; amount: number }[];
  routes: { route: string; name: string; revenue: number; pax: number; apc: number; km: number; epkm: number; leakage_pct: number; cls: string }[];
  reconciliation: { depot: string; name: string; etim_cash: number; remitted_cash: number; cash_diff: number; digital_expected: number; bank_settled: number; digital_diff: number; status: string }[];
  waybills: { bus: string; conductor: string; route: string; tickets: number; cash: number; digital: number; status: string }[];
  recent: Ticket[];
};

const MODE_COLOR: Record<string, string> = { Cash: "#64748b", UPI: "#2563eb", NCMC: "#0ea5e9", Pass: "#8b5cf6", "App QR": "#10b981" };
const ROUTE_BAR_COLORS = ["bg-blue-500", "bg-emerald-500", "bg-violet-500", "bg-sky-500", "bg-amber-500"];
const tip = {
  contentStyle: { background: "rgba(255,255,255,0.95)", border: "1px solid rgba(15,23,42,0.08)", borderRadius: 12, fontSize: 12, color: "#0f172a" },
  labelStyle: { color: "#64748b" },
};

function Etim({ onIssued }: { onIssued: (t: Ticket) => void }) {
  const { buses } = useLive();
  const { routes, stops } = useRegionGeo();
  const running = useMemo(() => buses.filter((b) => b.st === "running").sort((a, b) => a.id.localeCompare(b.id)), [buses]);
  const [busId, setBusId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [mode, setMode] = useState("Cash");
  const [pax, setPax] = useState(1);
  const [last, setLast] = useState<Ticket | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!busId && running.length) setBusId(running[0].id);
  }, [running, busId]);
  const bus = running.find((b) => b.id === busId) ?? buses.find((b) => b.id === busId);
  const route = routes.find((r) => r.code === bus?.route);
  const name = (id: string) => stops.find((s) => s.id === id)?.name ?? id;

  useEffect(() => {
    if (route) {
      setFrom(route.stops[0]);
      setTo(route.stops[route.stops.length - 1]);
    }
  }, [route?.code]); // eslint-disable-line react-hooks/exhaustive-deps

  async function issue() {
    setErr("");
    try {
      const t = await send<Ticket>("/api/tickets", { bus_id: busId, from_stop: from, to_stop: to, mode, pax });
      setLast(t);
      onIssued(t);
    } catch {
      setErr("Pick two different stops on this route.");
    }
  }

  const field = "mt-1 block min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-[13px] text-slate-900 outline-none focus:border-blue-500";
  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <label className="block text-[12px] font-medium text-slate-500">Assigned bus
          <select className={field} value={busId} onChange={(e) => setBusId(e.target.value)}>
            {running.map((b) => <option key={b.id} value={b.id}>{b.id} · {b.cls}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-[12px] font-medium text-slate-500">Boarding stop
            <select className={field} value={from} onChange={(e) => setFrom(e.target.value)}>
              {route?.stops.map((s) => <option key={s} value={s}>{name(s)}</option>)}
            </select>
          </label>
          <label className="block text-[12px] font-medium text-slate-500">Destination
            <select className={field} value={to} onChange={(e) => setTo(e.target.value)}>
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
        {err && <div className="text-[12px] text-rose-600">{err}</div>}
        <Btn tone="primary" className="w-full min-h-11" onClick={issue}><Printer size={15} /> Create ticket</Btn>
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
  const { region, ticketFeed } = useLive();
  const [rev, reload] = usePoll<Rev>(`/api/revenue?state=${region}`, 6000);
  const [mine, setMine] = useState<Ticket[]>([]);
  const [tab, setTab] = useState<"ledger" | "analytics" | "conductor">("ledger");

  const stream = useMemo(() => {
    const seen = new Set<string>();
    return [...mine, ...ticketFeed, ...(rev?.recent ?? [])].filter((t) => !seen.has(t.id) && seen.add(t.id)).slice(0, 40);
  }, [mine, ticketFeed, rev]);

  const cashAmt = rev?.modes.find((m) => m.mode === "Cash")?.amount ?? 0;
  const digital = rev ? rev.total - cashAmt : 0;
  const mismatches = rev?.reconciliation.filter((r) => r.status !== "Matched").length ?? 0;
  const nowH = new Date().getHours();
  const maxRouteRev = Math.max(1, ...(rev?.routes.slice(0, 5).map((r) => r.revenue) ?? [1]));

  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="Revenue & reconciliation"
        title="Every fare, accounted for."
        sub="A shared record of ticket sales, payment modes, APC leakage checks, and daily cash/bank settlement."
        right={
          <div className="glass-soft flex w-full flex-wrap gap-1 rounded-xl p-1 sm:w-auto">
            {([
              ["ledger", "Reconciliation"],
              ["analytics", "Analytics & EPKM"],
              ["conductor", "Conductor ETIM"],
            ] as const).map(([k, label]) => (
              <button key={k} onClick={() => setTab(k)}
                className={clsx("flex-1 cursor-pointer rounded-lg px-2.5 py-1.5 text-center text-[11.5px] font-medium whitespace-nowrap transition-colors sm:flex-initial sm:px-3 sm:text-[12.5px]",
                  tab === k ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500 hover:text-slate-800")}>
                {label}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 sm:gap-4">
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
              <table className="w-full">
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
              </table>
            </div>
          </Card>

          <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
            <Card title="Conductor waybills" subtitle="Active and closed duties today" pad={false}>
              <div className="max-h-80 overflow-auto">
                <table className="w-full">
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
                </table>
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
                      <Pie data={rev?.modes ?? []} dataKey="amount" nameKey="mode" innerRadius={44} outerRadius={68} stroke="#ffffff" strokeWidth={3}>
                        {(rev?.modes ?? []).map((m) => <Cell key={m.mode} fill={MODE_COLOR[m.mode]} />)}
                      </Pie>
                      <Tooltip {...tip} formatter={(v) => inr(Number(v), false)} />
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
                  <CartesianGrid stroke="rgba(15,23,42,0.06)" vertical={false} />
                  <XAxis dataKey="hour" tick={{ fill: "#64748b", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v) => inr(v)} tick={{ fill: "#64748b", fontSize: 11 }} axisLine={false} tickLine={false} width={78} />
                  <Tooltip {...tip} formatter={(v) => inr(Number(v), false)} />
                  <Area dataKey="amount" stroke="#2563eb" strokeWidth={2.5} fill="url(#revGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card title="Route EPKM & APC leakage audit" pad={false}>
            <div className="max-h-80 overflow-auto">
              <table className="w-full">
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
              </table>
            </div>
          </Card>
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
