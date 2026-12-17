"use client";
import { motion } from "framer-motion";
import { BadgePercent, Search, TrendingDown, Wand2, ShieldCheck, ScanText } from "lucide-react";
import type { Offer, ToolStep } from "@/lib/types";
import { Badge, Card } from "@/components/ui";
import { fmtMAD } from "@/lib/utils";

const META: Record<string, { icon: React.ElementType; label: string }> = {
  search_alternatives: { icon: Search, label: "Search alternatives" },
  check_price_drop: { icon: TrendingDown, label: "Check price drop" },
  make_offer: { icon: BadgePercent, label: "Make offer" },
  extract_offer: { icon: ScanText, label: "Extract from screenshot" },
};

const short = (v: unknown): string => {
  if (v == null) return "null";
  if (typeof v === "object") { const s = JSON.stringify(v); return s.length > 40 ? s.slice(0, 38) + "…" : s; }
  return String(v);
};

function Kv({ o }: { o: Record<string, unknown> }) {
  const e = Object.entries(o).slice(0, 5);
  return (
    <div className="flex flex-wrap gap-1">
      {e.map(([k, v]) => <span key={k} className="rounded border border-line bg-bg px-1.5 py-0.5 font-mono text-[10.5px] text-muted"><span className="text-faint">{k}:</span> <span className="text-fg/80">{short(v)}</span></span>)}
    </div>
  );
}

export function ToolTrace({ steps }: { steps: ToolStep[] }) {
  if (!steps.length) return <p className="text-xs text-muted">No tool calls were recorded for this draft.</p>;
  return (
    <ol className="relative space-y-3" data-testid="tool-trace">
      {steps.map((s, i) => {
        const m = META[s.tool] ?? { icon: Wand2, label: s.tool };
        const Ic = m.icon;
        return (
          <motion.li key={i} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.12 }} className="relative flex gap-3" data-testid="tool-step">
            {i < steps.length - 1 && <span className="absolute start-[13px] top-7 h-[calc(100%-4px)] w-px bg-line-strong" />}
            <span className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line-strong bg-raised"><Ic className="h-3.5 w-3.5 text-accent" /></span>
            <div className="min-w-0 flex-1 pb-1">
              <div className="flex items-center gap-2 text-[13px] font-medium"><span className="font-mono text-[12px]">{s.tool}</span><span className="text-xs font-normal text-muted">{m.label}</span></div>
              <div className="mt-1.5 space-y-1"><Kv o={s.input} /><div className="text-[10px] text-faint">returned</div><Kv o={s.output} /></div>
            </div>
          </motion.li>
        );
      })}
    </ol>
  );
}

export function OfferCard({ offer, cap = 12 }: { offer: Offer; cap?: number }) {
  const rooms = Math.max(1, Math.round(offer.total_mad / Math.max(1, offer.nightly_mad * offer.nights)));
  const gross = Math.round(offer.total_mad / (1 - offer.discount_pct_applied / 100));
  const discounted = offer.discount_pct_applied > 0;
  return (
    <Card className="overflow-hidden border-emerald-400/20 bg-gradient-to-b from-emerald-400/[.05] to-transparent" data-testid="offer-card">
      <div className="flex items-start justify-between gap-3 p-4">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-muted">Offer</div>
          <div className="mt-1 text-[15px] font-semibold">{offer.hotel_name}</div>
          <div className="text-xs text-muted">{offer.city} · {offer.nights} nights{rooms > 1 ? ` · ${rooms} rooms` : ""} · {fmtMAD(offer.nightly_mad)} / night</div>
        </div>
        <div className="text-right">
          {discounted && <div className="num text-[11px] text-faint line-through">{fmtMAD(gross)}</div>}
          <div className="num text-xl font-semibold text-accent" data-testid="offer-total">{fmtMAD(offer.total_mad)}</div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-white/[.07] bg-black/20 px-4 py-2.5 text-xs">
        <span className="text-muted">Requested <span className="num text-fg">{offer.discount_pct_requested}%</span></span>
        <span className="text-faint">→</span>
        <span className="text-muted">Applied <span className="num font-semibold text-fg" data-testid="discount-applied">{offer.discount_pct_applied}%</span></span>
        {offer.capped && <Badge tone="warn" data-testid="capped-badge"><ShieldCheck className="h-3 w-3" />capped at {Math.round(offer.discount_pct_applied || cap)}%</Badge>}
      </div>
      {offer.note && <div className="border-t border-line px-4 py-2 text-xs text-muted">{offer.note}</div>}
    </Card>
  );
}
