"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Compass, X } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

interface Step {
  path?: string;           // route for this step (undefined = stay)
  target?: string | string[];   // data-testid(s) to spotlight: the first one present wins (pages owned by others may change)
  title: string;
  body: string;
  run?: "click-flag" | "open-live";
}

/** A real not-booked MultiWOZ dialogue with a clear story: 4 stars, wifi and parking asked for, never confirmed. */
export const TOUR_CHAT = 5063;

export const TOUR_STEPS: Step[] = [
  { path: "/", target: "hero", title: "132 real dialogues, 42 never booked", body: "Real MultiWOZ 2.2 hotel-booking dialogues from Cambridge. Claude + rules explain every one that ended without a booking and put a value on it in AED (assumed nightly rate, since the data has no prices)." },
  { path: `/conversations/${TOUR_CHAT}`, target: "autopsy-card", title: "Every lost dialogue gets an autopsy", body: "Claude Opus finds the turn where the customer was lost, the root cause and a verbatim quote, which code then checks against the dialogue. Here: the customer asked for 4 stars, wifi and parking, and the bot never confirmed them." },
  { path: `/conversations/${TOUR_CHAT}`, target: "signals-panel", title: "Claude + rules, side by side", body: "A deterministic rules engine flags the same dialogue for free, in milliseconds. Flags jump to their turn; when rules and Claude disagree, a human decides.", run: "click-flag" },
  { path: "/lab", target: ["jga-chart", "lab-hero"], title: "Measured against gold labels", body: "The Booking-state lab tracks 10 hotel slots after every user turn on 399 real test turns: the assessment's rules and local Qwen next to Claude and Claude + rules, with 95% confidence intervals." },
  { path: "/lab", target: ["replay", "try-card"], title: "Replay a real dialogue turn by turn", body: "Step through a dialogue and watch each method's booking state against the gold state. Green is right, red is wrong." },
  { path: "/winback", target: ["winback-phone", "winback-draft", "phone-frame", "lead-list"], title: "An agent drafts the win-back", body: "For each not-booked dialogue an agent builds an offer with tools, priced in AED, with the discount cap enforced in code. A human edits, approves and sends it." },
  { title: "Watch a live autopsy", body: "A real not-booked dialogue streams in, then the rules flag it and Claude reasons through the autopsy step by step.", run: "open-live" },
];

const Ctx = createContext<{ start: () => void; active: boolean }>({ start: () => {}, active: false });
export const useTour = () => useContext(Ctx);

const OFFER_KEY = "tg-tour-offered";

function waitFor(sel: string, ms = 6000): Promise<HTMLElement | null> {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const tick = () => {
      const el = document.querySelector<HTMLElement>(sel);
      if (el) return resolve(el);
      if (Date.now() - t0 > ms) return resolve(null);
      setTimeout(tick, 120);
    };
    tick();
  });
}

export function TourProvider({ children, openLive, closeLive }: { children: React.ReactNode; openLive: () => void; closeLive: () => void }) {
  const router = useRouter();
  const path = usePathname();
  const { toast } = useToast();
  const [step, setStep] = useState<number | null>(null);
  const ranFor = useRef<number | null>(null);
  const active = step !== null;

  const start = useCallback(() => { ranFor.current = null; setStep(0); }, []);
  const exit = useCallback(() => setStep(null), []);
  const next = useCallback(() => setStep((s) => (s === null ? s : s + 1 >= TOUR_STEPS.length ? null : s + 1)), []);
  const back = useCallback(() => setStep((s) => (s === null ? s : Math.max(0, s - 1))), []);

  // Offer the tour once per visitor, as a dismissible toast (never a blocking modal).
  useEffect(() => {
    if (typeof window === "undefined" || navigator.webdriver) return;
    if (localStorage.getItem(OFFER_KEY)) return;
    const t = setTimeout(() => {
      localStorage.setItem(OFFER_KEY, "1");
      toast({
        id: "tour-offer", duration: 12000, tone: "accent", testid: "tour-offer", icon: <Compass className="h-4 w-4" />,
        title: "New here? Take the 60-second tour",
        description: "Seven stops on real MultiWOZ data: the money, an autopsy, Claude + rules, the Booking-state lab, a replay, the win-back agent and a live chat.",
        action: { label: "Start the tour", onClick: start },
      });
    }, 1600);
    return () => clearTimeout(t);
  }, [toast, start]);

  // Drive each step: route, spotlight, side effect.
  useEffect(() => {
    if (step === null) return;
    const s = TOUR_STEPS[step];
    if (s.path && path !== s.path) { router.push(s.path); return; }
    let cancelled = false;
    let el: HTMLElement | null = null;
    (async () => {
      if (s.run === "open-live" && ranFor.current !== step) { ranFor.current = step; openLive(); }
      if (s.target) {
        const ts = Array.isArray(s.target) ? s.target : [s.target];
        el = await waitFor(ts.map((t) => `[data-testid="${t}"]`).join(", "));
        if (el && ts.length > 1) el = ts.map((t) => document.querySelector<HTMLElement>(`[data-testid="${t}"]`)).find(Boolean) ?? el;
        if (cancelled || !el) return;
        el.classList.add("tour-target");
        el.scrollIntoView({ block: "center", behavior: "smooth" });
      }
      if (ranFor.current === step) return;
      if (s.run === "click-flag") {
        const f = await waitFor('[data-testid="signal-flag"]', 4000);
        if (!cancelled && f && f.getAttribute("data-active") !== "1") { ranFor.current = step; setTimeout(() => f.click(), 500); }
      }
    })();
    return () => {
      cancelled = true;
      if (s.run === "open-live") { closeLive(); ranFor.current = null; }
      el?.classList.remove("tour-target"); document.querySelectorAll(".tour-target").forEach((n) => n.classList.remove("tour-target")); };
  }, [step, path, router, openLive, closeLive]);

  // Keyboard: arrows and Escape.
  useEffect(() => {
    if (!active) return;
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA") return;
      if (e.key === "ArrowRight") { e.preventDefault(); next(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); back(); }
      else if (e.key === "Escape") exit();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [active, next, back, exit]);

  const s = step !== null ? TOUR_STEPS[step] : null;
  return (
    <Ctx.Provider value={{ start, active }}>
      {children}
      <AnimatePresence>
        {s && step !== null && (
          <motion.div key="tour" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} transition={{ duration: 0.22 }}
            role="dialog" aria-label="Guided tour" data-testid="tour-card"
            className="glass-strong fixed inset-x-3 bottom-[80px] z-[60] mx-auto max-w-[420px] rounded-2xl border border-emerald-400/30 p-4 shadow-[0_24px_70px_-20px_rgba(0,0,0,.95),0_0_40px_-16px_rgba(52,211,153,.5)] md:inset-x-auto md:bottom-6 md:left-[260px] md:mx-0 md:w-[400px]">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-emerald-300"><Compass className="h-3.5 w-3.5" />Tour · step {step + 1} of {TOUR_STEPS.length}</span>
              <button onClick={exit} aria-label="Exit tour" data-testid="tour-exit" className="rounded-md p-1 text-faint hover:bg-white/[.06] hover:text-fg"><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-2 flex gap-1">
              {TOUR_STEPS.map((_, i) => <span key={i} className={cn("h-1 flex-1 rounded-full transition-colors", i <= step ? "bg-accent" : "bg-white/10")} />)}
            </div>
            <AnimatePresence mode="wait">
              <motion.div key={step} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.18 }}>
                <h3 className="mt-3 text-[16px] font-semibold tracking-tight" data-testid="tour-title">{s.title}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">{s.body}</p>
              </motion.div>
            </AnimatePresence>
            <div className="mt-4 flex items-center gap-2">
              <button onClick={back} disabled={step === 0} className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 px-2.5 text-[12.5px] text-muted hover:bg-white/[.05] hover:text-fg disabled:opacity-40" data-testid="tour-back"><ArrowLeft className="h-3.5 w-3.5" />Back</button>
              <span className="hidden text-[11px] text-faint sm:inline">← → keys · Esc</span>
              <button onClick={next} className="ms-auto inline-flex h-8 items-center gap-1 rounded-lg bg-gradient-to-b from-emerald-300 to-accent px-3 text-[12.5px] font-semibold text-accent-ink shadow-[inset_0_1px_0_rgba(255,255,255,.35)] hover:from-emerald-200" data-testid="tour-next">
                {step === TOUR_STEPS.length - 1 ? "Finish" : "Next"}<ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Ctx.Provider>
  );
}
