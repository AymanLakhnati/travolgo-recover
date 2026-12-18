"use client";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronLeft, ChevronRight, Hotel, User, X } from "lucide-react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import type { DstDialogueRow, DstTurn, SlotState } from "@/lib/types";
import { Badge, Button, ErrorState, Skeleton } from "@/components/ui";
import { cn } from "@/lib/utils";
import { cellState, METHOD, methodName, show, SLOT_ORDER, slotLabel } from "./lab-utils";

const GRID_METHODS = ["rules", "claude", "hybrid"];

/** Backend evidence looks like `turn 2: "...4 stars and something expensive."`; mocks use a bare span. */
export function parseEvidence(raw: string): { turn: number | null; snippet: string } {
  const m = raw.match(/^\s*turn\s+(\d+)\s*:\s*"?(.*?)"?\s*$/i);
  const body = (m ? m[2] : raw).replace(/^(\.\.\.|…)\s*/, "").replace(/\s*(\.\.\.|…)$/, "").trim();
  return { turn: m ? Number(m[1]) : null, snippet: body };
}

/** Highlight rule-evidence spans from this turn inside the user text; overlapping spans merge and keep every slot label. */
export function EvidenceText({ text, evidence, turnId, active, onHover }: { text: string; evidence: Record<string, string> | null; turnId?: number; active?: string | null; onHover?: (s: string | null) => void }) {
  const parts = useMemo(() => {
    const raw: { start: number; end: number; slots: string[] }[] = [];
    const low = text.toLowerCase();
    Object.entries(evidence ?? {}).forEach(([slot, ev]) => {
      if (!ev) return;
      const { turn, snippet } = parseEvidence(ev);
      if (turn != null && turnId != null && turn !== turnId) return;
      const i = snippet ? low.indexOf(snippet.toLowerCase()) : -1;
      if (i >= 0) raw.push({ start: i, end: i + snippet.length, slots: [slot] });
    });
    raw.sort((a, b) => a.start - b.start);
    const spans: typeof raw = [];
    raw.forEach((r) => {
      const last = spans[spans.length - 1];
      if (last && r.start < last.end) { last.end = Math.max(last.end, r.end); last.slots.push(...r.slots); }
      else spans.push({ ...r, slots: [...r.slots] });
    });
    const out: { t: string; slots?: string[] }[] = [];
    let at = 0;
    spans.forEach((s) => { if (s.start > at) out.push({ t: text.slice(at, s.start) }); out.push({ t: text.slice(s.start, s.end), slots: s.slots }); at = s.end; });
    if (at < text.length) out.push({ t: text.slice(at) });
    return out;
  }, [text, evidence, turnId]);
  return (
    <>
      {parts.map((p, i) => p.slots ? (
        <mark key={i} data-testid="evidence-span" data-slot={p.slots.join(" ")} onMouseEnter={() => onHover?.(p.slots![0])} onMouseLeave={() => onHover?.(null)}
          className={cn("relative rounded px-0.5 text-inherit transition-colors", active && p.slots.includes(active) ? "bg-sky-400/40 ring-1 ring-sky-300/70" : "bg-sky-400/20 ring-1 ring-sky-400/25")}>
          {p.t}<sup className="ms-0.5 text-[9px] font-semibold uppercase tracking-wide text-sky-200/90">{p.slots.map(slotLabel).join(" · ")}</sup>
        </mark>
      ) : <span key={i}>{p.t}</span>)}
    </>
  );
}

/** Slots the rules carried over from earlier turns, with the snippet they came from. */
export function CarriedEvidence({ evidence, turnId, active, onHover }: { evidence: Record<string, string> | null; turnId?: number; active?: string | null; onHover?: (s: string | null) => void }) {
  const items = Object.entries(evidence ?? {}).map(([slot, ev]) => ({ slot, ...parseEvidence(ev) })).filter((e) => e.turn != null && e.turn !== turnId);
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px]" data-testid="carried-evidence">
      <span className="text-faint">Remembered from earlier turns:</span>
      {items.map((e) => (
        <span key={e.slot} title={`turn ${e.turn}: "${e.snippet}"`} onMouseEnter={() => onHover?.(e.slot)} onMouseLeave={() => onHover?.(null)}
          className={cn("max-w-full truncate rounded-md border px-1.5 py-0.5", active === e.slot ? "border-sky-300/50 bg-sky-400/15 text-sky-100" : "border-white/[.08] bg-white/[.03] text-muted")}>
          <b className="font-semibold text-sky-200/90">{slotLabel(e.slot)}</b> · turn {e.turn}
        </span>
      ))}
    </div>
  );
}

const CELL = {
  ok: "border-emerald-400/20 bg-emerald-400/[.07] text-emerald-100",
  empty: "border-white/[.04] bg-transparent text-faint",
  miss: "border-amber-400/40 bg-amber-400/10 text-amber-200",
  overfill: "border-rose-400/40 bg-rose-400/10 text-rose-200",
  wrong: "border-rose-400/40 bg-rose-400/10 text-rose-200",
} as const;
const CELL_LABEL = { ok: "correct", empty: "", miss: "missed", overfill: "over-filled", wrong: "wrong value" } as const;

export function SlotGrid({ gold, pred, methods = GRID_METHODS, active, onHover, testid = "slot-grid" }: { gold: SlotState | null; pred: Record<string, SlotState | null>; methods?: string[]; active?: string | null; onHover?: (s: string | null) => void; testid?: string }) {
  const cols = [...(gold ? ["gold"] : []), ...methods];
  return (
    <div className="overflow-x-auto" data-testid={testid}>
      <table className="w-full min-w-[520px] border-separate border-spacing-[3px] text-[12px]">
        <thead>
          <tr className="text-[10.5px] uppercase tracking-[0.08em] text-muted">
            <th className="w-[96px] text-left font-semibold">Slot</th>
            {cols.map((c) => (
              <th key={c} className="text-left font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  {c === "gold" ? <span className="h-1.5 w-1.5 rounded-full bg-amber-200" /> : <span className={cn("h-1.5 w-1.5 rounded-full", METHOD[c]?.dot)} />}
                  {c === "gold" ? "Gold" : methodName(c)}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {SLOT_ORDER.map((slot) => (
            <tr key={slot} onMouseEnter={() => onHover?.(slot)} onMouseLeave={() => onHover?.(null)} className={cn("transition-opacity", active && active !== slot && "opacity-50")}>
              <td className={cn("whitespace-nowrap pe-2 text-muted", active === slot && "text-sky-200")}>{slotLabel(slot)}</td>
              {gold && <td className="rounded-md border border-amber-200/10 bg-amber-200/[.04] px-2 py-1.5 font-medium text-amber-50">{show(gold[slot]) || <span className="text-faint">-</span>}</td>}
              {methods.map((m) => {
                const p = pred[m];
                if (!p) return <td key={m} className="rounded-md border border-dashed border-white/[.06] px-2 py-1.5 text-faint">n/a</td>;
                const st = gold ? cellState(gold[slot], p[slot]) : show(p[slot]) ? "ok" : "empty";
                const v = show(p[slot]);
                return (
                  <td key={m} data-state={st} title={gold && st !== "empty" ? CELL_LABEL[st] : undefined}
                    className={cn("rounded-md border px-2 py-1.5", gold ? CELL[st] : v ? "border-white/[.08] bg-white/[.04] text-fg" : CELL.empty)}>
                    <span className="flex items-center justify-between gap-1.5">
                      <span className={cn("truncate", !v && "text-faint")}>{v || (st === "miss" ? "(empty)" : "-")}</span>
                      {gold && st === "ok" && <Check className="h-3 w-3 shrink-0 text-emerald-300/80" />}
                      {gold && (st === "wrong" || st === "overfill" || st === "miss") && <X className="h-3 w-3 shrink-0 opacity-80" />}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TurnView({ turn, idx, total }: { turn: DstTurn; idx: number; total: number }) {
  const [hover, setHover] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <div className="space-y-2.5 rounded-xl border border-white/[.06] bg-black/20 p-3.5" data-testid="turn-text">
        {turn.system_before && (
          <div className="flex gap-2.5">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/[.06]"><Hotel className="h-3.5 w-3.5 text-muted" /></span>
            <p className="text-[13px] leading-relaxed text-muted"><span className="me-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-faint">System</span>{turn.system_before}</p>
          </div>
        )}
        <div className="flex gap-2.5">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-400/15"><User className="h-3.5 w-3.5 text-sky-300" /></span>
          <p className="text-[14px] leading-relaxed text-fg"><span className="me-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-sky-300/80">User · turn {idx + 1}/{total}</span>
            <EvidenceText text={turn.user} evidence={turn.evidence} turnId={turn.turn_id} active={hover} onHover={setHover} />
          </p>
        </div>
        <div className="ps-8"><CarriedEvidence evidence={turn.evidence} turnId={turn.turn_id} active={hover} onHover={setHover} /></div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5" data-testid="joint-row">
        <span className="me-1 text-[11px] text-muted">All 10 slots right?</span>
        {["rules", "qwen", "claude", "hybrid", "opus"].filter((m) => m in (turn.joint_ok ?? {})).map((m) => (
          <span key={m} data-testid={`joint-${m}`} data-ok={turn.joint_ok[m] ? "1" : "0"}
            className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium", turn.joint_ok[m] ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200" : "border-rose-400/30 bg-rose-400/10 text-rose-200")}>
            {turn.joint_ok[m] ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}{methodName(m)}
          </span>
        ))}
      </div>
      <SlotGrid gold={turn.gold} pred={turn.pred} methods={"opus" in (turn.pred ?? {}) ? [...GRID_METHODS, "opus"] : GRID_METHODS} active={hover} onHover={setHover} />
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-emerald-400/30 bg-emerald-400/10" />matches gold</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-amber-400/40 bg-amber-400/10" />missed</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-rose-400/40 bg-rose-400/10" />wrong or over-filled</span>
        <span className="flex items-center gap-1.5"><mark className="rounded bg-sky-400/20 px-1 text-sky-100 ring-1 ring-sky-400/25">span</mark>rule evidence</span>
      </div>
    </div>
  );
}

function DialogueList({ rows, sel, onSel }: { rows: DstDialogueRow[]; sel: string | null; onSel: (id: string) => void }) {
  const [sort, setSort] = useState<"gap" | "id">("gap");
  const sorted = useMemo(() => {
    const r = rows.slice();
    if (sort === "gap") r.sort((a, b) => ((b.correct.hybrid ?? 0) - (b.correct.rules ?? 0)) - ((a.correct.hybrid ?? 0) - (a.correct.rules ?? 0)) || b.n_turns - a.n_turns);
    else r.sort((a, b) => a.dialogue_id.localeCompare(b.dialogue_id));
    return r;
  }, [rows, sort]);
  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex items-center justify-between px-1 pb-2 text-[11px] text-muted">
        <span>{rows.length} test dialogues</span>
        <button onClick={() => setSort(sort === "gap" ? "id" : "gap")} className="hover:text-fg" data-testid="dlg-sort">sort: {sort === "gap" ? "biggest Claude gain" : "id"}</button>
      </div>
      <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 lg:max-h-[560px] lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden" data-testid="dlg-list">
        {sorted.map((d) => {
          const on = d.dialogue_id === sel;
          return (
            <button key={d.dialogue_id} onClick={() => onSel(d.dialogue_id)} data-testid="dlg-row" data-id={d.dialogue_id}
              className={cn("w-[200px] shrink-0 rounded-xl border px-3 py-2 text-left transition-colors lg:w-full", on ? "border-sky-400/35 bg-sky-400/[.07]" : "border-white/[.06] bg-white/[.02] hover:border-white/[.12]")}>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-[12px] text-fg">{d.dialogue_id.replace(/\.json$/, "")}</span>
                <span className="shrink-0 text-[10.5px] text-muted">{d.n_turns} turns</span>
              </div>
              <div className="mt-1.5 flex gap-2.5 text-[11px]">
                {["rules", "claude", "hybrid", "opus"].filter((m) => m in d.correct).map((m) => (
                  <span key={m} className="flex items-center gap-1 text-muted" title={`${methodName(m)}: ${d.correct[m]}/${d.n_turns} turns fully right`}>
                    <span className={cn("h-1.5 w-1.5 rounded-full", METHOD[m].dot)} /><span className="num">{d.correct[m]}/{d.n_turns}</span>
                  </span>
                ))}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DialogueReplay() {
  const list = useAsync(() => api.dstDialogues(), []);
  const [sel, setSel] = useState<string | null>(null);
  const [ti, setTi] = useState(0);
  useEffect(() => {
    if (!sel && list.data?.length) {
      const best = list.data.slice().sort((a, b) => ((b.correct.hybrid ?? 0) - (b.correct.rules ?? 0)) - ((a.correct.hybrid ?? 0) - (a.correct.rules ?? 0)) || b.n_turns - a.n_turns)[0];
      setSel(best.dialogue_id);
    }
  }, [list.data, sel]);
  const dlg = useAsync(() => (sel ? api.dstDialogue(sel) : new Promise<never>(() => {})), [sel]);
  useEffect(() => setTi(0), [sel]);
  const turns = dlg.data?.dialogue_id === sel ? dlg.data.turns : null;
  const turn = turns?.[Math.min(ti, turns.length - 1)];

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!turns || (e.target as HTMLElement)?.closest("input,textarea")) return;
      if (e.key === "ArrowRight" || e.key === "j") setTi((i) => Math.min(turns.length - 1, i + 1));
      if (e.key === "ArrowLeft" || e.key === "k") setTi((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [turns]);

  if (list.error) return <ErrorState error={list.error} onRetry={list.reload} title="Couldn't load the test dialogues" />;
  return (
    <div className="grid grid-cols-1 gap-4 p-4 sm:p-5 lg:grid-cols-[230px_minmax(0,1fr)]" data-testid="replay">
      {list.data ? <DialogueList rows={list.data} sel={sel} onSel={setSel} /> : <Skeleton className="h-40 lg:h-[480px]" />}
      <div className="min-w-0">
        {!turns || !turn ? <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-72" /></div> : (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => setTi(Math.max(0, ti - 1))} disabled={ti === 0} aria-label="Previous turn" data-testid="turn-prev"><ChevronLeft className="h-4 w-4" /></Button>
              <div className="flex min-w-0 flex-1 items-center gap-1" data-testid="turn-dots">
                {turns.map((t, i) => {
                  const ok = t.joint_ok?.hybrid ?? t.joint_ok?.claude;
                  return (
                    <button key={i} onClick={() => setTi(i)} aria-label={`Turn ${i + 1}`} title={`Turn ${i + 1}: Claude + rules ${ok ? "all right" : "has errors"}`}
                      className={cn("h-2 min-w-[10px] flex-1 rounded-full transition-all", i === ti ? "h-2.5 ring-2 ring-white/40" : "opacity-70 hover:opacity-100", ok ? "bg-emerald-400/70" : "bg-rose-400/70")} />
                  );
                })}
              </div>
              <Button size="sm" onClick={() => setTi(Math.min(turns.length - 1, ti + 1))} disabled={ti === turns.length - 1} aria-label="Next turn" data-testid="turn-next"><ChevronRight className="h-4 w-4" /></Button>
              <Badge tone="neutral" className="hidden sm:inline-flex font-mono">{sel?.replace(/\.json$/, "")}</Badge>
            </div>
            <AnimatePresence mode="wait">
              <motion.div key={`${sel}-${ti}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }}>
                <TurnView turn={turn} idx={ti} total={turns.length} />
              </motion.div>
            </AnimatePresence>
            <p className="mt-3 hidden text-[11px] text-faint sm:block">Tip: use <kbd className="rounded border border-white/10 px-1">←</kbd> <kbd className="rounded border border-white/10 px-1">→</kbd> to step through turns. Hover a slot or a highlighted span to link them.</p>
          </>
        )}
      </div>
    </div>
  );
}
