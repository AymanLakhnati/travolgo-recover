"""Live mode: scripted-with-variation chat streamed over SSE, then a live autopsy.

DEMO_MODE=1: triage/autopsy replay from cache keys `live_<scenario_id>` (zero network).
DEMO_MODE=0: real Haiku triage then real Opus autopsy (falls back to the cache on failure)."""
from __future__ import annotations
import asyncio, json, random
from datetime import datetime, timedelta
from typing import AsyncIterator, Optional
from sqlmodel import Session, select, func
from ..config import settings, ROOT
from ..db import engine
from ..llm.service import llm, CacheMiss
from ..models import Autopsy, Conversation, Message, Triage
from . import autopsy as autopsy_svc
from . import triage as triage_svc
from ..rules import analyze, flags_summary

SCENARIOS_PATH = ROOT / "data" / "live_scenarios.json"
_rr = {"i": None}   # round-robin pointer
LIVE_BASE_ID = 1000


def load_scenarios() -> list[dict]:
    return json.loads(SCENARIOS_PATH.read_text(encoding="utf-8"))


def _scenario(sid: str) -> Optional[dict]:
    return next((s for s in load_scenarios() if s["id"] == sid), None)


def scenario_messages(sc: dict) -> list[Message]:
    now = datetime.utcnow()
    return [Message(conv_id=0, idx=i, sender=m["sender"], text=m["text"], ts=now + timedelta(seconds=i * 20))
            for i, m in enumerate(sc["messages"])]


def start_live() -> int:
    """Pick the next scenario, insert conversation + messages (is_live=True). Returns conv_id."""
    scs = load_scenarios()
    with Session(engine) as s:
        if _rr["i"] is None:
            _rr["i"] = s.exec(select(func.count()).select_from(Conversation).where(Conversation.is_live == True)).one()  # noqa: E712
        sc = scs[_rr["i"] % len(scs)]
        _rr["i"] += 1
        max_id = s.exec(select(func.max(Conversation.id))).one() or 0
        cid = max(LIVE_BASE_ID, max_id + 1)
        now = datetime.utcnow()
        quoted = int(sc.get("quoted_nightly_mad", 0))
        nights = int(sc.get("nights", 1))
        s.add(Conversation(
            id=cid, city=sc["city"], language=sc["language"], persona=sc["id"], started_at=now,
            hotel_id=sc.get("hotel_id"), nights=nights, rooms=int(sc.get("rooms", 1)), quoted_nightly_mad=quoted,
            gt_abandoned=True, gt_drop_turn=sc.get("gt_drop_turn"), gt_reason=sc.get("gt_reason"),
            gt_lost_mad=quoted * nights * int(sc.get("rooms", 1)), is_live=True))
        for i, m in enumerate(sc["messages"]):
            s.add(Message(conv_id=cid, idx=i, sender=m["sender"], text=m["text"], ts=now + timedelta(seconds=i * 20)))
        s.commit()
    return cid


def _ev(event: str, data) -> dict:
    return {"event": event, "data": json.dumps(data, ensure_ascii=False, default=str)}


async def _analyse(sc_id: Optional[str], conv: Conversation, msgs: list[Message],
                   rules: Optional[dict] = None) -> tuple[Optional[dict], Optional[dict], str, dict]:
    """Returns (triage_data, autopsy_final, note, meta). Never raises.
    Hybrid: rules first (language decided by rules when confident, rule flags handed to Claude as evidence)."""
    key = sc_id if sc_id else str(conv.id)   # sc_id is already "live_NN"
    demo = settings.demo_mode
    fresh = not demo
    tri = fin = None
    note = ""
    meta: dict = {}
    rules = rules or analyze(msgs)
    try:
        tri, meta = await triage_svc.run_triage_hybrid(key, msgs, use_cache=not fresh, rules=rules)
    except Exception as e:  # noqa: BLE001
        note = f"triage unavailable ({type(e).__name__})"
        if fresh and llm.has_cached("triage", key):
            tri = llm.load_cached("triage", key).data
    if tri is not None and not tri.get("abandoned", True):
        return tri, None, "triage says booked", meta
    # live (fresh) autopsies get the rule evidence; DEMO_MODE replays it if recorded, else the original autopsy
    hybrid = fresh or llm.has_cached(autopsy_svc.HYBRID_TASK, key)
    try:
        raw, _ = await autopsy_svc.run_autopsy(key, msgs, use_cache=not fresh, rule_evidence=hybrid, rules=rules)
        fin = autopsy_svc.finalize(raw, msgs, autopsy_svc.expected_lost(conv))
        meta["autopsy_source"] = "claude+rules" if hybrid else "claude"
    except Exception as e:  # noqa: BLE001
        note = f"autopsy unavailable ({type(e).__name__})"
        for task in ((autopsy_svc.HYBRID_TASK, "autopsy") if hybrid else ("autopsy",)):
            if llm.has_cached(task, key):
                fin = autopsy_svc.finalize(llm.load_cached(task, key).data, msgs, autopsy_svc.expected_lost(conv))
                break
    return tri, fin, note, meta


async def stream(conv_id: int) -> AsyncIterator[dict]:
    with Session(engine) as s:
        conv = s.get(Conversation, conv_id)
        if conv is None:
            yield _ev("error", {"detail": "conversation not found"})
            yield _ev("done", {})
            return
        msgs = list(s.exec(select(Message).where(Message.conv_id == conv_id).order_by(Message.idx)).all())
        s.expunge_all()
    rnd = random.Random(conv_id)
    for m in msgs:
        await asyncio.sleep(rnd.uniform(0.6, 1.6))
        yield _ev("message", {"idx": m.idx, "sender": m.sender, "text": m.text, "ts": m.ts.isoformat()})

    sc_id = conv.persona if conv.is_live and conv.persona.startswith("live_") else None
    step_i = 0

    def step(text: str) -> dict:
        nonlocal step_i
        e = _ev("step", {"i": step_i, "text": text})
        step_i += 1
        return e

    rules = analyze(msgs)
    lg = rules["language"]
    fl = rules["flags"]
    yield step("Rules: " + (flags_summary(fl) if fl else "no friction signals")
               + f"; language {lg['label']} ({lg['confidence']:.2f} confidence)"
               + (f"; rule cause {rules['rule_cause']}" if rules.get("rule_cause") else ""))
    await asyncio.sleep(0.4)
    yield step("Reading the transcript and running triage" + (" (Haiku)" if not settings.demo_mode else " (replayed)"))
    await asyncio.sleep(0.4)
    task = asyncio.create_task(_analyse(sc_id, conv, msgs, rules))
    while not task.done():          # keep the connection lively during the real model call
        await asyncio.wait({task}, timeout=2.0)
        if not task.done():
            yield {"comment": "working"}
    tri, fin, note, meta = task.result()
    if tri:
        src = meta.get("source")
        yield step(f"Triage: {'abandoned' if tri['abandoned'] else 'booked'}, language {tri['language']}"
                   + (f" [{src}]" if src else "") + f", intent: {tri['intent']}"
                   + (f", budget {tri['budget_mad']} MAD/night" if tri.get("budget_mad") else ""))
    await asyncio.sleep(0.5)
    if fin is None:
        yield step("Autopsy not available for this chat" + (f" ({note})" if note else ""))
        yield _ev("done", {})
        return
    yield step("Deep autopsy (Opus" + (" + rule evidence" if meta.get("autopsy_source") == "claude+rules" else "") + ")"
               + (" replayed from cache" if settings.demo_mode else " complete")
               + (f"; rules {'agree' if rules['rule_cause'] == fin['root_cause'] else 'disagree'} ({rules['rule_cause']})" if rules.get("rule_cause") else ""))
    for t in fin["reasoning_steps"]:
        await asyncio.sleep(rnd.uniform(0.5, 0.9))
        yield step(t)
    await asyncio.sleep(0.4)
    with Session(engine) as s:       # persist live rows
        if tri:
            triage_svc.save_triage(s, conv_id, tri)
        autopsy_svc.save_autopsy(s, conv_id, fin)
    out = {k: fin[k] for k in ("drop_turn", "root_cause", "evidence_quote", "lost_revenue_mad", "recoverability", "summary", "reasoning_steps")}
    yield _ev("autopsy", out)
    yield _ev("done", {})
