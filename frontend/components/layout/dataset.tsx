"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Database, Globe2, Info } from "lucide-react";
import { motion } from "framer-motion";
import type { DatasetId } from "@/lib/types";
import { Tip } from "@/components/ui";
import { cn } from "@/lib/utils";

const KEY = "tg-dataset";
/** Pages that read ?dataset= */
const DATASET_PAGES = ["/", "/conversations"];

export const DATASETS: Record<DatasetId, { short: string; long: string; desc: string }> = {
  synthetic: { short: "Synthetic WhatsApp", long: "Synthetic WhatsApp chats", desc: "300 generated WhatsApp chats across Dubai, Marrakech, Casablanca and Istanbul in 5 language registers. Revenue uses the quoted prices." },
  multiwoz: { short: "Real MultiWOZ hotel", long: "Real dialogues (MultiWOZ 2.2, Cambridge)", desc: "Real human-written hotel-booking dialogues from MultiWOZ 2.2 (MIT licence), Cambridge UK, English. Money figures use an assumed nightly rate." },
};

const Ctx = createContext<{ dataset: DatasetId; ready: boolean; setDataset: (d: DatasetId) => void }>({ dataset: "synthetic", ready: false, setDataset: () => {} });
export const useDataset = () => useContext(Ctx);

const valid = (v: string | null): v is DatasetId => v === "synthetic" || v === "multiwoz";

export function DatasetProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [dataset, setState] = useState<DatasetId>("synthetic");
  const [ready, setReady] = useState(false);

  // URL wins over localStorage; read on mount (avoids useSearchParams in the layout).
  useEffect(() => {
    const u = new URLSearchParams(window.location.search).get("dataset");
    const l = localStorage.getItem(KEY);
    if (valid(u)) { setState(u); localStorage.setItem(KEY, u); }
    else if (valid(l)) setState(l);
    setReady(true);
  }, []);

  // Keep ?dataset= on the pages that use it.
  useEffect(() => {
    if (!ready || !DATASET_PAGES.includes(path)) return;
    const sp = new URLSearchParams(window.location.search);
    const want = dataset === "synthetic" ? null : dataset;
    if (sp.get("dataset") === want) return;
    if (want) sp.set("dataset", want); else sp.delete("dataset");
    const q = sp.toString();
    router.replace(`${path}${q ? `?${q}` : ""}`, { scroll: false });
  }, [dataset, path, ready, router]);

  const setDataset = useCallback((d: DatasetId) => { setState(d); localStorage.setItem(KEY, d); }, []);
  return <Ctx.Provider value={{ dataset, ready, setDataset }}>{children}</Ctx.Provider>;
}

export function DatasetSwitch({ className, full }: { className?: string; full?: boolean }) {
  const { dataset, setDataset } = useDataset();
  return (
    <div role="radiogroup" aria-label="Dataset" data-testid="dataset-switch"
      className={cn("relative inline-flex items-center gap-0.5 rounded-lg border border-white/[.09] bg-white/[.03] p-0.5 text-[12px]", full && "w-full", className)}>
      {(["synthetic", "multiwoz"] as DatasetId[]).map((d) => {
        const on = dataset === d;
        const Icon = d === "synthetic" ? Database : Globe2;
        return (
          <button key={d} role="radio" aria-checked={on} onClick={() => setDataset(d)} data-testid={`dataset-${d}`} title={DATASETS[d].long}
            className={cn("relative flex h-7 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2.5 font-medium transition-colors", full && "flex-1", on ? "text-fg" : "text-muted hover:text-fg")}>
            {on && <motion.span layoutId={`ds-${full ? "f" : "c"}`} className={cn("absolute inset-0 rounded-md ring-1", d === "multiwoz" ? "bg-sky-400/10 ring-sky-400/30" : "bg-white/[.07] ring-white/[.12]")} transition={{ type: "spring", duration: 0.3, bounce: 0.15 }} />}
            <Icon className={cn("relative h-3.5 w-3.5", on && (d === "multiwoz" ? "text-sky-300" : "text-accent"))} />
            <span className="relative">{DATASETS[d].short}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Small marker shown next to money figures when revenue is an explicit assumption. */
export function AssumedMark({ show = true, className, note }: { show?: boolean; className?: string; note?: string | null }) {
  if (!show) return null;
  return (
    <Tip wide text={note || "MultiWOZ dialogues have no prices. Lost revenue uses an assumed nightly rate x nights, so treat these figures as illustrative."}>
      <span data-testid="assumed-mark" className={cn("ms-1.5 inline-flex cursor-help items-center gap-0.5 rounded border border-sky-400/30 bg-sky-400/10 px-1 py-px align-middle text-[9.5px] font-semibold uppercase tracking-wide text-sky-300", className)}>
        <Info className="h-2.5 w-2.5" />assumed rate
      </span>
    </Tip>
  );
}
