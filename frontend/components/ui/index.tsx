"use client";
import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, RefreshCw, ServerOff, X } from "lucide-react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn, causeLabel, LANG_SHORT, langLabel, recovColor } from "@/lib/utils";

/* ---------- Button ---------- */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:pointer-events-none disabled:opacity-50 active:scale-[.98]",
  {
    variants: {
      variant: {
        primary: "bg-gradient-to-b from-emerald-300 to-accent text-accent-ink hover:from-emerald-200 hover:to-emerald-300 shadow-[inset_0_1px_0_rgba(255,255,255,.35),0_0_0_1px_rgba(52,211,153,.45),0_8px_24px_-8px_rgba(52,211,153,.55)]",
        secondary: "bg-white/[.04] text-fg border border-white/[.1] hover:bg-white/[.07] hover:border-white/[.16]",
        ghost: "text-muted hover:text-fg hover:bg-raised",
        outline: "border border-white/[.1] text-fg hover:bg-white/[.05]",
      },
      size: { sm: "h-8 px-3 text-[13px]", md: "h-9 px-4", lg: "h-11 px-6 text-[15px]", icon: "h-8 w-8" },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {}
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, ...p }, ref) => (
  <button ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...p} />
));
Button.displayName = "Button";

/* ---------- Card ---------- */
export function Card({ className, interactive, ...p }: React.HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={cn(
        "glass relative rounded-2xl border border-white/[.07]",
        interactive && "transition-[border-color,transform,box-shadow] duration-200 hover:-translate-y-px hover:border-white/[.13]",
        className,
      )}
      {...p}
    />
  );
}
export function CardHeader({ title, sub, right, icon, className }: { title: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode; icon?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start justify-between gap-3 px-5 pt-4", className)}>
      <div className="flex min-w-0 items-start gap-2.5">
        {icon && <span className="mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/[.08] bg-white/[.03] text-accent [&>svg]:h-3.5 [&>svg]:w-3.5">{icon}</span>}
        <div className="min-w-0">
          <h3 className="text-[13.5px] font-semibold tracking-[-0.01em] text-fg">{title}</h3>
          {sub && <p className="mt-0.5 text-xs leading-relaxed text-muted">{sub}</p>}
        </div>
      </div>
      {right}
    </div>
  );
}
export function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted", className)}>{children}</div>;
}

/* ---------- Badge ---------- */
export function Badge({ className, tone = "neutral", ...p }: React.HTMLAttributes<HTMLSpanElement> & { tone?: "neutral" | "accent" | "warn" | "bad" | "info" }) {
  const tones = {
    neutral: "bg-white/[.04] text-muted border-white/[.09]",
    accent: "bg-emerald-400/10 text-emerald-300 border-emerald-400/25",
    warn: "bg-amber-400/10 text-amber-300 border-amber-400/25",
    bad: "bg-rose-400/10 text-rose-300 border-rose-400/25",
    info: "bg-sky-400/10 text-sky-300 border-sky-400/25",
  };
  return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-medium normal-case leading-4 tracking-normal", tones[tone], className)} {...p} />;
}
export const LangBadge = ({ lang }: { lang: string }) => (
  <span title={langLabel(lang)} data-testid="lang-badge" className="inline-flex min-w-[34px] justify-center rounded-md border border-line-strong bg-raised px-1.5 py-0.5 font-mono text-[10.5px] font-semibold tracking-wide text-muted">
    {LANG_SHORT[lang] ?? lang.toUpperCase()}
  </span>
);
export const CauseBadge = ({ cause }: { cause?: string | null }) =>
  cause ? <Badge tone="neutral" data-testid="cause-badge" className="text-fg"><span className="h-1.5 w-1.5 rounded-full bg-accent" />{causeLabel(cause)}</Badge> : <Badge>Booked</Badge>;

/* ---------- Inputs ---------- */
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cn("h-9 w-full rounded-lg border border-white/[.09] bg-white/[.03] px-3 text-sm text-fg placeholder:text-faint focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20", className)} {...p} />
));
Input.displayName = "Input";
export function Select({ className, children, ...p }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn("h-9 rounded-lg border border-white/[.09] bg-[#111115] px-2.5 text-sm text-fg focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20", className)} {...p}>
      {children}
    </select>
  );
}

/* ---------- Skeleton / states ---------- */
export const Skeleton = ({ className }: { className?: string }) => <div className={cn("skeleton", className)} />;

let retryAttempts = 0;
export function ErrorState({ error, onRetry, title }: { error: Error | null; onRetry?: () => void; title?: string }) {
  const offline = !error || (error as { status?: number }).status === 0;
  const [left, setLeft] = React.useState(() => Math.min(4 + retryAttempts * 2, 15));
  React.useEffect(() => {
    if (!offline || !onRetry) return;
    const t = setInterval(() => setLeft((s) => {
      if (s <= 1) { clearInterval(t); retryAttempts += 1; onRetry(); return 0; }
      return s - 1;
    }), 1000);
    return () => clearInterval(t);
  }, [offline, onRetry]);
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
      <Card className="mx-auto mt-10 max-w-lg overflow-hidden p-8 text-center sm:mt-16" data-testid="error-state">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-sky-400/[.07] to-transparent" />
        <div className="relative mx-auto mb-5 flex h-14 w-14 items-center justify-center">
          {offline && <span className="absolute inset-0 animate-ping rounded-full bg-sky-400/10" />}
          <span className="relative flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-raised">
            {offline ? <ServerOff className="h-5 w-5 text-sky-300" /> : <AlertTriangle className="h-5 w-5 text-amber-300" />}
          </span>
        </div>
        <h3 className="text-base font-semibold">{title ?? (offline ? "Backend waking up..." : "Something went wrong")}</h3>
        <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-muted">
          {offline
            ? "The API runs on serverless infrastructure and can take a few seconds to cold-start. We'll retry automatically."
            : error?.message}
        </p>
        {offline && onRetry && left > 0 && (
          <p className="num mt-3 text-xs text-faint" data-testid="retry-countdown">Retrying in {left}s</p>
        )}
        {onRetry && <Button className="mt-5" onClick={() => { retryAttempts = 0; onRetry(); }}><RefreshCw className="h-3.5 w-3.5" />Retry now</Button>}
        {offline && <p className="mt-5 text-[11px] text-faint">Running locally? Start the API with <code className="rounded border border-line bg-bg px-1.5 py-0.5 font-mono text-emerald-300">run.bat</code></p>}
      </Card>
    </motion.div>
  );
}
export function Empty({ title, hint, icon }: { title: string; hint?: string; icon?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-16 text-center" data-testid="empty-state">
      {icon && <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full border border-white/[.08] bg-white/[.03] text-muted">{icon}</div>}
      <p className="text-sm font-medium">{title}</p>
      {hint && <p className="max-w-xs text-xs text-muted">{hint}</p>}
    </div>
  );
}

/* ---------- Meters ---------- */
export function RecovMeter({ value, compact = false }: { value: number | null | undefined; compact?: boolean }) {
  if (value == null) return <span className="text-xs text-faint">-</span>;
  const c = recovColor(value);
  return (
    <div className="flex items-center gap-2" data-testid="recov-meter">
      <div className={cn("overflow-hidden rounded-full bg-raised", compact ? "h-1.5 w-16" : "h-1.5 w-24")}>
        <motion.div className="h-full rounded-full" style={{ background: c }} initial={{ width: 0 }} animate={{ width: `${value}%` }} transition={{ duration: 0.5, ease: "easeOut" }} />
      </div>
      <span className="num w-7 text-right text-xs text-muted">{value}</span>
    </div>
  );
}
export function Gauge({ value, size = 96 }: { value: number; size?: number }) {
  const r = size / 2 - 8, c = Math.PI * r; // semicircle
  const col = recovColor(value);
  return (
    <div className="relative" style={{ width: size, height: size / 2 + 14 }} data-testid="recov-gauge">
      <svg width={size} height={size / 2 + 8} viewBox={`0 0 ${size} ${size / 2 + 8}`}>
        <path d={`M 8 ${size / 2} A ${r} ${r} 0 0 1 ${size - 8} ${size / 2}`} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="7" strokeLinecap="round" />
        <motion.path d={`M 8 ${size / 2} A ${r} ${r} 0 0 1 ${size - 8} ${size / 2}`} fill="none" stroke={col} strokeWidth="7" strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - value / 100) }} transition={{ duration: 0.6, ease: "easeOut" }} />
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <span className="num text-xl font-semibold">{value}</span><span className="text-[10px] text-muted">/100</span>
      </div>
    </div>
  );
}

/* ---------- Tabs ---------- */
export function Tabs<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: { value: T; label: React.ReactNode; testid?: string }[]; className?: string }) {
  return (
    <div role="tablist" className={cn("no-scrollbar inline-flex max-w-full gap-1 overflow-x-auto rounded-lg border border-white/[.07] bg-white/[.02] p-1", className)}>
      {items.map((i) => (
        <button key={i.value} role="tab" aria-selected={value === i.value} data-testid={i.testid} onClick={() => onChange(i.value)}
          className={cn("relative rounded-md px-3 py-1 text-[13px] font-medium transition-colors", value === i.value ? "text-fg" : "text-muted hover:text-fg")}>
          {value === i.value && <motion.span layoutId={`tab-${items.map((x) => x.value).join("")}`} className="absolute inset-0 rounded-md bg-raised ring-1 ring-line-strong" transition={{ type: "spring", duration: 0.35, bounce: 0.15 }} />}
          <span className="relative">{i.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ---------- Tooltip (CSS) ---------- */
export function Tip({ children, text, className, side = "top", align = "center", wide }: { children: React.ReactNode; text: React.ReactNode; className?: string; side?: "top" | "bottom"; align?: "center" | "end" | "start"; wide?: boolean }) {
  return (
    <span className={cn("group/tip relative inline-flex", className)}>
      {children}
      <span role="tooltip" className={cn(
        "pointer-events-none absolute z-50 rounded-lg border border-white/10 bg-[#141418]/95 px-2.5 py-1.5 text-xs text-fg opacity-0 shadow-2xl backdrop-blur transition-all duration-150 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100",
        wide ? "w-[260px] whitespace-normal leading-relaxed" : "whitespace-nowrap",
        side === "top" ? "bottom-full mb-2 translate-y-1 group-hover/tip:translate-y-0" : "top-full mt-2 -translate-y-1 group-hover/tip:translate-y-0",
        align === "center" ? "left-1/2 -translate-x-1/2" : align === "end" ? "right-0" : "left-0",
      )}>
        {text}
      </span>
    </span>
  );
}

/* ---------- Sheet ---------- */
export function Sheet({ open, onClose, title, children, width = 520 }: { open: boolean; onClose: () => void; title: React.ReactNode; children: React.ReactNode; width?: number }) {
  React.useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    if (open) window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside data-testid="sheet" role="dialog" aria-label="Live panel"
            className="glass-strong fixed inset-y-0 right-0 z-50 flex max-w-full flex-col border-l border-white/10 shadow-[0_0_80px_-20px_rgba(0,0,0,.9)]" style={{ width }}
            initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "spring", damping: 32, stiffness: 320 }}>
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/[.07] px-5">
              <div className="text-sm font-semibold">{title}</div>
              <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close"><X className="h-4 w-4" /></Button>
            </div>
            <div className="min-h-0 flex-1">{children}</div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

/* ---------- Page scaffold ---------- */
export function PageHeader({ title, sub, right, eyebrow }: { title: string; sub?: React.ReactNode; right?: React.ReactNode; eyebrow?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:mb-7 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-accent">{eyebrow}</div>}
        <h1 className="text-gradient text-[24px] font-semibold leading-tight tracking-[-0.025em] sm:text-[28px]" data-testid="page-title">{title}</h1>
        {sub && <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-muted">{sub}</p>}
      </div>
      {right}
    </div>
  );
}
const EASE = [0.22, 1, 0.36, 1] as [number, number, number, number];
export const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.05 } } };
export const fadeUp = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.32, ease: EASE } } };
