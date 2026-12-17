import json, re, types
from datetime import datetime
import pytest
from sqlmodel import SQLModel, Session, create_engine
from app.config import settings
from app.llm.service import LLMResult, llm
from app.models import Autopsy, Conversation, Hotel, Message
from app.services import winback as W
from app.tools import offers

HOTEL = {"id": 1, "city": "Marrakech", "name": "Riad Test", "stars": 4, "price_mad_night": 1000, "tags": ["pool"], "neighborhood": "Gueliz"}


@pytest.fixture(autouse=True)
def fake_inventory(monkeypatch):
    inv = types.SimpleNamespace(
        get_hotel=lambda i: HOTEL if i == 1 else None,
        search_hotels=lambda city, max_price=None, tags=None, limit=5: [HOTEL],
        price_feed=lambda i, a, b: {"hotel_id": i, "drop_pct": 4.0, "price_mad_night": 960})
    monkeypatch.setattr(offers, "_inv", lambda: inv)


@pytest.fixture
def db():
    eng = create_engine("sqlite://", connect_args={"check_same_thread": False})
    SQLModel.metadata.create_all(eng)
    with Session(eng) as s:
        s.add(Hotel(**HOTEL))
        s.add(Conversation(id=5, city="Marrakech", language="arabizi", started_at=datetime(2026, 11, 2, 10), hotel_id=1, nights=2,
                           quoted_nightly_mad=1000, gt_abandoned=True))
        for i, (snd, txt) in enumerate([("customer", "salam bghit chambre f marrakech"), ("bot", "1000 MAD la nuit"), ("customer", "ghalya bzaf")]):
            s.add(Message(conv_id=5, idx=i, sender=snd, text=txt, ts=datetime(2026, 11, 2, 10, i)))
        s.add(Autopsy(conv_id=5, drop_turn=2, root_cause="price_too_high", evidence_quote="ghalya bzaf", lost_revenue_mad=2000,
                      recoverability=70, summary="Customer found price too high."))
        s.commit()
        yield s


def tu(i, name, inp):
    return {"type": "tool_use", "id": f"tu{i}", "name": name, "input": inp}


class FakeLLM:
    """Scripted model: step0 calls tools (incl. an illegal 90% discount), step1 writes the final JSON."""
    def __init__(self, body):
        self.body, self.calls = body, []

    async def complete(self, *, task, key, **kw):
        self.calls.append(key)
        n = int(key.rsplit("step", 1)[1])
        if n == 0:
            blocks = [tu(0, "check_price_drop", {"hotel_id": 1, "check_in": "2026-11-23", "check_out": "2026-11-25"}),
                      tu(1, "make_offer", {"hotel_id": 1, "nights": 2, "discount_pct": 90})]
            return LLMResult(content=blocks, stop_reason="tool_use")
        txt = json.dumps({"body": self.body, "offer_hotel_id": 1, "language": "arabizi"}, ensure_ascii=False)
        return LLMResult(text=txt, content=[{"type": "text", "text": txt}], stop_reason="end_turn")


async def test_agent_loop_clamps_and_builds_draft(db, monkeypatch):
    fake = FakeLLM("Salam! Riad Test b 880 MAD l-lila (1760 MAD l-koul) 🙂 7ajez dba?")
    monkeypatch.setattr(W, "llm", fake)
    gen = await W.generate(db, 5)
    assert fake.calls == ["5:step0", "5:step1"]
    assert gen["offer"]["discount_pct_applied"] == 12.0 and gen["offer"]["capped"] is True
    assert gen["offer"]["nightly_mad"] == 880 and gen["offer"]["total_mad"] == 1760
    assert [t["tool"] for t in gen["tool_trace"]] == ["check_price_drop", "make_offer"]
    assert gen["language"] == "arabizi" and not re.search(r"[؀-ۿ]", gen["body"])   # Latin-script Arabizi kept
    row = W.persist(db, 5, gen)
    assert row.status == "draft" and row.offer["hotel_name"] == "Riad Test"


async def test_unbacked_discount_percentage_is_stripped(db, monkeypatch):
    monkeypatch.setattr(W, "llm", FakeLLM("Salam! -30% 3la Riad Test 880 MAD"))
    gen = await W.generate(db, 5)
    assert "30%" not in gen["body"] and "880" in gen["body"]


def test_promised_pcts_arabic_digits():
    assert W.promised_pcts("خصم ١٢٪ اليوم") == [12.0]
    assert W.promised_pcts("remise de 12,5 % et 5 pour cent") == [12.5, 5.0]


def test_parse_final_json_variants():
    assert W.parse_final_json('```json\n{"body": "a {b}", "offer_hotel_id": null}\n```')["body"] == "a {b}"
    assert W.parse_final_json('Voici: {"body": "x", "offer_hotel_id": 3} merci')["offer_hotel_id"] == 3
    assert W.parse_final_json("no json") is None


def test_persist_is_one_draft_per_conv(db):
    g = {"body": "a", "language": "en", "offer": None, "tool_trace": [], "source": "model"}
    d1 = W.persist(db, 5, g)
    d2 = W.persist(db, 5, {**g, "body": "b"})
    assert d1.id == d2.id and d2.body == "b"


async def test_demo_mode_replays_cached_loop(db, monkeypatch, tmp_path):
    """DEMO_MODE=1: the real LLM service replays fixture cache files, zero network."""
    monkeypatch.setattr(settings, "demo_mode", True)
    monkeypatch.setattr(settings, "cache_dir", tmp_path)
    d = tmp_path / "winback"
    d.mkdir()
    s0 = {"text": "", "data": None, "content": [tu(0, "make_offer", {"hotel_id": 1, "nights": 2, "discount_pct": 50})],
          "stop_reason": "tool_use", "usage": {}, "cost_usd": 0.0, "latency_ms": 1}
    txt = json.dumps({"body": "Bonjour, Riad Test 880 MAD", "offer_hotel_id": 1, "language": "fr"})
    s1 = {**s0, "text": txt, "content": [{"type": "text", "text": txt}], "stop_reason": "end_turn"}
    (d / "5_step0.json").write_text(json.dumps(s0)); (d / "5_step1.json").write_text(json.dumps(s1))
    # real llm object, key slug maps ':' -> '_'
    gen = await W.generate(db, 5)
    assert gen["offer"]["discount_pct_applied"] == 12.0 and gen["body"].startswith("Bonjour")
    assert llm.replays >= 2


async def test_demo_mode_cache_miss_raises_for_router_fallback(db, monkeypatch, tmp_path):
    from app.llm.service import CacheMiss
    monkeypatch.setattr(settings, "demo_mode", True)
    monkeypatch.setattr(settings, "cache_dir", tmp_path)
    with pytest.raises(CacheMiss):
        await W.generate(db, 5)


def test_phone_is_deterministic():
    c = Conversation(id=5, city="Dubai", language="en", started_at=datetime(2026, 1, 1), gt_abandoned=True)
    assert W.phone_for(c) == W.phone_for(c) and W.phone_for(c).startswith("+971")
