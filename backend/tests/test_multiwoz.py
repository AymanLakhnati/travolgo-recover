"""MultiWOZ import: booked/not-booked derivation, the rows in the DB, the dataset filter on the API, the migration."""
import json

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, text
from sqlmodel import Session, select

from app.config import ROOT
from app.db import engine, migrate
from app.dst.data import reconstruct
from app.dst.outcome import derive
from app.main import app
from app.models import Autopsy, Conversation, Message, Triage

client = TestClient(app)
U = lambda t: {"speaker": "USER", "text": t}      # noqa: E731
S = lambda t: {"speaker": "SYSTEM", "text": t}    # noqa: E731


def test_derive_booked_from_reference_code():
    d = derive([U("book it for 2 nights"), S("Booking was successful. Reference number is : YXTPY48P .")],
               {"hotel-bookstay": ["2"]})
    assert d["category"] == "booked" and d["confirm_turn"] == 1
    assert derive([U("x"), S("You are all set. The reference number is PWYHRHPR .")], {})["booked"]
    assert derive([U("x"), S("8L6LVYYT is your reference number.")], {})["booked"]


def test_derive_not_booked():
    failed = derive([U("book it"), S("Booking was unsuccessful. Reference number would be given if it worked.")],
                    {"hotel-bookday": ["friday"]})
    assert failed["category"] == "booking_not_completed"
    offer = derive([U("hi"), S("Would you like a reference number once I book it?")], {})
    assert offer["category"] == "info_only"


def _mw():
    with Session(engine) as s:
        convs = s.exec(select(Conversation).where(Conversation.dataset == "multiwoz", Conversation.is_live == False).order_by(Conversation.id)).all()
        ids = [c.id for c in convs]
        msgs = s.exec(select(Message).where(Message.conv_id.in_(ids))).all()
        aut = {a.conv_id: a for a in s.exec(select(Autopsy).where(Autopsy.conv_id.in_(ids))).all()}
        tri = {t.conv_id: t for t in s.exec(select(Triage).where(Triage.conv_id.in_(ids))).all()}
    return convs, msgs, aut, tri


def test_import_rows():
    convs, msgs, aut, tri = _mw()
    assert [c.id for c in convs] == list(range(5001, 5133))
    assert all(c.city == "Cambridge" and c.language == "en" and not c.is_live for c in convs)
    rep = json.loads((ROOT / "data" / "multiwoz_import.json").read_text(encoding="utf-8"))
    assert rep["outcome_counts"] == {"booked": 90, "info_only": 39, "booking_not_completed": 3}
    assert sum(c.gt_abandoned for c in convs) == 42
    # messages are the reconstructed utterances, in order
    src = {d["dialogue_id"]: d for sp in ("dev", "test") for d in reconstruct(sp)}
    by = {}
    for m in msgs:
        by.setdefault(m.conv_id, []).append(m)
    for c in convs:
        did = c.persona.split()[-1]
        utt = src[did]["utterances"]
        ms = sorted(by[c.id], key=lambda m: m.idx)
        assert [m.text for m in ms] == [u["text"] for u in utt]
        assert [m.sender for m in ms] == ["customer" if u["speaker"] == "USER" else "bot" for u in utt]
        assert c.gt_abandoned == (not derive(utt, src[did]["last_gold"])["booked"])
        assert c.gt_reason is None
    # every not-booked chat has a hybrid autopsy with a verified quote and the assumed revenue
    for c in convs:
        if c.gt_abandoned:
            a = aut[c.id]
            assert a.quote_verified and a.lost_revenue_mad == c.quoted_nightly_mad * c.nights
        else:
            assert c.id not in aut
    assert len(tri) == 132


def test_conversations_dataset_filter():
    syn = client.get("/api/conversations", params={"dataset": "synthetic", "limit": 500}).json()
    assert all(i["dataset"] == "synthetic" and i["revenue_basis"] == "quoted" for i in syn["items"])
    mw = client.get("/api/conversations", params={"limit": 500}).json()          # the product default is the real data
    mw = {"items": [i for i in mw["items"] if not i["is_live"]], "total": sum(not i["is_live"] for i in mw["items"])}
    assert mw["total"] == 132 and all(i["city"] == "Cambridge" and i["revenue_basis"] == "assumed" for i in mw["items"])
    ab = client.get("/api/conversations", params={"dataset": "multiwoz", "status": "abandoned"}).json()
    assert ab["total"] == 42
    d = client.get(f"/api/conversations/{ab['items'][0]['id']}").json()
    assert d["dataset"] == "multiwoz" and d["revenue_basis"] == "assumed" and "assum" in d["revenue_note"].lower()
    assert d["autopsy"] is not None and d["conv"]["dataset"] == "multiwoz"
    assert client.get("/api/conversations", params={"dataset": "other"}).status_code == 422


def test_overview_per_dataset():
    syn = client.get("/api/overview", params={"dataset": "synthetic"}).json()
    assert syn["kpis"]["total"] == 300 and syn["dataset"] == "synthetic" and syn["eval"] is not None
    mw = client.get("/api/overview").json()                                       # default = real MultiWOZ data
    assert mw["dataset"] == "multiwoz" and mw["currency"] == "AED"
    assert mw["outcomes"] == {"booked": 90, "info_only": 39, "booking_not_completed": 3}
    assert mw["kpis"]["total"] == 132 and mw["kpis"]["abandoned"] == 42
    assert mw["eval"] is None and mw["revenue_basis"] == "assumed" and mw["revenue_note"]
    assert [(h["city"], h["language"]) for h in mw["heatmap"]] == [("Cambridge", "en")]
    assert sum(c["count"] for c in mw["by_cause"]) == 42
    assert "AED" in mw["revenue_note"] and "MAD" not in mw["revenue_note"]


def test_assumed_rates_are_aed():
    """60/100/160 GBP at 4.65 AED/GBP; lost = nightly x nights for every not-booked real dialogue."""
    convs, _, aut, _ = _mw()
    assert {c.quoted_nightly_mad for c in convs} <= {279, 465, 744}
    for c in convs:
        assert c.gt_lost_mad == (c.quoted_nightly_mad * c.nights if c.gt_abandoned else 0)
        if c.id in aut:
            assert "MAD" not in aut[c.id].summary and not any("MAD" in s for s in aut[c.id].reasoning_steps)


def test_migration_adds_dataset_column(tmp_path):
    eng = create_engine(f"sqlite:///{tmp_path / 'old.db'}")
    with eng.begin() as c:
        c.execute(text("CREATE TABLE conversation (id INTEGER PRIMARY KEY, city VARCHAR)"))
        c.execute(text("INSERT INTO conversation (id, city) VALUES (1, 'Dubai')"))
    migrate(eng)
    migrate(eng)                                    # idempotent
    assert "dataset" in {c["name"] for c in inspect(eng).get_columns("conversation")}
    with eng.connect() as c:
        assert c.execute(text("SELECT dataset FROM conversation")).scalar() == "synthetic"


async def test_live_replays_real_dialogues_in_demo_mode(monkeypatch):
    """Live mode streams real not-booked MultiWOZ dialogues; every one replays triage + autopsy from cache (no network)."""
    from app.config import settings
    from app.llm.service import llm
    from app.services import live
    monkeypatch.setattr(settings, "demo_mode", True)
    monkeypatch.setattr(settings, "anthropic_api_key", "")
    monkeypatch.setattr(llm, "_client", None)
    with Session(engine) as s:
        pool = live.live_pool(s)
        assert len(pool) == 42 and all(c.dataset == "multiwoz" and c.gt_abandoned for c in pool)
        for c in pool[:5]:
            msgs = list(s.exec(select(Message).where(Message.conv_id == c.id)).all())
            tri, fin, note, _ = await live._analyse(live.mwoz_key(c), c, msgs)
            assert fin is not None and not note
            assert fin["lost_revenue_mad"] == c.quoted_nightly_mad * c.nights
