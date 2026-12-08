"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Alert, BusLite, Kpis, LiveFrame, Region, RoleId, ThemeMode, Ticket, WS, get } from "./api";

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
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  signedOut: boolean;
  logout: () => void;
  roleReady: boolean;
  role: RoleId;
  setRole: (role: RoleId) => void;
};

const Ctx = createContext<LiveCtx | null>(null);

export function LiveProvider({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const isCommuterSurface = path.startsWith("/passenger") || path.startsWith("/track");

  const [region, setRegionState] = useState("MH");
  const [regionReady, setRegionReady] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const [theme, setThemeState] = useState<ThemeMode>("light");
  const [role, setRoleState] = useState<RoleId>("operator");
  const [regions, setRegions] = useState<Region[]>([]);
  const [connected, setConnected] = useState(false);
  const [frame, setFrame] = useState<LiveFrame | null>(null);
  const [alertFeed, setAlertFeed] = useState<Alert[]>([]);
  const [ticketFeed, setTicketFeed] = useState<Ticket[]>([]);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    let alive = true;
    const savedRegion = typeof window !== "undefined" ? localStorage.getItem("itms-region") : null;
    const savedTheme = typeof window !== "undefined" ? localStorage.getItem("itms-theme") : null;
    const savedRole = typeof window !== "undefined" ? localStorage.getItem("itms-role") : null;
    queueMicrotask(() => {
      if (!alive) return;
      setSignedOut(localStorage.getItem("itms-signed-out") === "true");
      document.documentElement.dataset.density = localStorage.getItem("itms-density") ?? "comfortable";
      document.documentElement.dataset.reduceMotion = localStorage.getItem("itms-reduce-motion") ?? "false";
      setRegionState(savedRole === "commuter" && savedRegion ? savedRegion : "MH");
      if (savedTheme === "dark" || savedTheme === "light") {
        setThemeState(savedTheme);
        document.documentElement.classList.toggle("dark", savedTheme === "dark");
      }
      if (savedRole === "operator" || savedRole === "depot" || savedRole === "planner" || savedRole === "commuter") {
        setRoleState(savedRole);
      }
      setRegionReady(true);
    });
    const loadRegions = () => get<Region[]>("/api/regions").then((r) => alive && setRegions(r)).catch(() => {});
    loadRegions();
    const id = setInterval(loadRegions, 15000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const setRegion = useCallback((code: string) => {
    if (role !== "commuter" && code !== "MH") return;
    localStorage.setItem("itms-region", code);
    setRegionState(code);
  }, [role]);

  const setTheme = useCallback((mode: ThemeMode) => {
    localStorage.setItem("itms-theme", mode);
    document.documentElement.classList.toggle("dark", mode === "dark");
    setThemeState(mode);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: ThemeMode = prev === "dark" ? "light" : "dark";
      localStorage.setItem("itms-theme", next);
      document.documentElement.classList.toggle("dark", next === "dark");
      return next;
    });
  }, []);

  const setRole = useCallback((next: RoleId) => {
    localStorage.removeItem("itms-signed-out");
    setSignedOut(false);
    localStorage.setItem("itms-role", next);
    setRoleState(next);
  }, []);

  const logout = useCallback(() => {
    localStorage.setItem("itms-signed-out", "true");
    localStorage.removeItem("itms-role");
    wsRef.current?.close();
    setSignedOut(true); setFrame(null); setAlertFeed([]); setTicketFeed([]);
    // Full navigation discards every mounted persona view after clearing session state.
    window.location.replace(new URL("/login", window.location.origin).href);
  }, []);

  const skipWs = signedOut || path === "/login" || isCommuterSurface || role !== "operator";

  useEffect(() => {
    if (!regionReady || skipWs) {
      queueMicrotask(() => setConnected(false));
      wsRef.current?.close();
      wsRef.current = null;
      return;
    }
    let closed = false;
    let retry: ReturnType<typeof setTimeout>;
    queueMicrotask(() => {
      if (closed) return;
      setFrame(null);
      setAlertFeed([]);
      setTicketFeed([]);
    });
    const connect = () => {
      const ws = new WebSocket(`${WS}/ws/live?state=${region}&demo_role=${role}`);
      wsRef.current = ws;
      ws.onopen = () => setConnected(true);
      ws.onmessage = (e) => {
        try {
          const f: LiveFrame = JSON.parse(e.data);
          setFrame(f);
          if (f.alerts.length) setAlertFeed((p) => [...f.alerts.slice().reverse(), ...p].slice(0, 60));
          if (f.tickets.length) setTicketFeed((p) => [...f.tickets, ...p].slice(0, 80));
        } catch {
          // ignore malformed WS frames
        }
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
  }, [region, regionReady, skipWs, role]);

  const pushAlert = useCallback((a: Alert) => setAlertFeed((p) => [a, ...p.filter((x) => x.id !== a.id)]), []);

  return (
    <Ctx.Provider
      value={{
        region, setRegion, regions, connected, buses: frame?.buses ?? [], kpis: frame?.kpis ?? null,
        alertFeed, ticketFeed, tick: frame?.tick ?? 0, pushAlert,
        theme, setTheme, toggleTheme, role, setRole, roleReady: regionReady, signedOut, logout,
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
export function usePoll<T>(path: string | null, ms = 5000): [T | null, () => void, string | null] {
  const [state, setState] = useState<{ path: string | null; data: T | null; error: string | null }>({
    path: null, data: null, error: null,
  });
  const ctrlRef = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    if (!path) return;
    ctrlRef.current?.abort();
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    get<T>(path, ctrl.signal)
      .then((d) => {
        if (!ctrl.signal.aborted) setState({ path, data: d, error: null });
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setState((prev) => ({ path, data: prev.path === path ? prev.data : null, error: err instanceof Error ? err.message : "Request failed" }));
      });
  }, [path]);

  useEffect(() => {
    load();
    if (!ms || !path) {
      return () => ctrlRef.current?.abort();
    }
    const id = setInterval(load, ms);
    return () => {
      clearInterval(id);
      ctrlRef.current?.abort();
    };
  }, [load, ms, path]);

  const data = state.path === path ? state.data : null;
  const error = state.path === path ? state.error : null;
  return [data, load, error];
}
