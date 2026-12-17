"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AssumedMark, DatasetSwitch, DATASETS, useDataset } from "@/components/layout/dataset";
import { motion } from "framer-motion";
import { ArrowDownUp, ChevronRight, Search, SearchX, X } from "lucide-react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { CITIES, LANGUAGES, ROOT_CAUSES, type ConvQuery } from "@/lib/types";
import { Badge, Card, CauseBadge, Empty, ErrorState, Input, LangBadge, PageHeader, RecovMeter, Select, Skeleton } from "@/components/ui";
import { fmtDay, fmtMAD, langLabel, causeLabel, cn } from "@/lib/utils";

export default function ConversationsPage() {
  return <Suspense fallback={<ListSkeleton />}><Inner /></Suspense>;
}

function ListSkeleton() {
  return (
    <div className="space-y-px p-2">
      {Array.from({ length: 9 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 rounded-lg px-3 py-3" style={{ opacity: 1 - i * 0.08 }}>
          <Skeleton className="h-4 w-10" /><Skeleton className="h-8 flex-1 md:max-w-[180px]" /><Skeleton className="hidden h-5 w-10 md:block" />
          <Skeleton className="hidden h-5 flex-1 md:block" /><Skeleton className="h-4 w-20" /><Skeleton className="hidden h-2 w-24 md:block" />
        </div>
      ))}
    </div>
  );
}

function Inner() {
  const params = useSearchParams();
  const [f, setF] = useState<ConvQuery>(() => ({ status: "abandoned", sort: "lost", limit: 50, reason: params.get("reason") || undefined, city: params.get("city") || undefined, language: params.get("language") || undefined }));
  const [qText, setQText] = useState("");
  useEffect(() => { const t = setTimeout(() => setF((p) => ({ ...p, q: qText || undefined })), 250); return () => clearTimeout(t); }, [qText]);
  const { dataset, ready } = useDataset();
  const { data, error, loading, reload } = useAsync(() => (ready ? api.conversations({ ...f, dataset }) : new Promise<never>(() => {})), [JSON.stringify(f), dataset, ready]);
  const real = dataset === "multiwoz";
  const set = (k: keyof ConvQuery) => (e: React.ChangeEvent<HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value || undefined }));
  const sortBtn = (s: string, label: string) => (
    <button onClick={() => setF((p) => ({ ...p, sort: s }))} className={cn("inline-flex items-center gap-1 hover:text-fg", f.sort === s && "text-accent")} data-testid={`sort-${s}`}>
      {label}{f.sort === s && <ArrowDownUp className="h-3 w-3" />}
    </button>
  );
  return (
    <div data-testid="conversations">
      <DatasetSwitch full className="mb-4 xl:hidden" />
      {real && (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-sky-400/20 bg-sky-400/[.05] px-3.5 py-2.5 text-[12.5px] text-sky-100/85" data-testid="real-banner">
          <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-300" />
          <span><b className="font-semibold text-sky-200">{DATASETS.multiwoz.long}.</b> Human-written hotel dialogues in English. Lost revenue uses an assumed nightly rate.</span>
        </div>
      )}
      <PageHeader eyebrow={real ? "Explorer · real dialogues" : "Explorer"} title="Conversations" sub={data ? <><span className="num text-fg">{data.total}</span> chats match your filters. Open one to see the drop turn, the rules signals and Claude&apos;s autopsy.</> : "Explore every chat, with the drop turn and autopsy"} />
      <Card className="relative z-10 mb-4 grid grid-cols-2 gap-2 p-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5 sm:p-3" data-testid="filter-bar">
        <div className="relative col-span-2 min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-faint" />
          <Input className="ps-9" placeholder="Search messages or chat id..." value={qText} onChange={(e) => setQText(e.target.value)} data-testid="search" />
        </div>
        <Select value={f.city ?? ""} onChange={set("city")} data-testid="f-city"><option value="">All cities</option>{CITIES.map((c) => <option key={c}>{c}</option>)}</Select>
        <Select value={f.language ?? ""} onChange={set("language")} data-testid="f-language"><option value="">All languages</option>{LANGUAGES.map((l) => <option key={l} value={l}>{langLabel(l)}</option>)}</Select>
        <Select value={f.reason ?? ""} onChange={set("reason")} data-testid="f-reason"><option value="">All reasons</option>{ROOT_CAUSES.map((c) => <option key={c} value={c}>{causeLabel(c)}</option>)}</Select>
        <Select value={f.status ?? "all"} onChange={set("status")} data-testid="f-status"><option value="abandoned">Abandoned</option><option value="booked">Booked</option><option value="all">All</option></Select>
        {(f.city || f.language || f.reason || qText) && (
          <button onClick={() => { setQText(""); setF({ status: f.status, sort: f.sort, limit: 50 }); }} className="col-span-2 inline-flex items-center justify-center gap-1 rounded-md px-2 py-1 text-xs text-muted hover:bg-white/[.05] hover:text-fg sm:col-span-1" data-testid="clear-filters">
            <X className="h-3 w-3" />Clear
          </button>
        )}
      </Card>

      <div className="no-scrollbar -mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" data-testid="cause-pills">
        {[undefined, ...ROOT_CAUSES].map((c) => {
          const on = (f.reason ?? undefined) === c;
          return (
            <button key={c ?? "all"} onClick={() => setF((p) => ({ ...p, reason: c }))}
              className={cn("shrink-0 rounded-full border px-3 py-1 text-[12px] font-medium transition-all", on ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200 shadow-[0_0_16px_-6px_rgba(52,211,153,.6)]" : "border-white/[.08] bg-white/[.02] text-muted hover:border-white/[.16] hover:text-fg")}>
              {c ? causeLabel(c) : "All causes"}
            </button>
          );
        })}
      </div>
      {error ? <ErrorState error={error} onRetry={reload} /> : (
        <Card className="overflow-hidden">
          <div className="hidden grid-cols-[56px_1.1fr_70px_1.6fr_130px_130px_24px] items-center gap-3 border-b border-white/[.07] bg-white/[.015] px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted md:grid">
            <span>ID</span><span>City</span><span>Lang</span><span>Root cause</span>
            <span className="text-right">{sortBtn("lost", "Lost MAD")}</span><span>{sortBtn("recov", "Recoverability")}</span><span />
          </div>
          <div className="flex items-center justify-between border-b border-white/[.07] px-4 py-2.5 text-[11px] text-muted md:hidden">
            <span>Sort</span><span className="flex gap-3">{sortBtn("lost", "Lost MAD")}{sortBtn("recov", "Recoverability")}</span>
          </div>
          {loading && !data ? <ListSkeleton />
            : !data || data.items.length === 0 ? <Empty icon={<SearchX className="h-6 w-6" />} title="No conversations match" hint="Try clearing a filter or searching a different phrase." />
            : (
              <motion.ul initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.015 } } }} className={cn(loading && "opacity-60 transition-opacity")}>
                {data.items.map((c) => (
                  <motion.li key={c.id} variants={{ hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0, transition: { duration: 0.22 } } }}>
                    <Link href={`/conversations/${c.id}`} data-testid="conv-row"
                      className="group relative block border-b border-white/[.05] px-4 py-3 text-[13.5px] transition-colors last:border-0 hover:bg-white/[.03] md:grid md:grid-cols-[56px_1.1fr_70px_1.6fr_130px_130px_24px] md:items-center md:gap-3">
                      <span className="absolute inset-y-2 left-0 w-[2px] rounded-full bg-accent opacity-0 transition-opacity group-hover:opacity-100" />
                      {/* mobile row */}
                      <span className="flex items-start justify-between gap-3 md:hidden">
                        <span className="min-w-0">
                          <span className="flex items-center gap-2"><span className="num text-muted">#{c.id}</span><span className="font-medium">{c.city}</span><LangBadge lang={c.language} /></span>
                          <span className="mt-1.5 block">{c.booked ? <Badge tone="accent">Booked</Badge> : <CauseBadge cause={c.root_cause} />}</span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1.5">
                          <span className="num font-medium">{c.booked ? <span className="text-faint">-</span> : <>{fmtMAD(c.lost_mad)}<AssumedMark show={c.revenue_basis === "assumed"} /></>}</span>
                          <RecovMeter value={c.booked ? null : c.recoverability} compact />
                        </span>
                      </span>
                      <span className="contents max-md:hidden">
                      <span className="num text-muted">#{c.id}</span>
                      <span className="flex flex-col"><span className="font-medium">{c.city}</span><span className="text-[11px] text-faint">{fmtDay(c.started_at)} · {c.n_messages} msgs</span></span>
                      <LangBadge lang={c.language} />
                      <span>{c.booked ? <Badge tone="accent">Booked</Badge> : <CauseBadge cause={c.root_cause} />}{c.is_live && <Badge tone="info" className="ms-1.5">live</Badge>}</span>
                      <span className="num text-right font-medium">{c.booked ? <span className="text-faint">-</span> : <>{fmtMAD(c.lost_mad)}{c.revenue_basis === "assumed" && <span className="block text-[9.5px] font-semibold uppercase tracking-wide text-sky-300" data-testid="assumed-mark">assumed rate</span>}</>}</span>
                      <RecovMeter value={c.booked ? null : c.recoverability} compact />
                      <ChevronRight className="h-4 w-4 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-fg" />
                      </span>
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
