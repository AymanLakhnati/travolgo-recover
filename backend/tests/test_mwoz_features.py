"""Real-data (MultiWOZ Cambridge) win-back / price-beat / coach plumbing: AED inventory, cap in code, replay keys."""
import json
from app.config import ROOT
from app.tools import inventory as I, offers as T
from app.services import vision as V, winback as W
from app.schemas import ExtractedOffer, Offer


def test_cambridge_inventory_is_the_33_multiwoz_hotels_with_assumed_aed_rates():
    hs = I.cambridge_hotels()
    assert len(hs) == 33 and all(h["currency"] == "AED" and h["rate_basis"] == "assumed" for h in hs)
    assert {h["price_aed_night"] for h in hs} == {279, 465, 744}
    assert I.get_hotel(9031)["name"] == "University Arms Hotel"


def test_search_filters_and_name_lookup():
    r = T.search_alternatives(city="Cambridge", area="east", type="guesthouse", internet=True, limit=10)
    assert r["currency"] == "AED" and r["count"] > 0
    assert all(h["area"] == "east" and h["type"] == "guesthouse" and h["internet"] for h in r["hotels"])
    assert T.search_alternatives(city="Cambridge", name_contains="carolina")["hotels"][0]["id"] == 9013
    assert T.execute_tool("search_alternatives", {"city": "Cambridge", "max_price": 300})["hotels"][0]["price_aed_night"] == 279


def test_aed_offer_is_capped_in_code():
    o = T.execute_tool("make_offer", {"hotel_id": 9031, "nights": 2, "discount_pct": 90})
    assert o["currency"] == "AED" and o["capped"] is True and o["discount_pct_applied"] <= T.effective_cap_pct()
    assert o["nightly_aed"] >= 744 * (1 - T.effective_cap_pct() / 100) and o["total_aed"] == o["nightly_aed"] * 2
    d = W.to_offer_dict(o)
    assert Offer(**d).nightly == o["nightly_aed"] and d["currency"] == "AED" and "assumed" in d["rate_basis"]


def test_price_feed_aed():
    f = T.check_price_drop(9002, "2027-03-05", "2027-03-07")
    assert f["currency"] == "AED" and f["base_price_aed"] == 465 and 0 <= f["drop_pct"] <= 15


def test_vision_fx_to_aed():
    ex = ExtractedOffer(hotel="x", price_per_night=100, currency="GBP")
    assert V.nightly_aed(ex) == 465.0
    assert V.nightly_aed(ExtractedOffer(hotel="x", price_total=210, nights=2, currency="EUR")) == 420.0


def test_snapshots_are_real_data():
    drafts = json.loads((ROOT / "cache" / "winback_drafts.json").read_text(encoding="utf-8"))
    assert drafts and all(5001 <= d["conv_id"] <= 5132 for d in drafts)
    assert all(d["offer"] is None or d["offer"]["currency"] == "AED" for d in drafts)
    coach = json.loads((ROOT / "cache" / "coach_result.json").read_text(encoding="utf-8"))
    assert coach["dataset"] == "multiwoz" and coach["n_failed"] == 42
    sims = [x["conv_id"] for c in coach["clusters"] for x in c["sims"]]
    assert sims and all(5001 <= c <= 5132 for c in sims)
