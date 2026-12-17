"use client";
import { motion } from "framer-motion";
import { BookOpenCheck, ExternalLink, FlaskConical, Info, ListChecks, PlayCircle, Scale, Wand2 } from "lucide-react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import type { DstSummary } from "@/lib/types";
import { Badge, Card, CardHeader, ErrorState, Skeleton, fadeUp, stagger } from "@/components/ui";
import { JgaChart, SlotStrip } from "@/components/lab/jga-chart";
import { DialogueReplay } from "@/components/lab/replay";
import { TryIt } from "@/components/lab/try-it";
import { cn, fmtPct } from "@/lib/utils";

function Stat({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: "accent" | "sky" | "rose" }) {
  return (
    <div className="rounded-xl border border-white/[.07] bg-black/20 px-3.5 py-3">
      <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</div>
      <div className={cn("num mt-1 text-[22px] font-semibold tracking-tight", tone === "accent" ? "text-emerald-300" : tone === "sky" ? "text-sky-300" : tone === "rose" ? "text-rose-300" : "text-fg")}>{value}</div>
      <div className="mt-0.5 text-[11.5px] leading-snug text-muted">{sub}</div>
    </div>
  );
}

function Hero({ s }: { s: DstSummary }) {
  const m = Object.fromEntries(s.methods.map((x) => [String(x.id), x]));
  const rules = m.rules, qwen = m.qwen, claude = m.claude, hybrid = m.hybrid;
  return (
    <motion.div variants={fadeUp}>
      <Card className="overflow-hidden border-white/[.09]" data-testid="lab-hero">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(620px_260px_at_90%_0%,rgba(56,189,248,.13),transparent_70%),radial-gradient(500px_220px_at_0%_100%,rgba(52,211,153,.08),transparent_70%)]" />
        <div className="grid-bg pointer-events-none absolute inset-0 opacity-50 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
        <div className="relative p-5 sm:p-8">
          <div className="mb-4 inline-flex max-w-full items-center gap-2 rounded-full border border-white/10 bg-white/[.04] py-1 pe-3 ps-1 text-[11.5px] text-muted">
            <span className="whitespace-nowrap rounded-full bg-sky-400/15 px-2 py-0.5 font-semibold text-sky-300">Real data</span>
            <span className="truncate">{s.dataset.name} · {s.dataset.license} licence</span>
          </div>
          <h1 className="text-gradient text-[28px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[40px]" data-testid="page-title">
            Booking-state lab: can the bot <span className="text-gradient-accent">keep track of what the guest wants?</span>
          </h1>
          <p className="mt-4 max-w-3xl text-[14px] leading-relaxed text-muted sm:text-[15px]">
            After every guest message, a booking assistant has to know 10 things: area, price, stars, type, name, parking, wifi, day, people, nights.
            Get one wrong and the bot quotes the wrong hotel. Here are the TravolGo assessment results on {s.n_turns} real test turns ({s.n_dialogues} dialogues),
            next to new Claude runs on exactly the same turns. <span className="text-fg">Short version: Claude matches the hand-written rules and beats the small local LLM by about 33 points; Claude + rules is best on every metric, but within noise.</span>
          </p>
          <div className="mt-6 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {rules && <Stat label="Rules baseline" value={fmtPct(rules.jga, 1)} sub={`joint goal accuracy · CI ${fmtPct(rules.jga_ci[0], 1)} to ${fmtPct(rules.jga_ci[1], 1)}`} tone="sky" />}
            {qwen && <Stat label="Local Qwen 1.5B" value={fmtPct(qwen.jga, 1)} sub={`over-fills ${fmtPct(qwen.overfill_rate ?? 0, 1)} of empty slots`} tone="rose" />}
            {claude && <Stat label="Claude Haiku" value={fmtPct(claude.jga, 1)} sub={`joint goal accuracy · CI ${fmtPct(claude.jga_ci[0], 1)} to ${fmtPct(claude.jga_ci[1], 1)}`} tone="accent" />}
            {hybrid && <Stat label="Claude + rules" value={fmtPct(hybrid.jga, 1)} sub={`best on every metric · over-fill ${hybrid.overfill_rate == null ? "-" : fmtPct(hybrid.overfill_rate, 1)}`} tone="accent" />}
          </div>
        </div>
      </Card>
    </motion.div>
  );
}

const PAIRS: [string, string][] = [["claude_minus_qwen", "Claude vs Qwen 1.5B"], ["claude_minus_rules", "Claude vs rules"], ["hybrid_minus_rules", "Claude + rules vs rules"], ["hybrid_minus_claude", "Claude + rules vs Claude"]];
function PairedDiffs({ d }: { d: NonNullable<DstSummary["paired_jga_diff"]> }) {
  const rows = PAIRS.filter(([k]) => d[k]);
  if (!rows.length) return null;
  const pts = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v * 100).toFixed(1)}`;
  return (
    <div className="border-t border-white/[.06] px-4 py-4 sm:px-5" data-testid="paired-diffs">
      <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Is the gap real? Paired bootstrap by dialogue, joint goal accuracy difference</div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {rows.map(([k, label]) => {
          const x = d[k];
          const clear = x.ci95[0] > 0 || x.ci95[1] < 0;
          return (
            <div key={k} data-testid={`diff-${k}`} className={cn("rounded-xl border px-3 py-2.5", clear ? "border-emerald-400/25 bg-emerald-400/[.05]" : "border-white/[.07] bg-white/[.02]")}>
              <div className="text-[12px] text-muted">{label}</div>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className={cn("num text-[18px] font-semibold", clear ? "text-emerald-300" : "text-fg")}>{pts(x.jga_diff)} pts</span>
                <span className="num text-[11px] text-faint">CI {pts(x.ci95[0])} to {pts(x.ci95[1])}</span>
              </div>
              <div className={cn("mt-1 text-[11px] font-medium", clear ? "text-emerald-300/90" : "text-amber-200/80")}>{clear ? "clear difference" : "within noise"}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Loading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-[300px] rounded-2xl" />
      <Skeleton className="h-[360px] rounded-2xl" />
    </div>
  );
}

export default function LabPage() {
  const { data, error, loading, reload } = useAsync(() => api.dstSummary(), []);
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorState error={error} onRetry={reload} title="Couldn't load the lab results" />;
  const hasClaude = data.methods.some((m) => m.source === "claude");
  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-4" data-testid="lab">
      <Hero s={data} />

      <motion.div variants={fadeUp}>
        <Card>
          <CardHeader icon={<Scale />} title="Joint goal accuracy: all 10 slots right after a user turn"
            sub={<>Bars show the share of the {data.n_turns} test turns where every slot matched gold, whiskers the 95% bootstrap CI. <span className="text-fg">Assessment</span> rows are the original results; <span className="text-emerald-300">new · Claude</span> rows were run for this demo.</>}
            right={<Badge tone="info" className="hidden sm:inline-flex">{data.split} split</Badge>} />
          <div className="p-3 pt-4 sm:p-5 sm:pt-4"><JgaChart methods={data.methods} /></div>
          {data.paired_jga_diff && <PairedDiffs d={data.paired_jga_diff} />}
          {!hasClaude && <p className="px-5 pb-4 text-[12px] text-muted">Claude results are still being computed.</p>}
        </Card>
      </motion.div>

      <motion.div variants={fadeUp} className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <Card className="min-w-0 xl:col-span-3">
          <CardHeader icon={<ListChecks />} title="Per-slot accuracy" sub="Where each method gets it wrong. Type and area are the hard ones: guests say 'somewhere central' or 'a guesthouse is fine'." />
          <div className="p-4 sm:p-5"><SlotStrip rows={data.per_slot} /></div>
        </Card>
        <Card className="min-w-0 xl:col-span-2" data-testid="lab-note">
          <CardHeader icon={<Info />} title="Read this before quoting a number" />
          <div className="space-y-3 p-5 pt-4 text-[13px] leading-relaxed text-muted">
            <p className={cn("text-fg/90", data.note.length > 400 && "text-[12.5px]")}>{data.note}</p>
            <ul className={cn("space-y-1.5 text-[12.5px]", data.note.length > 400 && "hidden")}>
              <li className="flex gap-2"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-muted" />The Qwen model ran locally with sampled decoding; its over-fill (inventing slots the guest never mentioned) is what sank it.</li>
              <li className="flex gap-2"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-muted" />Slot accuracy looks high for everyone because most slots are empty most of the time. Joint accuracy is the honest metric.</li>
            </ul>
            <div className="flex flex-wrap items-center gap-2 border-t border-white/[.06] pt-3 text-[12px]" data-testid="lab-credit">
              <BookOpenCheck className="h-3.5 w-3.5 text-sky-300" />
              <span>Data: <a href={data.dataset.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200">{data.dataset.name}<ExternalLink className="h-3 w-3" /></a></span>
              <Badge tone="neutral">{data.dataset.license} licence</Badge>
              <span className="text-faint">Cambridge UK hotels, English, human-written.</span>
            </div>
          </div>
        </Card>
      </motion.div>

      <motion.div variants={fadeUp}>
        <Card className="overflow-hidden">
          <CardHeader icon={<PlayCircle />} title="Dialogue replay" sub="Step through a real test dialogue. Each turn shows gold labels against rules, Claude and Claude + rules, with mismatches highlighted and the rule's evidence marked in the guest's words." />
          <DialogueReplay />
        </Card>
      </motion.div>

      <motion.div variants={fadeUp}>
        <Card className="overflow-hidden" data-testid="try-card">
          <CardHeader icon={<Wand2 />} title="Try it" sub="Type a hotel request, or edit a sample conversation, and see the booking state each method extracts." right={<FlaskConical className="hidden h-4 w-4 text-faint sm:block" />} />
          <TryIt />
        </Card>
      </motion.div>
    </motion.div>
  );
}
