"use client";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, CheckCheck, Check, Phone, Video } from "lucide-react";
import { cn, hasArabic } from "@/lib/utils";

export function PhoneFrame({ body, sent, time = "now", name = "TravolGo", className }: { body: string; sent?: boolean; time?: string; name?: string; className?: string }) {
  const rtl = hasArabic(body);
  // Delivered (grey double tick) then read (blue) shortly after sending.
  const [read, setRead] = useState(!!sent);
  useEffect(() => {
    if (!sent) { setRead(false); return; }
    const t = setTimeout(() => setRead(true), 700);
    return () => clearTimeout(t);
  }, [sent]);
  return (
    <div className={cn("mx-auto w-[300px] rounded-[38px] border border-line-strong bg-[#050506] p-[10px] shadow-[0_30px_80px_-30px_rgba(0,0,0,.9),0_0_0_1px_rgba(255,255,255,.03)]", className)} data-testid="phone-frame">
      <div className="overflow-hidden rounded-[30px] bg-wa-bg">
        <div className="flex items-center gap-2.5 bg-[#202c33] px-3 pb-2.5 pt-3.5 text-[#e9edef]">
          <ArrowLeft className="h-4 w-4" />
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-ink">T</div>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-[13px] font-medium">{name}</div>
            <div className="text-[10.5px] text-[#8696a0]">Business account</div>
          </div>
          <Video className="h-4 w-4 text-[#aebac1]" /><Phone className="h-4 w-4 text-[#aebac1]" />
        </div>
        <div className="wa-pattern flex min-h-[300px] flex-col justify-end p-3">
          <div className="mb-auto self-center rounded-md bg-[#182229] px-2 py-1 text-[10px] uppercase text-[#8696a0]">Today</div>
          <div className="flex justify-end">
            <motion.div key={sent ? "sent" : "draft"} initial={sent ? { scale: 0.94, opacity: 0.4 } : false} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.45, type: "spring", stiffness: 500, damping: 26 }}
              dir="auto" data-testid="phone-bubble" data-rtl={rtl ? "1" : "0"} className={cn("max-w-[88%] origin-bottom-right rounded-lg rounded-tr-sm bg-wa-out px-2.5 py-1.5 text-[13px] leading-relaxed text-[#e9edef] shadow", rtl && "font-arabic text-[14px]")}>
              <span className="whitespace-pre-wrap break-words">{body || "..."}</span>
              <span dir="ltr" className="float-right ms-2 mt-1.5 inline-flex items-center gap-0.5 text-[10px] text-white/55">
                {time}
                {sent ? <CheckCheck data-testid="sent-tick" data-read={read ? "1" : "0"} className={cn("h-3.5 w-3.5 transition-colors duration-300", read ? "text-sky-400" : "text-white/55")} /> : <Check className="h-3 w-3" />}
              </span>
            </motion.div>
          </div>
        </div>
        <div className="flex items-center gap-2 bg-[#202c33] px-3 py-2">
          <div className="h-7 flex-1 rounded-full bg-[#2a3942] px-3 text-[11px] leading-7 text-[#8696a0]">Message</div>
        </div>
      </div>
    </div>
  );
}
