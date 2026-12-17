"""Booked or not? Derived from the MultiWOZ text (the dataset has no outcome label).

* booked: some SYSTEM turn confirms a reservation: a booking reference code (MultiWOZ codes are 8 letters/digits)
  next to "reference", "ref", "reservation/confirmation number", or an explicit confirmation phrase ("booking was
  successful", "I have booked", "you're booked", "your room is reserved"). Turns saying "unsuccessful" are ignored.
* booking_not_completed: no confirmation, but the user gave booking details (the gold state at the last user turn has
  at least one of bookday / bookpeople / bookstay).
* info_only: no confirmation and no booking details: the user only asked for information.

Caveat: each dialogue is rebuilt from its last user turn's history, so the system's final reply after the last user
turn is missing. A confirmation given only in that final reply would be missed; in these dialogues the last user turn
is almost always a goodbye, so this is rare (see data/multiwoz_import.json for the per-dialogue evidence).
"""
from __future__ import annotations
import re
from typing import Optional

# a mixed letter+digit code in any case, or an all-capitals code (e.g. PWYHRHPR)
_CODE = r"(?:(?=[A-Za-z0-9]*\d)(?=[A-Za-z0-9]*[A-Za-z])[A-Za-z0-9]{8}|(?-i:[A-Z0-9]{8}))"
_REF_WORD = r"(?:reference|ref|reservation number|reservation code|confirmation number|confirmation code|confirmation)"
CODE_NEAR_REF = re.compile(rf"\b{_REF_WORD}\b[^.?!]{{0,30}}?#?\s*\b{_CODE}\b|\b{_CODE}\b[^.?!]{{0,25}}\b{_REF_WORD}\b", re.I)
CONFIRM = re.compile(
    r"\bbooking (?:was|is) successful\b|\bsuccessfully booked\b|\bi (?:have|'ve) (?:booked|reserved|gone ahead and booked)\b"
    r"|\bi was able to (?:book|reserve)\b|\byou(?:'re| are) (?:all )?booked\b|\bbooked you\b|\byour room is reserved\b"
    r"|\b(?:booking|reservation) (?:is|has been) (?:confirmed|made|completed?)\b", re.I)
FAILED = re.compile(r"\bunsuccessful\b|\bunable to (?:book|reserve)\b|\bnot able to book\b|\bcould ?n[o']?t book\b", re.I)
BOOK_SLOTS = ("hotel-bookday", "hotel-bookpeople", "hotel-bookstay")


def confirmation(utterances: list[dict]) -> Optional[tuple[int, str]]:
    """(index, text) of the first SYSTEM turn that confirms a booking, or None."""
    for i, u in enumerate(utterances):
        if u["speaker"] != "SYSTEM":
            continue
        t = u["text"]
        if FAILED.search(t):
            continue
        if CODE_NEAR_REF.search(t) or CONFIRM.search(t):
            return i, t
    return None


def derive(utterances: list[dict], last_gold: dict) -> dict:
    conf = confirmation(utterances)
    book = [s for s in BOOK_SLOTS if last_gold.get(s)]
    if conf:
        cat, why = "booked", f"system turn {conf[0]} confirms a booking"
    elif book:
        cat, why = "booking_not_completed", "user gave booking details (" + ", ".join(s.removeprefix("hotel-") for s in book) + ") but no system turn confirms a booking"
    else:
        cat, why = "info_only", "no booking confirmation and no booking details: the user only asked for information"
    return {"category": cat, "booked": cat == "booked", "evidence": why,
            "confirm_turn": conf[0] if conf else None, "confirm_text": conf[1] if conf else None}
