"use client";
import { ArrowLeft, CheckCheck, Check, Phone, Video } from "lucide-react";
import { cn, hasArabic } from "@/lib/utils";

export function PhoneFrame({ body, sent, time = "now", name = "TravolGo", className }: { body: string; sent?: boolean; time?: string; name?: string; className?: string }) {
  const rtl = hasArabic(body);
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
            <div dir="auto" data-testid="phone-bubble" data-rtl={rtl ? "1" : "0"} className={cn("max-w-[88%] rounded-lg rounded-tr-sm bg-wa-out px-2.5 py-1.5 text-[13px] leading-relaxed text-[#e9edef] shadow", rtl && "font-arabic text-[14px]")}>
              <span className="whitespace-pre-wrap break-words">{body || "..."}</span>
              <span dir="ltr" className="float-right ms-2 mt-1.5 inline-flex items-center gap-0.5 text-[10px] text-white/55">
                {time}
                {sent ? <CheckCheck data-testid="sent-tick" className="h-3 w-3 text-sky-300" /> : <Check className="h-3 w-3" />}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 bg-[#202c33] px-3 py-2">
          <div className="h-7 flex-1 rounded-full bg-[#2a3942] px-3 text-[11px] leading-7 text-[#8696a0]">Message</div>
        </div>
      </div>
    </div>
  );
}
