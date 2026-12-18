"use client";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, ArrowRight, CheckCircle2, ListChecks, Languages, Sparkles, Scale } from "lucide-react";
import type { SignalFlag, Signals } from "@/lib/types";
import { Badge, Card, CardHeader, SectionLabel, Tip } from "@/components/ui";
import { causeLabel, cn, fmtPct, langLabel, LANG_SHORT } from "@/lib/utils";

const SEV: Record<string, { dot: string; chip: string; label: string }> = {
  high: { dot: "bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,.8)]", chip: "border-rose-400/30 hover:border-rose-400/60", label: "high" },
  med: { dot: "bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,.7)]", chip: "border-amber-300/25 hover:border-amber-300/55", label: "medium" },
  low: { dot: "bg-zinc-400", chip: "border-white/10 hover:border-white/25", label: "low" },
};

export const RulesBadge = () => (
  <span className="inline-flex items-center gap-1 rounded border border-sky-400/30 bg-sky-400/10 px-1 py-px text-[9.5px] font-semibold uppercase tracking-wide text-sky-300"><ListChecks className="h-2.5 w-2.5" />Rules</span>
);
export const ClaudeBadge = () => (
  <span className="inline-flex items-center gap-1 rounded border border-emerald-400/30 bg-emerald-400/10 px-1 py-px text-[9.5px] font-semibold uppercase tracking-wide text-emerald-300"><Sparkles className="h-2.5 w-2.5" />Claude</span>
);

const SOURCE_LABEL: Record<string, string> = { rules: "Decided by rules", claude: "Decided by Claude", "claude+rules": "Claude + rules agree" };

function Verdict({ s }: { s: Signals }) {
  const tone = s.agrees == null ? "neutral" : s.agrees ? "agree" : "disagree";
  return (
    <div className={cn("rounded-xl border p-3", tone === "agree" ? "border-emerald-400/20 bg-emerald-400/[.04]" : tone === "disagree" ? "border-amber-300/25 bg-amber-300/[.05]" : "border-white/[.07] bg-black/20")} data-testid="signals-verdict">
      <div className="flex flex-col gap-2 text-[13px] sm:flex-row sm:flex-wrap sm:items-center">
        <span className="flex items-center gap-1.5"><RulesBadge /><span className="text-muted">suspect</span><span className="font-medium" data-testid="verdict-rules">{s.rule_cause ? causeLabel(s.rule_cause) : "no cause"}</span></span>
        <ArrowRight className="hidden h-3.5 w-3.5 text-faint sm:block" />
        <span className="flex items-center gap-1.5"><ClaudeBadge /><span className="text-muted">concluded</span><span className="font-medium" data-testid="verdict-claude">{s.claude_cause ? causeLabel(s.claude_cause) : "no cause"}</span></span>
        <span className="sm:ms-auto">
          {tone === "agree" && <Badge tone="accent" data-testid="verdict-agree"><CheckCircle2 className="h-3 w-3" />agree</Badge>}
          {tone === "disagree" && <Badge tone="warn" data-testid="verdict-agree"><AlertTriangle className="h-3 w-3" />disagree: review</Badge>}
          {tone === "neutral" && <Badge data-testid="verdict-agree">n/a</Badge>}
        </span>
      </div>
      {tone === "disagree" && <p className="mt-2 text-[11.5px] leading-relaxed text-amber-100/70">Rules and Claude point at different causes. Keyword rules are cheap but shallow; Claude reads the full context. Disagreements are routed to a human.</p>}
    </div>
  );
}

function FlagChip({ f, active, onClick }: { f: SignalFlag; active: boolean; onClick: () => void }) {
  const sev = SEV[f.severity] ?? SEV.low;
  return (
    <button type="button" onClick={onClick} data-testid="signal-flag" data-active={active ? "1" : "0"} aria-pressed={active}
      className={cn("group inline-flex items-center gap-2 rounded-lg border bg-white/[.025] px-2.5 py-1.5 text-start text-[12.5px] transition-all", sev.chip, active && "border-sky-400/70 bg-sky-400/10 ring-1 ring-sky-400/40")}>
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", sev.dot)} title={`${sev.label} severity`} />
      <span className="font-medium">{f.label}</span>
      {f.turn != null && <span className="num rounded bg-black/30 px-1 text-[10.5px] text-muted group-hover:text-fg">T{f.turn}</span>}
    </button>
  );
}

function LanguageDecision({ s }: { s: Signals }) {
  const l = s.language;
  const scores = Object.entries(l.scores ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const claudeDiffers = l.claude_label && l.claude_label !== l.label;
  return (
    <div data-testid="signals-language">
      <SectionLabel className="mb-2 flex items-center gap-1.5"><Languages className="h-3.5 w-3.5" />Language decision</SectionLabel>
      <div className="rounded-xl border border-white/[.07] bg-black/20 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[15px] font-semibold">{langLabel(l.label)}</span>
          <span className="rounded border border-white/10 px-1 font-mono text-[10px] text-muted">{LANG_SHORT[l.label] ?? l.label}</span>
          <Badge tone={l.source === "rules" ? "info" : "accent"} className="ms-auto" data-testid="lang-source">
            {l.source === "rules" ? <ListChecks className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}{SOURCE_LABEL[l.source] ?? l.source}
          </Badge>
        </div>
        <div className="mt-2.5 flex items-center gap-2.5">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[.06]">
            <motion.div className={cn("h-full rounded-full", l.confidence >= 0.8 ? "bg-emerald-400" : l.confidence >= 0.6 ? "bg-amber-300" : "bg-rose-400")}
              initial={{ width: 0 }} animate={{ width: `${Math.round(l.confidence * 100)}%` }} transition={{ duration: 0.5 }} />
          </div>
          <span className="num text-xs text-muted" data-testid="lang-confidence">{fmtPct(l.confidence)} conf.</span>
        </div>
        {scores.length > 1 && (
          <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-4">
            {scores.map(([k, v]) => (
              <Tip key={k} text={`Rules score for ${langLabel(k)}: ${fmtPct(v, 1)}`} className="block">
                <div className="w-full">
                  <div className="flex justify-between text-[10.5px] text-muted"><span>{LANG_SHORT[k] ?? k}</span><span className="num">{Math.round(v * 100)}</span></div>
                  <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-white/[.05]"><div className="h-full rounded-full bg-sky-400/70" style={{ width: `${v * 100}%` }} /></div>
                </div>
              </Tip>
            ))}
          </div>
        )}
        {claudeDiffers && <p className="mt-2.5 text-[11.5px] text-amber-100/70">Claude read it as <span className="font-medium text-amber-200">{langLabel(l.claude_label!)}</span>. Final label: {SOURCE_LABEL[l.source]?.toLowerCase() ?? l.source}.</p>}
      </div>
    </div>
  );
}

/** Rules engine output next to Claude's verdict. Renders nothing when the backend sends no signals. */
export function SignalsPanel({ signals, activeFlag, onFlag }: { signals?: Signals | null; activeFlag: string | null; onFlag: (f: SignalFlag | null) => void }) {
  if (!signals) return null;
  const active = signals.flags.find((f) => f.id === activeFlag) ?? null;
  return (
    <Card data-testid="signals-panel" className="overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-sky-400/[.06] to-transparent" />
      <CardHeader icon={<Scale />} title="Signals: Claude + rules" sub="Deterministic rules run first, Claude reads the whole dialogue. Click a flag to find its turn."
        right={<div className="hidden shrink-0 gap-1 sm:flex"><RulesBadge /><ClaudeBadge /></div>} />
      <div className="relative space-y-4 p-5 pt-4">
        <Verdict s={signals} />
        <div>
          <SectionLabel className="mb-2 flex items-center gap-1.5"><ListChecks className="h-3.5 w-3.5" />Rule flags <span className="num font-normal normal-case tracking-normal text-faint">({signals.flags.length})</span></SectionLabel>
          {signals.flags.length === 0 ? <p className="text-xs text-muted">No rule fired on this dialogue.</p> : (
            <div className="flex flex-wrap gap-1.5" data-testid="signal-flags">
              {signals.flags.map((f) => <FlagChip key={f.id} f={f} active={active?.id === f.id} onClick={() => onFlag(active?.id === f.id ? null : f)} />)}
            </div>
          )}
          <AnimatePresence initial={false}>
            {active && (
              <motion.div key={active.id} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
                <div className="mt-2.5 rounded-lg border border-sky-400/25 bg-sky-400/[.05] p-3 text-xs" data-testid="flag-detail">
                  <div className="flex flex-wrap items-center gap-2 text-muted">
                    <RulesBadge /><span>points to</span><span className="font-medium text-fg">{causeLabel(active.cause)}</span>
                    <span className="ms-auto">{SEV[active.severity]?.label ?? active.severity} severity{active.turn != null && <> · turn <span className="num">{active.turn}</span></>}</span>
                  </div>
                  <p dir="auto" className="mt-2 font-arabic text-[13px] italic leading-relaxed text-sky-100/90">&ldquo;{active.evidence}&rdquo;</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <LanguageDecision s={signals} />
      </div>
    </Card>
  );
}
