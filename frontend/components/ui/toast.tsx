"use client";
import { createContext, useCallback, useContext, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ToastInput {
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: "neutral" | "success" | "accent";
  action?: { label: string; onClick: () => void };
  /** ms; 0 keeps it until dismissed */
  duration?: number;
  id?: string;
  testid?: string;
}
interface ToastItem extends ToastInput { id: string }

const Ctx = createContext<{ toast: (t: ToastInput) => string; dismiss: (id: string) => void }>({ toast: () => "", dismiss: () => {} });
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id: string) => setItems((p) => p.filter((t) => t.id !== id)), []);
  const toast = useCallback((t: ToastInput) => {
    const id = t.id ?? `t${++seq.current}`;
    setItems((p) => [...p.filter((x) => x.id !== id), { ...t, id }].slice(-3));
    const d = t.duration ?? 4000;
    if (d > 0) setTimeout(() => dismiss(id), d);
    return id;
  }, [dismiss]);
  return (
    <Ctx.Provider value={{ toast, dismiss }}>
      {children}
      <div className="pointer-events-none fixed inset-x-3 bottom-[84px] z-[70] flex flex-col items-center gap-2 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:items-end md:bottom-5" aria-live="polite">
        <AnimatePresence initial={false}>
          {items.map((t) => (
            <motion.div key={t.id} layout initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 420, damping: 32 }} data-testid={t.testid ?? "toast"}
              className={cn("glass-strong pointer-events-auto flex w-full max-w-[380px] items-start gap-3 rounded-2xl border p-3.5 shadow-[0_20px_60px_-20px_rgba(0,0,0,.9)]",
                t.tone === "success" ? "border-emerald-400/30" : t.tone === "accent" ? "border-emerald-400/25" : "border-white/10")}>
              {t.icon && <span className={cn("mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border", t.tone === "success" ? "border-emerald-400/30 bg-emerald-400/15 text-emerald-300" : "border-white/10 bg-white/[.05] text-accent")}>{t.icon}</span>}
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-semibold leading-snug">{t.title}</div>
                {t.description && <div className="mt-0.5 text-xs leading-relaxed text-muted">{t.description}</div>}
                {t.action && (
                  <button onClick={() => { t.action!.onClick(); dismiss(t.id); }} data-testid={`${t.testid ?? "toast"}-action`}
                    className="mt-2.5 inline-flex h-8 items-center rounded-lg bg-gradient-to-b from-emerald-300 to-accent px-3 text-[12.5px] font-semibold text-accent-ink shadow-[inset_0_1px_0_rgba(255,255,255,.35)] hover:from-emerald-200">
                    {t.action.label}
                  </button>
                )}
              </div>
              <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="rounded-md p-1 text-faint hover:bg-white/[.06] hover:text-fg"><X className="h-3.5 w-3.5" /></button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
