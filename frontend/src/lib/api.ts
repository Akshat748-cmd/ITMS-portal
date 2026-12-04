export const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
export const WS = API.replace(/^http/, "ws");

export async function get<T>(path: string): Promise<T> {
  const r = await fetch(`${API}${path}`, { cache: "no-store" });
  if (!r.ok) throw new Error(`${r.status} ${path}`);
  return r.json();
}

export async function send<T>(path: string, body: unknown, method = "POST"): Promise<T> {
  const r = await fetch(`${API}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error((await r.text()) || `${r.status}`);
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
  erss: boolean; sla_due: string; timeline: { ts: string; action: string; by: string; note: string }[];
};

export type Ticket = {
  id: string; ts: string; bus_id: string; route: string; state: string; depot: string; from: string; to: string;
  km: number; pax: number; fare: number; amount: number; mode: string; conductor: string; qr?: string;
};

export type Route = {
  code: string; depot: string; state: string; cls: string; stops: string[]; name: string;
  path: [number, number][]; length: number; buses: number;
};

export type Stop = { id: string; name: string; lat: number; lng: number; state: string };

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
export function ago(ts: string) {
  const s = Math.max(0, (Date.now() - new Date(ts).getTime()) / 1000);
  if (s < 60) return `${Math.round(s)}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  return `${Math.round(s / 3600)}h ago`;
}
export const clock = (ts: string) =>
  new Date(ts).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });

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
