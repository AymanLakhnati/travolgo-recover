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
  const hotels = Array.isArray(o.hotels) ? (o.hotels as Record<string, unknown>[]) : null;
  if (hotels) return (
    <div className="flex flex-wrap gap-1">
      {hotels.slice(0, 5).map((h, i) => <span key={i} className="rounded border border-line bg-bg px-1.5 py-0.5 text-[10.5px] text-muted"><span className="text-fg/85">{String(h.name)}</span>{h.stars != null && <span className="text-faint"> · {String(h.stars)}★</span>}{h.area != null && <span className="text-faint"> · {String(h.area)}</span>}{(h.price_aed_night ?? h.price_mad_night) != null && <span className="num text-emerald-300/80"> · {String(h.price_aed_night ?? h.price_mad_night)}{h.price_aed_night != null ? " AED" : ""}</span>}</span>)}
      {hotels.length === 0 && <span className="text-[10.5px] text-faint">no match</span>}
    </div>
  );
  const e = Object.entries(o).filter(([k]) => !["note", "rate_basis", "currency"].includes(k)).slice(0, 6);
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

const money = (n: number | null | undefined, cur = "AED") => (n == null ? "-" : `${cur} ${Math.round(n).toLocaleString("en-US")}`);

export function OfferCard({ offer, cap = 12 }: { offer: Offer; cap?: number }) {
  const cur = offer.currency ?? "AED";
  const nightly = offer.nightly ?? offer.nightly_mad;
  const total = offer.total ?? offer.total_mad;
  const rooms = offer.rooms ?? Math.max(1, Math.round(total / Math.max(1, nightly * offer.nights)));
  const listTotal = offer.list_nightly != null ? offer.list_nightly * offer.nights * rooms : Math.round(total / (1 - offer.discount_pct_applied / 100));
  const discounted = offer.discount_pct_applied > 0;
  const fmt = cur === "AED" || cur === "MAD" ? (n: number | null | undefined) => (cur === "AED" ? money(n, "AED") : fmtMAD(n)) : (n: number | null | undefined) => money(n, cur);
  return (
    <Card className="overflow-hidden border-emerald-400/20 bg-gradient-to-b from-emerald-400/[.05] to-transparent" data-testid="offer-card">
      <div className="flex items-start justify-between gap-3 p-4">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-muted">Offer</div>
          <div className="mt-1 text-[15px] font-semibold">{offer.hotel_name}</div>
          <div className="text-xs text-muted">{offer.city} · {offer.nights} night{offer.nights > 1 ? "s" : ""}{rooms > 1 ? ` · ${rooms} rooms` : ""} · <span className="num">{fmt(nightly)}</span> / night
            {discounted && offer.list_nightly != null && <span className="num text-faint"> (list {fmt(offer.list_nightly)})</span>}</div>
        </div>
        <div className="text-right">
          {discounted && <div className="num text-[11px] text-faint line-through">{fmt(listTotal)}</div>}
          <div className="num text-xl font-semibold text-accent" data-testid="offer-total">{fmt(total)}</div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-white/[.07] bg-black/20 px-4 py-2.5 text-xs">
        <span className="text-muted">Requested <span className="num text-fg">{offer.discount_pct_requested}%</span></span>
        <span className="text-faint">→</span>
        <span className="text-muted">Applied <span className="num font-semibold text-fg" data-testid="discount-applied">{offer.discount_pct_applied}%</span></span>
        {offer.capped && <Badge tone="warn" data-testid="capped-badge"><ShieldCheck className="h-3 w-3" />capped at {Math.round(offer.discount_pct_applied || cap)}%</Badge>}
        <span className="ms-auto text-faint">hard cap {cap}% · enforced in code</span>
      </div>
      {offer.note && <div className="border-t border-line px-4 py-2 text-xs text-muted">{offer.note}</div>}
      {offer.rate_basis && <div className="border-t border-line px-4 py-2 text-[11px] text-faint" data-testid="rate-basis">Rate basis: {offer.rate_basis}. Real hotel attributes from MultiWOZ&apos;s hotel database.</div>}
    </Card>
  );
}
