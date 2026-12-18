"use client";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertTriangle, ArrowRight, Bot, Compass, Database, Eye, FlaskConical, ListChecks, MessageCircle, Microscope, Monitor,
  PlayCircle, ScanSearch, Server, ShieldCheck, Sparkles, UserCheck, Wrench,
} from "lucide-react";
import { Button, Card, CardHeader, SectionLabel, fadeUp, stagger } from "@/components/ui";
import { useTour } from "@/components/tour/tour";
import { cn } from "@/lib/utils";

const NUMBERS: [string, string, string][] = [
  ["132 / 42", "real dialogues / not booked", "MultiWOZ 2.2 hotel domain, Cambridge UK"],
  ["21,855 AED", "value at stake", "assumed nightly rate x nights, 279 / 465 / 744 AED a night"],
  ["8,190 AED", "recoverable", "weighted by Claude's recoverability score"],
  ["42 / 42", "evidence quotes verified", "every quote is checked in code against the dialogue"],
  ["99.2%", "triage agrees with the text", "Claude's booked / not-booked call vs the confirmation in the dialogue"],
  ["399 turns", "booking-state test set", "rules, local Qwen, Claude and Claude + rules on the same turns"],
];

const FEATURES: { icon: React.ElementType; title: string; body: string; href?: string }[] = [
  { icon: Microscope, title: "Autopsy", body: "Haiku triages every dialogue; Opus returns drop turn, root cause (8-class taxonomy), verbatim quote, value at stake in AED and recoverability." },
  { icon: ListChecks, title: "Claude + rules", body: "A deterministic rules engine flags each dialogue (unanswered questions, price objections, slow replies). Its verdict sits next to Claude's; disagreements go to a human." },
  { icon: Bot, title: "Win-back agent", body: "Opus with search_alternatives, check_price_drop and make_offer. The discount cap is enforced in code, not by the model." },
  { icon: Eye, title: "Beat this price", body: "Claude vision reads a competitor screenshot; the agent counters from our inventory, and says so when the cap can't match." },
  { icon: Wrench, title: "Bot coach", body: "Failure clusters become system-prompt patches, re-simulated before/after. Treated as hypotheses for an A/B test." },
  { icon: FlaskConical, title: "Booking-state lab", body: "Real MultiWOZ 2.2 hotel dialogues: the TravolGo assessment's rules (49.1% joint accuracy) and local Qwen (16.5%) next to new Claude runs on the same 399 test turns.", href: "/lab" },
  { icon: PlayCircle, title: "Live mode", body: "A real not-booked dialogue streams over SSE, then the rules and the autopsy reason step by step." },
];

const ARCH: { icon: React.ElementType; title: string; lines: string[]; tone: string }[] = [
  { icon: MessageCircle, title: "Real dialogues", lines: ["MultiWOZ 2.2", "132 hotel bookings", "Cambridge, English"], tone: "text-sky-300 border-sky-400/25 bg-sky-400/10" },
  { icon: Server, title: "FastAPI", lines: ["Rules engine", "LLM service layer", "prompt caching, cost log", "replay cache"], tone: "text-zinc-200 border-white/15 bg-white/[.05]" },
  { icon: Sparkles, title: "Claude", lines: ["Haiku: triage", "Opus: autopsy, agent", "vision, coach"], tone: "text-emerald-300 border-emerald-400/25 bg-emerald-400/10" },
  { icon: Database, title: "SQLite", lines: ["SQLModel", "chats, autopsies", "drafts, eval"], tone: "text-violet-300 border-violet-400/25 bg-violet-400/10" },
  { icon: Monitor, title: "Next.js 15", lines: ["Tailwind, Framer", "Recharts, SSE", "human approves"], tone: "text-amber-300 border-amber-400/25 bg-amber-400/10" },
];

const CAVEATS = [
  "Everything runs on MultiWOZ 2.2 (MIT licence): 132 human-written Wizard-of-Oz hotel dialogues from Cambridge UK, in English. They are crowd-sourced role plays, not TravolGo customers.",
  "MultiWOZ has no prices. Money is an assumption: 60 / 100 / 160 GBP a night by price range at 4.65 AED per GBP (279 / 465 / 744 AED), x nights stated, one room. All amounts are UAE dirhams (AED).",
  "Booked means a system turn confirms with a reference code. 39 of the 42 not-booked dialogues only asked for information, which the 8-cause taxonomy has no class for, so read root causes as 'what would have turned this into a booking'.",
  "In the lab, Claude + rules beats the rules baseline only slightly and the 95% CIs overlap; the rules were written against train+dev, Claude prompts were tuned on dev only.",
  "MultiWOZ has no root-cause labels, so autopsy accuracy is not measured here; the measured number is booking-state accuracy in the lab. The Arabic, Darija and Arabizi detectors are kept but unused on English data.",
  "The public demo runs in Demo replay: it serves cached outputs from real Claude runs, so it is fast, free and deterministic.",
  "First real step: run the same pipeline on 300 real TravolGo WhatsApp chats and hand-label 50.",
];

export default function AboutPage() {
  const { start } = useTour();
  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-4" data-testid="about">
      <motion.div variants={fadeUp}>
        <Card className="overflow-hidden">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(600px_240px_at_90%_0%,rgba(52,211,153,.12),transparent_70%)]" />
          <div className="relative p-5 sm:p-8">
            <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.1em] text-accent">About this prototype</div>
            <h1 className="text-gradient max-w-3xl text-[26px] font-semibold leading-tight tracking-[-0.025em] sm:text-[34px]" data-testid="page-title">
              Conversation intelligence and win-back for TravolGo&apos;s WhatsApp booking assistant
            </h1>
            <p className="mt-3 max-w-2xl text-[14px] leading-relaxed text-muted">
              A one-night prototype. For every booking dialogue that ends without a booking it answers <span className="text-fg">why the customer left</span>, <span className="text-fg">what it cost</span> and <span className="text-fg">what would bring them back</span>, then drafts that win-back for a human to approve. It runs on 132 real MultiWOZ 2.2 hotel dialogues, with money in AED.
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <Button variant="primary" onClick={start}><Compass className="h-4 w-4" />Take the 60-second tour</Button>
              <Link href="/"><Button>See the overview<ArrowRight className="h-4 w-4" /></Button></Link>
              <Link href="/lab" data-testid="about-lab"><Button><FlaskConical className="h-4 w-4 text-sky-300" />Booking-state lab (real data)</Button></Link>
            </div>
          </div>
        </Card>
      </motion.div>

      <motion.div variants={fadeUp} className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {NUMBERS.map(([v, l, sub]) => (
          <Card key={l} className="p-4 sm:p-5">
            <div className="num text-[20px] font-semibold tracking-[-0.02em] text-fg sm:text-[24px]">{v}</div>
            <div className="mt-1 text-[12.5px] font-medium text-emerald-300/90">{l}</div>
            <div className="mt-0.5 text-[11.5px] leading-snug text-muted">{sub}</div>
          </Card>
        ))}
      </motion.div>

      <motion.div variants={fadeUp}>
        <Card>
          <CardHeader icon={<Server />} title="Architecture" sub="One LLM service layer for every call: structured outputs, prompt caching, cost and latency log, replay cache." />
          <div className="flex flex-col gap-2 p-5 lg:flex-row lg:items-stretch">
            {ARCH.map((a, i) => (
              <div key={a.title} className="contents">
                <div className="flex flex-1 items-start gap-3 rounded-xl border border-white/[.07] bg-white/[.02] p-3.5 lg:flex-col">
                  <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border", a.tone)}><a.icon className="h-4 w-4" /></span>
                  <div>
                    <div className="text-[13.5px] font-semibold">{a.title}</div>
                    <ul className="mt-1 space-y-0.5 text-[12px] text-muted">{a.lines.map((l) => <li key={l}>{l}</li>)}</ul>
                  </div>
                </div>
                {i < ARCH.length - 1 && <ArrowRight className="mx-auto h-4 w-4 shrink-0 rotate-90 self-center text-faint lg:rotate-0" />}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1.5 border-t border-white/[.06] px-5 py-3 text-[11.5px] text-muted">
            <span className="flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />Discount cap enforced in code (tested)</span>
            <span className="flex items-center gap-1.5"><ScanSearch className="h-3.5 w-3.5 text-emerald-300" />Evidence quotes verified against the chat</span>
            <span className="flex items-center gap-1.5"><UserCheck className="h-3.5 w-3.5 text-emerald-300" />Nothing is sent without a human</span>
            <span className="flex items-center gap-1.5"><FlaskConical className="h-3.5 w-3.5 text-emerald-300" />180+ pytest + Playwright smoke tests</span>
          </div>
        </Card>
      </motion.div>

      <motion.div variants={fadeUp}>
        <SectionLabel className="mb-2.5 mt-2 px-1">What it does</SectionLabel>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => {
            const card = (
              <Card key={f.title} interactive className={cn("h-full p-4", f.href && "border-sky-400/25")}>
                <div className="flex items-center gap-2.5">
                  <span className={cn("flex h-7 w-7 items-center justify-center rounded-lg border", f.href ? "border-sky-400/25 bg-sky-400/10 text-sky-300" : "border-emerald-400/25 bg-emerald-400/10 text-emerald-300")}><f.icon className="h-3.5 w-3.5" /></span>
                  <span className="text-[14px] font-semibold">{f.title}</span>
                  {f.href && <span className="ms-auto rounded-full bg-sky-400/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-300">real data</span>}
                </div>
                <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{f.body}</p>
              </Card>
            );
            return f.href ? <Link key={f.title} href={f.href} className="block">{card}</Link> : card;
          })}
        </div>
      </motion.div>

      <motion.div variants={fadeUp}>
        <Card className="border-amber-300/20" data-testid="about-caveats">
          <CardHeader icon={<AlertTriangle />} title="Honest caveats" sub="What these numbers do and don't show." />
          <ul className="space-y-2.5 p-5 pt-4">
            {CAVEATS.map((c) => (
              <li key={c} className="flex gap-2.5 text-[13px] leading-relaxed text-fg/85">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300" />{c}
              </li>
            ))}
          </ul>
        </Card>
      </motion.div>
    </motion.div>
  );
}
