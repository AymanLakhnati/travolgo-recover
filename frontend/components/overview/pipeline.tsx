"use client";
import { motion } from "framer-motion";
import { Bot, ListChecks, Microscope, ScanSearch, UserCheck } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = [
  { icon: ListChecks, title: "Rules engine", tag: "deterministic", tone: "sky", desc: "Flags budget gaps, slow replies and payment friction. Scores the language register.", meta: "0 tokens · <5 ms" },
  { icon: ScanSearch, title: "Claude Haiku triage", tag: "every dialogue", tone: "emerald", desc: "Booked or not? Language, intent and budget for each dialogue.", meta: "fast + cheap" },
  { icon: Microscope, title: "Claude Opus autopsy", tag: "not-booked dialogues", tone: "emerald", desc: "Root cause, drop turn, verbatim evidence quote (checked in code) and recoverability.", meta: "structured output" },
  { icon: Bot, title: "Win-back agent", tag: "tools", tone: "violet", desc: "search_alternatives, check_price_drop, make_offer. The discount cap is enforced in code.", meta: "cap = 12%" },
  { icon: UserCheck, title: "Human approves", tag: "in the loop", tone: "amber", desc: "Edit, approve and send from a message preview. Nothing goes out without a person.", meta: "A · S shortcuts" },
] as const;

const TONE: Record<string, string> = {
  sky: "text-sky-300 border-sky-400/25 bg-sky-400/10",
  emerald: "text-emerald-300 border-emerald-400/25 bg-emerald-400/10",
  violet: "text-violet-300 border-violet-400/25 bg-violet-400/10",
  amber: "text-amber-300 border-amber-400/25 bg-amber-400/10",
};

function Connector({ i }: { i: number }) {
  return (
    <>
      {/* horizontal (desktop) */}
      <div className="relative hidden w-6 shrink-0 self-center lg:block" aria-hidden>
        <div className="h-px w-full bg-gradient-to-r from-white/10 via-white/25 to-white/10" />
        <span className="flow-dot absolute -top-[2.5px] h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_8px_rgba(52,211,153,.9)]" style={{ animationDelay: `${i * 0.45}s` }} />
      </div>
      {/* vertical (mobile/tablet) */}
      <div className="relative ms-[27px] h-4 w-px bg-gradient-to-b from-white/10 via-white/25 to-white/10 lg:hidden" aria-hidden>
        <span className="flow-dot-y absolute -left-[2.5px] h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_8px_rgba(52,211,153,.9)]" style={{ animationDelay: `${i * 0.45}s` }} />
      </div>
    </>
  );
}

export function Pipeline() {
  return (
    <div className="flex flex-col lg:flex-row lg:items-stretch" data-testid="pipeline">
      {STEPS.map((s, i) => (
        <div key={s.title} className="contents">
          <motion.div
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: i * 0.06 }}
            className="group relative flex min-w-0 flex-1 flex-col rounded-xl border border-white/[.07] bg-white/[.02] p-3.5 transition-colors hover:border-white/[.14] hover:bg-white/[.035]"
            data-testid="pipeline-step"
          >
            <div className="flex items-center gap-2.5 lg:flex-col lg:items-start">
              <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border", TONE[s.tone])}><s.icon className="h-4 w-4" /></span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="num text-[10.5px] font-semibold text-faint">0{i + 1}</span>
                  <span className="text-[13px] font-semibold tracking-tight">{s.title}</span>
                </div>
                <span className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-muted">{s.tag}</span>
              </div>
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-muted">{s.desc}</p>
            <div className="mt-auto pt-2.5"><div className="inline-flex rounded-md border border-white/[.07] bg-black/30 px-1.5 py-0.5 font-mono text-[10.5px] text-fg/70">{s.meta}</div></div>
          </motion.div>
          {i < STEPS.length - 1 && <Connector i={i} />}
        </div>
      ))}
    </div>
  );
}

