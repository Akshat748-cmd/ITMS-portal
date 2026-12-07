import type { LucideIcon } from "lucide-react";
import { ArrowUpRight, Radio } from "lucide-react";
import { Card } from "@/components/ui";

export function Hero({ eyebrow, title, description, children, visual }: { eyebrow: string; title: string; description: string; children?: React.ReactNode; visual?: React.ReactNode }) {
  return <section className="workspace-hero"><div className="workspace-hero-copy"><div className="workspace-eyebrow"><Radio size={13} />{eyebrow}</div><h1>{title}</h1><p>{description}</p><div className="mt-6 flex flex-wrap items-center gap-3">{children}</div></div>{visual && <div className="workspace-hero-visual">{visual}</div>}</section>;
}
export function Action({ href, children, secondary = false }: { href: string; children: React.ReactNode; secondary?: boolean }) {
  return <a className={secondary ? "workspace-action secondary" : "workspace-action"} href={href}>{children}<ArrowUpRight size={16} /></a>;
}
export function Metric({ label, value, detail, icon: Icon, color = "blue", percent }: { label: string; value: React.ReactNode; detail: string; icon: LucideIcon; color?: string; percent?: number }) {
  return <div className="workspace-metric glass"><div className="flex items-center justify-between gap-2"><span className="text-xs font-medium text-slate-500">{label}</span><span className={`workspace-icon ${color}`}><Icon size={17} /></span></div><strong>{value}</strong><p>{detail}</p>{percent !== undefined && <div className="workspace-progress"><span style={{ width: `${Math.max(0, Math.min(100, percent))}%` }} /></div>}</div>;
}
export function Shortcut({ href, title, description, icon: Icon, color = "blue" }: { href: string; title: string; description: string; icon: LucideIcon; color?: string }) {
  return <a href={href} className="workspace-shortcut glass"><span className={`workspace-icon ${color}`}><Icon size={21} /></span><div><h3>{title}</h3><p>{description}</p></div><ArrowUpRight size={17} className="ml-auto shrink-0 text-slate-400" /></a>;
}
export function Panel({ title, eyebrow, action, children }: { title: string; eyebrow?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return <Card title={<><span className="workspace-section-label">{eyebrow}</span>{title}</>} action={action}>{children}</Card>;
}
export function Feedback({ error, message }: { error?: string | null; message?: string }) {
  return error || message ? <div role="status" className={`rounded-xl border px-4 py-3 text-sm ${error ? "border-rose-200 bg-rose-50 text-rose-700" : "border-emerald-200 bg-emerald-50 text-emerald-700"}`}>{error || message}</div> : null;
}
export function RouteArt() {
  return <svg viewBox="0 0 340 170" aria-hidden="true" className="workspace-route-art"><defs><linearGradient id="route-gradient"><stop stopColor="#38bdf8" /><stop offset="1" stopColor="#818cf8" /></linearGradient></defs><path d="M20 135C100 135 70 35 150 35S220 140 310 80" fill="none" stroke="currentColor" opacity=".12" strokeWidth="32" /><path d="M20 135C100 135 70 35 150 35S220 140 310 80" fill="none" stroke="url(#route-gradient)" strokeWidth="3" strokeDasharray="7 6" />{[[20,135],[150,35],[310,80]].map(([x,y])=><g key={x}><circle cx={x} cy={y} r="12" fill="currentColor" opacity=".1" /><circle cx={x} cy={y} r="5" fill="#60a5fa" /></g>)}<rect x="155" y="67" width="54" height="34" rx="10" fill="#6366f1" /><rect x="165" y="75" width="34" height="9" rx="3" fill="white" opacity=".9" /><circle cx="168" cy="96" r="3" fill="white" /><circle cx="197" cy="96" r="3" fill="white" /></svg>;
}
