"use client";
import Link from "next/link";
import { useState } from "react";
import { useParams } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, Microscope, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import type { SignalFlag } from "@/lib/types";
import { Badge, Button, Card, CardHeader, ErrorState, LangBadge, Skeleton, fadeUp, stagger } from "@/components/ui";
import { ChatReplay } from "@/components/chat/chat-replay";
import { AutopsyCard } from "@/components/chat/autopsy-card";
import { SignalsPanel } from "@/components/chat/signals-panel";
import { AssumedMark } from "@/components/layout/dataset";
import { fmtDay, langLabel } from "@/lib/utils";

function DetailSkeleton() {
  return (
    <div data-testid="detail-loading">
      <Skeleton className="mb-4 h-4 w-32" />
      <div className="mb-6 flex items-center gap-3"><Skeleton className="h-8 w-40" /><Skeleton className="h-5 w-20" /><Skeleton className="h-5 w-10" /></div>
      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <div className="space-y-2 rounded-2xl border border-white/[.06] p-4">
          {["w-2/3", "w-1/2", "w-3/5", "w-2/3", "w-1/3", "w-3/5", "w-1/2"].map((w, i) => <div key={i} className={i % 2 ? "flex justify-end" : "flex"}><Skeleton className={`h-12 rounded-2xl ${w}`} /></div>)}
        </div>
        <div className="space-y-4"><Skeleton className="h-56 rounded-2xl" /><Skeleton className="h-[420px] rounded-2xl" /></div>
      </div>
    </div>
  );
}

export default function ConversationDetail() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useAsync(() => api.conversation(Number(id)), [id]);
  const [flag, setFlag] = useState<SignalFlag | null>(null);
  if (loading && !data) return <DetailSkeleton />;
  if (error || !data) return <ErrorState error={error} onRetry={reload} title={error && (error as { status?: number }).status === 404 ? "Conversation not found" : undefined} />;
  const { conv, autopsy } = data;
  const flagTurns = (data.signals?.flags ?? []).map((f) => f.turn).filter((t): t is number => t != null);
  return (
    <motion.div data-testid="conversation-detail" variants={stagger} initial="hidden" animate="show">
      <motion.div variants={fadeUp}>
        <Link href="/conversations" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-fg"><ArrowLeft className="h-3.5 w-3.5" />All conversations</Link>
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-gradient text-[24px] font-semibold tracking-[-0.025em] sm:text-[28px]" data-testid="page-title">Chat <span className="num">#{conv.id}</span></h1>
              <Badge>{conv.city}</Badge><LangBadge lang={conv.language} />
              {conv.is_live && <Badge tone="info">live</Badge>}
              {conv.dataset === "multiwoz" && <Badge tone="info" data-testid="real-badge">MultiWOZ 2.2 · real dialogue</Badge>}
              {conv.booked ? <Badge tone="accent">Booked</Badge> : <Badge tone="bad">Not booked</Badge>}
            </div>
            <p className="mt-1.5 text-xs text-muted">{langLabel(conv.language)} · {fmtDay(conv.started_at)} · {conv.n_messages} messages</p>
          </div>
          {!conv.booked && (
            <Link href={`/winback?conv=${conv.id}`} data-testid="draft-winback" className="shrink-0"><Button variant="primary" className="w-full sm:w-auto"><Sparkles className="h-4 w-4" />Draft win-back</Button></Link>
          )}
        </div>
      </motion.div>
      <div className="grid items-start gap-4 lg:grid-cols-[1.15fr_1fr]">
        <motion.div variants={fadeUp} className="lg:sticky lg:top-[76px]">
          <ChatReplay messages={data.messages} dropTurn={autopsy?.drop_turn} quote={autopsy?.evidence_quote}
            highlightTurn={flag?.turn ?? null} flagTurns={flagTurns}
            className="max-h-[62vh] min-h-[320px] lg:max-h-[calc(100vh-110px)] lg:min-h-[420px]" />
        </motion.div>
        <motion.div variants={fadeUp} className="min-w-0 space-y-4">
          <SignalsPanel signals={data.signals} activeFlag={flag?.id ?? null} onFlag={setFlag} />
          <Card>
            <CardHeader icon={<Microscope />} title="Autopsy" sub={autopsy ? "Why this customer left, by Claude Opus" : undefined} />
            <div className="p-5 pt-4">
              {autopsy ? <AutopsyCard a={autopsy} source={data.autopsy_source} quoteVerified={data.quote_verified} gt={data.gt} assumed={conv.revenue_basis === "assumed"} revenueNote={data.revenue_note} />
                : <p className="text-sm text-muted">{conv.booked ? "This chat ended in a booking, so there is nothing to autopsy." : "No autopsy available for this chat yet."}</p>}
            </div>
          </Card>
        </motion.div>
      </div>
    </motion.div>
  );
}
