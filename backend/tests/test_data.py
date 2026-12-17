import json
from collections import Counter

import pytest
from sqlmodel import Session, select

from app.config import settings
from app.db import engine
from app.models import Conversation, Hotel, Message
from app.schemas import CITIES, LANGUAGES, ROOT_CAUSES
from app.tools import inventory


@pytest.fixture(scope="module")
def data():
    from scripts.seed import db_ready, main
    if not db_ready():
        main()
    with Session(engine) as s:
        convs = s.exec(select(Conversation).where(Conversation.is_live == False, Conversation.dataset == "synthetic")).all()  # noqa: E712
        ids = {c.id for c in convs}
        msgs = [m for m in s.exec(select(Message)).all() if m.conv_id in ids]   # the MultiWOZ import has its own tests
        hotels = s.exec(select(Hotel)).all()
    return convs, msgs, hotels


def test_counts(data):
    convs, msgs, hotels = data
    assert len(convs) == 300
    assert sorted(c.id for c in convs) == list(range(1, 301))
    assert len(hotels) == 100
    for city in CITIES:
        assert sum(h.city == city for h in hotels) == 25


def test_abandonment_ratio(data):
    convs, _, _ = data
    ab = sum(c.gt_abandoned for c in convs)
    assert abs(ab - 195) <= 3


def test_language_mix(data):
    convs, _, _ = data
    cnt = Counter(c.language for c in convs)
    assert set(cnt) <= set(LANGUAGES)
    target = {"en": .30, "fr": .25, "ar": .15, "darija": .10, "arabizi": .20}
    for k, v in target.items():
        assert abs(cnt[k] / 300 - v) <= .03, (k, cnt[k])


def test_ground_truth(data):
    convs, msgs, hotels = data
    by = {}
    for m in msgs:
        by.setdefault(m.conv_id, []).append(m)
    for c in convs:
        n = len(by[c.id])
        assert 6 <= n <= 16
        assert [m.idx for m in sorted(by[c.id], key=lambda m: m.idx)] == list(range(n))
        if c.gt_abandoned:
            assert c.gt_reason in ROOT_CAUSES
            assert c.gt_drop_turn == n - 1
            assert c.gt_lost_mad == c.quoted_nightly_mad * c.nights * c.rooms > 0
        else:
            assert c.gt_reason is None and c.gt_lost_mad == 0 and c.gt_drop_turn is None
            assert "✅" in by[c.id][-1].text


def test_reason_distribution(data):
    convs, _, _ = data
    cnt = Counter(c.gt_reason for c in convs if c.gt_abandoned)
    assert set(cnt) == set(ROOT_CAUSES)
    assert cnt.most_common(1)[0][0] == "price_too_high"
    assert 50 <= cnt["price_too_high"] <= 60


def test_language_mismatch_never_english(data):
    convs, _, _ = data
    assert all(c.language != "en" for c in convs if c.gt_reason == "language_mismatch")


def test_slow_replies_have_long_gap(data):
    convs, msgs, _ = data
    by = {}
    for m in msgs:
        by.setdefault(m.conv_id, []).append(m)
    for c in convs:
        if c.gt_reason == "slow_or_no_reply":
            ts = [m.ts for m in sorted(by[c.id], key=lambda m: m.idx)]
            assert max((b - a).total_seconds() for a, b in zip(ts, ts[1:])) >= 2 * 3600


def test_no_duplicate_chats(data):
    _, msgs, _ = data
    by = {}
    for m in msgs:
        by.setdefault(m.conv_id, []).append(m.text)
    sigs = Counter(tuple(v) for v in by.values())
    assert max(sigs.values()) == 1


def test_arabic_is_utf8_clean(data):
    convs, msgs, _ = data
    texts = [m.text for m in msgs]
    assert not any("�" in t or "?" * 3 in t for t in texts)
    assert any("؀" <= ch <= "ۿ" for t in texts for ch in t)


def test_live_scenarios():
    p = settings.db_path.parent / "live_scenarios.json"
    live = json.loads(p.read_text(encoding="utf-8"))
    assert [s["id"] for s in live] == [f"live_{i:02d}" for i in range(1, 13)]
    for s in live:
        assert 5 <= len(s["messages"]) <= 9
        assert s["gt_reason"] in ROOT_CAUSES and s["gt_drop_turn"] == len(s["messages"]) - 1
        assert s["gt_lost_mad"] == s["quoted_nightly_mad"] * s["nights"] * s["rooms"]
        assert inventory.get_hotel(s["hotel_id"])["city"] == s["city"]


def test_inventory():
    h = inventory.get_hotel(1)
    assert h and h["city"] == "Dubai" and {"id", "name", "stars", "price_mad_night", "tags"} <= set(h)
    assert inventory.get_hotel(9999) is None
    res = inventory.search_hotels("Marrakech", max_price=700, limit=5)
    assert 0 < len(res) <= 5
    assert all(r["city"] == "Marrakech" and r["price_mad_night"] <= 700 for r in res)
    tagged = inventory.search_hotels("Dubai", tags=["pool"], limit=50)
    assert tagged and all("pool" in r["tags"] for r in tagged)


def test_price_feed_deterministic():
    a = inventory.price_feed(5, "2026-12-20", "2026-12-23")
    b = inventory.price_feed(5, "2026-12-20", "2026-12-23")
    assert a == b and a["nights"] == 3
    assert 0 <= a["drop_pct"] <= 15
    assert a["current_price_mad"] <= a["base_price_mad"]
    drops = {inventory.price_feed(h, "2026-12-20", "2026-12-23")["drop_pct"] for h in range(1, 40)}
    assert len(drops) > 10 and max(drops) <= 15
