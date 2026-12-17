"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LayoutDashboard, MessagesSquare, Send, Tag, Wrench, Zap, ChevronRight } from "lucide-react";
import { motion } from "framer-motion";
import { api, MOCK } from "@/lib/api";
import type { Health } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Badge, Button } from "@/components/ui";
import { LivePanel } from "./live-panel";

const NAV = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/conversations", label: "Conversations", icon: MessagesSquare },
  { href: "/winback", label: "Win-back inbox", icon: Send },
  { href: "/price", label: "Beat this price", icon: Tag },
  { href: "/coach", label: "Bot coach", icon: Wrench },
];

function HealthBadges() {
  const [h, setH] = useState<Health | null>(null);
  const [down, setDown] = useState(false);
  useEffect(() => {
    let alive = true;
    const poll = () => api.health().then((x) => { if (alive) { setH(x); setDown(false); } }).catch(() => alive && setDown(true));
    poll(); const t = setInterval(poll, 15000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  if (down) return <Badge tone="bad" data-testid="health-badge"><span className="h-1.5 w-1.5 rounded-full bg-rose-400" />API offline</Badge>;
  if (!h) return <span className="skeleton h-5 w-24" />;
  return (
    <div className="flex items-center gap-2">
      <Badge tone={h.demo_mode ? "info" : "accent"} data-testid="health-badge">
        <span className={cn("h-1.5 w-1.5 rounded-full", h.demo_mode ? "bg-sky-400" : "bg-emerald-400 animate-pulse")} />
        {h.demo_mode ? "DEMO MODE" : "LIVE"}
      </Badge>
      {h.cache_source === "stub" && <Badge tone="warn" data-testid="stub-badge" title="Cached outputs are deterministic stubs, not real model output">Stub data</Badge>}
      {MOCK && <Badge tone="warn">Mock fixtures</Badge>}
    </div>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [live, setLive] = useState(false);
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-[232px] shrink-0 flex-col border-r border-line bg-bg px-3 py-4 md:flex">
        <Link href="/" className="mb-6 flex items-center gap-2.5 px-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-accent-ink"><Zap className="h-4 w-4" strokeWidth={2.5} /></div>
          <div className="leading-tight">
            <div className="text-[14px] font-semibold tracking-tight">TravolGo</div>
            <div className="text-[11px] font-medium text-accent">Recover</div>
          </div>
        </Link>
        <nav className="flex flex-col gap-0.5" data-testid="sidebar">
          {NAV.map((n) => {
            const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
            return (
              <Link key={n.href} href={n.href} data-testid={`nav-${n.label.split(" ")[0].toLowerCase()}`}
                className={cn("relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] transition-colors", active ? "text-fg" : "text-muted hover:bg-raised/60 hover:text-fg")}>
                {active && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-lg bg-raised ring-1 ring-line-strong" transition={{ type: "spring", duration: 0.4, bounce: 0.15 }} />}
                <n.icon className={cn("relative h-4 w-4", active && "text-accent")} />
                <span className="relative">{n.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto rounded-lg border border-line bg-surface p-3 text-xs text-muted">
          <p className="font-medium text-fg">Synthetic data</p>
          <p className="mt-1 leading-relaxed">300 generated WhatsApp chats across 4 cities and 5 language registers.</p>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-bg/80 px-6 backdrop-blur">
          <div className="flex items-center gap-1.5 text-[13px] text-muted">
            <span>Workspace</span><ChevronRight className="h-3.5 w-3.5 text-faint" /><span className="text-fg">TravolGo</span>
          </div>
          <div className="flex items-center gap-3">
            <HealthBadges />
            <Button variant="primary" size="sm" onClick={() => setLive(true)} data-testid="simulate-btn">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent-ink/60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-accent-ink" /></span>
              Simulate new chat
            </Button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1320px] flex-1 px-6 py-7 lg:px-8">{children}</main>
      </div>
      <LivePanel open={live} onClose={() => setLive(false)} />
    </div>
  );
}
