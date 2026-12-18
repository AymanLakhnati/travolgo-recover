"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, CheckCircle2, XCircle, Wrench } from "lucide-react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import type { ClusterOut, Sim } from "@/lib/types";
import { Badge, Card, CardHeader, ErrorState, PageHeader, Skeleton, Tabs, fadeUp, stagger } from "@/components/ui";
import { cn, causeLabel, fmtMAD, hasArabic } from "@/lib/utils";

type Turn = { sender: "customer" | "bot"; text: string };
const norm = (t: Record<string, unknown>[]): Turn[] => t.map((x) => {
  const s = String(x.sender ?? x.role ?? "customer").toLowerCase();
  return { sender: s === "bot" || s === "assistant" ? "bot" : "customer", text: String(x.text ?? x.content ?? "") };
});

function Transcript({ turns, tone }: { turns: Turn[]; tone: "before" | "after" }) {
  return (
    <div className={cn("wa-pattern flex max-h-[380px] flex-col gap-1.5 overflow-y-auto rounded-xl border p-3", tone === "before" ? "border-rose-400/20" : "border-emerald-400/25")} data-testid={`transcript-${tone}`}>
      {turns.map((t, i) => (
        <div key={i} className={cn("flex", t.sender === "bot" ? "justify-end" : "justify-start")}>
          <div dir="auto" data-testid="sim-bubble" data-rtl={hasArabic(t.text) ? "1" : "0"}
            className={cn("max-w-[84%] rounded-2xl px-3 py-1.5 text-[13px] leading-relaxed text-[#e9edef]", t.sender === "bot" ? "rounded-tr-sm bg-wa-out" : "rounded-tl-sm bg-wa-in", hasArabic(t.text) && "font-arabic text-[14px]")}>
            {t.text}
          </div>
        </div>
      ))}
    </div>
  );
}

const Outcome = ({ o }: { o: string }) => {
  const booked = o === "booked";
  return <Badge tone={booked ? "accent" : "bad"} data-testid="outcome-chip">{booked ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}{o}</Badge>;
};

function PatchBlock({ text }: { text: string }) {
  // The patch is a list of rules to ADD to the system prompt. Render it as a readable diff: "+" gutter, normal text.
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  return (
    <div className="overflow-hidden rounded-xl border border-emerald-400/20 bg-black/30" data-testid="patch-block">
      <div className="flex items-center gap-2 border-b border-white/[.06] bg-emerald-400/[.04] px-3.5 py-2 font-mono text-[11px] text-muted">
        <span className="h-2 w-2 rounded-full bg-emerald-400" />system_prompt.md
        <span className="ms-auto text-emerald-300">+{lines.filter((l) => !l.startsWith("@@")).length} rules</span>
      </div>
      <ol className="divide-y divide-white/[.04]">
        {lines.map((l, i) => {
          if (l.startsWith("@@")) return <li key={i} className="px-3.5 py-1.5 font-mono text-[11px] text-faint">{l}</li>;
          const body = l.replace(/^[-+*•]\s*/, "");
          return (
            <li key={i} className="grid grid-cols-[28px_1fr] bg-emerald-400/[.035]">
              <span className="select-none border-r border-emerald-400/15 pt-2 text-center font-mono text-[12px] font-semibold text-emerald-400">+</span>
              <p dir="auto" className="px-3.5 py-2 text-[13px] leading-relaxed text-fg/90">{body}</p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function ClusterCard({ c }: { c: ClusterOut }) {
  const [i, setI] = useState(0);
  const sim: Sim | undefined = c.sims[i];
  const won = c.sims.filter((s) => s.after_outcome === "booked").length;
  return (
    <motion.div variants={fadeUp}>
      <Card data-testid="cluster-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="num flex h-7 w-7 items-center justify-center rounded-lg border border-line-strong bg-raised text-sm font-semibold text-accent">{c.rank}</span>
            <div><h3 className="text-[15px] font-semibold">{c.label}</h3><p className="text-xs text-muted">{causeLabel(c.root_cause)}</p></div>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted">
            <span><span className="num text-base font-semibold text-fg">{c.size}</span> chats</span>
            <span title="Assumed value: MultiWOZ has no prices"><span className="num text-base font-semibold text-fg">{fmtMAD(c.lost_aed ?? c.lost_mad)}</span> at stake</span>
            <Badge tone={won > c.sims.filter((x) => x.before_outcome === "booked").length ? "accent" : "neutral"}>booked in sims: {c.sims.filter((x) => x.before_outcome === "booked").length}/{c.sims.length} before → {won}/{c.sims.length} after</Badge>
          </div>
        </div>
        <div className="space-y-4 p-5">
          <div><div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-muted">Proposed system-prompt patch (written by Claude Opus)</div><PatchBlock text={c.patch_text} />
            {c.rationale && <p className="mt-2 text-xs leading-relaxed text-muted"><span className="text-faint">Why: </span>{c.rationale}</p>}
            {c.member_conv_ids && c.member_conv_ids.length > 0 && <p className="mt-1.5 text-[11px] text-faint">Real chats in this cluster: {c.member_conv_ids.map((id) => <a key={id} href={`/conversations/${id}`} className="num me-1.5 hover:text-accent">#{id}</a>)}</p>}
          </div>
          {c.sims.length > 0 && sim && (
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="text-[11px] font-medium uppercase tracking-wider text-muted">Before / after on failed chats</div>
                <Tabs value={String(i)} onChange={(v) => setI(Number(v))} items={c.sims.map((s, k) => ({ value: String(k), label: `#${s.conv_id}`, testid: "sim-tab" }))} />
              </div>
              <div className="grid gap-4 md:grid-cols-2" data-testid="sim-compare">
                <div><div className="mb-2 flex items-center gap-2 text-xs text-muted">Old prompt <Outcome o={sim.before_outcome} /></div><Transcript turns={norm(sim.before_transcript)} tone="before" /></div>
                <div><div className="mb-2 flex items-center gap-2 text-xs text-muted">Patched prompt <ArrowRight className="h-3 w-3" /><Outcome o={sim.after_outcome} /></div><Transcript turns={norm(sim.after_transcript)} tone="after" /></div>
              </div>
              {sim.judge_note && <p className="mt-3 text-xs italic text-muted">Judge: {sim.judge_note}</p>}
            </div>
          )}
        </div>
      </Card>
    </motion.div>
  );
}

export default function CoachPage() {
  const { data, error, loading, reload } = useAsync(() => api.coach(), []);
  if (loading && !data) return <><PageHeader eyebrow="Close the loop" title="Bot coach" /><Skeleton className="mb-4 h-32 rounded-2xl" />{[0, 1].map((i) => <Skeleton key={i} className="mb-4 h-[420px] rounded-2xl" />)}</>;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;
  const n = data.n_sims || 10;
  return (
    <motion.div variants={stagger} initial="hidden" animate="show" data-testid="coach">
      <PageHeader eyebrow="Close the loop" title="Bot coach" sub={data.n_failed ? <>The <span className="num text-fg">{data.n_failed}</span> real MultiWOZ chats that ended without a booking, clustered by why they failed. Claude writes a system-prompt patch per cluster, then failed chats are re-simulated with the old and the patched bot.</> : "Failure clusters, a concrete system-prompt patch for each, and a re-simulation of failed chats with the patch applied."} />
      <motion.div variants={fadeUp}>
        <Card className="mb-4 overflow-hidden border-emerald-400/20" data-testid="coach-summary">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(500px_200px_at_10%_0%,rgba(52,211,153,.1),transparent_70%)]" />
          <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center lg:gap-8">
            <div className="flex items-center gap-4">
              <Wrench className="h-5 w-5 text-accent" />
              <div className="num whitespace-nowrap text-[28px] font-semibold leading-none tracking-tight sm:text-[34px]">
                <span className="text-muted" data-testid="before-count">{data.before_booked}/{n}</span>
                <ArrowRight className="mx-2 inline h-5 w-5 text-faint sm:mx-3 sm:h-6 sm:w-6" />
                <span className="text-accent" data-testid="after-count">{data.after_booked}/{n}</span>
              </div>
              <span className="text-sm text-muted">booked after patching</span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="relative h-2.5 overflow-hidden rounded-full bg-white/[.06]">
                <motion.div className="absolute inset-y-0 start-0 rounded-full bg-zinc-500" initial={{ width: 0 }} animate={{ width: `${(data.before_booked / n) * 100}%` }} transition={{ duration: 0.5 }} />
                <motion.div className="absolute inset-y-0 start-0 rounded-full bg-accent/90" initial={{ width: 0 }} animate={{ width: `${(data.after_booked / n) * 100}%` }} transition={{ duration: 0.6, delay: 0.2 }} style={{ mixBlendMode: "normal", opacity: 0.9 }} />
              </div>
              <p className="mt-2 text-xs text-muted">{n} real chats that ended without a booking, replayed from their real opening against the old and the patched bot. Customer replies are simulated by Claude from the original chat and the autopsy&apos;s root cause; a judge model decides the outcome. {data.note ?? "Small n and a simulated customer: treat these patches as hypotheses to A/B test on live traffic, not proven lift."}</p>
              {data.method && <details className="mt-1.5 text-[11px] text-faint"><summary className="cursor-pointer hover:text-muted">Method</summary><p className="mt-1 leading-relaxed">{data.method}</p></details>}
            </div>
          </div>
        </Card>
      </motion.div>
      <div className="space-y-4">{data.clusters.slice().sort((a, b) => a.rank - b.rank).map((c) => <ClusterCard key={c.id} c={c} />)}</div>
    </motion.div>
  );
}
