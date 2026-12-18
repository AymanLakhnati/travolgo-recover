"use client";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useToast } from "@/components/ui/toast";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Check, CheckCheck, ChevronDown, Loader2, Pencil, RefreshCw, Send, Inbox, Bot, ShieldCheck, Target, Clock } from "lucide-react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import type { WinbackDraftOut } from "@/lib/types";
import { Badge, Button, Card, CardHeader, CauseBadge, Empty, ErrorState, LangBadge, PageHeader, RecovMeter, Skeleton } from "@/components/ui";
import { PhoneFrame } from "@/components/chat/phone-frame";
import { OfferCard, ToolTrace } from "@/components/chat/tool-trace";
import { ChatReplay } from "@/components/chat/chat-replay";
import { cn, fmtMAD, hasArabic, isRtlLang } from "@/lib/utils";

const body = (d: WinbackDraftOut) => d.edited_body ?? d.body;
const lost = (d: WinbackDraftOut) => d.lost_aed ?? d.lost_mad;
const expected = (d: WinbackDraftOut) => Math.round((lost(d) * (d.recoverability ?? 0)) / 100);
const intent = (d: WinbackDraftOut) => d.category === "booking_not_completed";

function OriginalChat({ convId }: { convId: number }) {
  const [open, setOpen] = useState(false);
  const { data, loading } = useAsync(() => (open ? api.conversation(convId) : Promise.resolve(null)), [open, convId]);
  return (
    <Card>
      <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between rounded-2xl px-5 py-3 text-[13px] font-medium transition-colors hover:bg-white/[.02]" data-testid="toggle-chat">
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

  const { toast } = useToast();
  const [flight, setFlight] = useState<{ from: DOMRect; to: DOMRect; text: string } | null>(null);
  const send = useCallback(async () => {
    if (sent) return; setBusy("send"); setErr(null);
    const prev = d;
    // "Fly" the message from the editor into the phone preview (<600ms), then mark it sent.
    const from = ta.current?.getBoundingClientRect();
    const to = document.querySelector('[data-testid="phone-bubble"]')?.getBoundingClientRect();
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (from && to && !reduce && to.top < window.innerHeight && to.bottom > 0) setFlight({ from, to, text });
    onChange({ ...d, status: "sent", edited_body: text !== d.body ? text : null }); // optimistic
    try {
      if (dirty) await save();
      const r = await api.winbackSend(d.id);
      setTimeout(() => toast({ tone: "success", icon: <CheckCheck className="h-4 w-4" />, title: `Sent to ${r.to}`, description: `Win-back for chat #${d.conv_id} delivered on WhatsApp (simulated).`, testid: "sent-toast" }), 650);
    } catch (e) { onChange(prev); setErr(e instanceof Error ? e.message : "Send failed"); } finally { setBusy(null); }
  }, [d, sent, dirty, save, text, onChange, toast]);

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
      {flight && typeof document !== "undefined" && createPortal(
        <motion.div aria-hidden dir="auto" data-testid="send-flight"
          className={cn("pointer-events-none fixed z-[90] overflow-hidden rounded-lg rounded-tr-sm bg-wa-out px-2.5 py-1.5 text-[13px] leading-relaxed text-[#e9edef] shadow-[0_20px_50px_-10px_rgba(0,0,0,.8),0_0_30px_-6px_rgba(52,211,153,.6)]", rtl && "font-arabic")}
          initial={{ left: flight.from.left + 12, top: flight.from.top + 8, width: Math.min(flight.from.width - 24, 420), height: Math.min(flight.from.height - 16, 120), opacity: 0.95, scale: 1 }}
          animate={{ left: flight.to.left, top: flight.to.top, width: flight.to.width, height: Math.min(flight.to.height, 160), opacity: [0.95, 1, 0], scale: [1, 0.92, 1] }}
          transition={{ duration: 0.55, ease: [0.65, 0, 0.35, 1], opacity: { duration: 0.55, times: [0, 0.8, 1] } }}
          onAnimationComplete={() => setFlight(null)}>
          <span className="line-clamp-4 whitespace-pre-wrap">{flight.text}</span>
        </motion.div>, document.body)}
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold tracking-tight">Chat <span className="num">#{d.conv_id}</span> · {d.city}</h2>
        <LangBadge lang={d.language} /><CauseBadge cause={d.root_cause} />
        <Badge tone={sent ? "accent" : d.status === "approved" ? "info" : "neutral"} data-testid="draft-status">{d.status}</Badge>
        <Badge tone={d.source === "stub" ? "warn" : "neutral"}>source: {d.source}</Badge>
        <div className="flex w-full items-center gap-4 text-xs text-muted sm:ms-auto sm:w-auto">
          <span title="Assumed value: MultiWOZ has no prices">At stake <span className="num text-fg">{fmtMAD(lost(d))}</span> <span className="text-faint">(assumed)</span></span><RecovMeter value={d.recoverability} compact />
        </div>
      </div>
      <div className="flex flex-wrap items-start gap-2 rounded-xl border border-line bg-white/[.02] px-4 py-3 text-xs text-muted" data-testid="winback-context">
        <Badge tone={intent(d) ? "accent" : "neutral"}>{intent(d) ? "booking intent" : "info request"}</Badge>
        {d.dialogue_id && <span className="font-mono text-[11px] text-faint">MultiWOZ {d.dialogue_id}</span>}
        {d.summary && <p className="w-full leading-relaxed"><span className="text-faint">Why they left (Claude autopsy): </span>{d.summary}</p>}
      </div>
      <OriginalChat convId={d.conv_id} />
      <div className="grid gap-4 xl:grid-cols-[1fr_330px]">
        <div className="space-y-4">
          <Card><CardHeader icon={<Bot />} title="Agent tool trace" sub="Discount cap is enforced in code, not by the model" /><div className="p-5 pt-4"><ToolTrace steps={d.tool_trace} /></div></Card>
          {d.offer && <OfferCard offer={d.offer} />}
          <Card>
            <CardHeader title="Message draft" sub="Edit before sending. Every price comes from make_offer (AED)." />
            <div className="space-y-3 p-5 pt-3" data-testid="winback-draft">
              <textarea ref={ta} data-testid="draft-textarea" dir="auto" value={text} onChange={(e) => setText(e.target.value)} disabled={sent} rows={5}
                className={cn("w-full resize-y rounded-lg border border-line-strong bg-bg p-3 text-sm leading-relaxed focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-60", rtl && "font-arabic text-[15px]")} />
              {err && <p className="text-xs text-rose-300" data-testid="winback-error">{err}</p>}
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={approve} disabled={sent || d.status === "approved" || busy !== null} data-testid="approve-btn">
                  {busy === "approve" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{d.status === "approved" ? "Approved" : "Approve"}<kbd className="ms-1 hidden rounded md:inline border border-line-strong px-1 text-[10px] text-muted">A</kbd>
                </Button>
                <Button variant="ghost" onClick={() => ta.current?.focus()} disabled={sent} data-testid="edit-btn"><Pencil className="h-4 w-4" />Edit<kbd className="ms-1 hidden rounded md:inline border border-line-strong px-1 text-[10px] text-muted">E</kbd></Button>
                <Button variant="primary" onClick={send} disabled={sent || busy !== null} data-testid="send-btn"><Send className="h-4 w-4" />{sent ? "Sent" : "Send"}<kbd className="ms-1 hidden rounded md:inline border border-accent-ink/30 px-1 text-[10px] text-accent-ink/70">S</kbd></Button>
                <Button variant="ghost" className="ms-auto" onClick={onRegen} disabled={regen || sent} data-testid="regen-btn"><RefreshCw className={cn("h-4 w-4", regen && "animate-spin")} />Regenerate</Button>
              </div>
            </div>
          </Card>
        </div>
        <div className="xl:sticky xl:top-20 xl:self-start">
          <div data-testid="winback-phone"><PhoneFrame body={text} sent={sent} time={sent ? "just now" : "draft"} /></div>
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

  const list = useMemo(() => (data ?? []).slice().sort((a, b) => (Number(intent(b)) - Number(intent(a))) || (expected(b) - expected(a))), [data]);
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

  if (loading && !data) return (
    <div data-testid="winback-loading">
      <PageHeader eyebrow="Agent + human in the loop" title="Win-back inbox" />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[74px] rounded-2xl" />)}</div>
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <div className="space-y-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[92px] rounded-xl" />)}</div>
        <div className="space-y-4"><Skeleton className="h-10 w-2/3" /><Skeleton className="h-12 rounded-2xl" /><div className="grid gap-4 xl:grid-cols-[1fr_330px]"><Skeleton className="h-[420px] rounded-2xl" /><Skeleton className="h-[420px] rounded-[38px]" /></div></div>
      </div>
    </div>
  );
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;
  const pending = list.filter((d) => d.status !== "sent").length;
  const sentN = list.filter((d) => d.status === "sent").length;
  const expTotal = list.filter((d) => d.status !== "sent").reduce((a, d) => a + expected(d), 0);
  const capped = list.filter((d) => d.offer?.capped).length;
  const stats: [React.ElementType, string, string, string][] = [
    [Clock, "Pending review", String(pending), "text-fg"],
    [Target, "Expected", fmtMAD(expTotal), "text-accent"],
    [ShieldCheck, "Capped in code", String(capped), "text-amber-200"],
    [CheckCheck, "Sent", String(sentN), "text-fg"],
  ];
  return (
    <div data-testid="winback">
      <PageHeader eyebrow={<><Bot className="h-3.5 w-3.5" />Agent drafts, a human approves</>} title="Win-back inbox" sub={<><span className="num text-fg">{pending}</span> drafts for real MultiWOZ customers who left without booking. Claude Opus used tools on the Cambridge inventory to write each one; booking-intent chats first. <span className="hidden text-faint md:inline">J/K to move · A approve · S send</span></>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="winback-stats">
        {stats.map(([I, l, v, c], i) => (
          <motion.div key={l} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: i * 0.04 }}>
            <Card className="flex items-center gap-3 p-3.5">
              <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[.08] bg-white/[.03] text-muted sm:flex"><I className="h-4 w-4" /></span>
              <div className="min-w-0"><div className="truncate text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">{l}</div><div className={cn("num truncate text-[16px] font-semibold tracking-tight", c)}>{v}</div></div>
            </Card>
          </motion.div>
        ))}
      </div>
      {list.length === 0 && !genFor ? <Card><Empty icon={<Inbox className="h-6 w-6" />} title="Inbox zero" hint="No recoverable leads yet. Open a conversation and click Draft win-back." /></Card> : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[320px_1fr]">
          <Card className="no-scrollbar flex gap-1.5 overflow-x-auto p-1.5 lg:sticky lg:top-[76px] lg:block lg:max-h-[calc(100vh-100px)] lg:overflow-y-auto" data-testid="lead-list">
            {genFor && <div className="m-1 flex items-center gap-2 rounded-lg border border-emerald-400/25 bg-emerald-400/5 p-3 text-xs text-emerald-300"><Loader2 className="h-3.5 w-3.5 animate-spin" />Agent is drafting a win-back for #{genFor}...</div>}
            {list.map((d) => (
              <button key={d.id} onClick={() => setSel(d.id)} data-testid="lead-item"
                className={cn("relative w-[250px] shrink-0 rounded-xl p-3 text-start transition-colors lg:mb-0.5 lg:w-full", sel === d.id ? "bg-white/[.06] ring-1 ring-white/[.12]" : "hover:bg-white/[.03]")}>
                {sel === d.id && <motion.span layoutId="lead-active" className="absolute inset-y-3 left-0 hidden w-[2px] rounded-full bg-accent shadow-[0_0_10px_rgba(52,211,153,.8)] lg:block" />}
                <div className="flex items-center justify-between"><span className="text-[13px] font-medium">#{d.conv_id} · {d.city}</span>{intent(d) ? <Badge tone="accent">intent</Badge> : <LangBadge lang={d.language} />}</div>
                {d.offer && <div className="mt-1 truncate text-[11px] text-faint">{d.offer.hotel_name} · <span className="num">{d.offer.currency ?? "AED"} {(d.offer.nightly ?? d.offer.nightly_mad).toLocaleString("en-US")}</span>/night</div>}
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
