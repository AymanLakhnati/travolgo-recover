"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Hotel, Loader2, Plus, Sparkles, Trash2, User, Wand2, Zap } from "lucide-react";
import { api } from "@/lib/api";
import type { DstExtractIn, DstExtractOut } from "@/lib/types";
import { Badge, Button } from "@/components/ui";
import { cn } from "@/lib/utils";
import { parseEvidence, SlotGrid } from "./replay";
import { slotLabel } from "./lab-utils";

type Msg = DstExtractIn["history"][number];

const SAMPLES: { label: string; history: Msg[] }[] = [
  { label: "Cheap guesthouse", history: [{ speaker: "USER", text: "I need a cheap guesthouse in the north with free parking for 3 people, 2 nights from Friday." }] },
  { label: "Change of mind", history: [
    { speaker: "USER", text: "Looking for a 4 star hotel in the centre, expensive is fine. It should have wifi." },
    { speaker: "SYSTEM", text: "The University Arms is a 4 star hotel in the centre with free wifi. Shall I book it?" },
    { speaker: "USER", text: "Actually make it the west side instead. Book for 2 people, 3 nights starting Sunday." },
  ] },
  { label: "Don't care", history: [
    { speaker: "USER", text: "I want a moderately priced hotel with free internet." },
    { speaker: "SYSTEM", text: "Do you have a preferred area of town?" },
    { speaker: "USER", text: "The area doesn't matter, but I need parking." },
  ] },
];

export function TryIt() {
  const [history, setHistory] = useState<Msg[]>(SAMPLES[0].history);
  const [out, setOut] = useState<DstExtractOut | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const seq = useRef(0);

  const run = useCallback(async (h: Msg[]) => {
    const clean = h.filter((m) => m.text.trim());
    if (!clean.length || clean[clean.length - 1].speaker !== "USER") { setErr("The last message must be from the user."); return; }
    const id = ++seq.current;
    setBusy(true); setErr(null);
    try {
      const r = await api.dstExtract({ history: clean });
      if (id === seq.current) setOut(r);
    } catch (e) {
      if (id === seq.current) setErr(e instanceof Error ? e.message : "Extraction failed");
    } finally {
      if (id === seq.current) setBusy(false);
    }
  }, []);

  useEffect(() => { run(SAMPLES[0].history); }, [run]);

  const set = (i: number, text: string) => setHistory((h) => h.map((m, j) => (j === i ? { ...m, text } : m)));
  const add = () => setHistory((h) => [...h, { speaker: h[h.length - 1]?.speaker === "USER" ? "SYSTEM" : "USER", text: "" }]);
  const del = (i: number) => setHistory((h) => (h.length > 1 ? h.filter((_, j) => j !== i) : h));
  const live = out?.source === "live";

  return (
    <div className="grid grid-cols-1 gap-5 p-4 sm:p-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]" data-testid="try-it">
      <div className="min-w-0">
        <div className="mb-2.5 flex flex-wrap gap-1.5">
          {SAMPLES.map((s) => (
            <button key={s.label} onClick={() => { setHistory(s.history); run(s.history); }} data-testid="try-sample"
              className="rounded-full border border-white/[.08] bg-white/[.03] px-2.5 py-1 text-[11.5px] text-muted transition-colors hover:border-white/[.16] hover:text-fg">{s.label}</button>
          ))}
        </div>
        <div className="space-y-2">
          {history.map((m, i) => (
            <div key={i} className="group flex items-start gap-2">
              <button onClick={() => setHistory((h) => h.map((x, j) => (j === i ? { ...x, speaker: x.speaker === "USER" ? "SYSTEM" : "USER" } : x)))}
                title="Toggle speaker" className={cn("mt-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full", m.speaker === "USER" ? "bg-sky-400/15 text-sky-300" : "bg-white/[.06] text-muted")}>
                {m.speaker === "USER" ? <User className="h-3.5 w-3.5" /> : <Hotel className="h-3.5 w-3.5" />}
              </button>
              <textarea value={m.text} onChange={(e) => set(i, e.target.value)} rows={2} data-testid="try-input"
                onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) run(history); }}
                placeholder={m.speaker === "USER" ? "Type a hotel request..." : "What the bot replied..."}
                className={cn("min-h-[44px] w-full resize-y rounded-xl border bg-black/25 px-3 py-2 text-[13px] leading-relaxed text-fg outline-none transition-colors placeholder:text-faint focus:border-sky-400/40",
                  m.speaker === "USER" ? "border-white/[.09]" : "border-white/[.05] text-muted")} />
              <button onClick={() => del(i)} aria-label="Remove message" className="mt-2 rounded-md p-1 text-faint opacity-0 transition-opacity hover:text-rose-300 group-hover:opacity-100 focus:opacity-100"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={() => run(history)} disabled={busy} data-testid="try-run">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}Extract booking state
          </Button>
          <Button variant="ghost" size="sm" onClick={add}><Plus className="h-3.5 w-3.5" />Add turn</Button>
          <span className="hidden text-[11px] text-faint sm:inline">Ctrl+Enter to run</span>
        </div>
        {err && <p className="mt-2 text-[12px] text-rose-300" data-testid="try-error">{err}</p>}
      </div>

      <div className="min-w-0">
        <div className="mb-2.5 flex flex-wrap items-center gap-2">
          <span className="text-[12px] font-medium text-fg">Predicted state after the last user turn</span>
          {out && (live
            ? <Badge tone="accent" data-testid="try-source"><Zap className="h-3 w-3" />live Claude</Badge>
            : <Badge tone="neutral" data-testid="try-source">rules only</Badge>)}
        </div>
        <motion.div key={JSON.stringify(out)} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }} className={cn(busy && "opacity-60")}>
          <SlotGrid gold={null} pred={{ rules: out?.rules ?? {}, claude: out?.claude ?? null, hybrid: out?.hybrid ?? null }} testid="try-grid" />
        </motion.div>
        {out?.evidence && Object.keys(out.evidence).length > 0 && (
          <div className="mt-3 space-y-1" data-testid="try-evidence">
            <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Why the rules filled each slot</div>
            {Object.entries(out.evidence).map(([slot, ev]) => {
              const p = parseEvidence(ev);
              return (
                <div key={slot} className="flex gap-2 text-[12px]">
                  <span className="w-[78px] shrink-0 font-medium text-sky-200/90">{slotLabel(slot)}</span>
                  <span className="min-w-0 truncate text-muted">{p.turn != null && <span className="text-faint">turn {p.turn} · </span>}&ldquo;{p.snippet}&rdquo;</span>
                </div>
              );
            })}
          </div>
        )}
        {out && !live && (
          <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-white/[.07] bg-white/[.02] p-3 text-[12px] leading-relaxed text-muted" data-testid="try-unavailable">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
            <span><b className="font-medium text-fg">Claude replay only in the public demo.</b> Live Claude calls are switched off here to keep the demo free, so only the instant rule extractor runs on your text. Claude and Claude + rules results on the 71 real test dialogues are pre-computed above.
              {out.reason && <span className="mt-1 block text-[11px] text-faint" data-testid="try-reason">Server: {out.reason}</span>}</span>
          </div>
        )}
      </div>
    </div>
  );
}
