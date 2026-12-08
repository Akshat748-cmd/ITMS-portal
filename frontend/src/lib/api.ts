export const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
export const WS = API.replace(/^http/, "ws");

export function demoRole(): RoleId {
  if (typeof window === "undefined") return "commuter";
  if (localStorage.getItem("itms-signed-out") === "true") return "commuter";
  const role = localStorage.getItem("itms-role") ?? "operator";
  return role === "operator" || role === "depot" || role === "planner" || role === "commuter" ? role : "commuter";
}
export function exportUrl(path: string, role: RoleId) {
  return `${API}${path}${path.includes("?") ? "&" : "?"}demo_role=${encodeURIComponent(role)}`;
}

export async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const r = await fetch(`${API}${path}`, { cache: "no-store", signal, headers: { "X-Demo-Role": demoRole() } });
  if (!r.ok) throw new Error(`${r.status} ${path}`);
  return r.json();
}

export async function send<T>(path: string, body: unknown, method = "POST"): Promise<T> {
  const r = await fetch(`${API}${path}`, {
    method,
    headers: { "Content-Type": "application/json", "X-Demo-Role": demoRole() },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const raw = await r.text();
    let message = raw || `${r.status}`;
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.detail) message = typeof parsed.detail === "string" ? parsed.detail : JSON.stringify(parsed.detail);
    } catch { /* A non-JSON server error is still shown to the user. */ }
    throw new Error(message);
  }
  return r.json();
}

export type Region = {
  code: string; name: string; phase: number; status: "live" | "pilot" | "onboarding";
  center: [number, number]; zoom: number; buses: number; in_service: number; on_time_pct: number;
  revenue_today: number; open_alerts: number; depots: number; routes: number;
};

export type Kpis = {
  buses: number; in_service: number; moving: number; depot: number; breakdown: number; on_time_pct: number;
  late: number; open_alerts: number; critical_open: number; new_alerts: number; revenue_today: number;
  digital_pct: number; pax_today: number; avg_load: number; device_health: number; km_today: number;
  avg_ack_s: number | null; depots: number; routes: number;
};

export type BusLite = {
  id: string; lat: number; lng: number; h: number; st: string; adh: string; occ: number; cap: number;
  spd: number; route: string; state: string; cls: string; delay: number;
};

export type Bus = BusLite & {
  reg: string; driver: string; depot: string; next_stop: string | null; devices_ok: boolean;
  today_km: number; today_revenue: number; route_name: string;
};

export type Alert = {
  id: string; type: string; severity: "critical" | "high" | "medium" | "low"; title: string; detail: string;
  bus_id: string; reg: string; route: string; state: string; depot: string; driver: string; lat: number; lng: number;
  ts: string; status: "new" | "acknowledged" | "assigned" | "closed"; assignee: string | null; has_clip: boolean;
  attachments?: {id:string;name:string;mime:string;size:number}[];
  erss: boolean; sla_due: string; timeline: { ts: string; action: string; by: string; note: string }[];
};

export type Ticket = {
  id: string; ts: string; bus_id: string; route: string; state: string; depot: string; from: string; to: string;
  from_id?: string; to_id?: string; km: number; pax: number; fare: number; amount: number; mode: string; conductor: string; qr?: string;
  channel?: string; concession_id?: string; concession_name?: string; gross_amount?: number; discount_amount?: number; qr_status?: string;
};

export type Route = {
  code: string; depot: string; state: string; cls: string; stops: string[]; name: string;
  path: [number, number][]; length: number; buses: number;
};

export type Stop = { id: string; name: string; name_mr?: string; name_hi?: string; lat: number; lng: number; state: string };

export type Depot = {
  code: string; name: string; state: string; division: string; lat: number; lng: number;
  buses: number; in_service: number; open_jobcards: number;
};

export type LiveFrame = { tick: number; buses: BusLite[]; kpis: Kpis; alerts: Alert[]; tickets: Ticket[] };

// ---------- formatting
export function inr(n: number, compact = true) {
  if (!compact) return "₹" + Math.round(n).toLocaleString("en-IN");
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`;
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(2)} L`;
  if (n >= 1e3) return `₹${(n / 1e3).toFixed(1)}K`;
  return `₹${Math.round(n)}`;
}
export const num = (n: number) => Math.round(n).toLocaleString("en-IN");
export function ago(ts: string, nowMs?: number) {
  const ref = nowMs ?? Date.now();
  const s = Math.max(0, (ref - new Date(ts).getTime()) / 1000);
  if (s < 60) return `${Math.round(s)}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  return `${Math.round(s / 3600)}h ago`;
}
export const clock = (ts: string) =>
  new Date(ts).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "Asia/Kolkata" });
export const istDateTime = (ts: string, opts?: Intl.DateTimeFormatOptions) =>
  new Date(ts).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", ...opts });
export const istDate = (offsetDays = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() + offsetDays * 864e5));
export const istHour = () =>
  Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false }).format(new Date())) % 24;

const FARES: Record<string, [number, number]> = {
  Ordinary: [1.45, 10],
  "Semi-luxury": [1.95, 15],
  "AC Seater": [2.6, 25],
  "E-bus": [2.2, 20],
};

function haversineKm(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180;
  const [lat1, lon1, lat2, lon2] = [a[0] * rad, a[1] * rad, b[0] * rad, b[1] * rad];
  const d = Math.sin((lat2 - lat1) / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon2 - lon1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(d)) * 1.18;
}

export function estimateFare(
  cls: string,
  stopIds: string[],
  stopLookup: Map<string, Stop>,
  fromId: string,
  toId: string,
  pax: number,
  mode = "App QR",
): { km: number; fare: number; amount: number } | null {
  if (mode === "Pass") return { km: 0, fare: 0, amount: 0 };
  const fi = stopIds.indexOf(fromId);
  const ti = stopIds.indexOf(toId);
  if (fi === -1 || ti === -1 || fi === ti) return null;
  const lo = Math.min(fi, ti);
  const hi = Math.max(fi, ti);
  let km = 0;
  for (let i = lo; i < hi; i++) {
    const s1 = stopLookup.get(stopIds[i]);
    const s2 = stopLookup.get(stopIds[i + 1]);
    if (!s1 || !s2) return null;
    km += haversineKm([s1.lat, s1.lng], [s2.lat, s2.lng]);
  }
  const dist = km || 5;
  const [fareKm, base] = FARES[cls] ?? FARES.Ordinary;
  const fare = Math.round((base + dist * fareKm) / 5) * 5;
  return { km: Math.round(dist * 10) / 10, fare, amount: fare * pax };
}

export const ADH_COLOR: Record<string, string> = {
  on_time: "#10b981", late: "#f59e0b", early: "#0ea5e9", layover: "#94a3b8", breakdown: "#ef4444", depot: "#64748b",
};
export const ADH_LABEL: Record<string, string> = {
  on_time: "On time", late: "Late", early: "Early", layover: "Layover", breakdown: "Breakdown", depot: "In depot",
};
export const SEV_COLOR: Record<string, string> = {
  critical: "#dc2626", high: "#ea580c", medium: "#d97706", low: "#0284c7",
};
export const AI_LABEL: Record<string, string> = {
  fatigue: "Fatigue", distraction: "Phone use", collision_warning: "Collision warning", overcrowding: "Overcrowding",
  camera_tamper: "Camera tamper", seatbelt: "No seat belt", smoking: "Smoking",
};

export type ThemeMode = "light" | "dark";
export type RoleId = "operator" | "depot" | "planner" | "commuter";

export const CHART_TIP = {
  contentStyle: {
    background: "var(--tip-bg)",
    border: "1px solid var(--tip-border)",
    borderRadius: 12,
    fontSize: 12,
    color: "var(--tip-text)",
  },
  labelStyle: { color: "var(--tip-label)" },
};
