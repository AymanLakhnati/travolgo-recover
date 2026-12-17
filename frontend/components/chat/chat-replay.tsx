"use client";
import { Fragment, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { CheckCheck, ListChecks, MapPinOff } from "lucide-react";
import type { MessageOut } from "@/lib/types";
import { cn, dayKey, fmtDay, fmtTime, hasArabic } from "@/lib/utils";

export function Highlighted({ text, quote }: { text: string; quote?: string | null }) {
  if (!quote) return <>{text}</>;
  let i = text.indexOf(quote);
  let len = quote.length;
  if (i < 0) { i = text.toLowerCase().indexOf(quote.toLowerCase()); }
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark data-testid="evidence-quote" className="rounded-[3px] bg-amber-300/25 px-0.5 text-amber-100 underline decoration-amber-300/60 decoration-2 underline-offset-2">{text.slice(i, i + len)}</mark>
      {text.slice(i + len)}
    </>
  );
}

export function Bubble({ m, quote, isDrop, animate = true, delay = 0, highlighted, flagged }: { m: MessageOut; quote?: string | null; isDrop?: boolean; animate?: boolean; delay?: number; highlighted?: boolean; flagged?: boolean }) {
  const out = m.sender === "bot";
  const rtl = hasArabic(m.text);
  return (
    <motion.div
      initial={animate ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay }}
      className={cn("flex w-full", out ? "justify-end" : "justify-start")}
    >
      <div className={cn("flex max-w-[86%] flex-col sm:max-w-[78%]", out ? "items-end" : "items-start")} data-idx={m.idx}>
        {(highlighted || flagged) && (
          <span className={cn("mb-1 inline-flex items-center gap-1 rounded-full border px-1.5 py-px text-[10px] font-medium transition-colors", highlighted ? "border-sky-400/50 bg-sky-400/15 text-sky-200" : "border-white/10 bg-black/30 text-white/50")} data-testid={highlighted ? "flag-highlight" : undefined}>
            <ListChecks className="h-2.5 w-2.5" />Rules flag · turn {m.idx}
          </span>
        )}
        <div
          data-testid={isDrop ? "drop-bubble" : "bubble"} data-sender={m.sender} data-rtl={rtl ? "1" : "0"} dir="auto"
          className={cn(
            "relative rounded-2xl px-3 py-2 text-[14px] leading-relaxed shadow-sm",
            out ? "rounded-tr-sm bg-wa-out text-[#e9edef]" : "rounded-tl-sm bg-wa-in text-[#e9edef]",
            rtl && "font-arabic text-[15px]",
            isDrop && !highlighted && "outline outline-2 outline-offset-2 outline-rose-400/90 animate-pulseRing",
            highlighted && "outline outline-2 outline-offset-2 outline-sky-400/90 animate-flagPulse",
          )}
        >
          <span className="whitespace-pre-wrap break-words"><Highlighted text={m.text} quote={quote} /></span>
          <span dir="ltr" className={cn("float-right ms-3 mt-1.5 inline-flex items-center gap-0.5 text-[10.5px] text-white/50")}>
            {fmtTime(m.ts)}{out && <CheckCheck className="h-3 w-3 text-sky-300/80" />}
          </span>
        </div>
      </div>
    </motion.div>
  );
}

export function DropMarker() {
  return (
    <motion.div data-testid="drop-marker" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3, duration: 0.25 }}
      className="my-1 flex items-center gap-3">
      <span className="h-px flex-1 bg-gradient-to-r from-transparent to-rose-400/60" />
      <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/10 px-3 py-1 text-xs font-medium text-rose-300 shadow-[0_0_20px_rgba(244,63,94,.25)]">
        <MapPinOff className="h-3.5 w-3.5" />Customer lost here
      </span>
      <span className="h-px flex-1 bg-gradient-to-l from-transparent to-rose-400/60" />
    </motion.div>
  );
}

export function ChatReplay({ messages, dropTurn, quote, className, highlightTurn, flagTurns }: { messages: MessageOut[]; dropTurn?: number | null; quote?: string | null; className?: string; highlightTurn?: number | null; flagTurns?: number[] }) {
  const ref = useRef<HTMLDivElement>(null);
  // Scroll only the chat container (never the window) so the page header stays put.
  const scrollTo = (el: Element | null | undefined, smooth: boolean) => {
    const box = ref.current;
    if (!box || !(el instanceof HTMLElement)) return;
    const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - box.clientHeight / 2 + el.offsetHeight / 2;
    box.scrollTo({ top: Math.max(0, top), behavior: smooth ? "smooth" : "auto" });
  };
  useEffect(() => {
    const t = setTimeout(() => scrollTo(ref.current?.querySelector("[data-testid=drop-marker]"), true), 350);
    return () => clearTimeout(t);
  }, [dropTurn, messages.length]);
  useEffect(() => {
    if (highlightTurn == null) return;
    scrollTo(ref.current?.querySelector(`[data-idx="${highlightTurn}"]`), true);
  }, [highlightTurn]);
  let last = "";
  return (
    <div ref={ref} className={cn("wa-pattern relative flex flex-col gap-1.5 overflow-y-auto rounded-2xl border border-white/[.07] p-3 sm:p-4", className)} data-testid="chat-replay">
      {messages.map((m, i) => {
        const dk = dayKey(m.ts); const newDay = dk !== last; last = dk;
        const isDrop = dropTurn != null && m.idx === dropTurn;
        return (
          <Fragment key={m.idx}>
            {newDay && (
              <div className="my-2 flex justify-center" data-testid="day-sep">
                <span className="rounded-md bg-[#182229] px-2.5 py-1 text-[11px] font-medium uppercase tracking-wide text-[#8696a0] shadow">{fmtDay(m.ts)}</span>
              </div>
            )}
            <Bubble m={m} quote={quote} isDrop={isDrop} delay={Math.min(i * 0.03, 0.3)} highlighted={highlightTurn === m.idx} flagged={flagTurns?.includes(m.idx)} />
            {isDrop && <DropMarker />}
          </Fragment>
        );
      })}
    </div>
  );
}
