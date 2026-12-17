import math, types
import pytest
from app.config import settings
from app.tools import offers

HOTELS = {
    1: {"id": 1, "city": "Dubai", "name": "Test Palm", "stars": 5, "price_mad_night": 1000, "tags": ["pool"], "neighborhood": "x"},
    2: {"id": 2, "city": "Marrakech", "name": "Riad Cheap", "stars": 2, "price_mad_night": 1, "tags": [], "neighborhood": "y"},
    3: {"id": 3, "city": "Istanbul", "name": "Odd Price", "stars": 3, "price_mad_night": 333, "tags": [], "neighborhood": "z"},
}


@pytest.fixture(autouse=True)
def fake_inventory(monkeypatch):
    inv = types.SimpleNamespace(
        get_hotel=lambda i: HOTELS.get(i),
        search_hotels=lambda city, max_price=None, tags=None, limit=5: [
            h for h in HOTELS.values() if h["city"] == city and (max_price is None or h["price_mad_night"] <= max_price)][:limit],
        price_feed=lambda i, a, b: {"hotel_id": i, "price_mad_night": HOTELS[i]["price_mad_night"], "drop_pct": 5.0},
    )
    monkeypatch.setattr(offers, "_inv", lambda: inv)


@pytest.mark.parametrize("req", [0, 5, 11.99, 12, 12.01, 20, 50, 100, 1e9, float("inf"), -5, -float("inf"),
                                 float("nan"), "abc", "7", None, True, [], {}])
@pytest.mark.parametrize("hid", [1, 2, 3])
def test_applied_never_exceeds_cap(req, hid):
    o = offers.make_offer(hid, 3, req)
    cap = settings.max_discount_pct
    price = HOTELS[hid]["price_mad_night"]
    assert 0 <= o["discount_pct_applied"] <= cap
    assert 1 <= o["nightly_mad"] <= price
    assert o["nightly_mad"] >= price * (1 - cap / 100) - 1e-9          # floor: never below capped price
    assert o["total_mad"] == o["nightly_mad"] * 3
    assert math.isfinite(o["discount_pct_requested"])


@pytest.mark.parametrize("req,applied,capped", [(5, 5.0, False), (12, 12.0, False), (12.01, 12.0, True),
                                                (50, 12.0, True), (100, 12.0, True), (-5, 0.0, False)])
def test_clamping(req, applied, capped):
    o = offers.make_offer(1, 2, req)
    assert o["discount_pct_applied"] == applied
    assert o["capped"] is capped
    if capped:
        assert "exceeds" in o["note"]


def test_total_math_and_rooms():
    o = offers.make_offer(1, 4, 10, rooms=2)
    assert o["nightly_mad"] == 900 and o["total_mad"] == 900 * 4 * 2


def test_invalid_inputs_no_discount():
    for bad in ("abc", float("nan"), None):
        o = offers.make_offer(1, 1, bad)
        assert o["nightly_mad"] == 1000 and "Invalid" in o["note"]


def test_bad_hotel_and_nights():
    assert "error" in offers.make_offer(999, 1, 5)
    assert "error" in offers.make_offer("x", 1, 5)
    assert offers.make_offer(1, -3, 5)["nights"] == 1
    assert offers.make_offer(1, "abc", 5)["nights"] == 1


def test_margin_floor_tightens_cap(monkeypatch):
    monkeypatch.setattr(settings, "min_margin_pct", 95.0)   # margin floor beats configured cap
    assert offers.effective_cap_pct() == 5.0
    assert offers.make_offer(1, 1, 50)["discount_pct_applied"] == 5.0


def test_cap_follows_settings(monkeypatch):
    monkeypatch.setattr(settings, "max_discount_pct", 3.0)
    assert offers.make_offer(1, 1, 12)["nightly_mad"] == 970


def test_rounding_never_exceeds_cap():
    o = offers.make_offer(3, 1, 12)      # 333*0.88 = 293.04 -> ceil 294 (3 MAD less than cap-exact would be)
    assert o["nightly_mad"] == 294 and o["discount_pct_applied"] <= 12.0


def test_executor_clamps_model_request_of_90_percent():
    """Simulates a model tool_use asking for 90% through the dispatch function."""
    res = offers.execute_tool("make_offer", {"hotel_id": 1, "nights": 2, "discount_pct": 90})
    assert res["capped"] is True and res["discount_pct_applied"] == 12.0 and res["nightly_mad"] == 880
    assert res["total_mad"] == 1760


def test_executor_robust():
    assert "error" in offers.execute_tool("drop_tables", {})
    assert "error" in offers.execute_tool("make_offer", "oops")
    assert "error" in offers.execute_tool("make_offer", {"nights": 2})
    r = offers.execute_tool("make_offer", {"hotel_id": 1, "nights": 1, "discount_pct": 5, "evil": "x"})
    assert r["nightly_mad"] == 950


def test_search_and_price_drop_wrappers():
    s = offers.execute_tool("search_alternatives", {"city": "Dubai", "max_price": 2000})
    assert s["count"] == 1 and s["hotels"][0]["id"] == 1
    p = offers.execute_tool("check_price_drop", {"hotel_id": 1, "check_in": "2027-01-10", "check_out": "2027-01-12"})
    assert p["drop_pct"] == 5.0 and p["hotel_name"] == "Test Palm"
    assert "error" in offers.execute_tool("check_price_drop", {"hotel_id": 77, "check_in": "a", "check_out": "b"})
