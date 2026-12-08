"use client";

import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, ChevronRight, CreditCard, MapPin, Megaphone, MessageSquareWarning, Search, Share2, ShieldAlert, ShieldCheck, Siren, Users, Volume2, Wallet, X } from "lucide-react";
import { Btn, Card, Notice, Pill } from "@/components/ui";
import { Stop, Ticket, estimateFare, get, inr, send } from "@/lib/api";
import { useLive, usePoll } from "@/lib/live";

type Lang = "en" | "mr" | "hi";

const COPY: Record<Lang, { eyebrow: string; hero1: string; hero2: string; sub: string; searchPh: string; arrAt: string; bookQr: string; safety: string }> = {
  en: {
    eyebrow: "Your city. Your journey.", hero1: "Where are we", hero2: "heading today?",
    sub: "Live arrival times from bus GPS, crowding from passenger counters, and instant ONDC / UPI QR tickets.",
    searchPh: "Search a destination, stop or route…", arrAt: "Showing live arrivals at", bookQr: "Book QR",
    safety: "Women's safety: panic and CCTV status below are simulated; emergency services are not connected.",
  },
  mr: {
    eyebrow: "तुमचे शहर. तुमचा प्रवास.", hero1: "आज कुठे", hero2: "जायचे आहे?",
    sub: "बस जीपीएसवरून अचूक आगमन वेळ, प्रवासी गर्दी आणि त्वरित यूपीआय / ओएनडीसी क्यूआर तिकिटे.",
    searchPh: "थांबा किंवा मार्ग शोधा…", arrAt: "येथील थेट बस वेळापत्रक:", bookQr: "तिकीट घ्या",
    safety: "महिला सुरक्षा: सुरक्षा स्थिती प्रात्यक्षिक आहे; ११२ सेवा जोडलेली नाही.",
  },
  hi: {
    eyebrow: "आपका शहर. आपकी यात्रा.", hero1: "आज कहाँ", hero2: "जाना है?",
    sub: "बस जीपीएस से लाइव आगमन समय, यात्री भीड़ और तुरंत यूपीआई / ओएनडीसी क्यूआर टिकट।",
    searchPh: "स्टॉप या रूट खोजें…", arrAt: "लाइव बस आगमन:", bookQr: "टिकट बुक करें",
    safety: "महिला सुरक्षा: सुरक्षा स्थिति डेमो है; 112 सेवा जुड़ी नहीं है।",
  },
};

type Arrival = {
  bus_id: string; reg: string; route: string; cls: string; towards: string; towards_mr?: string; towards_hi?: string;
  towards_id: string; eta_min: number; km: number; occ: number; cap: number; adh: string; delay: number;
  stops: string[]; dir: number; accessible?: boolean;
  safety?: { cctv_ok: boolean; panic_ok: boolean; woman_conductor: boolean };
};

type WalletRes = {
  card_id: string; holder: string; balance: number; status: string;
  active_pass: { id: string; name: string; valid_till: string } | null;
  txns: { ts: string; kind: string; amount: number }[];
  catalog: { id: string; name: string; price: number; days: number }[];
};

type LostFoundItem = { id: string; kind: string; route: string; bus_id: string; item: string; status: string; matched_id: string | null };

type BroadcastRes = { items: { id: string; title: string; msg_en: string; msg_mr: string; msg_hi: string; routes: string[] }[] };

function crowd(occ: number, cap: number) {
  const r = occ / cap;
  if (r < 0.6) return { label: "Seats available", tone: "ok" as const };
  if (r < 0.95) return { label: "Standing room", tone: "warn" as const };
  return { label: "Crowded", tone: "bad" as const };
}

export default function Passenger() {
  const { region, setRegion, role } = useLive();
  const pathname=usePathname();
  const [allStops, setAllStops] = useState<Stop[]>([]);
  const [q, setQ] = useState("");
  const [stop, setStop] = useState<Stop | null>(null);
  const [arr, setArr] = useState<Arrival[]>([]);
  const [pick, setPick] = useState<Arrival | null>(null);
  const [to, setTo] = useState("");
  const [journeyTo,setJourneyTo]=useState("");
  const [requestedBus, setRequestedBus] = useState("");
  const appliedRegionRef = useRef<string>("");
  const [pax, setPax] = useState(1);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [concessionId, setConcessionId] = useState("GEN");
  const [age, setAge] = useState("");
  const [eligible, setEligible] = useState(false);
  const [channelApp, setChannelApp] = useState<"App QR" | "Google Pay" | "PhonePe" | "Paytm" | "WhatsApp">("App QR");
  const [lang, setLang] = useState<Lang>("en");
  const [ledLangIdx, setLedLangIdx] = useState(0);
  const [shareUrl, setShareUrl] = useState("");
  const [sosSent, setSosSent] = useState("");
  const [showComplaint, setShowComplaint] = useState(false);
  const [compDesc, setCompDesc] = useState("");
  const [compNote, setCompNote] = useState("");
  const [accessibleOnly, setAccessibleOnly] = useState(false);
  const [largeText, setLargeText] = useState(false);
  const [panelTab, setPanelTab] = useState<"none" | "wallet" | "lost">("none");
  const [cardId] = useState("NCMC-4401");
  const [wallet, reloadWallet] = usePoll<WalletRes>(panelTab === "wallet" ? `/api/wallet/${cardId}` : null, 0);
  const [lfItems, reloadLf] = usePoll<LostFoundItem[]>(panelTab === "lost" ? `/api/lost-found?state=${region}` : null, 8000);
  const [lostDesc, setLostDesc] = useState("");
  const [paying, setPaying] = useState(false);
  const [err, setErr] = useState("");
  const [clockText, setClockText] = useState("");
  const [broadcasts] = usePoll<BroadcastRes>(`/api/broadcasts?state=${region}&channel=App${stop ? `&stop=${encodeURIComponent(stop.id)}` : ""}`, 10000);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const panel = pathname==="/wallet" ? "wallet" : pathname==="/travel-help" ? "help" : params.get("panel");
    const reqRegion = params.get("region") ?? "";
    const frame = requestAnimationFrame(() => {
      if (reqRegion && role === "commuter" && appliedRegionRef.current !== reqRegion) {
        appliedRegionRef.current = reqRegion;
        if (reqRegion !== region) setRegion(reqRegion);
      }
      const destination = params.get("to") ?? "";
      const busParam = params.get("bus") ?? "";
      setJourneyTo(destination);
      setTo(destination);
      if (busParam) setRequestedBus(busParam);
      if (panel === "wallet") setPanelTab("wallet");
      if (panel === "help") setShowComplaint(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname, role, region, setRegion]);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("itms-lang") : null;
    const raf = requestAnimationFrame(() => {
      if (saved === "mr" || saved === "hi" || saved === "en") setLang(saved);
    });
    const ledId = setInterval(() => setLedLangIdx((v) => (v + 1) % 3), 3500);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(ledId);
    };
  }, []);

  useEffect(() => {
    const update = () => setClockText(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }));
    const raf = requestAnimationFrame(update);
    const id = setInterval(update, 15000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    get<Stop[]>(`/api/stops?state=${region}`, ctrl.signal)
      .then((s) => {
        if (ctrl.signal.aborted) return;
        setAllStops(s);
        setErr("");
        const requestedStop = new URLSearchParams(window.location.search).get("stop");
        const mid = ["LNV", "STR", "MDY", "VRN", "NDD", "BDN", "KSG", "JNG", "MBP"];
        setStop((cur) => (cur && s.some((x) => x.id === cur.id) ? cur : s.find((x) => x.id === requestedStop) ?? s.find((x) => mid.includes(x.id)) ?? s[0] ?? null));
      })
      .catch((e) => {
        if (ctrl.signal.aborted) return;
        setErr(e instanceof Error ? e.message : "Failed to load stops.");
      });
    return () => ctrl.abort();
  }, [region]);

  useEffect(() => {
    if (!stop) return;
    let active = true;
    let ctrl: AbortController | null = null;
    const load = () => {
      ctrl?.abort();
      ctrl = new AbortController();
      get<{ arrivals: Arrival[] }>(`/api/eta/${stop.id}${accessibleOnly ? "?accessible_only=true" : ""}`, ctrl.signal)
        .then((r) => {
          if (!active) return;
          const next = journeyTo
            ? r.arrivals.filter(
                (a) =>
                  a.stops.includes(stop.id) &&
                  a.stops.includes(journeyTo) &&
                  (a.stops.indexOf(journeyTo) - a.stops.indexOf(stop.id)) * a.dir > 0,
              )
            : r.arrivals;
          setArr(next);
          if (requestedBus) {
            const match = next.find((a) => a.bus_id === requestedBus);
            if (match) setPick(match);
            setRequestedBus("");
          }
        })
        .catch(() => {});
    };
    load();
    const id = setInterval(load, 4000);
    return () => {
      active = false;
      ctrl?.abort();
      clearInterval(id);
    };
  }, [stop, accessibleOnly, journeyTo, requestedBus]);

  const stopLookup = useMemo(() => new Map(allStops.map((s) => [s.id, s])), [allStops]);
  const stopLabel = (s?: Stop | null, forceLang?: Lang) => {
    if (!s) return "";
    const L = forceLang ?? lang;
    return L === "mr" ? (s.name_mr ?? s.name) : L === "hi" ? (s.name_hi ?? s.name) : s.name;
  };
  const results = useMemo(() => {
    const s = q.toLowerCase();
    return allStops.filter((x) => [x.name, x.name_mr ?? "", x.name_hi ?? ""].some((v) => v.toLowerCase().includes(s)));
  }, [allStops, q]);
  const name = (id: string) => stopLabel(stopLookup.get(id)) || id;
  const ahead = useMemo(() => {
    if (!pick || !stop) return [];
    const i = pick.stops.indexOf(stop.id);
    return pick.dir === 1 ? pick.stops.slice(i + 1) : pick.stops.slice(0, i).reverse();
  }, [pick, stop]);
  const activeTo = ahead.includes(to) ? to : (ahead[ahead.length - 1] ?? "");
  const basePreview = pick && stop && activeTo
    ? estimateFare(pick.cls, pick.stops, stopLookup, stop.id, activeTo, pax, "App QR")
    : null;
  const discPct = concessionId === "SR75" ? 100 : (concessionId === "MAHILA" || concessionId === "SR65") ? 50 : 0;
  const preview = basePreview ? {
    ...basePreview,
    fare: discPct === 100 ? 0 : Math.round((basePreview.fare * (100 - discPct) / 100) / 5) * 5,
    amount: (discPct === 100 ? 0 : Math.round((basePreview.fare * (100 - discPct) / 100) / 5) * 5) * pax,
  } : null;

  async function pay() {
    if (!pick || !stop || !activeTo) return;
    setPaying(true);
    setErr("");
    setShareUrl("");
    setSosSent("");
    try {
      const t = channelApp === "App QR"
        ? await send<Ticket>("/api/tickets", {
            bus_id: pick.bus_id, from_stop: stop.id, to_stop: activeTo, mode: "App QR", pax,
            channel: "App QR", concession_id: concessionId, card_id: cardId, age: age ? Number(age) : undefined, eligibility_confirmed: eligible,
          })
        : await send<Ticket>("/api/ondc/book", {
            buyer_app: channelApp, bus_id: pick.bus_id, from_stop: stop.id, to_stop: activeTo,
            pax, concession_id: concessionId, card_id: cardId, age: age ? Number(age) : undefined, eligibility_confirmed: eligible,
          });
      setTicket(t);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Payment failed. Please try again.");
    } finally {
      setPaying(false);
    }
  }

  async function shareTrip() {
    if (!ticket) return;
    const s = await send<{ token: string }>("/api/passenger/share-trip", {
      bus_id: ticket.bus_id, from_stop: ticket.from_id ?? stop?.id ?? "", to_stop: ticket.to_id ?? activeTo,
    });
    setShareUrl(`/track/${s.token}`);
  }

  async function triggerSos() {
    const bid = ticket?.bus_id ?? pick?.bus_id ?? arr[0]?.bus_id;
    if (!bid) return;
    await send("/api/passenger/sos", { bus_id: bid, stop_id: stop?.id, note: "Urgent women safety SOS via Passenger app" });
    setSosSent(`Demo SOS sent to the control-room simulator; ERSS 112 is not connected for Bus ${bid}.`);
  }

  async function fileComplaint(e: React.FormEvent) {
    e.preventDefault();
    const bid = ticket?.bus_id ?? pick?.bus_id ?? arr[0]?.bus_id;
    if (!bid || !compDesc.trim()) return;
    const res = await send<{ id: string }>("/api/grievances", {
      bus_id: bid, category: "Passenger Feedback", description: compDesc, ticket_id: ticket?.id,
    });
    setCompNote(`Complaint ${res.id} filed and linked to Bus ${bid} & NVR clip.`);
    setCompDesc("");
    setShowComplaint(false);
  }

  function speakEta() {
    if (typeof window === "undefined" || !("speechSynthesis" in window) || !arr[0]) return;
    const first = arr[0];
    const msg = `Next bus ${first.route} towards ${first.towards} arriving in ${first.eta_min} minutes.`;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(msg), { lang: lang === "mr" ? "mr-IN" : lang === "hi" ? "hi-IN" : "en-IN" }));
  }

  const ui = COPY[lang];
  const ledLang: Lang = (["mr", "hi", "en"] as const)[ledLangIdx];

  return (
    <div className={clsx("mx-auto max-w-4xl space-y-8 py-2", largeText && "passenger-large-text")}>
      {/* Language Switcher (#7) & Accessibility / Wallet / SOS controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1 rounded-full bg-white/80 p-1 ring-1 ring-slate-900/[0.06]">
            {([["en", "English"], ["mr", "मराठी"], ["hi", "हिंदी"]] as const).map(([code, label]) => (
              <button key={code} type="button" onClick={() => { setLang(code); localStorage.setItem("itms-lang", code); }}
                className={clsx("min-h-8 cursor-pointer rounded-full px-3 text-[12px] font-medium",
                  lang === code ? "bg-blue-600 text-white" : "text-slate-600 hover:text-slate-900")}>
                {label}
              </button>
            ))}
          </div>
          <Btn onClick={() => setAccessibleOnly((v) => !v)} tone={accessibleOnly ? "primary" : "default"}>Low-floor (#17)</Btn>
          <Btn onClick={() => setLargeText((v) => !v)} tone={largeText ? "primary" : "default"}>Aa+</Btn>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Btn onClick={() => setPanelTab((p) => (p === "wallet" ? "none" : "wallet"))} tone={panelTab === "wallet" ? "primary" : "default"}><Wallet size={14} /> NCMC Wallet</Btn>
          <Btn onClick={() => setPanelTab((p) => (p === "lost" ? "none" : "lost"))} tone={panelTab === "lost" ? "primary" : "default"}>Lost &amp; Found</Btn>
          <Btn onClick={() => setShowComplaint((v) => !v)}><MessageSquareWarning size={14} /> Report issue</Btn>
          <Btn tone="danger" onClick={triggerSos}><Siren size={14} /> SOS 112</Btn>
        </div>
      </div>

      {panelTab === "wallet" && wallet && (
        <Card title={`NCMC Card & Passes (#20) · ${wallet.card_id}`} subtitle={`${wallet.holder} · Status: ${wallet.status}`}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-3">
              <div className="flex items-baseline gap-3">
                <span className="text-[28px] font-bold tabular text-slate-900">{inr(wallet.balance, false)}</span>
                <Pill tone={wallet.status === "Active" ? "ok" : "bad"}>{wallet.status}</Pill>
              </div>
              {wallet.active_pass && <div className="text-[12.5px] text-emerald-700 font-medium"><CreditCard size={13} className="inline mr-1" />Active: {wallet.active_pass.name} (till {wallet.active_pass.valid_till})</div>}
              <div className="flex flex-wrap gap-2">
                <Btn tone="primary" disabled={wallet.status !== "Active"} onClick={() => send(`/api/wallet/${cardId}/action`, { action: "topup", amount: 250 }).then(reloadWallet)}>+ ₹250 UPI Top-up</Btn>
                <Btn onClick={() => send(`/api/wallet/${cardId}/action`, { action: "buy_pass", pass_id: "PASS-DAY" }).then(reloadWallet).catch((e) => setErr(e.message))}>Buy Day Pass (₹70)</Btn>
                <Btn tone="danger" disabled={wallet.status === "Hotlisted"} onClick={() => send(`/api/wallet/${cardId}/action`, { action: "hotlist" }).then(reloadWallet)}><ShieldAlert size={13} /> Hot-list card</Btn>
              </div>
            </div>
            <ul className="space-y-1.5 text-[12px] border-t pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4 border-slate-900/[0.06]">
              {wallet.txns.slice(0, 5).map((t, i) => (
                <li key={i} className="flex justify-between"><span>{t.kind}</span><strong className={t.amount >= 0 ? "text-emerald-600" : "text-slate-900"}>{t.amount >= 0 ? `+₹${t.amount}` : `-₹${Math.abs(t.amount)}`}</strong></li>
              ))}
            </ul>
          </div>
        </Card>
      )}

      {panelTab === "lost" && (
        <Card title="Lost & Found (#19)" subtitle="Report misplaced belongings matched automatically against conductor found logs">
          <form onSubmit={async (e) => {
            e.preventDefault();
            const bid = pick?.bus_id ?? arr[0]?.bus_id ?? "MH-01-01";
            if (!lostDesc.trim()) return;
            const r = await send<{ status: string }>("/api/lost-found", { kind: "Lost", bus_id: bid, item: lostDesc, contact: "Commuter App" });
            setLostDesc("");
            setCompNote(`Lost report logged against ${bid} (${r.status}).`);
            reloadLf();
          }} className="mb-3 flex flex-col gap-2.5 sm:flex-row">
            <input required value={lostDesc} onChange={(e) => setLostDesc(e.target.value)} placeholder="Describe lost item (e.g. black backpack, specs)…"
              className="min-h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-[13px] text-slate-900" />
            <Btn type="submit" tone="primary">Report lost item</Btn>
          </form>
          <ul className="divide-y divide-slate-900/[0.04] text-[12.5px]">
            {lfItems?.slice(0, 6).map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-2 py-2">
                <span><strong>[{x.kind}]</strong> {x.item} · {x.route} ({x.bus_id})</span>
                <Pill tone={x.status === "Matched" ? "ok" : "warn"}>{x.status}{x.matched_id ? ` (${x.matched_id})` : ""}</Pill>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {!!broadcasts?.items.length && (
        <div className="glass-soft flex items-start gap-2.5 rounded-2xl border-amber-200 bg-amber-50/70 px-4 py-3 text-[12.5px] text-amber-800">
          <Megaphone size={16} className="shrink-0 mt-0.5 text-amber-600" />
          <div>
            <strong>{broadcasts.items[0].title}:</strong>{" "}
            {lang === "mr" ? broadcasts.items[0].msg_mr : lang === "hi" ? broadcasts.items[0].msg_hi : broadcasts.items[0].msg_en}
          </div>
        </div>
      )}

      {sosSent && <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-[12.5px] font-semibold text-rose-700 ring-1 ring-rose-200">{sosSent}</div>}
      {compNote && <div className="rounded-xl bg-emerald-50 px-4 py-2.5 text-[12.5px] font-medium text-emerald-700 ring-1 ring-emerald-200">{compNote}</div>}

      {showComplaint && (
        <Card title="File complaint linked to trip (#18)" subtitle="Auto-attaches bus, driver & CCTV clip reference">
          <form onSubmit={fileComplaint} className="flex flex-col gap-2.5 sm:flex-row">
            <input required value={compDesc} onChange={(e) => setCompDesc(e.target.value)}
              placeholder="Describe issue (e.g. skipped stop, overcrowding, AC issue)…"
              className="min-h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-[13px] text-slate-900" />
            <Btn type="submit" tone="primary">Submit complaint</Btn>
          </form>
        </Card>
      )}

      {/* Centered Apple-style Hero */}
      <div className="text-center">
        <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">{ui.eyebrow}</div>
        <h1 className="mt-2 text-[28px] sm:text-[42px] font-bold tracking-tight text-slate-900 leading-[1.1]">
          {ui.hero1}<br />{ui.hero2}
        </h1>
        <p className="mt-2.5 text-[14px] text-slate-500">
          {ui.sub}
        </p>

        <div className="relative mx-auto mt-6 max-w-md">
          <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            aria-label="Search bus stop"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={ui.searchPh}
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
                    <MapPin size={14} className="text-blue-600" /> {stopLabel(s)}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {stop && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[12px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <MapPin size={12} /> {ui.arrAt} <span className="font-semibold text-slate-600">{stopLabel(stop)}</span>
            </span>
            {journeyTo && (
              <button
                type="button"
                aria-label="Clear destination filter"
                onClick={() => { setJourneyTo(""); setTo(""); }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11.5px] font-medium text-blue-700 transition-colors hover:bg-blue-100"
              >
                Toward {name(journeyTo)} <X size={12} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Content: Arrivals Grid OR Booking/QR Flow */}
      {!pick && !ticket && (
        <div className="grid gap-3.5 sm:grid-cols-2">
          {arr.length === 0 && (
            <div className="glass col-span-full space-y-3 rounded-2xl p-6 sm:p-8 text-center text-[13.5px] text-slate-500">
              <p>
                {journeyTo
                  ? `No buses from ${stop?.name ?? "this stop"} heading toward ${name(journeyTo)} right now.`
                  : `No buses heading to ${stop?.name ?? "this stop"} right now. Pick another stop below to preview live arrivals.`}
              </p>
              {journeyTo && (
                <Btn onClick={() => { setJourneyTo(""); setTo(""); }}>
                  Show all buses at {stop?.name ?? "this stop"}
                </Btn>
              )}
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
                  <div className="text-[16px] font-semibold text-slate-900">
                    To {lang === "mr" ? (a.towards_mr ?? a.towards) : lang === "hi" ? (a.towards_hi ?? a.towards) : a.towards}
                  </div>
                  <div className="mt-0.5 text-[12.5px] text-slate-500">{a.cls} · {a.km} km away {a.delay > 5 ? `· +${a.delay}m late` : ""}</div>
                  {a.safety && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {a.safety.cctv_ok && <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">CCTV OK</span>}
                      {a.safety.panic_ok && <span className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">ERSS 112</span>}
                      {a.safety.woman_conductor && <span className="rounded-md bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">Woman Conductor</span>}
                      {a.accessible && <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">Low-Floor Ramp</span>}
                    </div>
                  )}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-900/[0.05] pt-3 text-[12.5px]">
                  <span className="font-semibold text-slate-900">
                    Arriving {a.eta_min < 1 ? "now" : `in ${a.eta_min} min`}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-blue-600">
                    {ui.bookQr} <ChevronRight size={14} />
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
            {concessionId !== "GEN" && (
              <div className="space-y-2.5">
                <label className="block text-[12px] font-medium text-slate-500">
                  Passenger age
                  <input
                    type="number"
                    min="0"
                    max="120"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-[14px] text-slate-900 outline-none focus:border-blue-500"
                  />
                </label>
                <label className="flex min-h-11 items-center gap-2.5 text-[13px] text-slate-700">
                  <input type="checkbox" checked={eligible} onChange={(e) => setEligible(e.target.checked)} className="h-4 w-4 shrink-0 accent-blue-600" />
                  <span>I confirm eligibility for this concession (demo ID check)</span>
                </label>
              </div>
            )}
            <label className="block text-[12px] font-medium text-slate-500">Destination stop
              <select value={activeTo} onChange={(e) => setTo(e.target.value)}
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
            <label className="block text-[12px] font-medium text-slate-500">Concession / Pass category (#5)
              <select value={concessionId} onChange={(e) => setConcessionId(e.target.value)}
                className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-[13.5px] text-slate-900 outline-none focus:border-blue-500">
                <option value="GEN">General Full Fare</option>
                <option value="MAHILA">Mahila Sanman Yojana (50% Off)</option>
                <option value="SR65">Senior Citizen 65–75 (50% Off)</option>
                <option value="SR75">Amrit Senior Citizen 75+ (Free)</option>
              </select>
            </label>
            <div>
              <div className="mb-1.5 text-[12px] font-medium text-slate-500">Book via ONDC or App (#15)</div>
              <div className="flex flex-wrap gap-1.5">
                {(["App QR", "Google Pay", "PhonePe", "Paytm", "WhatsApp"] as const).map((app) => (
                  <button key={app} type="button" onClick={() => setChannelApp(app)}
                    className={clsx("min-h-9 cursor-pointer rounded-xl border px-3 text-[12px] font-medium",
                      channelApp === app ? "border-blue-500 bg-blue-50 text-blue-700" : "border-slate-200 bg-white text-slate-600")}>
                    {app === "App QR" ? "Cygnex UPI" : `ONDC · ${app}`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {preview && (
            <div className="mt-3 flex items-center justify-between rounded-xl bg-blue-50/70 px-4 py-2.5 text-[13px] ring-1 ring-blue-200/70">
              <span className="text-slate-600">Fare preview · {preview.km} km · {pax} pax</span>
              <span className="font-bold tabular text-slate-900">{inr(preview.amount, false)} <span className="text-[11px] font-normal text-slate-500">({inr(preview.fare, false)} × {pax})</span></span>
            </div>
          )}

          {err && (
            <p className="mt-3 rounded-xl bg-rose-50 p-3 text-[12.5px] font-medium text-rose-700 ring-1 ring-rose-200/80">
              {err}
            </p>
          )}

          {ahead.length === 0 && (
            <p className="mt-3 rounded-xl bg-amber-50 p-3 text-[13px] text-amber-800">
              This bus ends its trip at {stop.name}. Pick another bus to travel onward.
            </p>
          )}

          <Btn tone="primary" onClick={pay} disabled={paying || !activeTo || ahead.length === 0} className="mt-4 min-h-11 w-full">
            {paying ? "Processing UPI…" : preview ? `Pay ${inr(preview.amount, false)} with UPI & generate QR` : "Pay with UPI & generate QR"}
          </Btn>
          {pick.accessible && (
            <Btn onClick={() => send("/api/passenger/assist", { bus_id: pick.bus_id, stop_id: stop.id, need: "Wheelchair Ramp & Priority Seat" }).then(() => setCompNote(`Ramp assistance sent to ${pick.bus_id} crew.`))} className="mt-2 w-full">
              Request wheelchair ramp assistance (#17)
            </Btn>
          )}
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
          <div className="mt-0.5 text-[13px] text-slate-500">
            {ticket.route} · Bus {ticket.bus_id} · {ticket.pax} pax · {ticket.channel ?? "App QR"}
          </div>
          {ticket.concession_name && ticket.concession_id !== "GEN" && (
            <div className="mt-1 text-[12px] font-medium text-emerald-600">{ticket.concession_name} applied</div>
          )}
          <div className="mt-2 text-[26px] font-bold tabular text-slate-900">{inr(ticket.amount, false)}</div>
          <div className="mt-0.5 font-mono text-[11px] text-slate-400">{ticket.id}</div>

          <div className="mt-4 flex flex-wrap gap-2 justify-center">
            <Btn tone="primary" onClick={shareTrip}><Share2 size={14} /> Share my trip</Btn>
            <Btn tone="danger" onClick={triggerSos}><Siren size={14} /> Passenger SOS</Btn>
          </div>
          {shareUrl && (
            <div className="mt-3 rounded-xl bg-blue-50 p-3 text-[12px] text-blue-800">
              Safe Ride live link ready:{" "}
              <Link href={shareUrl} className="font-semibold underline">{shareUrl}</Link>
            </div>
          )}
          <Btn className="mt-4 w-full" onClick={() => { setTicket(null); setPick(null); }}>Done</Btn>
        </Card>
      )}

      {/* Bus-Stop LED Preview & Stop Selector */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card
          title={`Bus-stop LED board · ${stopLabel(stop, ledLang)}`}
          subtitle="Cycling MR → HI → EN · GTFS-Realtime feed ready"
          action={<Btn onClick={speakEta}><Volume2 size={13} /> Speak ETA</Btn>}
        >
          <div className="rounded-xl bg-slate-900 p-4 font-mono shadow-inner">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-amber-400">
              <span>{stopLabel(stop, ledLang).toUpperCase()} ({ledLang.toUpperCase()})</span>
              <span>{clockText}</span>
            </div>
            <div className="grid grid-cols-[56px_1fr_44px] sm:grid-cols-[70px_1fr_56px] gap-y-1.5 text-[12.5px] sm:text-[14px]">
              <span className="text-[10.5px] text-amber-600">ROUTE</span>
              <span className="text-[10.5px] text-amber-600">DESTINATION</span>
              <span className="text-right text-[10.5px] text-amber-600">MIN</span>
              {arr.slice(0, 5).map((a) => {
                const tw = ledLang === "mr" ? (a.towards_mr ?? a.towards) : ledLang === "hi" ? (a.towards_hi ?? a.towards) : a.towards;
                return (
                  <div key={a.bus_id} className="contents text-amber-300">
                    <span>{a.route}</span>
                    <span className="truncate">{tw.toUpperCase()}</span>
                    <span className="text-right">{a.eta_min < 1 ? "DUE" : a.eta_min}</span>
                  </div>
                );
              })}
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
                {stopLabel(s)}
              </button>
            ))}
          </div>
        </Card>
      </div>

      <Notice icon={<ShieldCheck size={15} className="text-blue-600 shrink-0" />}>
        {ui.safety}
      </Notice>
    </div>
  );
}
