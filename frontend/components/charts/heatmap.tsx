"use client";
import type { HeatCell } from "@/lib/types";
import { LANGUAGES, CITIES } from "@/lib/types";
import { fmtMAD, langLabel, seq } from "@/lib/utils";
import { Tip } from "@/components/ui";

export function Heatmap({ cells }: { cells: HeatCell[] }) {
  const cities = [...new Set([...CITIES, ...cells.map((c) => c.city)])].filter((c) => cells.some((x) => x.city === c));
  const langs = [...LANGUAGES, ...new Set(cells.map((c) => c.language))].filter((l, i, a) => a.indexOf(l) === i && cells.some((x) => x.language === l));
  const get = (c: string, l: string) => cells.find((x) => x.city === c && x.language === l);
  const max = Math.max(1, ...cells.map((c) => c.lost_mad));
  return (
    <div data-testid="heatmap" className="min-w-[480px]">
      <div className="grid items-center gap-1.5" style={{ gridTemplateColumns: `84px repeat(${langs.length}, minmax(0,1fr))` }}>
        <div />
        {langs.map((l) => <div key={l} className="pb-1 text-center text-[11px] font-medium text-muted">{langLabel(l)}</div>)}
        {cities.map((c) => (
          <div key={c} className="contents">
            <div className="pe-2 text-right text-[12px] text-muted">{c}</div>
            {langs.map((l) => {
              const cell = get(c, l);
              const t = cell ? cell.lost_mad / max : 0;
              return (
                <Tip key={l} className="block" text={<span className="num">{c} / {langLabel(l)}: <b>{fmtMAD(cell?.lost_mad ?? 0)}</b> lost, {cell?.count ?? 0} chats</span>}>
                  <div data-testid="heat-cell" className="flex h-12 w-full items-center justify-center rounded-md border border-white/5 text-xs font-medium transition-transform duration-150 hover:scale-[1.05] hover:ring-1 hover:ring-emerald-300/60"
                    style={{ background: cell ? seq(t) : "rgba(255,255,255,.025)", color: t > 0.55 ? "#052e1f" : "#d4d4d8" }}>
                    <span className="num">{cell ? `${Math.round(cell.lost_mad / 1000)}k` : ""}</span>
                  </div>
                </Tip>
              );
            })}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-end gap-2 text-[11px] text-muted">
        <span>Lost MAD</span><span>low</span>
        <div className="h-2 w-28 rounded-full" style={{ background: `linear-gradient(90deg, ${seq(0)}, ${seq(1)})` }} /><span>high</span>
      </div>
    </div>
  );
}
