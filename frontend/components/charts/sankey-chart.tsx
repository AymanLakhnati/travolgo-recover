"use client";
import { createContext, useContext, useMemo, useState } from "react";
import { ResponsiveContainer, Sankey } from "recharts";
import type { SankeyLink, SankeyNode } from "@/lib/types";
import { CAUSE_LABEL, fmtNum } from "@/lib/utils";

type Hover = { kind: "node" | "link"; i: number } | null;
interface CtxT {
  hover: Hover; setHover: (h: Hover) => void; links: SankeyLink[]; max: number;
}
const Ctx = createContext<CtxT>({ hover: null, setHover: () => {}, links: [], max: 1 });

interface NodeProps { x: number; y: number; width: number; height: number; index: number; payload: { name: string; value: number } }
interface LinkProps {
  sourceX: number; targetX: number; sourceY: number; targetY: number; sourceControlX: number; targetControlX: number;
  linkWidth: number; index: number; payload: { source: { name: string }; target: { name: string }; value: number };
}

const BANDS: Record<string, string> = { High: "#34d399", Medium: "#fbbf24", Low: "#f87171" };
const bandColor = (name: string) => BANDS[name.split(" ")[0]];
const touches = (l: SankeyLink | undefined, ni: number) => !!l && (l.source === ni || l.target === ni);

function NodeEl({ x, y, width, height: h, index, payload }: NodeProps) {
  const { hover, setHover, links } = useContext(Ctx);
  const isTarget = links.some((l) => l.target === index);
  const isSource = links.some((l) => l.source === index);
  const rightSide = isTarget; // sources (first column) label left; everything else labels right of its bar
  const band = bandColor(payload.name);
  const related = !hover ? true
    : hover.kind === "node"
      ? hover.i === index || links.some((l) => (l.source === hover.i && l.target === index) || (l.target === hover.i && l.source === index))
      : touches(links[hover.i], index);
  return (
    <g onMouseEnter={() => setHover({ kind: "node", i: index })} onMouseLeave={() => setHover(null)}
      opacity={related ? 1 : 0.3} style={{ transition: "opacity .15s" }} data-testid="sankey-node">
      <rect x={x} y={y} width={width} height={Math.max(h, 2)} rx={2} fill={band ?? (isSource && !isTarget ? "#a1a1aa" : "#34d399")} />
      <text x={rightSide ? x + width + 10 : x - 10} y={y + h / 2} dy="0.34em" textAnchor={rightSide ? "start" : "end"} fill="#ededef" fontSize={12} fontWeight={500} stroke="#0c0c0f" strokeWidth={3} paintOrder="stroke" strokeLinejoin="round">
        {payload.name}
      </text>
      {h > 26 && (
        <text x={rightSide ? x + width + 10 : x - 10} y={y + h / 2 + 15} textAnchor={rightSide ? "start" : "end"} fill="#a1a1aa" fontSize={11} stroke="#0c0c0f" strokeWidth={3} paintOrder="stroke" strokeLinejoin="round">
          {fmtNum(payload.value / 1000)}k MAD
        </text>
      )}
      <title>{`${payload.name}: ${fmtNum(payload.value)} MAD`}</title>
    </g>
  );
}

function LinkEl(p: LinkProps) {
  const { hover, setHover, links, max } = useContext(Ctx);
  const on = hover && (hover.kind === "link" ? hover.i === p.index : touches(links[p.index], hover.i));
  const op = hover ? (on ? 0.55 : 0.05) : 0.1 + 0.25 * (p.payload.value / max);
  return (
    <path
      d={`M${p.sourceX},${p.sourceY} C${p.sourceControlX},${p.sourceY} ${p.targetControlX},${p.targetY} ${p.targetX},${p.targetY}`}
      fill="none" stroke={bandColor(p.payload.target.name) ?? "#34d399"} strokeOpacity={op} strokeWidth={Math.max(p.linkWidth, 1)}
      onMouseEnter={() => setHover({ kind: "link", i: p.index })} onMouseLeave={() => setHover(null)}
      style={{ transition: "stroke-opacity .15s", cursor: "pointer" }}
    >
      <title>{`${p.payload.source.name} to ${p.payload.target.name}: ${fmtNum(p.payload.value)} MAD`}</title>
    </path>
  );
}

export function SankeyChart({ nodes, links, height = 380 }: { nodes: SankeyNode[]; links: SankeyLink[]; height?: number }) {
  const [hover, setHover] = useState<Hover>(null);
  const data = useMemo(() => ({ nodes: nodes.map((n) => ({ name: CAUSE_LABEL[n.name] ?? n.name })), links }), [nodes, links]);
  const max = Math.max(1, ...links.map((l) => l.value));
  // Size the side margins from the actual label lengths so first/last column labels never clip.
  const { left, right } = useMemo(() => {
    const srcs = data.nodes.filter((_, i) => links.some((l) => l.source === i) && !links.some((l) => l.target === i));
    const sinks = data.nodes.filter((_, i) => links.some((l) => l.target === i) && !links.some((l) => l.source === i));
    const w = (arr: { name: string }[]) => Math.max(0, ...arr.map((n) => n.name.length)) * 7.4 + 26;
    return { left: Math.max(90, Math.ceil(w(srcs))), right: Math.max(110, Math.ceil(w(sinks))) };
  }, [data.nodes, links]);
  const ctx = useMemo(() => ({ hover, setHover, links, max }), [hover, links, max]);
  return (
    <Ctx.Provider value={ctx}>
      <div style={{ height }} data-testid="sankey" className="w-full min-w-[760px]">
        <ResponsiveContainer width="100%" height="100%">
          <Sankey data={data} nodePadding={14} nodeWidth={10} iterations={64} margin={{ top: 8, right, bottom: 8, left }}
            node={<NodeEl {...({} as NodeProps)} />} link={<LinkEl {...({} as LinkProps)} />} />
        </ResponsiveContainer>
      </div>
    </Ctx.Provider>
  );
}
