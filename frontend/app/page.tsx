"use client";
import Link from "next/link";
import { motion } from "framer-motion";
import { Activity, AlertOctagon, ArrowRight, BookOpenCheck, CheckCircle2, Compass, Cpu, FlaskConical, FlaskRound, GitBranch, Globe2, HelpCircle, MessagesSquare, Play, Target, Workflow, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import { useAsync, useCountUp } from "@/lib/hooks";
import type { Overview, CostSummary } from "@/lib/types";
import { Button, Card, CardHeader, ErrorState, Skeleton, Badge, SectionLabel, fadeUp, stagger } from "@/components/ui";
import { SankeyChart } from "@/components/charts/sankey-chart";
import { Pipeline } from "@/components/overview/pipeline";
import { useLive } from "@/components/layout/shell";
import { useTour } from "@/components/tour/tour";
import { AssumedMark } from "@/components/layout/dataset";
import { causeLabel, cn, fmtAED, fmtNum, fmtPct } from "@/lib/utils";

const OUTCOMES = { booked: 90, info_only: 39, booking_not_completed: 3 };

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


function Hero({ data }: { data: Overview }) {
  const k = data.kpis;
  const recov = useCountUp(k.recoverable_mad, 1400);
  const { openLive } = useLive();
  const { start: startTour } = useTour();
  const ratio = k.lost_mad ? k.recoverable_mad / k.lost_mad : 0;
  const booked = k.total - k.abandoned;
  return (
    <motion.div variants={fadeUp}>
      <Card className="overflow-hidden border-white/[.09]" data-testid="hero">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(600px_260px_at_85%_0%,rgba(52,211,153,.14),transparent_70%),radial-gradient(500px_220px_at_0%_100%,rgba(56,189,248,.1),transparent_70%)]" />
        <div className="grid-bg pointer-events-none absolute inset-0 opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
        <div className="relative grid grid-cols-1 gap-8 p-5 sm:p-8 lg:grid-cols-[1.25fr_1fr] lg:items-center lg:gap-10">
          <div>
            <div className="mb-4 inline-flex max-w-full items-center gap-2 rounded-full border border-white/10 bg-white/[.04] py-1 pe-3 ps-1 text-[11.5px] text-muted">
              <span className="whitespace-nowrap rounded-full bg-sky-400/15 px-2 py-0.5 font-semibold text-sky-300">Real data</span>
              <span className="truncate">MultiWOZ 2.2 hotel dialogues · Cambridge · MIT licence</span>
            </div>
            <h1 className="text-gradient text-[28px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[40px]" data-testid="page-title">
              Why <span className="num">{fmtNum(k.abandoned)}</span> of <span className="num">{fmtNum(k.total)}</span> real booking dialogues <span className="text-gradient-accent">never booked</span>
            </h1>
            <p className="mt-4 max-w-xl text-[14px] leading-relaxed text-muted sm:text-[15px]">
              Every dialogue that ends without a booking gets an autopsy from <span className="text-fg">Claude + rules</span>: the turn where it was lost,
              the root cause, a verbatim quote checked in code and the value at stake in <span className="text-fg">AED</span>. Then an agent drafts a win-back a human approves.
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <Button variant="primary" size="lg" onClick={startTour} data-testid="hero-tour"><Compass className="h-4 w-4" />Take the 60-second tour</Button>
              <Link href="/lab" data-testid="hero-lab-btn"><Button size="lg" className="border-sky-400/30 text-sky-100 hover:border-sky-300/50"><FlaskRound className="h-4 w-4 text-sky-300" />Booking-state lab<ArrowRight className="h-4 w-4" /></Button></Link>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
              <button onClick={openLive} data-testid="hero-live" className="inline-flex items-center gap-1.5 hover:text-fg"><Play className="h-3.5 w-3.5 text-accent" />Watch a live autopsy of a real dialogue</button>
              <Link href="/conversations" data-testid="hero-lab" className="inline-flex items-center gap-1.5 hover:text-fg"><MessagesSquare className="h-3.5 w-3.5" />Browse the {fmtNum(k.abandoned)} not-booked dialogues</Link>
              <span className="hidden items-center gap-1.5 xl:inline-flex">or press <kbd className="rounded border border-white/10 px-1 text-[10px]">Ctrl K</kbd></span>
            </div>
          </div>
          <div className="relative rounded-2xl border border-emerald-400/20 bg-black/30 p-5 shadow-[0_0_60px_-20px_rgba(52,211,153,.45)] sm:p-6">
            <SectionLabel className="flex items-center gap-1.5 text-emerald-300/90"><Target className="h-3.5 w-3.5" />Recoverable value</SectionLabel>
            <div className="num text-gradient-accent mt-2 text-[34px] font-semibold leading-none tracking-[-0.03em] sm:text-[46px]" data-testid="hero-recoverable">
              {fmtNum(recov)}<span className="ms-2 text-[18px] font-medium text-emerald-300/70 sm:text-[22px]">AED</span>
            </div>
            <p className="mt-2 text-[13px] text-muted">of <span className="num text-fg">{fmtAED(k.lost_mad)}</span> at stake in <span className="num text-fg">{fmtNum(k.abandoned)}</span> not-booked dialogues<AssumedMark note={data.revenue_note} /></p>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/[.06]">
              <motion.div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300" initial={{ width: 0 }} animate={{ width: `${ratio * 100}%` }} transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }} />
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] text-faint"><span>weighted by Claude&apos;s recoverability score</span><span className="num">{fmtPct(ratio)}</span></div>
            <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/[.07] pt-4 text-center">
              {([[fmtNum(k.total), "real dialogues"], [fmtNum(booked), "booked"], [fmtNum(k.abandoned), "not booked"]] as const).map(([v, l]) => (
                <div key={l}><div className="num text-[17px] font-semibold">{v}</div><div className="text-[11px] text-muted">{l}</div></div>
              ))}
            </div>
          </div>
        </div>
      </Card>
    </motion.div>
  );
}

/** How the real dialogues ended, and what that means for the money. */
function OutcomeStory({ data }: { data: Overview }) {
  const o = data.outcomes ?? OUTCOMES;
  const total = o.booked + o.info_only + o.booking_not_completed || 1;
  const top = (data.by_cause as { cause: string; count: number; lost_mad: number }[])[0];
  const rows = [
    { key: "booked", label: "Booked", n: o.booked, icon: CheckCircle2, bar: "bg-emerald-400", text: "A system turn confirms the booking with a reference code." },
    { key: "info_only", label: "Only asked for information", n: o.info_only, icon: HelpCircle, bar: "bg-sky-400", text: "Address, phone, price range, parking: they left with the facts, not a booking. The win-back target." },
    { key: "booking_not_completed", label: "Gave booking details, no confirmation", n: o.booking_not_completed, icon: XCircle, bar: "bg-rose-400", text: "Day, people and nights were given but the booking never went through." },
  ];
  return (
    <Card className="h-full" data-testid="outcome-story">
      <CardHeader icon={<BookOpenCheck />} title="How the real dialogues ended" sub="Derived from the text: a booking counts only when the system confirms it with a reference code." />
      <div className="space-y-3 p-5 pt-4">
        <div className="flex h-3 overflow-hidden rounded-full bg-white/[.05]" aria-hidden>
          {rows.map((r, i) => <motion.div key={r.key} className={cn("h-full", r.bar, i > 0 && "border-l border-black/40")} initial={{ width: 0 }} animate={{ width: `${(r.n / total) * 100}%` }} transition={{ duration: 0.7, delay: 0.1 + i * 0.1 }} />)}
        </div>
        {rows.map((r) => (
          <div key={r.key} className="flex items-start gap-3 rounded-xl border border-white/[.07] bg-black/20 p-3" data-testid={`outcome-${r.key}`}>
            <r.icon className={cn("mt-0.5 h-4 w-4 shrink-0", r.key === "booked" ? "text-emerald-300" : r.key === "info_only" ? "text-sky-300" : "text-rose-300")} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3 text-[13px]"><span className="font-medium">{r.label}</span><span className="num shrink-0 text-muted"><span className="text-fg">{r.n}</span> · {fmtPct(r.n / total)}</span></div>
              <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{r.text}</p>
            </div>
          </div>
        ))}
        {top && (
          <p className="rounded-lg border border-emerald-400/20 bg-emerald-400/[.05] p-2.5 text-[12.5px] leading-relaxed text-emerald-50/85" data-testid="top-cause">
            Biggest leak: <b className="font-semibold text-emerald-200">{causeLabel(top.cause)}</b>, {top.count} dialogues and <span className="num">{fmtAED(top.lost_mad)}</span> at stake.
            {top.cause === "missing_info" && <> Typically the bot answered &ldquo;moderately priced&rdquo; instead of a price, or never confirmed the wifi, parking or stars the customer asked for.</>}
          </p>
        )}
      </div>
    </Card>
  );
}

/** Real data card: where the dialogues come from and what is assumed. */
function DatasetCard({ className, note }: { className?: string; note?: string | null }) {
  return (
    <Card className={cn("flex flex-col overflow-hidden border-sky-400/20", className)} data-testid="dataset-card">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(500px_200px_at_0%_0%,rgba(56,189,248,.1),transparent_70%)]" />
      <CardHeader icon={<Globe2 />} title="The data: MultiWOZ 2.2, hotel domain" sub="132 human-written Wizard-of-Oz booking dialogues (61 dev + 71 test), Cambridge UK, English. MIT licence." />
      <div className="relative grid flex-1 grid-cols-1 content-start gap-2.5 p-5 sm:grid-cols-3 sm:items-start">
        {([
          ["Why it matters", "Real people asking a booking agent for a hotel, with all the vagueness, changes of mind and unanswered questions that implies."],
          ["What's assumed", "The dialogues carry no prices, so the value at stake uses an assumed nightly rate in AED by price range. Treat money as illustrative."],
          ["What's measured", "Slot-level booking-state accuracy against MultiWOZ gold labels, for rules, a local LLM, Claude and Claude + rules."],
        ] as const).map(([t, d]) => (
          <div key={t} className="rounded-xl border border-white/[.07] bg-black/20 p-3">
            <div className="text-[12.5px] font-semibold">{t}</div>
            <p className="mt-1 text-[12px] leading-relaxed text-muted">{d}</p>
          </div>
        ))}
      </div>
      {note && <p className="relative px-5 pb-4 text-[12px] leading-relaxed text-muted" data-testid="dataset-note">{note}</p>}
    </Card>
  );
}

const METHOD_LABEL: Record<string, string> = { hybrid: "Claude + rules", claude: "Claude", rules: "Rules (assessment)", qwen: "Qwen 1.5B (local)" };

/** Booking-state lab spotlight: JGA per method from GET /api/dst/summary. */
function LabSpotlight() {
  const { data } = useAsync(() => api.dstSummary(), []);
  const ms = (data?.methods ?? []).filter((m) => String(m.id) in METHOD_LABEL).sort((a, b) => b.jga - a.jga);
  const best = ms[0];
  return (
    <Card className="h-full overflow-hidden border-sky-400/25" data-testid="lab-promo">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(520px_220px_at_100%_0%,rgba(56,189,248,.12),transparent_70%)]" />
      <CardHeader icon={<FlaskConical />} title="Booking-state lab: accuracy on real dialogues" sub="After every user turn, track 10 hotel slots (area, price range, stars, parking, day, people, nights...) against MultiWOZ gold labels."
        right={<Badge tone="info">real data</Badge>} />
      <div className="relative space-y-2.5 p-5 pt-4">
        {ms.length === 0 ? <Skeleton className="h-28" /> : ms.map((m) => (
          <div key={String(m.id)} className="grid grid-cols-[120px_1fr_52px] items-center gap-3 text-xs" data-testid="lab-method">
            <span className={cn("truncate", m === best ? "font-medium text-fg" : "text-muted")}>{METHOD_LABEL[String(m.id)]}</span>
            <div className="h-2 overflow-hidden rounded-full bg-white/[.05]">
              <motion.div className={cn("h-full rounded-full", m.id === "hybrid" ? "bg-gradient-to-r from-emerald-500 to-teal-300" : m.id === "claude" ? "bg-emerald-400/70" : m.id === "qwen" ? "bg-zinc-500" : "bg-sky-400")} initial={{ width: 0 }} animate={{ width: `${m.jga * 100}%` }} transition={{ duration: 0.6 }} />
            </div>
            <span className={cn("num text-right", m === best && "font-semibold text-emerald-300")}>{fmtPct(m.jga, 1)}</span>
          </div>
        ))}
        <p className="pt-1 text-[11px] leading-relaxed text-faint">Joint goal accuracy (every slot right) on {data?.n_turns ?? "the"} test turns of {data?.n_dialogues ?? 71} dialogues. Read the 95% confidence intervals in the lab before comparing close methods.</p>
        <Link href="/lab" data-testid="lab-cta" className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/30 bg-sky-400/10 px-3 py-1.5 text-[12.5px] font-medium text-sky-200 hover:bg-sky-400/15">Open the Booking-state lab<ArrowRight className="h-3.5 w-3.5" /></Link>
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
            <span className="num shrink-0 text-muted"><span className="text-fg">{fmtAED(it.lost)}</span> · {it.count}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/[.05]">
            <motion.div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300" initial={{ width: 0 }} animate={{ width: `${(it.lost / max) * 100}%` }} transition={{ duration: 0.6, delay: 0.1 + i * 0.04, ease: "easeOut" }} style={{ opacity: 0.35 + 0.65 * (it.lost / max) }} />
          </div>
        </Link>
      ))}
    </div>
  );
}


function CostCard({ cost }: { cost: CostSummary }) {
  const tasks = Object.entries(cost.by_task);
  const maxUsd = Math.max(0.0001, ...tasks.map(([, t]) => Number(t.usd ?? t.cost_usd ?? 0)));
  return (
    <Card data-testid="cost-card" className="h-full">
      <CardHeader icon={<Cpu />} title="Model cost and latency" sub="Every call is logged by the LLM service" />
      <div className="grid grid-cols-3 gap-3 px-5 pt-4">
        {[["Total spend", `US${cost.total_usd.toFixed(2)}`], ["Calls", fmtNum(cost.calls)], ["p50 latency", `${(cost.p50_ms / 1000).toFixed(1)}s`]].map(([l, v]) => (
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
  const { data, error, loading, reload } = useAsync<Overview>(() => api.overview(), []);
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;
  const k = data.kpis;
  return (
    <motion.div variants={stagger} initial="hidden" animate="show" data-testid="overview" data-dataset="multiwoz" className="space-y-4">
      <Hero data={data} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi tid="kpi-total" icon={MessagesSquare} label="Real dialogues" value={k.total} format={fmtNum} sub={`${fmtNum(k.total - k.abandoned)} booked · ${fmtNum(k.abandoned)} not`} />
        <Kpi tid="kpi-rate" icon={Activity} label="Not-booked rate" value={k.abandon_rate * 100} format={(n) => `${n.toFixed(1)}%`} sub="no booking confirmation in the dialogue" />
        <Kpi tid="kpi-lost" icon={AlertOctagon} label="Value at stake" value={k.lost_mad} format={(n) => fmtAED(n)} sub="assumed nightly rate x nights" assumed note={data.revenue_note} />
        <Kpi tid="kpi-recov" icon={Target} label="Recoverable" value={k.recoverable_mad} format={(n) => fmtAED(n)} sub="weighted by recoverability" accent assumed note={data.revenue_note} />
      </div>

      <motion.div variants={fadeUp} className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3"><LabSpotlight /></div>
        <div className="lg:col-span-2"><OutcomeStory data={data} /></div>
      </motion.div>

      <motion.div variants={fadeUp}>
        <Card>
          <CardHeader icon={<Workflow />} title="How it works" sub="Cheap deterministic rules first, Claude where judgement is needed, a human before anything is sent."
            right={<Badge tone="neutral" className="hidden sm:inline-flex"><GitBranch className="h-3 w-3" />pipeline</Badge>} />
          <div className="p-4 pt-4 sm:p-5 sm:pt-4"><Pipeline /></div>
        </Card>
      </motion.div>

      <motion.div variants={fadeUp}>
        <Card>
          <CardHeader title="Where the value leaks" sub="AED at stake in not-booked dialogues, by root cause and recoverability band. Hover a flow to trace it."
            right={<span className="shrink-0 text-[11px] text-faint md:hidden">scroll →</span>} />
          <div className="overflow-x-auto px-3 pb-3 pt-2"><SankeyChart nodes={data.sankey_nodes} links={data.sankey_links} /></div>
        </Card>
      </motion.div>

      <motion.div variants={fadeUp} className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <DatasetCard className="lg:col-span-3" note={data.revenue_note} />
        <Card className="lg:col-span-2">
          <CardHeader title="Root causes" sub="AED at stake · not-booked dialogues. Click to filter." />
          <CauseBars rows={data.by_cause} />
        </Card>
      </motion.div>

      <motion.div variants={fadeUp}>
        <CostCard cost={data.cost} />
      </motion.div>
    </motion.div>
  );
}
