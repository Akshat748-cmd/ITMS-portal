import clsx from "clsx";
import { ADH_COLOR, ADH_LABEL, SEV_COLOR } from "@/lib/api";

export function Card({ title, subtitle, action, children, className, pad = true }: {
  title?: React.ReactNode; subtitle?: React.ReactNode; action?: React.ReactNode;
  children: React.ReactNode; className?: string; pad?: boolean;
}) {
  return (
    <section className={clsx("app-card glass rounded-2xl min-w-0", className)}>
      {title && (
        <header className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-900/[0.06] px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <h2 className="text-[14.5px] sm:text-[15px] font-semibold tracking-tight text-slate-900">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[12px] text-slate-500">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={clsx("min-w-0", pad && "p-4 sm:p-5")}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, sub, tone, icon }: {
  label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: "ok" | "warn" | "bad" | "info"; icon?: React.ReactNode;
}) {
  const color = {
    ok: "text-emerald-600",
    warn: "text-amber-600",
    bad: "text-rose-600",
    info: "text-sky-600",
  }[tone ?? "info"];
  return (
    <div className="app-stat glass rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4 min-w-0 transition-transform duration-200 hover:-translate-y-0.5">
      <div className="flex items-center gap-1.5 text-[11.5px] sm:text-[12px] font-medium text-slate-500">
        {icon && <span className={clsx(tone ? color : "text-slate-400")}>{icon}</span>}
        <span className="truncate">{label}</span>
      </div>
      <div className={clsx("stat-value mt-1.5 text-[22px] sm:text-[26px] font-semibold tracking-tight tabular leading-tight",
        tone === "bad" ? "text-rose-600" : "text-slate-900")}>
        {value}
      </div>
      {sub && <div className="mt-1 text-[11px] sm:text-[11.5px] text-slate-500 leading-relaxed">{sub}</div>}
    </div>
  );
}

export function Dot({ color, className }: { color: string; className?: string }) {
  return <span className={clsx("inline-block h-2 w-2 rounded-full shrink-0", className)} style={{ background: color }} />;
}

export function AdhBadge({ adh }: { adh: string }) {
  const toneMap: Record<string, string> = {
    on_time: "bg-emerald-50 text-emerald-700 border-emerald-200/70",
    late: "bg-amber-50 text-amber-700 border-amber-200/70",
    early: "bg-sky-50 text-sky-700 border-sky-200/70",
    layover: "bg-slate-100 text-slate-600 border-slate-200/80",
    breakdown: "bg-rose-50 text-rose-700 border-rose-200/70",
    depot: "bg-slate-100 text-slate-500 border-slate-200/80",
  };
  return (
    <span className={clsx("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] sm:text-[11.5px] font-medium whitespace-nowrap",
      toneMap[adh] ?? "bg-slate-100 text-slate-600 border-slate-200")}>
      <Dot color={ADH_COLOR[adh] ?? "#64748b"} />
      {ADH_LABEL[adh] ?? adh}
    </span>
  );
}

export function SevBadge({ sev }: { sev: string }) {
  const toneMap: Record<string, string> = {
    critical: "bg-rose-50 text-rose-700 border-rose-200/80",
    high: "bg-orange-50 text-orange-700 border-orange-200/80",
    medium: "bg-amber-50 text-amber-700 border-amber-200/80",
    low: "bg-sky-50 text-sky-700 border-sky-200/80",
  };
  const labelMap: Record<string, string> = {
    critical: "Critical",
    high: "High",
    medium: "Warning",
    low: "Info",
  };
  return (
    <span className={clsx("rounded-full border px-2 py-0.5 text-[10.5px] sm:text-[11px] font-semibold",
      toneMap[sev] ?? "bg-slate-100 text-slate-600 border-slate-200")}
      style={toneMap[sev] ? undefined : { color: SEV_COLOR[sev] }}>
      {labelMap[sev] ?? sev}
    </span>
  );
}

export function Pill({ children, tone = "mute" }: {
  children: React.ReactNode;
  tone?: "ok" | "warn" | "bad" | "info" | "mute" | "brand";
}) {
  const map = {
    ok: "bg-emerald-50 text-emerald-700 border-emerald-200/70",
    warn: "bg-amber-50 text-amber-700 border-amber-200/70",
    bad: "bg-rose-50 text-rose-700 border-rose-200/70",
    info: "bg-sky-50 text-sky-700 border-sky-200/70",
    mute: "bg-slate-100/90 text-slate-600 border-slate-200/70",
    brand: "bg-blue-50 text-blue-700 border-blue-200/70",
  };
  return (
    <span className={clsx("inline-flex max-w-full items-center rounded-full border px-2.5 py-0.5 text-[11px] sm:text-[11.5px] font-medium whitespace-normal text-left sm:whitespace-nowrap", map[tone])}>
      {children}
    </span>
  );
}

export function Btn({ children, onClick, tone = "default", className, type = "button", disabled, ...rest }: {
  children: React.ReactNode;
  onClick?: () => void;
  tone?: "default" | "primary" | "danger" | "ghost";
  className?: string;
  type?: "button" | "submit";
  disabled?: boolean;
  "aria-label"?: string;
}) {
  const map = {
    default: "bg-white/85 border border-slate-200/80 text-slate-700 hover:bg-white hover:text-slate-900 shadow-xs",
    primary: "bg-blue-600 text-white font-medium hover:bg-blue-700 shadow-sm shadow-blue-600/20",
    danger: "bg-rose-600 text-white font-medium hover:bg-rose-700 shadow-sm shadow-rose-600/20",
    ghost: "text-slate-500 hover:text-slate-900 hover:bg-slate-900/5",
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled} {...rest}
      className={clsx("ui-btn inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-[13px] font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed", map[tone], className)}>
      {children}
    </button>
  );
}

export function PageHead({ eyebrow, title, sub, right }: {
  eyebrow?: string; title: string; sub?: string; right?: React.ReactNode;
}) {
  return (
    <div className="app-page-head flex flex-col items-stretch justify-between gap-4 2xl:flex-row 2xl:items-end">
      <div className="min-w-0">
        {eyebrow && (
          <div className="mb-1 text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-[0.09em] text-slate-400">
            {eyebrow}
          </div>
        )}
        <h1 className="text-[24px] sm:text-[32px] font-bold tracking-tight text-slate-900 leading-[1.15]">{title}</h1>
        {sub && <p className="mt-1.5 text-[13px] sm:text-[13.5px] text-slate-500 max-w-2xl">{sub}</p>}
      </div>
      {right && <div className="page-actions min-w-0 max-w-full 2xl:w-auto">{right}</div>}
    </div>
  );
}

export function Notice({ icon, children, tone = "info" }: {
  icon?: React.ReactNode; children: React.ReactNode; tone?: "info" | "warn";
}) {
  return (
    <div className={clsx(
      "glass-soft flex items-start sm:items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-[12px] sm:text-[12.5px]",
      tone === "warn" ? "text-amber-800 border-amber-200/70 bg-amber-50/60" : "text-slate-500",
    )}>
      {icon}
      <span>{children}</span>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="py-10 text-center text-[13px] text-slate-400">{children}</div>;
}

export const th = "px-3 py-2.5 sm:px-4 text-left text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-400 whitespace-nowrap";
export const td = "px-3 py-2.5 sm:px-4 sm:py-3 text-[12.5px] sm:text-[13px] text-slate-600 whitespace-nowrap";
