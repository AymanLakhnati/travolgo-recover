"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Compass, CornerDownLeft, Database, FlaskConical, Globe2, Info, LayoutDashboard, MessageCircle, MessagesSquare, Radio, Search, Send, Tag, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";
import { useDataset } from "./dataset";

interface Item { id: string; label: string; hint?: string; group: string; icon: React.ElementType; run: () => void; keywords?: string }

export function CommandPalette({ open, onClose, startTour, openLive }: { open: boolean; onClose: () => void; startTour: () => void; openLive: () => void }) {
  const router = useRouter();
  const { dataset, setDataset } = useDataset();
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => { if (open) { setQ(""); setI(0); setTimeout(() => input.current?.focus(), 30); } }, [open]);

  const items = useMemo<Item[]>(() => {
    const go = (href: string) => () => router.push(href);
    const base: Item[] = [
      { id: "tour", group: "Actions", label: "Take the 60-second tour", icon: Compass, run: startTour, keywords: "guide walkthrough demo" },
      { id: "live", group: "Actions", label: "Simulate a new live chat", icon: Radio, run: openLive, keywords: "stream autopsy sse" },
      { id: "p-overview", group: "Pages", label: "Overview", hint: "Revenue, pipeline, eval", icon: LayoutDashboard, run: go("/"), keywords: "home dashboard" },
      { id: "p-conv", group: "Pages", label: "Conversations", hint: "Explorer", icon: MessagesSquare, run: go("/conversations"), keywords: "chats list" },
      { id: "p-winback", group: "Pages", label: "Win-back inbox", hint: "Agent drafts", icon: Send, run: go("/winback"), keywords: "drafts offers" },
      { id: "p-price", group: "Pages", label: "Beat this price", hint: "Claude vision", icon: Tag, run: go("/price"), keywords: "screenshot competitor" },
      { id: "p-coach", group: "Pages", label: "Bot coach", hint: "Prompt patches", icon: Wrench, run: go("/coach"), keywords: "clusters patch" },
      { id: "p-lab", group: "Pages", label: "Booking-state lab", hint: "Real MultiWOZ dialogues", icon: FlaskConical, run: go("/lab"), keywords: "dst multiwoz slots accuracy jga real data eval" },
      { id: "p-about", group: "Pages", label: "About this prototype", hint: "Architecture, caveats", icon: Info, run: go("/about"), keywords: "readme info architecture" },
      dataset === "multiwoz"
        ? { id: "ds-syn", group: "Actions", label: "Switch to synthetic WhatsApp chats", icon: Database, run: () => setDataset("synthetic"), keywords: "dataset data synthetic" }
        : { id: "ds-mw", group: "Actions", label: "Switch to real MultiWOZ hotel dialogues", icon: Globe2, run: () => setDataset("multiwoz"), keywords: "dataset data real multiwoz cambridge" },
      { id: "c-143", group: "Conversations", label: "Chat #143", hint: "Darija · price too high", icon: MessageCircle, run: go("/conversations/143") },
      { id: "c-5", group: "Conversations", label: "Chat #5", hint: "English · payment friction", icon: MessageCircle, run: go("/conversations/5") },
    ];
    const n = q.trim().replace(/^#/, "");
    const id = /^\d{1,5}$/.test(n) ? Number(n) : null;
    const t = q.trim().toLowerCase();
    const filtered = t ? base.filter((x) => `${x.label} ${x.hint ?? ""} ${x.keywords ?? ""}`.toLowerCase().includes(t)) : base;
    return id != null
      ? [{ id: `open-${id}`, group: "Conversations", label: `Open conversation #${id}`, icon: MessageCircle, run: go(`/conversations/${id}`) }, ...filtered.filter((x) => !x.id.startsWith("c-"))]
      : filtered;
  }, [q, router, startTour, openLive, dataset, setDataset]);

  useEffect(() => { setI(0); }, [q]);
  useEffect(() => { list.current?.querySelector(`[data-idx="${i}"]`)?.scrollIntoView({ block: "nearest" }); }, [i]);

  const choose = (it?: Item) => { if (!it) return; onClose(); setTimeout(it.run, 10); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(items.length - 1, x + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); choose(items[i]); }
    else if (e.key === "Escape") { e.preventDefault(); onClose(); }
  };

  let lastGroup = "";
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80]" data-testid="palette">
          <motion.div className="absolute inset-0 bg-black/60 backdrop-blur-[3px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div role="dialog" aria-label="Command palette" initial={{ opacity: 0, y: -10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.98 }} transition={{ duration: 0.16 }}
            className="glass-strong relative mx-auto mt-[12vh] w-[calc(100%-24px)] max-w-[560px] overflow-hidden rounded-2xl border border-white/10 shadow-[0_30px_90px_-20px_rgba(0,0,0,.95)]">
            <div className="flex items-center gap-3 border-b border-white/[.07] px-4">
              <Search className="h-4 w-4 shrink-0 text-muted" />
              <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} data-testid="palette-input"
                placeholder="Search pages, actions, or type a chat id (e.g. 143)" className="h-12 w-full bg-transparent text-[14px] text-fg placeholder:text-faint focus:outline-none" />
              <kbd className="hidden rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-muted sm:block">Esc</kbd>
            </div>
            <div ref={list} className="max-h-[52vh] overflow-y-auto p-1.5">
              {items.length === 0 && <p className="px-3 py-8 text-center text-sm text-muted">No matches. Try a page name or a chat id.</p>}
              {items.map((it, k) => {
                const head = it.group !== lastGroup; lastGroup = it.group;
                return (
                  <div key={it.id}>
                    {head && <div className="px-2.5 pb-1 pt-2.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-faint">{it.group}</div>}
                    <button data-idx={k} data-testid="palette-item" onMouseMove={() => setI(k)} onClick={() => choose(it)}
                      className={cn("flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-start text-[13.5px] transition-colors", k === i ? "bg-white/[.07] text-fg" : "text-fg/85")}>
                      <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-md border", k === i ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" : "border-white/[.08] bg-white/[.03] text-muted")}><it.icon className="h-3.5 w-3.5" /></span>
                      <span className="flex-1 truncate">{it.label}</span>
                      {it.hint && <span className="hidden truncate text-xs text-faint sm:inline">{it.hint}</span>}
                      {k === i && <CornerDownLeft className="h-3.5 w-3.5 text-muted" />}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-3 border-t border-white/[.07] px-4 py-2 text-[11px] text-faint">
              <span>↑↓ navigate</span><span>↵ open</span><span className="ms-auto">TravolGo Recover</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
