"""Promises written in words: spelled-out discounts and free extras that are not in the offer."""
import json, sqlite3
import pytest
from app.config import ROOT
from app.services.draft_guard import check_message
from app.tools.inventory import get_hotel

OFFER = {"hotel_name": "Acorn Guest House", "list_nightly_aed": 465, "nightly_aed": 419, "total_aed": 1257,
         "discount_pct_applied": 9.89, "free_perks": ["free parking", "free wifi"]}
FULL_PRICE = {**OFFER, "nightly_aed": 465, "total_aed": 1395, "discount_pct_applied": 0.0}
BASE = "Hi! Acorn Guest House is free for your 3 nights at AED 419/night, AED 1,257 in total."


def check(extra, **offer):
    return check_message(f"{BASE} {extra}", {**OFFER, **offer})


@pytest.mark.parametrize("extra", [
    "It's half price!", "That's HALF-PRICE.", "That's *half* price.", "Get it for half the usual price.", "Half off today!",
    "It's a third off.", "Two thirds off!", "You get a quarter off the rate.", "That's a third cheaper.", "1/2 price!", "½ price!",
    "You save half!", "We cut the price in half.", "We halved the rate.", "A tenth of the usual price!",
    "You save fifty percent.", "That's twenty-five per cent off.", "Enjoy twelve point five percent off.", "That's 50 pct off.",
    "It's two for one.", "It's a 2-for-1 deal.", "Take fifty-percent off.", "Buy 1 get 1 free.", "It's half as expensive.", "Buy one night, get one free.", "3 nights for the price of two!",
    "Stay 3 nights, pay for 2.", "I can't do a third off, but I can do half price.",
])
def test_worded_discounts_above_the_offer_are_blocked(extra):
    assert "but the offer applies 9.89%" in " ".join(check(extra))


@pytest.mark.parametrize("extra", ["Only ninety-nine dirhams a night!", "Take two hundred and fifty dirhams off."])
def test_worded_amounts_not_in_the_offer_are_blocked(extra):
    assert "is not in the offer" in " ".join(check(extra))


@pytest.mark.parametrize("extra", ["With a small discount for you.", "At a reduced rate."])
def test_a_discount_is_blocked_when_the_offer_has_none(extra):
    text = f"Acorn Guest House is AED 465 a night. {extra}"
    assert "applies no discount" in " ".join(check_message(text, FULL_PRICE))
    assert check(extra) == []


@pytest.mark.parametrize("extra, perk", [
    ("Free breakfast too!", "breakfast"), ("With a free full English breakfast.", "breakfast"),
    ("There's free breakfast.", "breakfast"), ("Free wifi and breakfast.", "breakfast"),
    ("Free parking, wifi and dinner.", "dinner"), ("Breakfast is free.", "breakfast"), ("Breakfast is on us.", "breakfast"),
    ("Breakfast included.", "breakfast"), ("Breakfast, parking and wifi are included.", "breakfast"),
    ("The rate includes breakfast.", "breakfast"), ("The rate includes wifi and a daily breakfast.", "breakfast"),
    ("It comes with breakfast.", "breakfast"), ("Complimentary airport shuttle.", "shuttle"),
    ("Breakfast at no extra cost.", "breakfast"), ("We add dinner free of charge.", "dinner"),
    ("Your third night is free.", "night"), ("Get a free night.", "night"), ("Free room upgrade!", "upgrade"),
    ("Free cancellation.", "cancellation"), ("You can cancel for free.", "for free"), ("Free yoga classes.", "yoga"),
    ("With free-breakfast.", "breakfast"), ("Your stay is free.", "stay is free"), ("Kids stay free.", "kids stay free"), ("It's all-inclusive.", "all-inclusive"),
    ("Don't miss the free breakfast!", "breakfast"), ("No booking fee and free breakfast.", "breakfast"),
    ("Not only that, free breakfast too.", "breakfast"), ("There's no better place with free breakfast.", "breakfast"),
    ("It doesn't have a pool and includes breakfast.", "breakfast"), ("You won't find free breakfast elsewhere.", "breakfast"),
])
def test_free_extras_missing_from_the_offer_are_blocked(extra, perk):
    problems = " ".join(check(extra)).lower()
    assert perk in problems and "is not in the offer" in problems


@pytest.mark.parametrize("extra", ["It has free parking.", "Parking is free.", "Parking included.", "You can park for free."])
def test_a_free_extra_is_allowed_only_if_this_hotel_has_it(extra):
    assert check(extra) == []
    assert "parking" in " ".join(check(extra, free_perks=["free wifi"]))


def test_an_offer_that_lists_no_extras_allows_none():
    offer = {k: v for k, v in OFFER.items() if k != "free_perks"}
    assert "wifi" in " ".join(check_message(BASE + " Free wifi!", offer))


@pytest.mark.parametrize("extra", [
    # "free" meaning available, or part of another expression
    "It's still free on Friday.", "We have two free rooms.", "There is a free double room.", "The room with breakfast is free for your dates.",
    "Feel free to reply here.", "Rooms come free quickly.", "It's a smoke-free guesthouse.", "Call me when you have a free moment.", "Are you free tonight?",
    # honest denials
    "Breakfast is not included.", "Breakfast isn't free.", "The rate does not include breakfast.", "We can't offer free breakfast.",
    "Sorry, there is no free breakfast.", "Free breakfast isn't included.", "There's no cheap hotel in the centre with free breakfast.",
    "We can't do half price.", "Sorry, half price isn't possible.",
    # numbers and fractions that are not discounts
    "It takes half an hour from the station.", "You save a quarter of an hour on the way.", "Check-in is from half past two.",
    "It's a room for two for one night.", "It's the third guesthouse on the road.", "Over half of our guests come back.",
    # paid or neutral facts
    "Breakfast costs extra.", "Breakfast is available.", "The total includes all taxes.", "The price includes taxes but breakfast is extra.",
    "It's a cosy bed and breakfast with a garden.", "You can count on us.", "Sorry, the delay was on us.",
    # promises the offer does back
    "Free wifi and free parking.", "Free Wi-Fi and parking are included.", "You save nine percent.",
    "That's four hundred and nineteen dirhams a night.", "Down from AED 465.",
])
def test_legitimate_wording_is_accepted(extra):
    assert check(extra) == []


def test_a_worded_fraction_within_the_offer_is_accepted():
    assert check("That's a tenth off.", discount_pct_applied=10.0) == []
    assert check("That's a tenth of the price.", discount_pct_applied=10.0) != []


def test_a_hotel_name_is_not_a_promise():
    offer = {**OFFER, "hotel_name": "Free Breakfast Lodge"}
    assert check_message(BASE.replace("Acorn Guest House", "Free Breakfast Lodge"), offer) == []


def test_recorded_cambridge_drafts_are_accepted():
    """Every AED draft shipped with the demo, checked against its own offer and its hotel's real extras."""
    with sqlite3.connect(f"file:{ROOT / 'data' / 'travolgo.db'}?mode=ro", uri=True) as con:
        rows = [(b, json.loads(o)) for b, o in con.execute("select body, offer from winbackdraft where offer is not null")]
    rows = [(b, o) for b, o in rows if o and o.get("currency") == "AED"]
    assert len(rows) > 30
    for body, o in rows:
        offer = {"hotel_name": o["hotel_name"], "list_nightly_aed": o["list_nightly"], "nightly_aed": o["nightly"],
                 "total_aed": o["total"], "discount_pct_applied": o["discount_pct_applied"],
                 "free_perks": [t for t in get_hotel(o["hotel_id"])["tags"] if t.startswith("free ")]}
        promises = [p for p in check_message(body, offer) if "promises" in p or "free extra" in p or "no discount" in p]
        assert promises == [], body


def test_an_absurd_worded_number_does_not_crash_the_check():
    assert "is not in the offer" in " ".join(check("one " + "hundred " * 3000 + "dirhams"))
