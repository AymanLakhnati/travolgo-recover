"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { LayoutDashboard, MessagesSquare, Send, Tag, Wrench, Zap, ChevronRight, ShieldCheck, Info, Search, Compass, FlaskConical, Globe2 } from "lucide-react";
import { MotionConfig, motion } from "framer-motion";
import { api, MOCK } from "@/lib/api";
import type { Health } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Badge, Button, Tip } from "@/components/ui";
import { LivePanel } from "./live-panel";
import { CommandPalette } from "./command-palette";
import { ToastProvider } from "@/components/ui/toast";
import { TourProvider, useTour } from "@/components/tour/tour";
import { DatasetProvider, DatasetSwitch, useDataset } from "./dataset";

const NAV = [
  { href: "/", label: "Overview", short: "Overview", icon: LayoutDashboard },
  { href: "/conversations", label: "Conversations", short: "Chats", icon: MessagesSquare },
  { href: "/winback", label: "Win-back inbox", short: "Win-back", icon: Send },
  { href: "/price", label: "Beat this price", short: "Price", icon: Tag },
  { href: "/coach", label: "Bot coach", short: "Coach", icon: Wrench },
  { href: "/lab", label: "Booking-state lab", short: "Lab", icon: FlaskConical },
];

const LiveCtx = createContext<{ openLive: () => void }>({ openLive: () => {} });
/** Lets any page open the "Simulate new chat" panel. */
export const useLive = () => useContext(LiveCtx);

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

/** "Live Claude" when the backend calls Claude for new requests, "Demo replay" when it serves cached Claude outputs. */
export function healthMode(h: Health): "live" | "replay" {
  return !h.demo_mode || h.live_enabled === true ? "live" : "replay";
}

function HealthBadges() {
  const [h, setH] = useState<Health | null>(null);
  const [down, setDown] = useState(false);
  useEffect(() => {
    let alive = true;
    const poll = () => api.health().then((x) => { if (alive) { setH(x); setDown(false); } }).catch(() => alive && setDown(true));
    poll(); const t = setInterval(poll, 15000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  if (down) {
    return (
      <Tip side="bottom" align="end" wide text="The API is not answering yet. On serverless hosting the first request can take a few seconds while it cold-starts.">
        <Badge tone="warn" data-testid="health-badge"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-300" />Waking up</Badge>
      </Tip>
    );
  }
  if (!h) return <span className="skeleton h-5 w-24" />;
  const live = healthMode(h) === "live";
  return (
    <div className="flex items-center gap-2">
      <Tip side="bottom" align="end" wide text={live
        ? <><b className="text-emerald-300">Live Claude.</b> New requests (live chat autopsy, win-back drafts, price screenshots) call Claude Haiku and Opus in real time. Precomputed pages read outputs cached from earlier real runs.</>
        : <><b className="text-sky-300">Demo replay.</b> Every Claude output on screen was produced by real Claude calls and cached. The demo replays them deterministically: zero API calls, no key needed.</>}>
        <Badge tone={live ? "accent" : "info"} data-testid="health-badge" tabIndex={0} className="cursor-help">
          <span className={cn("h-1.5 w-1.5 rounded-full", live ? "animate-pulse bg-emerald-400" : "bg-sky-400")} />
          {live ? "Live Claude" : "Demo replay"}
        </Badge>
      </Tip>
      {h.cache_source === "stub" && <Badge tone="warn" data-testid="stub-badge" title="Cached outputs are deterministic stubs, not real model output">Stub data</Badge>}
      {MOCK && <Badge tone="warn" className="hidden sm:inline-flex">Mock fixtures</Badge>}
    </div>
  );
}

function Logo({ compact }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="TravolGo Recover home">
      <div className="relative flex h-8 w-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-emerald-300 to-emerald-500 text-accent-ink shadow-[0_0_24px_-4px_rgba(52,211,153,.6),inset_0_1px_0_rgba(255,255,255,.4)]">
        <Zap className="h-4 w-4" strokeWidth={2.6} />
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className="text-[14px] font-semibold tracking-tight">TravolGo</div>
          <div className="text-[11px] font-medium text-accent">Recover</div>
        </div>
      )}
    </Link>
  );
}

function PaletteHost({ open, setOpen, openLive }: { open: boolean; setOpen: (v: boolean) => void; openLive: () => void }) {
  const { start } = useTour();
  return <CommandPalette open={open} onClose={() => setOpen(false)} startTour={start} openLive={openLive} />;
}

function DataCard() {
  const { dataset } = useDataset();
  const real = dataset === "multiwoz";
  return (
    <div className={cn("rounded-xl border p-3 text-xs text-muted", real ? "border-sky-400/20 bg-sky-400/[.04]" : "border-white/[.07] bg-white/[.02]")} data-testid="data-card">
      <p className="flex items-center gap-1.5 font-medium text-fg">
        {real ? <Globe2 className="h-3.5 w-3.5 text-sky-300" /> : <ShieldCheck className="h-3.5 w-3.5 text-amber-300" />}
        {real ? "Real dialogues" : "Synthetic data"}
      </p>
      <p className="mt-1 leading-relaxed">{real ? "MultiWOZ 2.2 hotel dialogues (Cambridge, English, MIT licence). Money uses an assumed nightly rate." : "300 generated WhatsApp chats across 4 cities and 5 language registers. No real customer data."}</p>
    </div>
  );
}

function SidebarTourButton() {
  const { start } = useTour();
  return (
    <button onClick={start} data-testid="sidebar-tour" className="flex w-full items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/[.06] px-3 py-2 text-[12.5px] font-medium text-emerald-200 transition-colors hover:bg-emerald-400/10">
      <Compass className="h-3.5 w-3.5" />Take the 60-second tour
    </button>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  return <ToastProvider><DatasetProvider><ShellInner>{children}</ShellInner></DatasetProvider></ToastProvider>;
}

function ShellInner({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [live, setLive] = useState(false);
  const [palette, setPalette] = useState(false);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((v) => !v); } };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, []);
  const openLive = useCallback(() => setLive(true), []);
  const closeLive = useCallback(() => setLive(false), []);
  const current = NAV.find((n) => isActive(path, n.href));
  const isDetail = /^\/conversations\/.+/.test(path);
  return (
    <MotionConfig reducedMotion="user">
      <LiveCtx.Provider value={{ openLive }}>
      <TourProvider openLive={openLive} closeLive={closeLive}>
        <div className="app-glow" aria-hidden />
        <div className="app-noise" aria-hidden />
        <div className="relative z-10 flex min-h-screen">
          <aside className="sticky top-0 hidden h-screen w-[236px] shrink-0 flex-col border-r border-white/[.06] bg-black/20 px-3 py-4 backdrop-blur-xl md:flex">
            <div className="mb-7 px-2"><Logo /></div>
            <div className="mb-2 px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-faint">Workspace</div>
            <nav className="flex flex-col gap-0.5" data-testid="sidebar">
              {NAV.map((n) => {
                const active = isActive(path, n.href);
                return (
                  <Link key={n.href} href={n.href} data-testid={`nav-${n.label.split(" ")[0].toLowerCase()}`}
                    className={cn("group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] transition-colors", active ? "text-fg" : "text-muted hover:bg-white/[.04] hover:text-fg")}>
                    {active && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-lg bg-white/[.06] ring-1 ring-white/[.09]" transition={{ type: "spring", duration: 0.35, bounce: 0.15 }} />}
                    {active && <motion.span layoutId="nav-bar" className="absolute -left-3 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-accent shadow-[0_0_12px_rgba(52,211,153,.8)]" transition={{ type: "spring", duration: 0.35, bounce: 0.15 }} />}
                    <n.icon className={cn("relative h-4 w-4 transition-colors", active ? "text-accent" : "group-hover:text-fg")} />
                    <span className="relative">{n.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="mb-2 mt-6 px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-faint">Prototype</div>
            <Link href="/about" data-testid="nav-about" className={cn("relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] transition-colors", path === "/about" ? "bg-white/[.06] text-fg ring-1 ring-white/[.09]" : "text-muted hover:bg-white/[.04] hover:text-fg")}>
              <Info className={cn("h-4 w-4", path === "/about" && "text-accent")} />About this prototype
            </Link>
            <button onClick={() => setPalette(true)} className="mt-0.5 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] text-muted transition-colors hover:bg-white/[.04] hover:text-fg" data-testid="sidebar-search">
              <Search className="h-4 w-4" />Search<kbd className="ms-auto rounded border border-white/10 px-1.5 text-[10px] text-faint">Ctrl K</kbd>
            </button>
            <div className="mt-auto space-y-2">
              <SidebarTourButton />
              <DataCard />
              <p className="px-2 text-[10.5px] text-faint">Built with Claude Opus + Haiku</p>
            </div>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-white/[.06] bg-[#08080a]/75 px-4 backdrop-blur-xl sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <div className="md:hidden"><Logo compact /></div>
                <div className="hidden min-w-0 items-center gap-1.5 text-[13px] text-muted sm:flex">
                  <span>TravolGo</span><ChevronRight className="h-3.5 w-3.5 shrink-0 text-faint" />
                  {isDetail ? (
                    <><Link href="/conversations" className="hover:text-fg">Conversations</Link><ChevronRight className="h-3.5 w-3.5 shrink-0 text-faint" /><span className="truncate text-fg">Chat #{path.split("/").pop()}</span></>
                  ) : <span className="truncate text-fg">{path === "/about" ? "About" : current?.label ?? "Overview"}</span>}
                </div>
              </div>
              <div className="flex items-center gap-2 sm:gap-3">
                {(path === "/" || path === "/conversations") && <DatasetSwitch className="hidden xl:inline-flex" />}
                <button onClick={() => setPalette(true)} aria-label="Open command palette" data-testid="palette-btn"
                  className="hidden h-8 items-center gap-2 rounded-lg border border-white/[.09] bg-white/[.03] px-2.5 text-[12.5px] text-muted transition-colors hover:border-white/[.16] hover:text-fg lg:flex">
                  <Search className="h-3.5 w-3.5" />Jump to...<kbd className="rounded border border-white/10 px-1 text-[10px] text-faint">Ctrl K</kbd>
                </button>
                <button onClick={() => setPalette(true)} aria-label="Search" className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-white/[.05] hover:text-fg lg:hidden"><Search className="h-4 w-4" /></button>
                <Link href="/about" aria-label="About this prototype" className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-white/[.05] hover:text-fg md:hidden"><Info className="h-4 w-4" /></Link>
                <HealthBadges />
                <Button variant="primary" size="sm" onClick={() => setLive(true)} data-testid="simulate-btn" aria-label="Simulate new chat">
                  <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent-ink/60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-accent-ink" /></span>
                  <span className="hidden sm:inline">Simulate new chat</span><span className="sm:hidden">Live chat</span>
                </Button>
              </div>
            </header>
            <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 pb-28 pt-6 sm:px-6 md:pb-10 lg:px-8 lg:pt-8">
              <motion.div key={path} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}>
                {children}
              </motion.div>
            </main>
          </div>
        </div>

        {/* Mobile bottom navigation */}
        <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-white/[.07] bg-[#0b0b0e]/90 backdrop-blur-xl md:hidden" data-testid="bottom-nav">
          <div className="grid grid-cols-6">
            {NAV.map((n) => {
              const active = isActive(path, n.href);
              return (
                <Link key={n.href} href={n.href} data-testid={`mnav-${n.short.toLowerCase()}`} className={cn("relative flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium", active ? "text-fg" : "text-muted")}>
                  {active && <motion.span layoutId="mnav-active" className="absolute top-0 h-[2px] w-8 rounded-full bg-accent shadow-[0_0_10px_rgba(52,211,153,.9)]" />}
                  <n.icon className={cn("h-[18px] w-[18px]", active && "text-accent")} />
                  {n.short}
                </Link>
              );
            })}
          </div>
        </nav>
        <LivePanel open={live} onClose={closeLive} />
        <PaletteHost open={palette} setOpen={setPalette} openLive={openLive} />
      </TourProvider>
      </LiveCtx.Provider>
    </MotionConfig>
  );
}
