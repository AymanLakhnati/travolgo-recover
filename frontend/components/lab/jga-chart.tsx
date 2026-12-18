"use client";
import { motion } from "framer-motion";
import type { DstMethod, DstPerSlot } from "@/lib/types";
import { Tip } from "@/components/ui";
import { cn, fmtPct } from "@/lib/utils";
import { Info } from "lucide-react";
import { METHOD, METHOD_ORDER, METRIC_HELP, SLOT_ORDER, slotLabel } from "./lab-utils";

const COLS = "lg:grid-cols-[minmax(170px,1.1fr)_2fr_60px_60px_64px_60px_64px_60px]";
const Head = ({ label, help, right = true }: { label: string; help: string; right?: boolean }) => (
  <Tip text={help} wide align={right ? "end" : "start"} side="top" className={right ? "justify-end" : ""}>
    <span className="inline-flex cursor-help items-center gap-1 border-b border-dotted border-white/20" tabIndex={0}>{label}<Info className="h-2.5 w-2.5 opacity-60" /></span>
  </Tip>
);

const SourceTag = ({ source }: { source: string }) =>
  source === "assessment"
    ? <span className="inline-flex rounded border border-dashed border-white/20 px-1 py-px text-[9.5px] font-semibold uppercase tracking-wide text-muted">assessment</span>
    : <span className="inline-flex rounded border border-emerald-400/30 bg-emerald-400/10 px-1 py-px text-[9.5px] font-semibold uppercase tracking-wide text-emerald-300">new · Claude</span>;

const fmtMs = (ms: number | null) => (ms == null ? "-" : ms < 10 ? `${ms.toFixed(1)} ms` : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);
const fmtUsd = (u: number | null) => (u == null ? "-" : u === 0 ? "$0" : `$${u.toFixed(u < 0.1 ? 3 : 2)}`);

/** Horizontal JGA bars with 95% CI whiskers, plus slot accuracy, over-fill, latency and cost columns. */
export function JgaChart({ methods }: { methods: DstMethod[] }) {
  const rows = methods.slice().sort((a, b) => METHOD_ORDER.indexOf(String(a.id)) - METHOD_ORDER.indexOf(String(b.id)));
  const max = Math.min(1, Math.max(0.7, ...rows.map((m) => m.jga_ci?.[1] ?? m.jga)) + 0.05);
  const pct = (v: number) => `${(v / max) * 100}%`;
  const best = Math.max(...rows.map((m) => m.jga));
  const ticks = [0, 0.2, 0.4, 0.6, 0.8].filter((t) => t <= max);
  return (
    <div data-testid="jga-chart">
      <div className={cn("hidden gap-3 px-1 pb-2 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted lg:grid", COLS)} data-testid="metric-head">
        <span>Method</span><Head label="Strict JGA (95% CI)" help={METRIC_HELP.jga} right={false} /><Head label="Slot acc." help={METRIC_HELP.slot_acc} /><Head label="Slot F1" help={METRIC_HELP.slot_f1} /><Head label="Final state" help={METRIC_HELP.final_state_acc} /><Head label="Over-fill" help={METRIC_HELP.overfill} /><span className="text-right">Latency</span><span className="text-right">Cost</span>
      </div>
      <div className="space-y-1.5">
        {rows.map((m, i) => {
          const meta = METHOD[String(m.id)] ?? METHOD.none;
          const top = m.jga === best;
          return (
            <div key={String(m.id)} data-testid="jga-row" className={cn("grid grid-cols-1 gap-2 rounded-xl px-2.5 py-2.5 lg:items-center lg:gap-3", COLS, top ? "bg-emerald-400/[.05] ring-1 ring-emerald-400/20" : "hover:bg-white/[.02]")}>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={cn("h-2 w-2 shrink-0 rounded-full", meta.dot)} />
                  <span className={cn("text-[13px] font-semibold", top && "text-emerald-200")}>{meta.name}</span>
                  <SourceTag source={m.source} />
                </div>
                <div className="mt-0.5 truncate text-[11px] text-faint" title={m.label}>{m.label}</div>
              </div>
              <div className="flex items-center gap-3">
                <div className="relative h-6 flex-1">
                  {ticks.map((t) => <span key={t} className="absolute inset-y-0 w-px bg-white/[.05]" style={{ left: pct(t) }} />)}
                  <div className="absolute inset-y-1 left-0 right-0 rounded-md bg-white/[.03]" />
                  <motion.div className={cn("absolute inset-y-1 left-0 rounded-md", meta.bar)} initial={{ width: 0 }} animate={{ width: pct(m.jga) }} transition={{ duration: 0.6, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }} />
                  {m.jga_ci && (
                    <div className="absolute inset-0" title={`95% CI ${fmtPct(m.jga_ci[0], 1)} to ${fmtPct(m.jga_ci[1], 1)}`} data-testid="ci-whisker">
                      <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 + i * 0.06 }} aria-hidden
                        className="absolute top-1/2 h-px -translate-y-1/2 bg-white/80" style={{ left: pct(m.jga_ci[0]), width: `calc(${pct(m.jga_ci[1])} - ${pct(m.jga_ci[0])})` }} />
                      <span className="absolute top-1/2 h-3 w-px -translate-y-1/2 bg-white/80" style={{ left: pct(m.jga_ci[0]) }} />
                      <span className="absolute top-1/2 h-3 w-px -translate-y-1/2 bg-white/80" style={{ left: pct(m.jga_ci[1]) }} />
                    </div>
                  )}
                </div>
                <span className={cn("num w-12 text-right text-[14px] font-semibold", top ? "text-emerald-300" : "text-fg")} data-testid={`jga-${m.id}`}>{fmtPct(m.jga, 1)}</span>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-muted lg:contents">
                <span className="num lg:text-right lg:text-[13px] lg:text-fg"><span className="lg:hidden">slot acc </span>{fmtPct(m.slot_acc, 1)}</span>
                <span className="num lg:text-right lg:text-[13px] lg:text-fg" data-testid={`f1-${m.id}`} title={m.slot_precision == null ? undefined : `precision ${fmtPct(m.slot_precision, 1)} · recall ${fmtPct(m.slot_recall ?? 0, 1)}`}><span className="lg:hidden">slot F1 </span>{m.slot_f1 == null ? "-" : fmtPct(m.slot_f1, 1)}</span>
                <span className="num lg:text-right lg:text-[13px] lg:text-fg" data-testid={`final-${m.id}`} title={m.final_state_acc_ci ? `95% CI ${fmtPct(m.final_state_acc_ci[0], 1)} to ${fmtPct(m.final_state_acc_ci[1], 1)}` : undefined}><span className="lg:hidden">final state </span>{m.final_state_acc == null ? "-" : fmtPct(m.final_state_acc, 1)}</span>
                <span className={cn("num lg:text-right lg:text-[13px]", (m.overfill_rate ?? 0) > 0.1 ? "text-rose-300" : "lg:text-fg")}><span className="text-muted lg:hidden">over-fill </span>{m.overfill_rate == null ? "-" : fmtPct(m.overfill_rate, 1)}</span>
                <span className="num lg:text-right lg:text-[13px] lg:text-fg"><span className="lg:hidden">latency </span>{fmtMs(m.latency_ms_median)}</span>
                <span className="num lg:text-right lg:text-[13px] lg:text-fg"><span className="lg:hidden">cost </span>{fmtUsd(m.cost_usd)}</span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 text-[11px] text-muted">
        <span className="flex items-center gap-1.5"><span className="inline-block h-2 w-5 rounded-sm bg-white/20" />bar = joint goal accuracy</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-5 border-x border-white/70" style={{ background: "linear-gradient(transparent 45%, rgba(255,255,255,.7) 45%, rgba(255,255,255,.7) 55%, transparent 55%)" }} />95% bootstrap CI</span>
        <span>Hover a column title for its definition. Strict JGA is the headline; the other columns are complementary. Cost: whole test split.</span>
      </div>
    </div>
  );
}

/** Per-slot accuracy strip: methods x 10 slots. */
export function SlotStrip({ rows }: { rows: DstPerSlot[] }) {
  const slots = SLOT_ORDER.filter((s) => rows.some((r) => r.slot === s)).concat(rows.map((r) => r.slot).filter((s) => !SLOT_ORDER.includes(s)));
  const methods = (["rules", "qwen", "claude", "hybrid", "opus"] as const).filter((m) => rows.some((r) => typeof r[m] === "number"));
  const get = (slot: string, m: string) => rows.find((r) => r.slot === slot)?.[m as "rules"] as number | undefined;
  const color = (v: number) => {
    const t = Math.max(0, Math.min(1, (v - 0.5) / 0.5));
    return `rgba(52,211,153,${(0.06 + t * t * 0.75).toFixed(3)})`;
  };
  return (
    <div className="overflow-x-auto" data-testid="slot-strip">
      <div className="grid min-w-[590px] gap-1" style={{ gridTemplateColumns: `104px repeat(${slots.length}, minmax(0,1fr))` }}>
        <div />
        {slots.map((s) => <div key={s} className="pb-1 text-center text-[10.5px] font-medium text-muted">{slotLabel(s)}</div>)}
        {methods.map((m) => (
          <div key={m} className="contents">
            <div className="flex items-center gap-1.5 pe-2 text-[12px] text-muted"><span className={cn("h-1.5 w-1.5 rounded-full", METHOD[m].dot)} />{METHOD[m].name}</div>
            {slots.map((s) => {
              const v = get(s, m);
              const colBest = Math.max(...methods.map((x) => get(s, x) ?? 0));
              return (
                <Tip key={s} className="block" text={`${METHOD[m].name} · ${slotLabel(s)}: ${v == null ? "n/a" : fmtPct(v, 1)}`}>
                  <div className={cn("relative flex h-9 w-full items-center justify-center rounded-md border text-[11.5px] font-medium", v != null && v === colBest ? "border-emerald-300/40" : "border-white/[.04]")}
                    style={{ background: v == null ? "rgba(255,255,255,.02)" : color(v), color: v != null && v > 0.93 ? "#052e1f" : "#e4e4e7" }}>
                    <span className="num">{v == null ? "" : Math.round(v * 1000) / 10}</span>
                  </div>
                </Tip>
              );
            })}
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-faint">Per-slot accuracy (%) over all test turns. Outlined = best method for that slot.</p>
    </div>
  );
}
