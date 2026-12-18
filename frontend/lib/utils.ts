import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...i: ClassValue[]) => twMerge(clsx(i));

/** All money in the product is UAE dirhams (AED). API field names ending in _mad are historical. */
export const CURRENCY = "AED";
export const fmtAED = (n: number | null | undefined) =>
  n == null ? "-" : `${Math.round(n).toLocaleString("en-US")} AED`;
/** @deprecated legacy name, formats AED */
export const fmtMAD = fmtAED;
export const fmtNum = (n: number) => Math.round(n).toLocaleString("en-US");
export const fmtPct = (n: number, d = 0) => `${(n * 100).toFixed(d)}%`;

export const CAUSE_LABEL: Record<string, string> = {
  price_too_high: "Price too high",
  slow_or_no_reply: "Slow or no reply",
  missing_info: "Missing info",
  no_availability_or_poor_alternatives: "No availability / poor alternatives",
  payment_friction: "Payment friction",
  trust_or_safety_concern: "Trust or safety concern",
  language_mismatch: "Language mismatch",
  bot_misunderstanding: "Bot misunderstanding",
};
export const causeLabel = (c?: string | null) =>
  !c ? "-" : CAUSE_LABEL[c] ?? c.replace(/_/g, " ").replace(/^./, (m) => m.toUpperCase());

export const LANG_LABEL: Record<string, string> = {
  en: "English", fr: "Français", ar: "العربية", darija: "Darija", arabizi: "Arabizi",
};
export const LANG_SHORT: Record<string, string> = { en: "EN", fr: "FR", ar: "AR", darija: "DAR", arabizi: "3RB" };
export const langLabel = (l: string) => LANG_LABEL[l] ?? l;

export const isRtlLang = (l?: string) => l === "ar" || l === "darija";
export const hasArabic = (s: string) => /[؀-ۿ]/.test(s);

// single-hue (emerald) sequential ramp, light surface -> bright on dark
export function seq(t: number): string {
  const x = Math.max(0, Math.min(1, t));
  const a = 0.08 + x * 0.82;
  return `rgba(52,211,153,${a.toFixed(3)})`;
}
export function recovColor(r: number | null | undefined) {
  if (r == null) return "#5c5c66";
  if (r >= 70) return "#34d399";
  if (r >= 40) return "#fbbf24";
  return "#f87171";
}
export const fmtTime = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
};
export const fmtDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
export const dayKey = (iso: string) => iso.slice(0, 10);
