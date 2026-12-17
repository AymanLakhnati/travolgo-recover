"use client";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Check, CheckCheck, ChevronDown, Loader2, Pencil, RefreshCw, Send, Inbox } from "lucide-react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import type { WinbackDraftOut } from "@/lib/types";
import { Badge, Button, Card, CardHeader, CauseBadge, Empty, ErrorState, LangBadge, PageHeader, RecovMeter, Skeleton } from "@/components/ui";
import { PhoneFrame } from "@/components/chat/phone-frame";
import { OfferCard, ToolTrace } from "@/components/chat/tool-trace";
import { ChatReplay } from "@/components/chat/chat-replay";
import { cn, fmtMAD, hasArabic, isRtlLang } from "@/lib/utils";

const body = (d: WinbackDraftOut) => d.edited_body ?? d.body;
const expected = (d: WinbackDraftOut) => Math.round((d.lost_mad * (d.recoverability ?? 0)) / 100);

function OriginalChat({ convId }: { convId: number }) {
  const [open, setOpen] = useState(false);
  const { data, loading } = useAsync(() => (open ? api.conversation(convId) : Promise.resolve(null)), [open, convId]);
  return (
    <Card>
      <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-5 py-3 text-[13px] font-medium" data-testid="toggle-chat">
        Original chat context <ChevronDown className={cn("h-4 w-4 text-muted transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="px-4 pb-4">{loading && !data ? <Skeleton className="h-40" /> : data && <ChatReplay messages={data.messages} dropTurn={data.autopsy?.drop_turn} quote={data.autopsy?.evidence_quote} className="max-h-[320px]" />}</div>}
    </Card>
  );
}

function Detail({ d, onChange, onRegen, regen }: { d: WinbackDraftOut; onChange: (n: WinbackDraftOut) => void; onRegen: () => void; regen: boolean }) {
  const [text, setText] = useState(body(d));
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { setText(body(d)); setErr(null); }, [d.id, d.body, d.edited_body]);
  const dirty = text !== body(d);
  const sent = d.status === "sent";

  const save = useCallback(async (status?: "approved") => {
    const n = await api.winbackPatch(d.id, { edited_body: text !== d.body ? text : null, ...(status ? { status } : {}) });
    return n;
  }, [d.id, d.body, text]);

  const approve = useCallback(async () => {
    if (sent) return; setBusy("approve"); setErr(null);
    const prev = d; onChange({ ...d, status: "approved", edited_body: text !== d.body ? text : null });
    try { onChange(await save("approved")); } catch (e) { onChange(prev); setErr(e instanceof Error ? e.message : "Approve failed"); } finally { setBusy(null); }
  }, [d, sent, text, save, onChange]);

  const send = useCallback(async () => {
    if (sent) return; setBusy("send"); setErr(null);
    const prev = d;
    onChange({ ...d, status: "sent", edited_body: text !== d.body ? text : null }); // optimistic
    try { if (dirty) await save(); await api.winbackSend(d.id); } catch (e) { onChange(prev); setErr(e instanceof Error ? e.message : "Send failed"); } finally { setBusy(null); }
  }, [d, sent, dirty, save, text, onChange]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === "TEXTAREA" || t.tagName === "INPUT" || e.metaKey || e.ctrlKey) return;
      if (e.key === "a") approve(); else if (e.key === "s") send(); else if (e.key === "e") { e.preventDefault(); ta.current?.focus(); }
    };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, [approve, send]);

  const rtl = hasArabic(text) || isRtlLang(d.language);
  return (
    <div className="space-y-4" data-testid="winback-detail">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">Chat <span className="num">#{d.conv_id}</span> · {d.city}</h2>
        <LangBadge lang={d.language} /><CauseBadge cause={d.root_cause} />
        <Badge tone={sent ? "accent" : d.status === "approved" ? "info" : "neutral"} data-testid="draft-status">{d.status}</Badge>
        <Badge tone={d.source === "stub" ? "warn" : "neutral"}>source: {d.source}</Badge>
        <div className="ms-auto flex items-center gap-4 text-xs text-muted">
          <span>Lost <span className="num text-fg">{fmtMAD(d.lost_mad)}</span></span><RecovMeter value={d.recoverability} compact />
        </div>
      </div>
      <OriginalChat convId={d.conv_id} />
      <div className="grid gap-4 xl:grid-cols-[1fr_330px]">
        <div className="space-y-4">
          <Card><CardHeader title="Agent tool trace" sub="Discount cap is enforced in code, not by the model" /><div className="p-5 pt-4"><ToolTrace steps={d.tool_trace} /></div></Card>
          {d.offer && <OfferCard offer={d.offer} />}
          <Card>
            <CardHeader title="Message draft" sub="Edit before sending. Language and tone match the customer." />
            <div className="space-y-3 p-5 pt-3">
              <textarea ref={ta} data-testid="draft-textarea" dir="auto" value={text} onChange={(e) => setText(e.target.value)} disabled={sent} rows={5}
                className={cn("w-full resize-y rounded-lg border border-line-strong bg-bg p-3 text-sm leading-relaxed focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-60", rtl && "font-arabic text-[15px]")} />
              {err && <p className="text-xs text-rose-300" data-testid="winback-error">{err}</p>}
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={approve} disabled={sent || d.status === "approved" || busy !== null} data-testid="approve-btn">
                  {busy === "approve" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{d.status === "approved" ? "Approved" : "Approve"}<kbd className="ms-1 rounded border border-line-strong px-1 text-[10px] text-muted">A</kbd>
                </Button>
                <Button variant="ghost" onClick={() => ta.current?.focus()} disabled={sent} data-testid="edit-btn"><Pencil className="h-4 w-4" />Edit<kbd className="ms-1 rounded border border-line-strong px-1 text-[10px] text-muted">E</kbd></Button>
                <Button variant="primary" onClick={send} disabled={sent || busy !== null} data-testid="send-btn"><Send className="h-4 w-4" />{sent ? "Sent" : "Send"}<kbd className="ms-1 rounded border border-accent-ink/30 px-1 text-[10px] text-accent-ink/70">S</kbd></Button>
                <Button variant="ghost" className="ms-auto" onClick={onRegen} disabled={regen || sent} data-testid="regen-btn"><RefreshCw className={cn("h-4 w-4", regen && "animate-spin")} />Regenerate</Button>
              </div>
            </div>
          </Card>
        </div>
        <div className="xl:sticky xl:top-20 xl:self-start">
          <PhoneFrame body={text} sent={sent} time={sent ? "just now" : "draft"} />
          <AnimatePresence>
            {sent && (
              <motion.div initial={{ opacity: 0, y: 8, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} className="mx-auto mt-4 flex w-[300px] items-center gap-2 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-300" data-testid="sent-banner">
                <CheckCheck className="h-4 w-4" />Delivered to customer (simulated)
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function Inner() {
  const params = useSearchParams();
  const wantConv = params.get("conv");
  const { data, error, loading, reload, setData } = useAsync(() => api.winback(), []);
  const [sel, setSel] = useState<number | null>(null);
  const [regen, setRegen] = useState(false);
  const [genFor, setGenFor] = useState<number | null>(null);

  const list = useMemo(() => (data ?? []).slice().sort((a, b) => expected(b) - expected(a)), [data]);
  const upsert = useCallback((n: WinbackDraftOut) => setData((p) => { const a = p ?? []; return a.some((x) => x.id === n.id) ? a.map((x) => (x.id === n.id ? n : x)) : [...a, n]; }), [setData]);

  useEffect(() => {
    if (!data || sel != null) return;
    if (wantConv) {
      const ex = data.find((d) => d.conv_id === Number(wantConv));
      if (ex) { setSel(ex.id); return; }
      setGenFor(Number(wantConv));
      api.winbackDraft(Number(wantConv)).then((n) => { upsert(n); setSel(n.id); }).catch(() => {}).finally(() => setGenFor(null));
      return;
    }
    if (list[0]) setSel(list[0].id);
  }, [data, wantConv, sel, list, upsert]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === "TEXTAREA" || t.tagName === "INPUT") return;
      const i = list.findIndex((d) => d.id === sel);
      if (e.key === "j" && list[i + 1]) setSel(list[i + 1].id);
      if (e.key === "k" && list[i - 1]) setSel(list[i - 1].id);
    };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, [list, sel]);

  const cur = list.find((d) => d.id === sel);
  const regenerate = async () => {
    if (!cur) return; setRegen(true);
    try { upsert(await api.winbackDraft(cur.conv_id)); } catch { /* keep current */ } finally { setRegen(false); }
  };

  if (loading && !data) return <><PageHeader title="Win-back inbox" /><div className="grid grid-cols-[320px_1fr] gap-4"><Skeleton className="h-[600px]" /><Skeleton className="h-[600px]" /></div></>;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;
  const pending = list.filter((d) => d.status !== "sent").length;
  return (
    <div data-testid="winback">
      <PageHeader title="Win-back inbox" sub={<><span className="num text-fg">{pending}</span> drafts awaiting review, sorted by expected recovery. <span className="text-faint">J/K to move · A approve · S send</span></>} />
      {list.length === 0 && !genFor ? <Card><Empty icon={<Inbox className="h-6 w-6" />} title="Inbox zero" hint="No recoverable leads yet. Open a conversation and click Draft win-back." /></Card> : (
        <div className="grid items-start gap-4 lg:grid-cols-[320px_1fr]">
          <Card className="max-h-[calc(100vh-170px)] overflow-y-auto p-1.5" data-testid="lead-list">
            {genFor && <div className="m-1 flex items-center gap-2 rounded-lg border border-emerald-400/25 bg-emerald-400/5 p-3 text-xs text-emerald-300"><Loader2 className="h-3.5 w-3.5 animate-spin" />Agent is drafting a win-back for #{genFor}...</div>}
            {list.map((d) => (
              <button key={d.id} onClick={() => setSel(d.id)} data-testid="lead-item"
                className={cn("relative mb-0.5 w-full rounded-lg p-3 text-start transition-colors", sel === d.id ? "bg-raised ring-1 ring-line-strong" : "hover:bg-raised/50")}>
                <div className="flex items-center justify-between"><span className="text-[13px] font-medium">#{d.conv_id} · {d.city}</span><LangBadge lang={d.language} /></div>
                <div className="mt-1.5 flex items-center justify-between"><CauseBadge cause={d.root_cause} />
                  {d.status === "sent" ? <Badge tone="accent"><CheckCheck className="h-3 w-3" />sent</Badge> : d.status === "approved" ? <Badge tone="info">approved</Badge> : null}</div>
                <div className="mt-2 flex items-center justify-between text-xs text-muted"><span>Expected <span className="num font-medium text-fg">{fmtMAD(expected(d))}</span></span><RecovMeter value={d.recoverability} compact /></div>
              </button>
            ))}
          </Card>
          <div>
            {cur ? <Detail key={cur.id} d={cur} onChange={upsert} onRegen={regenerate} regen={regen} /> : <Skeleton className="h-[500px]" />}
          </div>
        </div>
      )}
    </div>
  );
}

export default function WinbackPage() {
  return <Suspense fallback={<Skeleton className="h-96" />}><Inner /></Suspense>;
}
