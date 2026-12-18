"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Calendar, Check, Hotel, Loader2, MapPin, RotateCcw, Tag, UploadCloud, Banknote, Eye, Search, MessageSquareReply } from "lucide-react";
import { api, assetUrl } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import type { PriceBeatResult } from "@/lib/types";
import { Badge, Button, Card, CardHeader, ErrorState, PageHeader, Skeleton } from "@/components/ui";
import { PhoneFrame } from "@/components/chat/phone-frame";
import { OfferCard, ToolTrace } from "@/components/chat/tool-trace";
import { cn, fmtMAD } from "@/lib/utils";

const STEPS = ["Uploading screenshot", "Locating the listing card", "Reading hotel name and dates", "Parsing price and currency", "Searching our inventory", "Building the counter-offer"];

export default function PricePage() {
  const samples = useAsync(() => api.priceSamples(), []);
  const [preview, setPreview] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [step, setStep] = useState(0);
  const [res, setRes] = useState<PriceBeatResult | null>(null);
  const [err, setErr] = useState<Error | null>(null);
  const [drag, setDrag] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  const run = useCallback(async (arg: { file?: File; sampleId?: string }, url: string) => {
    setPreview(url); setRes(null); setErr(null); setRunning(true); setStep(0);
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 900);
    const minWait = new Promise((r) => setTimeout(r, 2600));
    try {
      const [r] = await Promise.all([api.priceBeat(arg), minWait]);
      setRes(r);
    } catch (e) { setErr(e instanceof Error ? e : new Error("Failed")); }
    finally { if (timer.current) clearInterval(timer.current); setRunning(false); }
  }, []);

  const onFile = (f?: File) => { if (f && f.type.startsWith("image/")) run({ file: f }, URL.createObjectURL(f)); };
  const reset = () => { setPreview(null); setRes(null); setErr(null); setRunning(false); };
  const ex = res?.extracted;

  return (
    <div data-testid="price">
      <PageHeader eyebrow={<><Eye className="h-3.5 w-3.5" />Claude vision + tools</>} title="Beat this price" sub="A customer sends a competitor screenshot of a Cambridge hotel (in GBP, EUR or AED). Claude vision reads it, converts it to AED, and answers with an honest counter-offer from our MultiWOZ Cambridge inventory, within a discount cap enforced in code." />
      <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-3" data-testid="price-steps">
        {([[Eye, "Read", "Claude vision extracts hotel, dates and price"], [Search, "Match", "Agent searches our inventory and price drops"], [MessageSquareReply, "Counter", "Reply drafted in the customer's language"]] as const).map(([I, t, d], i) => (
          <div key={t} className="flex items-center gap-3 rounded-xl border border-white/[.07] bg-white/[.02] px-3.5 py-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-400/25 bg-emerald-400/10 text-emerald-300"><I className="h-3.5 w-3.5" /></span>
            <div className="min-w-0 text-xs"><span className="num me-1.5 text-faint">0{i + 1}</span><span className="font-semibold text-fg">{t}</span><p className="truncate text-muted">{d}</p></div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1fr_330px]">
        <div className="space-y-4" data-testid="price-stage">
          {!preview ? (
            <Card>
              <div role="button" tabIndex={0} data-testid="dropzone"
                onClick={() => file.current?.click()} onKeyDown={(e) => e.key === "Enter" && file.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
                onDrop={(e) => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files[0]); }}
                className={cn("group m-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed py-14 transition-colors", drag ? "border-accent bg-accent/5" : "border-white/[.12] hover:border-emerald-400/40 hover:bg-emerald-400/[.03]")} style={{ outline: "none" }}>
                <div className="relative mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/25 bg-emerald-400/10 shadow-[0_0_30px_-6px_rgba(52,211,153,.5)] transition-transform group-hover:scale-105"><UploadCloud className="h-5 w-5 text-accent" /></div>
                <p className="text-sm font-medium">Drop a competitor screenshot</p>
                <p className="mt-1 text-xs text-muted">PNG or JPG from Booking, Agoda, Expedia... or click to browse</p>
                <input ref={file} type="file" accept="image/*" hidden data-testid="file-input" onChange={(e) => onFile(e.target.files?.[0])} />
              </div>
              <div className="border-t border-line px-5 py-4">
                <div className="mb-3 text-[11px] font-medium uppercase tracking-wider text-muted">Or try a sample</div>
                {samples.error ? <p className="text-xs text-muted">Samples unavailable.</p> : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" data-testid="samples">
                    {samples.loading && !samples.data ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />) : samples.data?.map((s) => (
                      <button key={s.id} onClick={() => run({ sampleId: s.id }, assetUrl(s.url))} data-testid="sample" className="group overflow-hidden rounded-xl border border-white/[.08] text-start transition-all hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-[0_0_24px_-8px_rgba(52,211,153,.4)]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={assetUrl(s.url)} alt={s.label} className="h-24 w-full bg-white object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]" />
                        <div className="truncate px-2.5 py-2 text-xs text-muted group-hover:text-fg">{s.label}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          ) : (
            <Card>
              <CardHeader title="Competitor screenshot" right={<Button variant="ghost" size="sm" onClick={reset} disabled={running}><RotateCcw className="h-3.5 w-3.5" />Try another</Button>} />
              <div className="grid gap-5 p-5 md:grid-cols-[1.1fr_1fr]">
                <div className="relative overflow-hidden rounded-lg border border-line bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={preview} alt="competitor screenshot" className="w-full" data-testid="preview-img" />
                  {running && <motion.div className="absolute inset-x-0 h-16 bg-gradient-to-b from-transparent via-emerald-400/30 to-transparent" initial={{ top: "-20%" }} animate={{ top: "100%" }} transition={{ repeat: Infinity, duration: 1.6, ease: "linear" }} />}
                </div>
                <div>
                  {running && (
                    <div data-testid="vision-steps">
                      <p className="mb-3 flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin text-accent" /><span className="shimmer-text font-medium">Claude vision is reading the screenshot…</span></p>
                      <ul className="space-y-2">
                        {STEPS.map((s, i) => (
                          <li key={s} className={cn("flex items-center gap-2 text-[13px] transition-opacity", i <= step ? "opacity-100" : "opacity-30")}>
                            <span className={cn("flex h-4 w-4 items-center justify-center rounded-full border", i < step ? "border-emerald-400/50 bg-emerald-400/15" : "border-line-strong")}>{i < step ? <Check className="h-2.5 w-2.5 text-emerald-300" /> : i === step ? <Loader2 className="h-2.5 w-2.5 animate-spin text-accent" /> : null}</span>
                            <span className={i === step ? "text-fg" : "text-muted"}>{s}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {err && <ErrorState error={err} onRetry={reset} />}
                  {ex && !running && (
                    <motion.div initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.1 } } }} data-testid="extracted">
                      <div className="mb-3 flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-muted">Extracted by Claude vision{res && <Badge tone={res.source === "stub" ? "warn" : "info"}>source: {res.source}</Badge>}</div>
                      <dl className="space-y-2.5">
                        {[
                          [Hotel, "Hotel", ex.hotel], [MapPin, "City", ex.city ?? "-"],
                          [Calendar, "Dates", ex.check_in && ex.check_out ? `${ex.check_in} to ${ex.check_out}${ex.nights ? ` (${ex.nights} nights)` : ""}` : "-"],
                          [Banknote, "Price", ex.price_total != null ? `${ex.price_total.toLocaleString("en-US")} ${ex.currency}${ex.price_per_night ? ` · ${ex.price_per_night.toLocaleString("en-US")}/night` : ""}` : ex.price_per_night != null ? `${ex.price_per_night.toLocaleString("en-US")} ${ex.currency}/night` : "-"],
                        ].map(([Ic, k, v]) => {
                          const I = Ic as React.ElementType;
                          return (
                            <motion.div key={k as string} variants={{ hidden: { opacity: 0, x: -8 }, show: { opacity: 1, x: 0 } }} className="flex items-start gap-3 rounded-lg border border-white/[.07] bg-black/20 px-3 py-2">
                              <I className="mt-0.5 h-4 w-4 text-accent" /><div><dt className="text-[11px] text-muted">{k as string}</dt><dd className="num text-sm font-medium" data-testid={`ex-${(k as string).toLowerCase()}`}>{v as string}</dd></div>
                            </motion.div>
                          );
                        })}
                      </dl>
                    </motion.div>
                  )}
                </div>
              </div>
            </Card>
          )}

          <AnimatePresence>
            {res && !running && (
              <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }} className="space-y-4" data-testid="counter">
                {res.offer ? <OfferCard offer={res.offer} /> : <Card className="p-5 text-sm text-muted">No inventory option beats this price.</Card>}
                {res.alternatives.length > 0 && (
                  <Card><CardHeader title="Other options considered" /><div className="flex flex-wrap gap-2 p-5 pt-3">
                    {res.alternatives.slice(0, 5).map((a, i) => <Badge key={i} className="text-fg">{String(a.hotel ?? a.name ?? a.hotel_name ?? "Option")}{(a.price_aed_night ?? a.nightly_mad ?? a.price_mad) != null ? ` · ${fmtMAD(Number(a.price_aed_night ?? a.nightly_mad ?? a.price_mad))}` : ""}</Badge>)}
                  </div></Card>
                )}
                <Card><CardHeader title="Agent tool trace" /><div className="p-5 pt-4"><ToolTrace steps={res.tool_trace} /></div></Card>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="lg:sticky lg:top-20">
          <div className="mb-3 flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-muted"><Tag className="h-3.5 w-3.5" />WhatsApp reply</div>
          {res && !running ? <PhoneFrame body={res.message} time="now" /> : (
            <div className="mx-auto w-[300px] rounded-[38px] border border-white/[.08] bg-black/40 p-[10px]" data-testid="phone-placeholder">
              <div className="flex h-[400px] flex-col overflow-hidden rounded-[30px] bg-wa-bg/70">
                <div className="flex items-center gap-2.5 bg-[#202c33]/70 px-3 pb-2.5 pt-3.5"><Skeleton className="h-8 w-8 rounded-full" /><Skeleton className="h-3 w-24" /></div>
                <div className="wa-pattern flex flex-1 flex-col justify-end gap-2 p-3 opacity-80">
                  <Skeleton className="h-10 w-3/5 rounded-lg" /><div className="flex justify-end"><Skeleton className="h-16 w-4/5 rounded-lg" /></div>
                  <p className="mx-auto mb-auto mt-6 max-w-[190px] -order-1 text-center text-xs leading-relaxed text-muted">{running ? "Drafting the counter-offer..." : "The counter-offer message appears here once the screenshot is read."}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
