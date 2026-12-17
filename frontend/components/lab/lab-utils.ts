import type { SlotValue } from "@/lib/types";

export const SLOT_ORDER = [
  "hotel-name", "hotel-type", "hotel-area", "hotel-pricerange", "hotel-stars",
  "hotel-parking", "hotel-internet", "hotel-bookday", "hotel-bookpeople", "hotel-bookstay",
];
const SLOT_LABEL: Record<string, string> = {
  "hotel-area": "Area", "hotel-bookday": "Day", "hotel-bookpeople": "People", "hotel-bookstay": "Nights",
  "hotel-internet": "Internet", "hotel-name": "Name", "hotel-parking": "Parking", "hotel-pricerange": "Price range",
  "hotel-stars": "Stars", "hotel-type": "Type",
};
export const slotLabel = (s: string) => SLOT_LABEL[s] ?? s.replace(/^hotel-/, "").replace(/^book/, "book ");

export const METHOD: Record<string, { name: string; bar: string; text: string; dot: string }> = {
  none: { name: "Predict nothing", bar: "bg-zinc-700", text: "text-zinc-400", dot: "bg-zinc-500" },
  rules: { name: "Rules", bar: "bg-sky-400", text: "text-sky-300", dot: "bg-sky-400" },
  qwen: { name: "Qwen2.5-1.5B", bar: "bg-violet-400/80", text: "text-violet-300", dot: "bg-violet-400" },
  claude: { name: "Claude", bar: "bg-emerald-400/80", text: "text-emerald-300", dot: "bg-emerald-400" },
  hybrid: { name: "Claude + rules", bar: "bg-gradient-to-r from-emerald-500 to-teal-300", text: "text-teal-200", dot: "bg-teal-300" },
};
export const methodName = (id: string) => METHOD[id]?.name ?? id;
export const METHOD_ORDER = ["none", "rules", "qwen", "claude", "hybrid"];

const norm = (v: string) => v.trim().toLowerCase();
export const isEmpty = (v: SlotValue | undefined) => v == null || v === "" || v === "none" || (Array.isArray(v) && v.length === 0);
export const show = (v: SlotValue | undefined) => (isEmpty(v) ? "" : Array.isArray(v) ? v[0] : String(v));

/** ok: both empty or pred matches any gold alternative. */
export function cellState(gold: SlotValue | undefined, pred: SlotValue | undefined): "ok" | "empty" | "miss" | "overfill" | "wrong" {
  const g = isEmpty(gold), p = isEmpty(pred);
  if (g && p) return "empty";
  if (g && !p) return "overfill";
  if (!g && p) return "miss";
  const golds = (Array.isArray(gold) ? gold : [gold as string]).map(norm);
  const preds = (Array.isArray(pred) ? pred : [pred as string]).map(norm);
  return preds.some((x) => golds.includes(x)) ? "ok" : "wrong";
}
