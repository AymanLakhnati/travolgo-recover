"use client";
import Link from "next/link";
import { motion } from "framer-motion";
import { Activity, AlertOctagon, ArrowRight, Compass, Globe2, FlaskRound, Cpu, FlaskConical, GitBranch, Languages, MessagesSquare, Play, Target, Workflow } from "lucide-react";
import { api } from "@/lib/api";
import { useAsync, useCountUp } from "@/lib/hooks";
import type { EvalReport, Overview, CostSummary, HardSet } from "@/lib/types";
import { ROOT_CAUSES } from "@/lib/types";
import { Button, Card, CardHeader, ErrorState, Skeleton, Tip, Badge, SectionLabel, fadeUp, stagger } from "@/components/ui";
import { SankeyChart } from "@/components/charts/sankey-chart";
import { Heatmap } from "@/components/charts/heatmap";
import { Pipeline } from "@/components/overview/pipeline";
import { useLive } from "@/components/layout/shell";
import { useTour } from "@/components/tour/tour";
import { AssumedMark, DatasetSwitch, useDataset } from "@/components/layout/dataset";
import { causeLabel, cn, fmtMAD, fmtNum, fmtPct, langLabel, seq } from "@/lib/utils";

function Kpi({ icon: Icon, label, value, format, sub, tid, accent, assumed, note }: { icon: React.ElementType; label: string; value: number; format: (n: number) => string; sub?: string; tid: string; accent?: boolean; assumed?: boolean; note?: string | null }) {
  const v = useCountUp(value);
  return (
    <motion.div variants={fadeUp}>
      <Card interactive className={cn("h-full overflow-hidden p-4 sm:p-5", accent && "border-emerald-400/20")} data-testid={tid}>
        {accent && <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-emerald-400/10 blur-2xl" />}
        <div className="relative flex items-center justify-between gap-2 text-muted">
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em]">{label}</span>
          <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[.07] bg-white/[.03]", accent && "border-emerald-400/25 bg-emerald-400/10 text-accent")}><Icon className="h-3.5 w-3.5" /></span>
        </div>
        <div className={cn("num relative mt-3 text-[22px] font-semibold leading-none tracking-[-0.02em] sm:text-[28px]", accent && "text-accent")} data-testid={`${tid}-value`}>{format(v)}</div>
        {sub && <div className="relative mt-2 flex flex-wrap items-center text-xs text-muted">{sub}<AssumedMark show={!!assumed} note={note} /></div>}
      </Card>
    </motion.div>
  );
}

function Hero({ data, real }: { data: Overview; real: boolean }) {
  const k = data.kpis;
  const nCities = new Set(data.heatmap.map((c) => c.city)).size;
  const nLangs = new Set(data.heatmap.map((c) => c.language)).size;
  const recov = useCountUp(k.recoverable_mad, 1400);
  const { openLive } = useLive();
  const { start: startTour } = useTour();
  const ratio = k.lost_mad ? k.recoverable_mad / k.lost_mad : 0;
  return (
    <motion.div variants={fadeUp}>
      <Card className="overflow-hidden border-white/[.09]" data-testid="hero">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(600px_260px_at_85%_0%,rgba(52,211,153,.14),transparent_70%),radial-gradient(500px_220px_at_0%_100%,rgba(56,189,248,.07),transparent_70%)]" />
        <div className="grid-bg pointer-events-none absolute inset-0 opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
        <div className="relative grid grid-cols-1 gap-8 p-5 sm:p-8 lg:grid-cols-[1.25fr_1fr] lg:items-center lg:gap-10">
          <div>
            <div className="mb-4 inline-flex max-w-full items-center gap-2 rounded-full border border-white/10 bg-white/[.04] py-1 pe-3 ps-1 text-[11.5px] text-muted">
              <span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 font-semibold", real ? "bg-sky-400/15 text-sky-300" : "bg-emerald-400/15 text-emerald-300")}>{real ? "Real data" : "Claude + rules"}</span>
              <span className="truncate">{real ? "MultiWOZ 2.2 hotel dialogues, Cambridge" : "Conversation intelligence for WhatsApp booking"}</span>
            </div>
            <h1 className="text-gradient text-[28px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[40px]" data-testid="page-title">
              Turn abandoned {real ? "booking dialogues" : "WhatsApp chats"} into <span className="text-gradient-accent">recovered bookings</span>
            </h1>
            <p className="mt-4 max-w-xl text-[14px] leading-relaxed text-muted sm:text-[15px]">
              Every lost chat gets an autopsy: why the customer left, the exact turn, verbatim evidence and what it cost.
              Then an agent drafts a win-back offer a human approves.{" "}
              {real
                ? <>Figures below come from <span className="text-sky-200">real MultiWOZ 2.2 hotel dialogues</span>; revenue uses an <span className="text-fg">assumed nightly rate</span>.</>
                : <>Figures below are from <span className="text-fg">synthetic data</span>; switch to real MultiWOZ dialogues at the top.</>}
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <Button variant="primary" size="lg" onClick={startTour} data-testid="hero-tour"><Compass className="h-4 w-4" />Take the 60-second tour</Button>
              <Link href="/winback"><Button size="lg" data-testid="hero-winback">Win-back inbox<ArrowRight className="h-4 w-4" /></Button></Link>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
              <button onClick={openLive} data-testid="hero-live" className="inline-flex items-center gap-1.5 hover:text-fg"><Play className="h-3.5 w-3.5 text-accent" />Watch a live autopsy</button>
              <Link href="/lab" data-testid="hero-lab" className="inline-flex items-center gap-1.5 text-sky-300 hover:text-sky-200"><FlaskRound className="h-3.5 w-3.5" />New: Booking-state lab on real MultiWOZ dialogues<ArrowRight className="h-3 w-3" /></Link>
              <span className="hidden items-center gap-1.5 xl:inline-flex">or press <kbd className="rounded border border-white/10 px-1 text-[10px]">Ctrl K</kbd> to jump anywhere</span>
            </div>
          </div>
          <div className="relative rounded-2xl border border-emerald-400/20 bg-black/30 p-5 shadow-[0_0_60px_-20px_rgba(52,211,153,.45)] sm:p-6">
            <SectionLabel className="flex items-center gap-1.5 text-emerald-300/90"><Target className="h-3.5 w-3.5" />Recoverable revenue</SectionLabel>
            <div className="num text-gradient-accent mt-2 text-[34px] font-semibold leading-none tracking-[-0.03em] sm:text-[46px]" data-testid="hero-recoverable">
              {fmtNum(recov)}<span className="ms-2 text-[18px] font-medium text-emerald-300/70 sm:text-[22px]">MAD</span>
            </div>
            <p className="mt-2 text-[13px] text-muted">of <span className="num text-fg">{fmtMAD(k.lost_mad)}</span> lost across <span className="num text-fg">{fmtNum(k.abandoned)}</span> abandoned {real ? "dialogues" : "chats"}{real && <AssumedMark note={data.revenue_note} />}</p>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/[.06]">
              <motion.div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300" initial={{ width: 0 }} animate={{ width: `${ratio * 100}%` }} transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }} />
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] text-faint"><span>weighted by recoverability score</span><span className="num">{fmtPct(ratio)}</span></div>
            <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/[.07] pt-4 text-center">
              {[[fmtNum(k.total), real ? "dialogues" : "chats"], [String(nCities || 1), nCities === 1 ? "city" : "cities"], [String(nLangs || 1), nLangs === 1 ? "language" : "languages"]].map(([v, l]) => (
                <div key={l}><div className="num text-[17px] font-semibold">{v}</div><div className="text-[11px] text-muted">{l}</div></div>
              ))}
            </div>
          </div>
        </div>
      </Card>
    </motion.div>
  );
}

function HeatInsights({ cells }: { cells: Overview["heatmap"] }) {
  if (!cells.length) return null;
  const total = cells.reduce((a, c) => a + c.lost_mad, 0) || 1;
  const top = cells.slice().sort((a, b) => b.lost_mad - a.lost_mad)[0];
  const nonEn = cells.filter((c) => c.language !== "en").reduce((a, c) => a + c.lost_mad, 0) / total;
  const byCity = Object.entries(cells.reduce<Record<string, number>>((a, c) => ((a[c.city] = (a[c.city] ?? 0) + c.lost_mad), a), {})).sort((a, b) => b[1] - a[1])[0];
  const items: [string, React.ReactNode, string][] = [
    ["Hottest cell", <>{top.city} · {langLabel(top.language)}</>, `${fmtMAD(top.lost_mad)} lost in ${top.count} chats`],
    ["Non-English share", fmtPct(nonEn), "of lost MAD is in FR, AR, Darija or Arabizi"],
    ["Top city", byCity[0], `${fmtPct(byCity[1] / total)} of all lost revenue`],
  ];
  return (
    <div className="mt-auto grid grid-cols-1 gap-2.5 p-5 pt-5 sm:grid-cols-3" data-testid="heat-insights">
      {items.map(([l, v, sub]) => (
        <div key={l} className="rounded-xl border border-white/[.07] bg-black/20 p-3">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">{l}</div>
          <div className="num mt-1 truncate text-[15px] font-semibold tracking-tight">{v}</div>
          <div className="mt-0.5 text-[11px] leading-snug text-muted">{sub}</div>
        </div>
      ))}
    </div>
  );
}

/** Shown on the MultiWOZ view, where the city x language grid is a single cell. */
function DatasetCard({ className, note }: { className?: string; note?: string | null }) {
  return (
    <Card className={cn("flex flex-col overflow-hidden border-sky-400/20", className)} data-testid="dataset-card">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(500px_200px_at_0%_0%,rgba(56,189,248,.1),transparent_70%)]" />
      <CardHeader icon={<Globe2 />} title="Real dialogues: MultiWOZ 2.2 hotel domain" sub="Human-written Wizard-of-Oz booking dialogues, Cambridge UK, English. MIT licence." />
      <div className="relative grid flex-1 grid-cols-1 content-start gap-2.5 p-5 sm:grid-cols-3 sm:items-start">
        {([
          ["Why it matters", "The same autopsy and win-back pipeline runs on real human dialogues, not only on generated chats."],
          ["What's assumed", "Dialogues rarely quote a price, so lost revenue uses an assumed nightly rate. Treat money as illustrative."],
          ["What's measured", "Slot-level booking-state accuracy against MultiWOZ gold labels, in the Booking-state lab."],
        ] as const).map(([t, d]) => (
          <div key={t} className="rounded-xl border border-white/[.07] bg-black/20 p-3">
            <div className="text-[12.5px] font-semibold">{t}</div>
            <p className="mt-1 text-[12px] leading-relaxed text-muted">{d}</p>
          </div>
        ))}
      </div>
      {note && <p className="relative px-5 pb-4 text-[12px] leading-relaxed text-muted" data-testid="dataset-note">{note}</p>}
      <div className="relative border-t border-white/[.06] px-5 py-3 text-[12px]">
        <Link href="/lab" className="inline-flex items-center gap-1.5 font-medium text-sky-300 hover:text-sky-200">Open the Booking-state lab<ArrowRight className="h-3.5 w-3.5" /></Link>
      </div>
    </Card>
  );
}

/** Replaces the eval card when the dataset has no autopsy ground truth (MultiWOZ). */
function LabPromo() {
  const { data } = useAsync(() => api.dstSummary(), []);
  const show = (data?.methods ?? []).filter((m) => ["rules", "qwen", "claude", "hybrid"].includes(String(m.id)));
  return (
    <Card className="h-full overflow-hidden border-sky-400/20" data-testid="lab-promo">
      <CardHeader icon={<FlaskConical />} title="Accuracy on real dialogues" sub="MultiWOZ has no autopsy labels, so accuracy is measured on booking state: 10 hotel slots after every user turn."
        right={<Badge tone="info">real data</Badge>} />
      <div className="space-y-2 p-5 pt-4">
        {show.length === 0 ? <Skeleton className="h-28" /> : show.map((m) => (
          <div key={String(m.id)} className="grid grid-cols-[110px_1fr_52px] items-center gap-3 text-xs">
            <span className={cn("truncate", m.id === "hybrid" ? "font-medium text-fg" : "text-muted")}>{m.id === "hybrid" ? "Claude + rules" : m.id === "claude" ? "Claude" : m.id === "qwen" ? "Qwen 1.5B" : "Rules"}</span>
            <div className="h-2 overflow-hidden rounded-full bg-white/[.05]">
              <motion.div className={cn("h-full rounded-full", m.id === "hybrid" ? "bg-gradient-to-r from-emerald-500 to-teal-300" : m.id === "claude" ? "bg-emerald-400/70" : m.id === "qwen" ? "bg-zinc-500" : "bg-sky-400")} initial={{ width: 0 }} animate={{ width: `${m.jga * 100}%` }} transition={{ duration: 0.5 }} />
            </div>
            <span className="num text-right">{fmtPct(m.jga, 1)}</span>
          </div>
        ))}
        <p className="pt-1 text-[11px] text-faint">Joint goal accuracy on {data?.n_turns ?? "the"} test turns. Claude beats the local LLM clearly; Claude + rules vs rules is within noise.</p>
        <Link href="/lab" className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-sky-300 hover:text-sky-200">Open the Booking-state lab<ArrowRight className="h-3.5 w-3.5" /></Link>
      </div>
    </Card>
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
    <div className="space-y-3.5 px-5 pb-5 pt-4" data-testid="cause-bars">
      {items.map((it, i) => (
        <Link key={it.cause} href={`/conversations?reason=${it.cause}`} className="group block">
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
            <span className="truncate transition-colors group-hover:text-accent">{causeLabel(it.cause)}</span>
            <span className="num shrink-0 text-muted"><span className="text-fg">{fmtMAD(it.lost)}</span> · {it.count}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/[.05]">
            <motion.div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300" initial={{ width: 0 }} animate={{ width: `${(it.lost / max) * 100}%` }} transition={{ duration: 0.6, delay: 0.1 + i * 0.04, ease: "easeOut" }} style={{ opacity: 0.35 + 0.65 * (it.lost / max) }} />
          </div>
        </Link>
      ))}
    </div>
  );
}

const ABBR: Record<string, string> = { price_too_high: "Pri", slow_or_no_reply: "Slow", missing_info: "Info", no_availability_or_poor_alternatives: "Avail", payment_friction: "Pay", trust_or_safety_concern: "Trust", language_mismatch: "Lang", bot_misunderstanding: "Bot" };

/** Claude-only vs rules vs hybrid language accuracy on the hard set. Renders nothing if the backend doesn't send it. */
function LanguageByMethod({ hs }: { hs: HardSet }) {
  const m = hs.language_by_method;
  if (!m) return null;
  const rows = ([
    ["claude", "Claude only", "bg-zinc-400"],
    ["rules", "Rules only", "bg-sky-400"],
    ["hybrid", "Claude + rules", "bg-gradient-to-r from-emerald-500 to-teal-300"],
  ] as const).filter(([k]) => typeof m[k] === "number");
  if (!rows.length) return null;
  const best = Math.max(...rows.map(([k]) => m[k] as number));
  return (
    <div className="mx-5 mt-4 rounded-xl border border-white/[.07] bg-black/20 p-3.5" data-testid="lang-by-method">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <SectionLabel className="flex items-center gap-1.5"><Languages className="h-3.5 w-3.5" />Language accuracy on the hard set</SectionLabel>
        <span className="text-[11px] text-faint">n={hs.n}, code-switching FR / Darija / Arabizi</span>
      </div>
      <div className="space-y-2">
        {rows.map(([k, label, bar], i) => {
          const v = m[k] as number;
          const top = v === best && k === "hybrid";
          return (
            <div key={k} className="grid grid-cols-[104px_1fr_48px] items-center gap-3 text-xs">
              <span className={cn("text-muted", top && "font-medium text-fg")}>{label}</span>
              <div className="h-2 overflow-hidden rounded-full bg-white/[.05]">
                <motion.div className={cn("h-full rounded-full", bar)} initial={{ width: 0 }} animate={{ width: `${v * 100}%` }} transition={{ duration: 0.6, delay: i * 0.08 }} />
              </div>
              <span className={cn("num text-right", top ? "font-semibold text-emerald-300" : "text-fg/80")} data-testid={`lang-method-${k}`}>{fmtPct(v, 1)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function EvalCard({ ev }: { ev: EvalReport }) {
  const causes = ROOT_CAUSES.filter((c) => ev.confusion[c] || Object.values(ev.confusion).some((r) => r[c] !== undefined));
  const rowMax = (c: string) => Math.max(1, ...causes.map((p) => ev.confusion[c]?.[p] ?? 0));
  const hs = ev.hard_set;
  const metric = (label: string, v: number, tid: string, hv?: number) => (
    <div className="rounded-xl border border-white/[.07] bg-black/20 p-3">
      <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</div>
      <div className="num mt-1 text-xl font-semibold tracking-tight" data-testid={tid}>{fmtPct(v, 1)}</div>
      <div className="mt-0.5 text-[11px] text-muted">synthetic n={ev.n}</div>
      {hv !== undefined && (
        <div className="mt-1.5 border-t border-white/[.07] pt-1.5">
          <span className="num text-sm font-semibold text-amber-200" data-testid={`${tid}-hard`}>{fmtPct(hv, 1)}</span>
          <span className="ms-1.5 text-[11px] text-muted">hard n={hs?.n}</span>
        </div>
      )}
    </div>
  );
  return (
    <Card data-testid="eval-card" className="col-span-1 h-full">
      <CardHeader icon={<FlaskConical />} title="Autopsy accuracy vs ground truth" sub={`n=${ev.n} on synthetic data`}
        right={<Badge tone={ev.source === "stub" ? "warn" : "info"}>source: {ev.source}</Badge>} />
      <div className="grid grid-cols-2 gap-2.5 px-5 pt-4 sm:grid-cols-4">
        {metric("Root cause acc.", ev.root_cause_acc, "eval-acc", hs?.root_cause_acc)}
        {metric("Macro-F1", ev.root_cause_macro_f1, "eval-f1", hs?.root_cause_macro_f1)}
        {metric("Drop turn exact", ev.drop_turn_exact, "eval-exact", hs?.drop_turn_exact)}
        {metric("Drop turn ±1", ev.drop_turn_within1, "eval-within1", hs?.drop_turn_within1)}
      </div>
      {hs && <LanguageByMethod hs={hs} />}
      <div className="grid gap-5 px-5 pb-5 pt-4 md:grid-cols-[1fr_auto]">
        <div className="text-xs leading-relaxed text-muted">
          <p>Triage: abandoned detection <span className="num text-fg">{fmtPct(ev.triage_abandoned_acc, 1)}</span>, language <span className="num text-fg">{fmtPct(ev.triage_language_acc, 1)}</span>. Revenue MAE <span className="num text-fg">{fmtMAD(ev.revenue_mae_mad)}</span>.
            {hs && <> On the hard set: abandoned detection <span className="num text-amber-200">{fmtPct(hs.triage_abandoned_acc, 1)}</span>, language <span className="num text-amber-200" data-testid="eval-hard-lang">{fmtPct(hs.triage_language_acc, 1)}</span> (Arabizi vs Darija and code-switching are genuinely ambiguous), root cause counted right if primary or competing reason <span className="num text-amber-200">{fmtPct(hs.primary_or_secondary_acc, 1)}</span>.</>}</p>
          <p className="mt-2 rounded-lg border border-amber-300/20 bg-amber-300/[.05] p-2.5 text-amber-100/80" data-testid="eval-caveat">{ev.note || `Evaluated on n=${ev.n} synthetic chats. Real-world accuracy will differ.`}</p>
          {hs && <p className="mt-2 rounded-lg border border-amber-300/20 bg-amber-300/[.05] p-2.5 text-amber-100/80" data-testid="eval-hard-caveat">Hard set: {hs.note}</p>}
        </div>
        <div data-testid="confusion" className="overflow-x-auto">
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
                      <div className="h-5 w-5 rounded-[3px]" style={{ background: v ? (t === p ? seq(v / rowMax(t)) : `rgba(248,113,113,${0.25 + 0.55 * (v / rowMax(t))})`) : "rgba(255,255,255,.03)" }} />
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
    <Card data-testid="cost-card" className="h-full">
      <CardHeader icon={<Cpu />} title="Model cost and latency" sub="Every call is logged by the LLM service" />
      <div className="grid grid-cols-3 gap-3 px-5 pt-4">
        {[["Total spend", `US$${cost.total_usd.toFixed(2)}`], ["Calls", fmtNum(cost.calls)], ["p50 latency", `${(cost.p50_ms / 1000).toFixed(1)}s`]].map(([l, v]) => (
          <div key={l} className="rounded-xl border border-white/[.07] bg-black/20 p-3"><div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">{l}</div><div className="num mt-1 text-lg font-semibold tracking-tight">{v}</div></div>
        ))}
      </div>
      <div className="space-y-2.5 px-5 pb-5 pt-4">
        {tasks.map(([name, t]) => {
          const usd = Number(t.usd ?? t.cost_usd ?? 0);
          return (
            <div key={name} className="grid grid-cols-[84px_1fr_64px_44px] items-center gap-3 text-xs">
              <span className="truncate capitalize text-muted">{name.replace(/_/g, " ")}</span>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/[.05]"><div className="h-full rounded-full bg-gradient-to-r from-zinc-500 to-zinc-300" style={{ width: `${(usd / maxUsd) * 100}%` }} /></div>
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
    <div className="space-y-4" data-testid="overview-loading">
      <Skeleton className="h-[300px] rounded-2xl" />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[112px] rounded-2xl" />)}</div>
      <Skeleton className="h-[160px] rounded-2xl" />
      <Skeleton className="h-[420px] rounded-2xl" />
      <div className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-72 rounded-2xl" /><Skeleton className="h-72 rounded-2xl" /></div>
    </div>
  );
}

export default function OverviewPage() {
  const { dataset, ready } = useDataset();
  const { data, error, loading, reload } = useAsync<Overview>(() => (ready ? api.overview(dataset) : new Promise<Overview>(() => {})), [dataset, ready]);
  if (loading && !data) return <><DatasetSwitch full className="mb-4 xl:hidden" /><Loading /></>;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;
  const k = data.kpis;
  const real = (data.dataset ?? dataset) === "multiwoz";
  const assumed = data.revenue_basis === "assumed" || real;
  const singleCell = new Set(data.heatmap.map((c) => `${c.city}|${c.language}`)).size <= 1;
  return (
    <motion.div key={dataset} variants={stagger} initial="hidden" animate="show" data-testid="overview" data-dataset={dataset} className={cn("space-y-4 transition-opacity", loading && "opacity-60")}>
      <DatasetSwitch full className="xl:hidden" />
      <Hero data={data} real={real} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi tid="kpi-total" icon={MessagesSquare} label="Conversations" value={k.total} format={fmtNum} sub={`${fmtNum(k.abandoned)} abandoned`} />
        <Kpi tid="kpi-rate" icon={Activity} label="Abandon rate" value={k.abandon_rate * 100} format={(n) => `${n.toFixed(1)}%`} sub="of all booking chats" />
        <Kpi tid="kpi-lost" icon={AlertOctagon} label="Lost revenue" value={k.lost_mad} format={(n) => fmtMAD(n)} sub={real ? "across not-booked dialogues" : "across abandoned chats"} assumed={assumed} note={data.revenue_note} />
        <Kpi tid="kpi-recov" icon={Target} label="Recoverable" value={k.recoverable_mad} format={(n) => fmtMAD(n)} sub="weighted by recoverability" accent assumed={assumed} note={data.revenue_note} />
      </div>

      <motion.div variants={fadeUp}>
        <Card>
          <CardHeader icon={<Workflow />} title="How it works" sub="Cheap deterministic rules first, Claude where judgement is needed, a human before anything is sent."
            right={<Badge tone="neutral" className="hidden sm:inline-flex"><GitBranch className="h-3 w-3" />pipeline</Badge>} />
          <div className="p-4 pt-4 sm:p-5 sm:pt-4"><Pipeline /></div>
        </Card>
      </motion.div>

      <motion.div variants={fadeUp}>
        <Card>
          <CardHeader title="Where the money leaks" sub="Lost MAD from abandoned chats, by root cause and recoverability band. Hover a flow to trace it."
            right={<span className="shrink-0 text-[11px] text-faint md:hidden">scroll →</span>} />
          <div className="overflow-x-auto px-3 pb-3 pt-2"><SankeyChart nodes={data.sankey_nodes} links={data.sankey_links} /></div>
        </Card>
      </motion.div>

      <motion.div variants={fadeUp} className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        {singleCell ? <DatasetCard className="lg:col-span-3" note={data.dataset_note} /> : (
          <Card className="flex flex-col lg:col-span-3">
            <CardHeader title="City x language heatmap" sub="Lost revenue (thousand MAD). Brighter means more." />
            <div className="overflow-x-auto px-5 pt-4"><Heatmap cells={data.heatmap} /></div>
            <HeatInsights cells={data.heatmap} />
          </Card>
        )}
        <Card className="lg:col-span-2">
          <CardHeader title="Root causes" sub="Lost MAD · abandoned chats. Click to filter." />
          <CauseBars rows={data.by_cause} />
        </Card>
      </motion.div>

      <motion.div variants={fadeUp} className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3">{data.eval ? <EvalCard ev={data.eval} /> : <LabPromo />}</div>
        <div className="lg:col-span-2"><CostCard cost={data.cost} /></div>
      </motion.div>
    </motion.div>
  );
}
