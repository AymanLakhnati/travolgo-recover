"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { Badge, Button, Card, CardHeader, ErrorState, LangBadge, Skeleton } from "@/components/ui";
import { ChatReplay } from "@/components/chat/chat-replay";
import { AutopsyCard } from "@/components/chat/autopsy-card";
import { fmtDay, langLabel } from "@/lib/utils";

export default function ConversationDetail() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useAsync(() => api.conversation(Number(id)), [id]);
  if (loading && !data) return <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]"><Skeleton className="h-[640px]" /><Skeleton className="h-[640px]" /></div>;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;
  const { conv, autopsy } = data;
  return (
    <div data-testid="conversation-detail">
      <Link href="/conversations" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg"><ArrowLeft className="h-3.5 w-3.5" />All conversations</Link>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-[22px] font-semibold tracking-tight">Chat <span className="num">#{conv.id}</span></h1>
          <Badge>{conv.city}</Badge><LangBadge lang={conv.language} />
          <span className="text-xs text-muted">{langLabel(conv.language)} · {fmtDay(conv.started_at)} · {conv.n_messages} messages</span>
          {conv.is_live && <Badge tone="info">live</Badge>}
          {conv.booked && <Badge tone="accent">Booked</Badge>}
        </div>
        {!conv.booked && (
          <Link href={`/winback?conv=${conv.id}`} data-testid="draft-winback"><Button variant="primary"><Sparkles className="h-4 w-4" />Draft win-back</Button></Link>
        )}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[1.3fr_1fr]">
        <ChatReplay messages={data.messages} dropTurn={autopsy?.drop_turn} quote={autopsy?.evidence_quote} className="max-h-[calc(100vh-220px)] min-h-[420px]" />
        <Card className="sticky top-20">
          <CardHeader title="Autopsy" sub={autopsy ? "Why this customer left" : undefined} />
          <div className="p-5 pt-4">
            {autopsy ? <AutopsyCard a={autopsy} source={data.autopsy_source} quoteVerified={data.quote_verified} gt={data.gt} />
              : <p className="text-sm text-muted">{conv.booked ? "This chat ended in a booking, so there is nothing to autopsy." : "No autopsy available for this chat yet."}</p>}
          </div>
        </Card>
      </div>
    </div>
  );
}
