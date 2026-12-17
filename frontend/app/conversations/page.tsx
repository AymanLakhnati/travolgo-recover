"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowDownUp, ChevronRight, Search, SearchX } from "lucide-react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { CITIES, LANGUAGES, ROOT_CAUSES, type ConvQuery } from "@/lib/types";
import { Badge, Card, CauseBadge, Empty, ErrorState, Input, LangBadge, PageHeader, RecovMeter, Select, Skeleton } from "@/components/ui";
import { fmtDay, fmtMAD, langLabel, causeLabel, cn } from "@/lib/utils";

export default function ConversationsPage() {
  const [f, setF] = useState<ConvQuery>({ status: "abandoned", sort: "lost", limit: 50 });
  const [qText, setQText] = useState("");
  useEffect(() => { const t = setTimeout(() => setF((p) => ({ ...p, q: qText || undefined })), 250); return () => clearTimeout(t); }, [qText]);
  const { data, error, loading, reload } = useAsync(() => api.conversations(f), [JSON.stringify(f)]);
  const set = (k: keyof ConvQuery) => (e: React.ChangeEvent<HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value || undefined }));
  const sortBtn = (s: string, label: string) => (
    <button onClick={() => setF((p) => ({ ...p, sort: s }))} className={cn("inline-flex items-center gap-1 hover:text-fg", f.sort === s && "text-accent")} data-testid={`sort-${s}`}>
      {label}{f.sort === s && <ArrowDownUp className="h-3 w-3" />}
    </button>
  );
  return (
    <div data-testid="conversations">
      <PageHeader title="Conversations" sub={data ? <><span className="num text-fg">{data.total}</span> chats match your filters</> : "Explore every chat, with the drop turn and autopsy"} />
      <Card className="mb-4 flex flex-wrap items-center gap-2.5 p-3" data-testid="filter-bar">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-faint" />
          <Input className="ps-9" placeholder="Search messages or chat id..." value={qText} onChange={(e) => setQText(e.target.value)} data-testid="search" />
        </div>
        <Select value={f.city ?? ""} onChange={set("city")} data-testid="f-city"><option value="">All cities</option>{CITIES.map((c) => <option key={c}>{c}</option>)}</Select>
        <Select value={f.language ?? ""} onChange={set("language")} data-testid="f-language"><option value="">All languages</option>{LANGUAGES.map((l) => <option key={l} value={l}>{langLabel(l)}</option>)}</Select>
        <Select value={f.reason ?? ""} onChange={set("reason")} data-testid="f-reason"><option value="">All reasons</option>{ROOT_CAUSES.map((c) => <option key={c} value={c}>{causeLabel(c)}</option>)}</Select>
        <Select value={f.status ?? "all"} onChange={set("status")} data-testid="f-status"><option value="abandoned">Abandoned</option><option value="booked">Booked</option><option value="all">All</option></Select>
      </Card>

      {error ? <ErrorState error={error} onRetry={reload} /> : (
        <Card className="overflow-hidden">
          <div className="grid grid-cols-[56px_1.1fr_70px_1.6fr_130px_130px_24px] items-center gap-3 border-b border-line px-4 py-2.5 text-[11px] font-medium uppercase tracking-wider text-muted">
            <span>ID</span><span>City</span><span>Lang</span><span>Root cause</span>
            <span className="text-right">{sortBtn("lost", "Lost MAD")}</span><span>{sortBtn("recov", "Recoverability")}</span><span />
          </div>
          {loading && !data ? <div className="space-y-px p-3">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-11" />)}</div>
            : !data || data.items.length === 0 ? <Empty icon={<SearchX className="h-6 w-6" />} title="No conversations match" hint="Try clearing a filter or searching a different phrase." />
            : (
              <motion.ul initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.02 } } }}>
                {data.items.map((c) => (
                  <motion.li key={c.id} variants={{ hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0 } }}>
                    <Link href={`/conversations/${c.id}`} data-testid="conv-row"
                      className="group grid grid-cols-[56px_1.1fr_70px_1.6fr_130px_130px_24px] items-center gap-3 border-b border-line/60 px-4 py-3 text-[13.5px] transition-colors last:border-0 hover:bg-raised/60">
                      <span className="num text-muted">#{c.id}</span>
                      <span className="flex flex-col"><span>{c.city}</span><span className="text-[11px] text-faint">{fmtDay(c.started_at)} · {c.n_messages} msgs</span></span>
                      <LangBadge lang={c.language} />
                      <span>{c.booked ? <Badge tone="accent">Booked</Badge> : <CauseBadge cause={c.root_cause} />}{c.is_live && <Badge tone="info" className="ms-1.5">live</Badge>}</span>
                      <span className="num text-right font-medium">{c.booked ? <span className="text-faint">-</span> : fmtMAD(c.lost_mad)}</span>
                      <RecovMeter value={c.booked ? null : c.recoverability} compact />
                      <ChevronRight className="h-4 w-4 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-fg" />
                    </Link>
                  </motion.li>
                ))}
              </motion.ul>
            )}
        </Card>
      )}
    </div>
  );
}
