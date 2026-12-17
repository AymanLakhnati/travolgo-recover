"use client";
import { motion } from "framer-motion";
import { Activity, AlertOctagon, MessagesSquare, Target } from "lucide-react";
import { api } from "@/lib/api";
import { useAsync, useCountUp } from "@/lib/hooks";
import type { EvalReport, Overview, CostSummary } from "@/lib/types";
import { ROOT_CAUSES } from "@/lib/types";
import { Card, CardHeader, ErrorState, PageHeader, Skeleton, Tip, Badge, fadeUp, stagger } from "@/components/ui";
import { SankeyChart } from "@/components/charts/sankey-chart";
import { Heatmap } from "@/components/charts/heatmap";
import { causeLabel, fmtMAD, fmtNum, fmtPct, seq } from "@/lib/utils";

function Kpi({ icon: Icon, label, value, format, sub, tid, accent }: { icon: React.ElementType; label: string; value: number; format: (n: number) => string; sub?: string; tid: string; accent?: boolean }) {
  const v = useCountUp(value);
  return (
    <motion.div variants={fadeUp}>
      <Card className="relative overflow-hidden p-5" data-testid={tid}>
        <div className="flex items-center justify-between text-muted">
          <span className="text-[12px] font-medium uppercase tracking-wider">{label}</span>
          <Icon className={`h-4 w-4 ${accent ? "text-accent" : ""}`} />
        </div>
        <div className={`num mt-3 text-[28px] font-semibold leading-none tracking-tight ${accent ? "text-accent" : ""}`} data-testid={`${tid}-value`}>{format(v)}</div>
        {sub && <div className="mt-2 text-xs text-muted">{sub}</div>}
      </Card>
    </motion.div>
  );
}

function CauseBars({ rows }: { rows: Record<string, unknown>[] }) {
  const items = rows.map((r) => ({
    cause: String(r.root_cause ?? r.cause ?? r.name ?? r.reason ?? ""),
    count: Number(r.count ?? r.n ?? 0),
    lost: Number(r.lost_mad ?? r.lost ?? r.value ?? 0),
  })).sort((a, b) => b.lost - a.lost);
  const max = Math.max(1, ...items.map((i) => i.lost));
  return (
    <div className="space-y-3 px-5 pb-5 pt-4" data-testid="cause-bars">
      {items.map((it, i) => (
        <div key={it.cause}>
          <div className="mb-1 flex items-baseline justify-between text-[13px]">
            <span>{causeLabel(it.cause)}</span>
            <span className="num text-muted"><span className="text-fg">{fmtMAD(it.lost)}</span> · {it.count}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-raised">
            <motion.div className="h-full rounded-full bg-accent" initial={{ width: 0 }} animate={{ width: `${(it.lost / max) * 100}%` }} transition={{ duration: 0.9, delay: 0.1 + i * 0.05, ease: "easeOut" }} style={{ opacity: 0.35 + 0.65 * (it.lost / max) }} />
          </div>
        </div>
      ))}
    </div>
  );
}

const ABBR: Record<string, string> = { price_too_high: "Pri", slow_or_no_reply: "Slow", missing_info: "Info", no_availability_or_poor_alternatives: "Avail", payment_friction: "Pay", trust_or_safety_concern: "Trust", language_mismatch: "Lang", bot_misunderstanding: "Bot" };

function EvalCard({ ev }: { ev: EvalReport }) {
  const causes = ROOT_CAUSES.filter((c) => ev.confusion[c] || Object.values(ev.confusion).some((r) => r[c] !== undefined));
  const rowMax = (c: string) => Math.max(1, ...causes.map((p) => ev.confusion[c]?.[p] ?? 0));
  const hs = ev.hard_set;
  const metric = (label: string, v: number, tid: string, hv?: number) => (
    <div className="rounded-lg border border-line bg-bg/50 p-3">
      <div className="text-[11px] uppercase tracking-wider text-muted">{label}</div>
      <div className="num mt-1 text-xl font-semibold" data-testid={tid}>{fmtPct(v, 1)}</div>
      <div className="mt-0.5 text-[11px] text-muted">synthetic n={ev.n}</div>
      {hv !== undefined && (
        <div className="mt-1.5 border-t border-line pt-1.5">
          <span className="num text-sm font-semibold text-amber-200" data-testid={`${tid}-hard`}>{fmtPct(hv, 1)}</span>
          <span className="ms-1.5 text-[11px] text-muted">hard n={hs?.n}</span>
        </div>
      )}
    </div>
  );
  return (
    <Card data-testid="eval-card" className="col-span-1">
      <CardHeader title="Autopsy accuracy vs ground truth" sub={`n=${ev.n} on synthetic data`}
        right={<Badge tone={ev.source === "stub" ? "warn" : "info"}>source: {ev.source}</Badge>} />
      <div className="grid grid-cols-2 gap-2.5 px-5 pt-4 sm:grid-cols-4">
        {metric("Root cause acc.", ev.root_cause_acc, "eval-acc", hs?.root_cause_acc)}
        {metric("Macro-F1", ev.root_cause_macro_f1, "eval-f1", hs?.root_cause_macro_f1)}
        {metric("Drop turn exact", ev.drop_turn_exact, "eval-exact", hs?.drop_turn_exact)}
        {metric("Drop turn ±1", ev.drop_turn_within1, "eval-within1", hs?.drop_turn_within1)}
      </div>
      <div className="grid gap-5 px-5 pb-4 pt-4 md:grid-cols-[1fr_auto]">
        <div className="text-xs leading-relaxed text-muted">
          <p>Triage: abandoned detection <span className="num text-fg">{fmtPct(ev.triage_abandoned_acc, 1)}</span>, language <span className="num text-fg">{fmtPct(ev.triage_language_acc, 1)}</span>. Revenue MAE <span className="num text-fg">{fmtMAD(ev.revenue_mae_mad)}</span>.
            {hs && <> On the hard set: abandoned detection <span className="num text-amber-200">{fmtPct(hs.triage_abandoned_acc, 1)}</span>, language <span className="num text-amber-200" data-testid="eval-hard-lang">{fmtPct(hs.triage_language_acc, 1)}</span> (Arabizi vs Darija and code-switching are genuinely ambiguous), root cause counted right if primary or competing reason <span className="num text-amber-200">{fmtPct(hs.primary_or_secondary_acc, 1)}</span>.</>}</p>
          <p className="mt-2 rounded-md border border-amber-300/20 bg-amber-300/[.05] p-2.5 text-amber-100/80" data-testid="eval-caveat">{ev.note || `Evaluated on n=${ev.n} synthetic chats. Real-world accuracy will differ.`}</p>
          {hs && <p className="mt-2 rounded-md border border-amber-300/20 bg-amber-300/[.05] p-2.5 text-amber-100/80" data-testid="eval-hard-caveat">Hard set: {hs.note}</p>}
        </div>
        <div data-testid="confusion">
          <div className="mb-1 text-[10px] uppercase tracking-wider text-muted">Confusion (true rows, predicted cols)</div>
          <div className="grid gap-px" style={{ gridTemplateColumns: `34px repeat(${causes.length}, 20px)` }}>
            <div />
            {causes.map((c) => <div key={c} className="text-center text-[8px] text-faint" title={causeLabel(c)}>{ABBR[c]?.slice(0, 3)}</div>)}
            {causes.map((t) => (
              <div key={t} className="contents">
                <div className="truncate pe-1 text-right text-[8px] leading-5 text-faint">{ABBR[t]}</div>
                {causes.map((p) => {
                  const v = ev.confusion[t]?.[p] ?? 0;
                  return (
                    <Tip key={p} className="block" text={`${causeLabel(t)} → ${causeLabel(p)}: ${v}`}>
                      <div className="h-5 w-5 rounded-[3px]" style={{ background: v ? (t === p ? seq(v / rowMax(t)) : `rgba(248,113,113,${0.25 + 0.55 * (v / rowMax(t))})`) : "#141418" }} />
                    </Tip>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}

function CostCard({ cost }: { cost: CostSummary }) {
  const tasks = Object.entries(cost.by_task);
  const maxUsd = Math.max(0.0001, ...tasks.map(([, t]) => Number(t.usd ?? t.cost_usd ?? 0)));
  return (
    <Card data-testid="cost-card">
      <CardHeader title="Model cost and latency" sub="Every call is logged by the LLM service" />
      <div className="grid grid-cols-3 gap-3 px-5 pt-4">
        {[["Total spend", `US$${cost.total_usd.toFixed(2)}`], ["Calls", fmtNum(cost.calls)], ["p50 latency", `${(cost.p50_ms / 1000).toFixed(1)}s`]].map(([l, v]) => (
          <div key={l}><div className="text-[11px] uppercase tracking-wider text-muted">{l}</div><div className="num mt-1 text-lg font-semibold">{v}</div></div>
        ))}
      </div>
      <div className="space-y-2.5 px-5 pb-5 pt-4">
        {tasks.map(([name, t]) => {
          const usd = Number(t.usd ?? t.cost_usd ?? 0);
          return (
            <div key={name} className="grid grid-cols-[72px_1fr_64px_52px] items-center gap-3 text-xs">
              <span className="text-muted capitalize">{name}</span>
              <div className="h-1.5 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-zinc-400" style={{ width: `${(usd / maxUsd) * 100}%` }} /></div>
              <span className="num text-right">US${usd.toFixed(2)}</span>
              <span className="num text-right text-muted">{t.p50_ms != null ? `${(Number(t.p50_ms) / 1000).toFixed(1)}s` : `${t.calls ?? ""}`}</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function Loading() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[112px]" />)}</div>
      <Skeleton className="h-[420px]" /><div className="grid grid-cols-2 gap-4"><Skeleton className="h-72" /><Skeleton className="h-72" /></div>
    </div>
  );
}

export default function OverviewPage() {
  const { data, error, loading, reload } = useAsync<Overview>(() => api.overview());
  if (loading && !data) return <><PageHeader title="Overview" /><Loading /></>;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;
  const k = data.kpis;
  return (
    <motion.div variants={stagger} initial="hidden" animate="show" data-testid="overview">
      <PageHeader title="Revenue left on the table" sub={<>Abandoned WhatsApp booking chats, autopsied and priced. Figures are from <span className="text-fg">synthetic data</span>.</>} />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi tid="kpi-total" icon={MessagesSquare} label="Conversations" value={k.total} format={fmtNum} sub={`${fmtNum(k.abandoned)} abandoned`} />
        <Kpi tid="kpi-rate" icon={Activity} label="Abandonment rate" value={k.abandon_rate * 100} format={(n) => `${n.toFixed(1)}%`} sub="of all booking chats" />
        <Kpi tid="kpi-lost" icon={AlertOctagon} label="Lost revenue" value={k.lost_mad} format={(n) => fmtMAD(n)} sub="across all abandoned chats" />
        <Kpi tid="kpi-recov" icon={Target} label="Recoverable" value={k.recoverable_mad} format={(n) => fmtMAD(n)} sub="weighted by recoverability score" accent />
      </div>

      <motion.div variants={fadeUp} className="mt-4">
        <Card>
          <CardHeader title="Where the money leaks" sub="Lost MAD from abandoned chats, by root cause and recoverability band. Hover a flow to trace it." />
          <div className="px-3 pb-3 pt-2"><SankeyChart nodes={data.sankey_nodes} links={data.sankey_links} /></div>
        </Card>
      </motion.div>

      <motion.div variants={fadeUp} className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="City x language heatmap" sub="Lost revenue (thousand MAD). Darker means more." />
          <div className="px-5 pb-5 pt-4"><Heatmap cells={data.heatmap} /></div>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Root causes" sub="Lost MAD · abandoned chats" />
          <CauseBars rows={data.by_cause} />
        </Card>
      </motion.div>

      <motion.div variants={fadeUp} className="mt-4 grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3">{data.eval ? <EvalCard ev={data.eval} /> : <Card className="p-6 text-sm text-muted">Eval report not available yet.</Card>}</div>
        <div className="lg:col-span-2"><CostCard cost={data.cost} /></div>
      </motion.div>
    </motion.div>
  );
}
