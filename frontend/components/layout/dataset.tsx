"use client";
import { createContext, useContext } from "react";
import { Info } from "lucide-react";
import type { DatasetId } from "@/lib/types";
import { Tip } from "@/components/ui";
import { cn } from "@/lib/utils";

export const DATASETS: Record<DatasetId, { short: string; long: string; desc: string }> = {
  synthetic: { short: "Synthetic WhatsApp", long: "Synthetic WhatsApp chats", desc: "Retired from the product: generated chats used during development." },
  multiwoz: { short: "Real MultiWOZ hotel", long: "Real dialogues (MultiWOZ 2.2, Cambridge)", desc: "Real human-written hotel-booking dialogues from MultiWOZ 2.2 (MIT licence), Cambridge UK, English. Money figures use an assumed nightly rate in AED." },
};

/** The product runs on the real MultiWOZ 2.2 hotel dialogues only. The context stays so pages keep one source of truth. */
const Ctx = createContext<{ dataset: DatasetId; ready: boolean; setDataset: (d: DatasetId) => void }>({ dataset: "multiwoz", ready: true, setDataset: () => {} });
export const useDataset = () => useContext(Ctx);

export function DatasetProvider({ children }: { children: React.ReactNode }) {
  return <Ctx.Provider value={{ dataset: "multiwoz", ready: true, setDataset: () => {} }}>{children}</Ctx.Provider>;
}

/** Retired: there is one dataset now. Kept as a no-op so older imports still compile. */
export function DatasetSwitch(_: { className?: string; full?: boolean }) {
  return null;
}

/** Small marker shown next to money figures when revenue is an explicit assumption. */
export function AssumedMark({ show = true, className, note }: { show?: boolean; className?: string; note?: string | null }) {
  if (!show) return null;
  return (
    <Tip wide text={note || "MultiWOZ dialogues have no prices. Lost revenue uses an assumed nightly rate in AED (60/100/160 GBP by price range at 4.65 AED per GBP) x nights, so treat these figures as illustrative."}>
      <span data-testid="assumed-mark" className={cn("ms-1.5 inline-flex cursor-help items-center gap-0.5 rounded border border-sky-400/30 bg-sky-400/10 px-1 py-px align-middle text-[9.5px] font-semibold uppercase tracking-wide text-sky-300", className)}>
        <Info className="h-2.5 w-2.5" />assumed rate
      </span>
    </Tip>
  );
}
