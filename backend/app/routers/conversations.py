from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlmodel import Session, select
from ..db import get_session
from ..models import Autopsy, Conversation, Message, Triage
from ..schemas import (AutopsyOut, ConvDetail, ConvList, ConvSummary, GroundTruth, MessageOut, TriageOut)
from ..services.revenue import lost_revenue

router = APIRouter(tags=["conversations"])


def _abandoned(c: Conversation, t: Optional[Triage]) -> bool:
    return t.abandoned if t is not None else c.gt_abandoned


def _summary(c: Conversation, t: Optional[Triage], a: Optional[Autopsy], n_msgs: int) -> ConvSummary:
    ab = _abandoned(c, t)
    lost = (a.lost_revenue_mad if a else lost_revenue(c.quoted_nightly_mad, c.nights, c.rooms)) if ab else 0
    return ConvSummary(id=c.id, city=c.city, language=c.language, started_at=c.started_at, n_messages=n_msgs,
                       booked=not ab, root_cause=a.root_cause if a else None,
                       recoverability=a.recoverability if a else None, lost_mad=lost, is_live=c.is_live)


@router.get("/conversations", response_model=ConvList)
def list_conversations(
    city: Optional[str] = None, language: Optional[str] = None, reason: Optional[str] = None,
    status: str = Query("all", pattern="^(abandoned|booked|all)$"), q: Optional[str] = None,
    sort: str = Query("lost", pattern="^(lost|recent|recov)$"), limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0), session: Session = Depends(get_session),
) -> ConvList:
    convs = session.exec(select(Conversation)).all()
    tri = {t.conv_id: t for t in session.exec(select(Triage)).all()}
    aut = {a.conv_id: a for a in session.exec(select(Autopsy)).all()}
    counts: dict[int, int] = {}
    for cid in session.exec(select(Message.conv_id)).all():
        counts[cid] = counts.get(cid, 0) + 1
    match_ids = None
    if q:
        ql = q.strip().lower()
        match_ids = {m.conv_id for m in session.exec(select(Message)).all() if ql in m.text.lower()}
        if ql.isdigit():
            match_ids.add(int(ql))
    items = []
    for c in convs:
        if city and c.city.lower() != city.lower():
            continue
        if language and c.language != language:
            continue
        a, t = aut.get(c.id), tri.get(c.id)
        if reason and (not a or a.root_cause != reason):
            continue
        ab = _abandoned(c, t)
        if status == "abandoned" and not ab:
            continue
        if status == "booked" and ab:
            continue
        if match_ids is not None and c.id not in match_ids:
            continue
        items.append(_summary(c, t, a, counts.get(c.id, 0)))
    if sort == "lost":
        items.sort(key=lambda s: (-s.lost_mad, -s.id))
    elif sort == "recent":
        items.sort(key=lambda s: (s.started_at, s.id), reverse=True)
    else:
        items.sort(key=lambda s: (s.recoverability is None, -(s.recoverability or 0), -s.lost_mad))
    return ConvList(items=items[offset: offset + limit], total=len(items))


@router.get("/conversations/{conv_id}", response_model=ConvDetail)
def conversation_detail(conv_id: int, session: Session = Depends(get_session)) -> ConvDetail:
    c = session.get(Conversation, conv_id)
    if c is None:
        raise HTTPException(404, "conversation not found")
    msgs = session.exec(select(Message).where(Message.conv_id == conv_id).order_by(Message.idx)).all()
    t, a = session.get(Triage, conv_id), session.get(Autopsy, conv_id)
    return ConvDetail(
        conv=_summary(c, t, a, len(msgs)),
        messages=[MessageOut(idx=m.idx, sender=m.sender, text=m.text, ts=m.ts) for m in msgs],
        triage=TriageOut(abandoned=t.abandoned, language=t.language, intent=t.intent, budget_mad=t.budget_mad) if t else None,
        autopsy=AutopsyOut(drop_turn=a.drop_turn, root_cause=a.root_cause, evidence_quote=a.evidence_quote,
                           lost_revenue_mad=a.lost_revenue_mad, recoverability=a.recoverability, summary=a.summary,
                           reasoning_steps=a.reasoning_steps) if a else None,
        autopsy_source=a.source if a else None, quote_verified=a.quote_verified if a else None,
        gt=GroundTruth(abandoned=c.gt_abandoned, drop_turn=c.gt_drop_turn, reason=c.gt_reason, lost_mad=c.gt_lost_mad),
    )
