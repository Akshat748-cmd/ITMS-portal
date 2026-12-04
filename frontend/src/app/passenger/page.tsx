"use client";

import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, ChevronRight, MapPin, Search, ShieldCheck, Users } from "lucide-react";
import { Btn, Card, Notice, Pill } from "@/components/ui";
import { Stop, Ticket, get, inr, send } from "@/lib/api";
import { useLive } from "@/lib/live";

type Arrival = {
  bus_id: string; reg: string; route: string; cls: string; towards: string; towards_id: string; eta_min: number; km: number;
  occ: number; cap: number; adh: string; delay: number; stops: string[]; dir: number;
};

function crowd(occ: number, cap: number) {
  const r = occ / cap;
  if (r < 0.6) return { label: "Seats available", tone: "ok" as const };
  if (r < 0.95) return { label: "Standing room", tone: "warn" as const };
  return { label: "Crowded", tone: "bad" as const };
}

export default function Passenger() {
  const { region } = useLive();
  const st = region === "ALL" ? "MH" : region;
  const [allStops, setAllStops] = useState<Stop[]>([]);
  const [q, setQ] = useState("");
  const [stop, setStop] = useState<Stop | null>(null);
  const [arr, setArr] = useState<Arrival[]>([]);
  const [pick, setPick] = useState<Arrival | null>(null);
  const [to, setTo] = useState("");
  const [pax, setPax] = useState(1);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [paying, setPaying] = useState(false);
  const [clockText, setClockText] = useState("");

  useEffect(() => {
    const update = () => setClockText(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }));
    update();
    const id = setInterval(update, 15000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    get<Stop[]>(`/api/stops?state=${st}`).then((s) => {
      setAllStops(s);
      const mid = ["LNV", "STR", "MDY", "VRN", "NDD", "BDN", "KSG", "JNG", "MBP"];
      setStop((cur) => (cur && s.some((x) => x.id === cur.id) ? cur : s.find((x) => mid.includes(x.id)) ?? s[0] ?? null));
    });
  }, [st]);

  useEffect(() => {
    if (!stop) return;
    const load = () => get<{ arrivals: Arrival[] }>(`/api/eta/${stop.id}`).then((r) => setArr(r.arrivals)).catch(() => {});
    load();
    const id = setInterval(load, 4000);
    return () => clearInterval(id);
  }, [stop]);

  const results = useMemo(() => allStops.filter((s) => s.name.toLowerCase().includes(q.toLowerCase())), [allStops, q]);
  const name = (id: string) => allStops.find((s) => s.id === id)?.name ?? id;
  const ahead = useMemo(() => {
    if (!pick || !stop) return [];
    const i = pick.stops.indexOf(stop.id);
    return pick.dir === 1 ? pick.stops.slice(i + 1) : pick.stops.slice(0, i).reverse();
  }, [pick, stop]);

  useEffect(() => {
    setTo(ahead.length ? ahead[ahead.length - 1] : "");
  }, [ahead]);

  async function pay() {
    if (!pick || !stop) return;
    setPaying(true);
    try {
      const t = await send<Ticket>("/api/tickets", { bus_id: pick.bus_id, from_stop: stop.id, to_stop: to, mode: "App QR", pax });
      setTicket(t);
    } finally {
      setPaying(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8 py-2">
      {/* Centered Apple-style Hero */}
      <div className="text-center">
        <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Your city. Your journey.</div>
        <h1 className="mt-2 text-[28px] sm:text-[42px] font-bold tracking-tight text-slate-900 leading-[1.1]">
          Where are we<br />heading today?
        </h1>
        <p className="mt-2.5 text-[14px] text-slate-500">
          Live arrival times from bus GPS, crowding from passenger counters, and instant UPI QR tickets.
        </p>

        <div className="relative mx-auto mt-6 max-w-md">
          <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            aria-label="Search bus stop"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search a destination, stop or route…"
            className="glass min-h-12 w-full rounded-2xl pl-11 pr-4 text-[14px] text-slate-900 outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500/30"
          />
          {q && (
            <ul className="glass absolute left-0 right-0 top-14 z-20 max-h-60 overflow-y-auto rounded-2xl p-1.5 text-left shadow-xl">
              {results.length === 0 && <li className="px-3 py-2 text-[13px] text-slate-400">No stops found.</li>}
              {results.slice(0, 8).map((s) => (
                <li key={s.id}>
                  <button
                    onClick={() => { setStop(s); setPick(null); setTicket(null); setQ(""); }}
                    className="flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-xl px-3 text-[13.5px] font-medium text-slate-800 hover:bg-blue-50 hover:text-blue-700"
                  >
                    <MapPin size={14} className="text-blue-600" /> {s.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {stop && (
          <div className="mt-3 flex items-center justify-center gap-1.5 text-[12px] text-slate-400">
            <MapPin size={12} /> Showing live arrivals at <span className="font-semibold text-slate-600">{stop.name}</span>
          </div>
        )}
      </div>

      {/* Main Content: Arrivals Grid OR Booking/QR Flow */}
      {!pick && !ticket && (
        <div className="grid gap-3.5 sm:grid-cols-2">
          {arr.length === 0 && (
            <div className="glass col-span-full rounded-2xl p-8 text-center text-[13.5px] text-slate-500">
              No buses heading to {stop?.name ?? "this stop"} right now. Pick another stop below to preview live arrivals.
            </div>
          )}
          {arr.map((a) => {
            const c = crowd(a.occ, a.cap);
            return (
              <button
                key={a.bus_id}
                onClick={() => setPick(a)}
                className="glass flex cursor-pointer flex-col justify-between rounded-2xl p-5 text-left transition-all hover:-translate-y-0.5 hover:bg-white/90"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-xl bg-blue-50 px-2.5 py-1 text-[12px] font-bold text-blue-700 ring-1 ring-blue-200/70">
                    {a.route}
                  </span>
                  <Pill tone={c.tone}><Users size={11} className="mr-1" />{c.label}</Pill>
                </div>
                <div className="mt-4">
                  <div className="text-[16px] font-semibold text-slate-900">To {a.towards}</div>
                  <div className="mt-0.5 text-[12.5px] text-slate-500">{a.cls} · {a.km} km away {a.delay > 5 ? `· +${a.delay}m late` : ""}</div>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-900/[0.05] pt-3 text-[12.5px]">
                  <span className="font-semibold text-slate-900">
                    Arriving {a.eta_min < 1 ? "now" : `in ${a.eta_min} min`}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-blue-600">
                    Book QR <ChevronRight size={14} />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {pick && !ticket && stop && (
        <Card className="mx-auto max-w-lg">
          <button onClick={() => setPick(null)} className="mb-3 flex cursor-pointer items-center gap-1 text-[13px] font-medium text-blue-600 hover:text-blue-700">
            <ArrowLeft size={15} /> Back to arrivals
          </button>
          <div className="text-[12px] text-slate-400">{pick.route} · {pick.cls} · {pick.reg}</div>
          <h2 className="mt-0.5 text-[20px] font-bold text-slate-900">Arriving in {pick.eta_min} min at {stop.name}</h2>

          <div className="mt-4 space-y-3">
            <label className="block text-[12px] font-medium text-slate-500">Destination stop
              <select value={to} onChange={(e) => setTo(e.target.value)}
                className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-[14px] text-slate-900 outline-none focus:border-blue-500">
                {ahead.map((s) => <option key={s} value={s}>{name(s)}</option>)}
              </select>
            </label>
            <div className="flex items-center justify-between rounded-xl bg-slate-50/90 px-4 py-2.5 ring-1 ring-slate-900/[0.05]">
              <span className="text-[13.5px] font-medium text-slate-700">Passengers</span>
              <div className="flex items-center gap-3">
                <Btn aria-label="Fewer passengers" onClick={() => setPax(Math.max(1, pax - 1))}>−</Btn>
                <span className="w-5 text-center font-semibold tabular text-slate-900">{pax}</span>
                <Btn aria-label="More passengers" onClick={() => setPax(Math.min(6, pax + 1))}>+</Btn>
              </div>
            </div>
          </div>

          {ahead.length === 0 && (
            <p className="mt-3 rounded-xl bg-amber-50 p-3 text-[13px] text-amber-800">
              This bus ends its trip at {stop.name}. Pick another bus to travel onward.
            </p>
          )}

          <Btn tone="primary" onClick={pay} disabled={paying || !to || ahead.length === 0} className="mt-4 min-h-11 w-full">
            {paying ? "Processing UPI…" : "Pay with UPI & generate QR"}
          </Btn>
          <p className="mt-2 text-center text-[11px] text-slate-400">Demo UPI flow. No real money moves.</p>
        </Card>
      )}

      {ticket && (
        <Card className="mx-auto max-w-md text-center">
          <Pill tone="ok">Payment successful</Pill>
          <div className="mt-2 text-[12.5px] text-slate-500">Show this QR code to the conductor at boarding</div>
          <div className="mx-auto mt-4 w-fit rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <QRCodeSVG value={ticket.qr ?? ticket.id} size={180} />
          </div>
          <div className="mt-4 text-[17px] font-bold text-slate-900">{ticket.from} → {ticket.to}</div>
          <div className="mt-0.5 text-[13px] text-slate-500">{ticket.route} · Bus {ticket.bus_id} · {ticket.pax} passenger{ticket.pax > 1 ? "s" : ""}</div>
          <div className="mt-2 text-[26px] font-bold tabular text-slate-900">{inr(ticket.amount, false)}</div>
          <div className="mt-0.5 font-mono text-[11px] text-slate-400">{ticket.id}</div>
          <Btn className="mt-5 w-full" onClick={() => { setTicket(null); setPick(null); }}>Done</Btn>
        </Card>
      )}

      {/* Bus-Stop LED Preview & Stop Selector */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title={`Bus-stop LED board · ${stop?.name ?? ""}`} subtitle="GTFS-Realtime feed ready for physical PIS boards & maps">
          <div className="rounded-xl bg-slate-900 p-4 font-mono shadow-inner">
            <div className="mb-2 flex justify-between text-[12.5px] text-amber-400">
              <span>{stop?.name.toUpperCase()}</span>
              <span>{clockText}</span>
            </div>
            <div className="grid grid-cols-[56px_1fr_44px] sm:grid-cols-[70px_1fr_56px] gap-y-1.5 text-[12.5px] sm:text-[14px]">
              <span className="text-[10.5px] text-amber-600">ROUTE</span>
              <span className="text-[10.5px] text-amber-600">DESTINATION</span>
              <span className="text-right text-[10.5px] text-amber-600">MIN</span>
              {arr.slice(0, 5).map((a) => (
                <div key={a.bus_id} className="contents text-amber-300">
                  <span>{a.route}</span>
                  <span className="truncate">{a.towards.toUpperCase()}</span>
                  <span className="text-right">{a.eta_min < 1 ? "DUE" : a.eta_min}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card title="Preview another stop" subtitle="Switch stop to test live arrivals across the corridor">
          <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">
            {allStops.map((s) => (
              <button
                key={s.id}
                onClick={() => { setStop(s); setPick(null); setTicket(null); }}
                className={clsx(
                  "cursor-pointer rounded-xl px-3 py-1.5 text-[12px] font-medium transition-colors",
                  stop?.id === s.id
                    ? "bg-blue-600 text-white shadow-xs"
                    : "bg-white/80 text-slate-600 ring-1 ring-slate-200/80 hover:bg-white hover:text-slate-900",
                )}
              >
                {s.name}
              </button>
            ))}
          </div>
        </Card>
      </div>

      <Notice icon={<ShieldCheck size={15} className="text-blue-600 shrink-0" />}>
        Women&apos;s safety: every bus has panic buttons linked directly to the Pune Command Centre and ERSS 112.
      </Notice>
    </div>
  );
}
