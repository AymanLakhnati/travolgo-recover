"""Overview aggregates. Reads DB + data/eval.json only (works in DEMO_MODE without a key)."""
from __future__ import annotations
import json
from collections import defaultdict
from statistics import median
from sqlmodel import Session, select
from ..config import settings, ROOT
from ..models import Autopsy, Conversation, LLMCall, Triage
from ..schemas import (CITIES, LANGUAGES, ROOT_CAUSES, CostSummary, EvalReport, HeatCell, Kpis, Overview,
                       SankeyLink, SankeyNode)
from .datasets import MULTIWOZ_NOTE, MULTIWOZ_REVENUE_NOTE
from .revenue import BANDS, band, lost_revenue, recoverable_mad

EVAL_PATH = ROOT / "data" / "eval.json"
MULTIWOZ_REPORT = ROOT / "data" / "multiwoz_import.json"
ABANDONED_NODE = "Abandoned chats"


def cache_source() -> str:
    p = settings.cache_dir / "SOURCE"
    return p.read_text().strip() if p.exists() else "model"


def load_eval() -> EvalReport | None:
    if not EVAL_PATH.exists():
        return None
    try:
        return EvalReport(**json.loads(EVAL_PATH.read_text(encoding="utf-8")))
    except Exception:  # noqa: BLE001
        return None


def cost_summary(session: Session) -> CostSummary:
    calls = session.exec(select(LLMCall)).all()
    real = [c for c in calls if not c.replay]
    by: dict[str, list[LLMCall]] = defaultdict(list)
    for c in real:
        by[c.task].append(c)
    by_task = {t: {"calls": len(v), "usd": round(sum(x.cost_usd for x in v), 4),
                   "p50_ms": int(median(x.latency_ms for x in v)) if any(x.latency_ms for x in v) else 0,
                   "in_tok": sum(x.in_tok for x in v), "out_tok": sum(x.out_tok for x in v),
                   "cache_read_tok": sum(x.cache_read_tok for x in v)} for t, v in sorted(by.items())}
    lat = [c.latency_ms for c in real if c.latency_ms > 0]
    return CostSummary(calls=len(real), total_usd=round(sum(c.cost_usd for c in real), 4),
                       p50_ms=int(median(lat)) if lat else 0, by_task=by_task)


def multiwoz_outcomes() -> dict | None:
    """How the real dialogues ended (text-derived label, scripts/import_multiwoz.py)."""
    try:
        return json.loads(MULTIWOZ_REPORT.read_text(encoding="utf-8")).get("outcome_counts")
    except Exception:  # noqa: BLE001
        return None


def build_overview(session: Session, dataset: str = "multiwoz") -> Overview:
    mw = dataset == "multiwoz"
    convs = session.exec(select(Conversation).where(Conversation.is_live == False, Conversation.dataset == dataset)).all()  # noqa: E712
    tri = {t.conv_id: t for t in session.exec(select(Triage)).all()}
    aut = {a.conv_id: a for a in session.exec(select(Autopsy)).all()}
    # abandoned: pipeline's verdict when triaged, else ground truth (pre-precompute fallback).
    # MultiWOZ: the text-derived label (system booking confirmation), see app/dst/outcome.py.
    def is_ab(c: Conversation) -> bool:
        if mw:
            return c.gt_abandoned
        return tri[c.id].abandoned if c.id in tri else c.gt_abandoned
    ab = [c for c in convs if is_ab(c)]

    def lost(c: Conversation) -> int:
        return aut[c.id].lost_revenue_mad if c.id in aut else lost_revenue(c.quoted_nightly_mad, c.nights, c.rooms)

    pairs = [(aut[c.id].lost_revenue_mad, aut[c.id].recoverability) for c in ab if c.id in aut]
    kpis = Kpis(total=len(convs), abandoned=len(ab), abandon_rate=round(len(ab) / len(convs), 4) if convs else 0.0,
                lost_mad=sum(lost(c) for c in ab), recoverable_mad=recoverable_mad(pairs))

    # by cause
    agg: dict[str, dict] = {r: {"cause": r, "count": 0, "lost_mad": 0, "_rec": 0} for r in ROOT_CAUSES}
    link_cb: dict[tuple[str, str], int] = defaultdict(int)
    for c in ab:
        a = aut.get(c.id)
        if not a:
            continue
        g = agg[a.root_cause]
        g["count"] += 1
        g["lost_mad"] += a.lost_revenue_mad
        g["_rec"] += a.recoverability
        link_cb[(a.root_cause, band(a.recoverability))] += a.lost_revenue_mad
    by_cause = []
    for g in agg.values():
        if g["count"]:
            by_cause.append({"cause": g["cause"], "count": g["count"], "lost_mad": g["lost_mad"],
                             "avg_recoverability": round(g["_rec"] / g["count"], 1)})
    by_cause.sort(key=lambda d: -d["lost_mad"])

    # sankey
    causes = [d["cause"] for d in by_cause]
    names = ["Not-booked dialogues" if mw else ABANDONED_NODE] + causes + BANDS
    idx = {n: i for i, n in enumerate(names)}
    links = [SankeyLink(source=0, target=idx[d["cause"]], value=d["lost_mad"]) for d in by_cause if d["lost_mad"] > 0]
    for (cause, b), v in sorted(link_cb.items(), key=lambda kv: (causes.index(kv[0][0]), BANDS.index(kv[0][1]))):
        if v > 0:
            links.append(SankeyLink(source=idx[cause], target=idx[b], value=v))

    # heatmap
    cell: dict[tuple[str, str], list[int]] = defaultdict(lambda: [0, 0])
    for c in ab:
        k = (c.city, c.language)
        cell[k][0] += lost(c)
        cell[k][1] += 1
    heat = [HeatCell(city=ci, language=la, lost_mad=cell[(ci, la)][0], count=cell[(ci, la)][1])
            for ci in (["Cambridge"] if mw else CITIES) for la in (["en"] if mw else LANGUAGES)]

    return Overview(kpis=kpis, sankey_nodes=[SankeyNode(name=n) for n in names], sankey_links=links, heatmap=heat,
                    by_cause=by_cause, eval=None if mw else load_eval(), cost=cost_summary(session), source=cache_source(),
                    dataset=dataset, revenue_basis="assumed" if mw else "quoted",
                    revenue_note=MULTIWOZ_REVENUE_NOTE if mw else None, currency="AED",
                    outcomes=multiwoz_outcomes() if mw else None, dataset_note=MULTIWOZ_NOTE if mw else None)
