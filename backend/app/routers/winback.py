from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlmodel import Session, select
from ..config import settings
from ..db import get_session
from ..llm.service import CacheMiss
from ..llm.live import client_ip, live_available, live_call, try_acquire
from ..models import Autopsy, Conversation, WinbackDraft
from ..schemas import SendResult, WinbackDraftOut, WinbackPatch
from ..services import winback as W

router = APIRouter(tags=["winback"])


def _out(s: Session, d: WinbackDraft) -> WinbackDraftOut:
    conv, a = s.get(Conversation, d.conv_id), s.get(Autopsy, d.conv_id)
    m = W.mwoz_meta().get(d.conv_id) or {}
    return WinbackDraftOut(
        id=d.id, conv_id=d.conv_id, city=conv.city if conv else "", language=d.language,
        root_cause=a.root_cause if a else None, recoverability=a.recoverability if a else None,
        lost_mad=a.lost_revenue_mad if a else 0, body=d.body, edited_body=d.edited_body, offer=d.offer,
        tool_trace=d.tool_trace or [], status=d.status, source=d.source,
        lost_aed=W.lost_aed(d.conv_id) if m else 0, category=m.get("category"), dialogue_id=m.get("dialogue_id"),
        summary=a.summary if a else None, dataset=getattr(conv, "dataset", "synthetic") if conv else "multiwoz")


@router.get("/winback", response_model=list[WinbackDraftOut])
def list_drafts(status: Optional[str] = None, s: Session = Depends(get_session)):
    W.restore_snapshot(s)
    q = select(WinbackDraft)
    if status and status != "all":
        q = q.where(WinbackDraft.status == status)
    outs = [_out(s, d) for d in s.exec(q).all()]
    outs = [o for o in outs if o.dataset == "multiwoz"]          # the product runs on the real MultiWOZ dialogues only
    return sorted(outs, key=lambda o: (o.category != "booking_not_completed", -(o.lost_aed * (o.recoverability or 0))))


@router.post("/winback/{conv_id}/draft", response_model=WinbackDraftOut)
async def regenerate(conv_id: int, request: Request, s: Session = Depends(get_session)):
    conv, a = s.get(Conversation, conv_id), s.get(Autopsy, conv_id)
    if not conv or not a:
        raise HTTPException(404, "conversation or autopsy not found")
    existing = s.exec(select(WinbackDraft).where(WinbackDraft.conv_id == conv_id)).first()
    try:
        # DEMO_MODE: replay from cache. Live: reuse cached steps unless a draft already exists (then truly regenerate).
        if settings.demo_mode and existing is not None and live_available() and try_acquire(client_ip(request))[0]:
            with live_call():                       # public demo with live calls on: a real, fresh Claude draft
                gen = await W.generate(s, conv_id, use_cache=False)
        else:
            gen = await W.generate(s, conv_id, use_cache=existing is None)
    except (CacheMiss, RuntimeError, Exception) as e:  # never a 500 for the demo
        if existing is not None:
            return _out(s, existing)
        body = W.stub_body_mwoz(conv) if getattr(conv, "dataset", "") == "multiwoz" else W.stub_body(conv, a)
        gen = {"body": body, "language": "en" if getattr(conv, "dataset", "") == "multiwoz" else conv.language,
               "offer": None, "tool_trace": [], "source": "stub"}
    return _out(s, W.persist(s, conv_id, gen))


@router.patch("/winback/{draft_id}", response_model=WinbackDraftOut)
def patch_draft(draft_id: int, p: WinbackPatch, s: Session = Depends(get_session)):
    d = s.get(WinbackDraft, draft_id)
    if not d:
        raise HTTPException(404, "draft not found")
    if d.status == "sent":
        raise HTTPException(409, "already sent")
    if p.edited_body is not None:
        d.edited_body = p.edited_body.strip() or None
    if p.status is not None:
        d.status = p.status
    s.add(d); s.commit(); s.refresh(d)
    return _out(s, d)


@router.post("/winback/{draft_id}/send", response_model=SendResult)
def send(draft_id: int, s: Session = Depends(get_session)):
    d = s.get(WinbackDraft, draft_id)
    if not d:
        raise HTTPException(404, "draft not found")
    conv = s.get(Conversation, d.conv_id)
    d.status = "sent"
    s.add(d); s.commit()
    return SendResult(draft_id=d.id, status="sent", to=W.phone_for(conv), body=d.edited_body or d.body,
                      sent_at=datetime.utcnow())
