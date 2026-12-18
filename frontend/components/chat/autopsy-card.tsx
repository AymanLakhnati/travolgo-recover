"use client";
import { motion } from "framer-motion";
import { CheckCircle2, ShieldAlert, ShieldCheck, XCircle, Cpu, Quote } from "lucide-react";
import type { AutopsyOut, GroundTruth } from "@/lib/types";
import { Badge, CauseBadge, Gauge } from "@/components/ui";
import { fmtAED, causeLabel } from "@/lib/utils";
import { AssumedMark } from "@/components/layout/dataset";

export function AutopsyCard({ a, source, quoteVerified, gt, compact, assumed, revenueNote }: { a: AutopsyOut; source?: string | null; quoteVerified?: boolean | null; gt?: GroundTruth | null; compact?: boolean; assumed?: boolean; revenueNote?: string | null }) {
  const match = gt && gt.reason ? gt.reason === a.root_cause : null;
  return (
    <div className="space-y-4" data-testid="autopsy-card">
      <div className="flex flex-wrap items-center gap-1.5">
        <CauseBadge cause={a.root_cause} />
        {source && (
          <Badge tone={source === "stub" ? "warn" : "info"} data-testid="source-chip"><Cpu className="h-3 w-3" />source: {source}</Badge>
        )}
        {quoteVerified != null && (
          <Badge tone={quoteVerified ? "accent" : "warn"} data-testid="quote-verified">
            {quoteVerified ? <ShieldCheck className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}
            {quoteVerified ? "quote verified" : "quote not found"}
          </Badge>
        )}
        {match != null && (
          <Badge tone={match ? "accent" : "bad"} data-testid="gt-chip">
            {match ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
            {match ? "matches ground truth" : `GT: ${causeLabel(gt!.reason)}`}
          </Badge>
        )}
      </div>

      <div className="flex items-end justify-between gap-4 rounded-lg border border-white/[.07] bg-black/20 p-3.5">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-muted">Lost revenue{assumed && <AssumedMark note={revenueNote} />}</div>
          <div className="num mt-0.5 text-2xl font-semibold tracking-tight text-fg" data-testid="autopsy-lost">{fmtAED(a.lost_revenue_mad)}</div>
          <div className="mt-0.5 text-xs text-muted">Drop after turn <span className="num text-rose-300">{a.drop_turn}</span></div>
        </div>
        <div className="text-center">
          <Gauge value={a.recoverability} size={104} />
          <div className="text-[11px] uppercase tracking-wider text-muted">Recoverability</div>
        </div>
      </div>

      <p className="text-sm leading-relaxed text-fg/90">{a.summary}</p>

      <figure className="rounded-lg border-s-2 border-amber-300/60 bg-amber-300/[.06] px-3.5 py-2.5">
        <Quote className="mb-1 h-3.5 w-3.5 text-amber-300/70" />
        <blockquote dir="auto" className="font-arabic text-sm italic text-amber-100/90">{a.evidence_quote}</blockquote>
        <figcaption className="mt-1 text-[11px] text-muted">Evidence quote</figcaption>
      </figure>

      {!compact && (
        <div>
          <div className="mb-2 text-[11px] uppercase tracking-wider text-muted">Reasoning</div>
          <ol className="space-y-1.5" data-testid="reasoning-steps">
            {a.reasoning_steps.map((s, i) => (
              <motion.li key={i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.07 }} className="flex gap-2.5 text-[13px] text-muted">
                <span className="num mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border border-line-strong bg-raised text-[10px] text-fg">{i + 1}</span>
                <span>{s}</span>
              </motion.li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
