"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, ArrowUpRight, Check, Loader2, RotateCcw, Radio } from "lucide-react";
import { api } from "@/lib/api";
import { openLiveStream } from "@/lib/sse";
import type { AutopsyOut, MessageOut } from "@/lib/types";
import { Button, Sheet } from "@/components/ui";
import { Bubble, DropMarker } from "@/components/chat/chat-replay";
import { AutopsyCard } from "@/components/chat/autopsy-card";
import { cn } from "@/lib/utils";

type Phase = "idle" | "starting" | "chat" | "autopsy" | "done" | "error";

export function LivePanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [convId, setConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<MessageOut[]>([]);
  const [steps, setSteps] = useState<string[]>([]);
  const [autopsy, setAutopsy] = useState<AutopsyOut | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const closeRef = useRef<(() => void) | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const reset = () => { setMessages([]); setSteps([]); setAutopsy(null); setErr(null); setConvId(null); };

  const start = useCallback(async () => {
    closeRef.current?.(); reset(); setPhase("starting");
    try {
      const { conv_id } = await api.liveStart();
      setConvId(conv_id); setPhase("chat");
      closeRef.current = openLiveStream(conv_id, (ev) => {
        if (ev.type === "message") setMessages((p) => (p.some((m) => m.idx === ev.data.idx) ? p : [...p, ev.data]));
        else if (ev.type === "step") { setPhase("autopsy"); setSteps((p) => (p[ev.data.i] !== undefined ? p : [...p, ev.data.text])); }
        else if (ev.type === "autopsy") setAutopsy(ev.data);
        else if (ev.type === "done") setPhase("done");
        else if (ev.type === "error") { setErr(ev.data.message); setPhase((p) => (p === "done" ? p : "error")); }
      });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not start a live chat"); setPhase("error");
    }
  }, []);

  useEffect(() => {
    if (open) start(); else { closeRef.current?.(); setPhase("idle"); }
    return () => closeRef.current?.();
  }, [open, start]);

  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" }); }, [messages.length, steps.length, autopsy]);

  const streaming = phase === "chat" || phase === "autopsy" || phase === "starting";
  return (
    <Sheet open={open} onClose={onClose} width={560} title={
      <span className="flex items-center gap-2"><Radio className="h-4 w-4 text-accent" />Live autopsy · real dialogue
        {streaming && <span className="flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[11px] text-emerald-300"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />streaming</span>}
      </span>}>
      <div ref={scroller} className="h-full overflow-y-auto px-3 py-4 sm:px-5 sm:py-5" data-testid="live-panel">
        {phase === "starting" && <div className="flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" />Picking a real not-booked MultiWOZ dialogue...</div>}

        <div className="wa-pattern flex flex-col gap-1.5 rounded-xl border border-line p-4" data-testid="live-chat" hidden={messages.length === 0}>
          {messages.map((m) => (
            <div key={m.idx}>
              <Bubble m={m} isDrop={autopsy?.drop_turn === m.idx} quote={autopsy?.evidence_quote} />
              {autopsy?.drop_turn === m.idx && <div className="mt-1.5"><DropMarker /></div>}
            </div>
          ))}
          {phase === "chat" && <div className="mt-1 flex gap-1 px-1" aria-label="typing">{[0, 1, 2].map((i) => <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-[#8696a0]" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1.1, delay: i * 0.18 }} />)}</div>}
        </div>

        {steps.length > 0 && (
          <div className="mt-6" data-testid="live-timeline">
            <div className="mb-3 text-[11px] font-medium uppercase tracking-wider text-muted">Live autopsy</div>
            <ol className="relative space-y-3 border-s border-line-strong ps-5">
              {steps.map((s, i) => {
                const active = i === steps.length - 1 && !autopsy && phase !== "error";
                return (
                  <motion.li key={i} data-testid="live-step" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className="relative text-[13px]">
                    <span className={cn("absolute -start-[29px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full border", active ? "border-emerald-400 bg-bg" : "border-emerald-400/50 bg-emerald-400/15")}>
                      {active ? <Loader2 className="h-2.5 w-2.5 animate-spin text-emerald-300" /> : <Check className="h-2.5 w-2.5 text-emerald-300" />}
                    </span>
                    <span className={active ? "shimmer-text" : "text-fg/85"}>{s}</span>
                  </motion.li>
                );
              })}
            </ol>
          </div>
        )}

        <AnimatePresence>
          {autopsy && (
            <motion.div key="a" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="mt-6 rounded-xl border border-emerald-400/25 bg-surface p-4 shadow-[0_0_40px_-12px_rgba(52,211,153,.35)]" data-testid="live-autopsy">
              <AutopsyCard a={autopsy} compact assumed />
              {convId != null && (
                <Link href={`/conversations/${convId}`} onClick={onClose} data-testid="view-in-explorer" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
                  View in explorer <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {phase === "error" && (
          <div className="mt-4 rounded-xl border border-rose-400/30 bg-rose-500/5 p-4" data-testid="live-error">
            <div className="flex items-center gap-2 text-sm font-medium text-rose-300"><AlertTriangle className="h-4 w-4" />Live stream failed</div>
            <p className="mt-1 text-xs text-muted">{err}. Check that the backend is running, then retry.</p>
          </div>
        )}

        {(phase === "done" || phase === "error") && (
          <Button className="mt-5" onClick={start} data-testid="live-again"><RotateCcw className="h-3.5 w-3.5" />Simulate another</Button>
        )}
      </div>
    </Sheet>
  );
}
