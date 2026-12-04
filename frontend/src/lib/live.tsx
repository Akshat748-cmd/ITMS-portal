"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Alert, BusLite, Kpis, LiveFrame, Region, Ticket, WS, get } from "./api";

type LiveCtx = {
  region: string;
  setRegion: (code: string) => void;
  regions: Region[];
  connected: boolean;
  buses: BusLite[];
  kpis: Kpis | null;
  alertFeed: Alert[]; // alerts raised since the page opened, newest first
  ticketFeed: Ticket[];
  tick: number;
  pushAlert: (a: Alert) => void;
};

const Ctx = createContext<LiveCtx | null>(null);

export function LiveProvider({ children }: { children: React.ReactNode }) {
  const [region, setRegionState] = useState("MH");
  const [regions, setRegions] = useState<Region[]>([]);
  const [connected, setConnected] = useState(false);
  const [frame, setFrame] = useState<LiveFrame | null>(null);
  const [alertFeed, setAlertFeed] = useState<Alert[]>([]);
  const [ticketFeed, setTicketFeed] = useState<Ticket[]>([]);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("itms-region") : null;
    if (saved) setRegionState(saved);
    get<Region[]>("/api/regions").then(setRegions).catch(() => {});
    const id = setInterval(() => get<Region[]>("/api/regions").then(setRegions).catch(() => {}), 15000);
    return () => clearInterval(id);
  }, []);

  const setRegion = useCallback((code: string) => {
    localStorage.setItem("itms-region", code);
    setRegionState(code);
  }, []);

  useEffect(() => {
    let closed = false;
    let retry: ReturnType<typeof setTimeout>;
    setFrame(null);
    setAlertFeed([]);
    setTicketFeed([]);
    const connect = () => {
      const ws = new WebSocket(`${WS}/ws/live?state=${region}`);
      wsRef.current = ws;
      ws.onopen = () => setConnected(true);
      ws.onmessage = (e) => {
        const f: LiveFrame = JSON.parse(e.data);
        setFrame(f);
        if (f.alerts.length) setAlertFeed((p) => [...f.alerts.slice().reverse(), ...p].slice(0, 60));
        if (f.tickets.length) setTicketFeed((p) => [...f.tickets, ...p].slice(0, 80));
      };
      ws.onclose = () => {
        setConnected(false);
        if (!closed) retry = setTimeout(connect, 2000);
      };
    };
    connect();
    return () => {
      closed = true;
      clearTimeout(retry);
      wsRef.current?.close();
    };
  }, [region]);

  const pushAlert = useCallback((a: Alert) => setAlertFeed((p) => [a, ...p.filter((x) => x.id !== a.id)]), []);

  return (
    <Ctx.Provider
      value={{
        region, setRegion, regions, connected, buses: frame?.buses ?? [], kpis: frame?.kpis ?? null,
        alertFeed, ticketFeed, tick: frame?.tick ?? 0, pushAlert,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useLive() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useLive outside LiveProvider");
  return c;
}

/** Fetch a JSON endpoint and refresh it every `ms` (and whenever deps change). */
export function usePoll<T>(path: string | null, ms = 5000): [T | null, () => void] {
  const [data, setData] = useState<T | null>(null);
  const load = useCallback(() => {
    if (path) get<T>(path).then(setData).catch(() => {});
  }, [path]);
  useEffect(() => {
    setData(null);
    load();
    if (!ms) return;
    const id = setInterval(load, ms);
    return () => clearInterval(id);
  }, [load, ms]);
  return [data, load];
}
