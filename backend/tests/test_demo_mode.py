"""DEMO_MODE: zero network, replay from cache, graceful on miss; overview works from DB only."""
import json
from datetime import datetime
import pytest
from sqlmodel import SQLModel, Session, create_engine
from app.config import settings
from app.llm.service import llm, CacheMiss
from app.models import Autopsy, Conversation, Triage
from app.schemas import AutopsyOut, TriageOut
from app.services import autopsy as A, triage as T, overview as O


@pytest.fixture
def demo(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "demo_mode", True)
    monkeypatch.setattr(settings, "anthropic_api_key", "")
    monkeypatch.setattr(settings, "cache_dir", tmp_path)
    monkeypatch.setattr(llm, "_client", None)
    d = tmp_path / "autopsy"
    d.mkdir()
    (d / "7.json").write_text(json.dumps({"text": "", "data": dict(
        drop_turn=2, root_cause="missing_info", evidence_quote="breakfast?", lost_revenue_mad=900, recoverability=60,
        summary="s", reasoning_steps=["a", "b", "c", "d"]), "content": [], "stop_reason": "end_turn",
        "usage": {}, "cost_usd": 0.01, "latency_ms": 1}), encoding="utf-8")
    return tmp_path


async def test_replay_without_key_or_network(demo, monkeypatch):
    def boom(*a, **k):
        raise AssertionError("network touched in DEMO_MODE")
    monkeypatch.setattr("anthropic.AsyncAnthropic", boom)
    raw, r = await A.run_autopsy("7", [])
    assert r.replay is True and AutopsyOut(**raw).root_cause == "missing_info"


async def test_cache_miss_raises_cachemiss_not_network(demo):
    with pytest.raises(CacheMiss):
        await T.run_triage("nope", [])


def test_overview_from_db_only(demo, monkeypatch):
    eng = create_engine("sqlite://", connect_args={"check_same_thread": False})
    SQLModel.metadata.create_all(eng)
    with Session(eng) as s:
        for i, (ab, cause, rec) in enumerate([(True, "price_too_high", 80), (True, "missing_info", 30), (False, None, None)], 1):
            s.add(Conversation(id=i, city="Dubai", language="en", started_at=datetime(2026, 1, 1), nights=2, rooms=1,
                               quoted_nightly_mad=500, gt_abandoned=ab, gt_reason=cause, gt_lost_mad=1000 if ab else 0))
            s.add(Triage(conv_id=i, abandoned=ab, language="en", intent="x"))
            if ab:
                s.add(Autopsy(conv_id=i, drop_turn=1, root_cause=cause, evidence_quote="q", lost_revenue_mad=1000,
                              recoverability=rec, reasoning_steps=[]))
        s.commit()
        ov = O.build_overview(s, "synthetic")
    assert ov.kpis.total == 3 and ov.kpis.abandoned == 2 and ov.kpis.lost_mad == 2000
    assert ov.kpis.recoverable_mad == 1100                      # 800 + 300
    names = [n.name for n in ov.sankey_nodes]
    assert names[0] == "Abandoned chats" and "High (70+)" in names and "Low (<40)" in names
    assert sum(l.value for l in ov.sankey_links if l.source == 0) == 2000
    assert len(ov.heatmap) == 20 and ov.by_cause[0]["count"] == 1
