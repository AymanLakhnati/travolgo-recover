"""Checks a win-back message against the offer it is based on. Pure functions, no I/O.

The model writes the message, so the message cannot be trusted to match the offer. `check_message` lists every
mismatch it can find in code. It reads digits only: "half price" or "free breakfast" passes, which is one reason a
person still approves every draft.
"""
from __future__ import annotations
import re

MAX_WORDS = 60
_NUM = r"(\d[\d,]*(?:\.\d+)?)"
_AED = re.compile(rf"(?:AED|Dhs?\.?|dirhams?)\s*{_NUM}|{_NUM}\s*(?:AED|Dhs?\b|dirhams?)", re.I)
_PCT = re.compile(r"(\d+(?:[.,]\d+)?)\s*(?:%|per\s?cent)", re.I)
_OTHER_CURRENCY = re.compile(r"[£$€]\s*\d|\d\s*[£$€]|\b(?:GBP|USD|EUR|MAD)\b", re.I)


def amounts_aed(text: str) -> list[float]:
    return [float((a or b).replace(",", "")) for a, b in _AED.findall(text)]


def percentages(text: str) -> list[float]:
    return [float(p.replace(",", ".")) for p in _PCT.findall(text)]


def check_message(text: str, offer: dict) -> list[str]:
    """Problems found in `text`, given a make_offer() result in AED. An empty list means it can be saved."""
    problems = []
    words = len(text.split())
    if not words:
        return ["The message is empty."]
    if words > MAX_WORDS:
        problems.append(f"The message has {words} words; the maximum is {MAX_WORDS}.")

    allowed = {offer["list_nightly_aed"], offer["nightly_aed"], offer["total_aed"]}
    quoted = amounts_aed(text)
    for amount in quoted:
        if amount not in allowed:
            problems.append(f"AED {amount:g} is not in the offer. Allowed: nightly {offer['nightly_aed']}, "
                            f"total {offer['total_aed']}, list price {offer['list_nightly_aed']}.")
    if offer["nightly_aed"] not in quoted and offer["total_aed"] not in quoted:
        problems.append(f"Quote the offer: AED {offer['nightly_aed']} a night or AED {offer['total_aed']} in total.")
    for pct in percentages(text):
        if pct > offer["discount_pct_applied"]:
            problems.append(f"The message promises {pct:g}%, but the offer applies {offer['discount_pct_applied']:g}%.")
    if _OTHER_CURRENCY.search(text):
        problems.append("Quote prices in AED only.")
    if offer["hotel_name"].lower() not in text.lower():
        problems.append(f"Name the hotel in the offer: {offer['hotel_name']}.")
    return problems
