"""Evidence for the rules baseline: for each slot it predicts, which user turn set the value and the text span.

The baseline (copied unchanged from the assessment) returns only a state. To explain it without touching its logic,
we replay it on every prefix of the dialogue, find the user turn after which the slot took its final value, and then
locate a short span in that utterance that names the value. If the value was taken from the system's offer (the
user accepted a suggested hotel), the evidence says so and quotes the system turn.
"""
from __future__ import annotations
import json
import re
from functools import lru_cache
from pathlib import Path

from . import baseline
from .schema import SLOTS

_NAMES = Path(__file__).parent / "data_assets" / "hotel_names.json"
_NUMW = {"0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six", "7": "seven", "8": "eight"}
_DONTCARE = baseline._DONTCARE


@lru_cache(maxsize=1)
def _aliases() -> dict[str, list[str]]:
    data = json.loads(_NAMES.read_text(encoding="utf-8"))
    return {k: sorted(v, key=len, reverse=True) for k, v in data.items() if not k.startswith("_")}


def _num(v: str) -> str:
    return rf"(?:{re.escape(v)}|{_NUMW.get(v, v)})"


def _patterns(slot: str, value: str) -> list[str]:
    if value == "dontcare" and slot not in ("hotel-parking", "hotel-internet"):
        return [_DONTCARE.pattern]
    if slot == "hotel-area":
        if value == "centre":
            return [r"\bcent(?:re|er|ral(?:ly)?)\b"]
        return [rf"\b{value}(?:ern)?\b"]
    if slot == "hotel-pricerange":
        pats = {p[1]: p[0] for p in baseline._PRICE_PATTERNS}
        return [pats.get(value, re.escape(value)), r"\bprice\b"]
    if slot == "hotel-stars":
        return [rf"\b{_num(value)}[ -]*(?:\+ )?stars?\b", rf"\bstars?\b.{{0,20}}\b{_num(value)}\b", r"\bstars?\b"]
    if value == "dontcare":
        return [r"\bparking\b" if slot == "hotel-parking" else r"\bwi[\s-]*fi\b|\binternet\b", _DONTCARE.pattern]
    if slot == "hotel-parking":
        return [r"\bparking\b"]
    if slot == "hotel-internet":
        return [r"\bwi[\s-]*fi\b|\binternet\b"]
    if slot == "hotel-type":
        return [r"\bguest[\s-]*houses?\b|\bb ?(?:&|and|n) ?b\b|\bbed and breakfast\b"] if value == "guesthouse" else [r"\bhotels?\b"]
    if slot == "hotel-name":
        al = _aliases().get(value, [value])
        return [r"\b" + re.escape(a).replace(r"\ ", r"[\s-]+") + r"\b" for a in al]
    if slot == "hotel-bookday":
        return [rf"\b{value}\b"]
    if slot == "hotel-bookstay":
        return [rf"\b{_num(value)}[ -](?:more |full |whole )?(?:nights?|days?)\b", rf"\b{_num(value)}\b", r"\b(?:a|single) night\b"]
    if slot == "hotel-bookpeople":
        return [rf"\b{_num(value)} (?:\w+ )?(?:people|persons?|guests?|adults?|of us)\b", rf"\bfor {_num(value)}\b",
                rf"\b{_num(value)}\b", r"\b(?:just|only) (?:me|myself)\b|\bmyself\b"]
    return [re.escape(value)]


def _span(text: str, slot: str, value: str, pad: int = 18) -> str | None:
    low = text.lower().replace("’", "'")
    for p in _patterns(slot, value):
        m = re.search(p, low)
        if m:
            a, b = max(0, m.start() - pad), min(len(text), m.end() + pad)
            # widen to word boundaries
            while a > 0 and text[a - 1] not in " \t":
                a -= 1
            while b < len(text) and text[b] not in " \t":
                b += 1
            s = text[a:b].strip()
            return ("..." if a > 0 else "") + s + ("..." if b < len(text) else "")
    return None


def _clip(text: str, n: int = 90) -> str:
    text = " ".join(text.split())
    return text if len(text) <= n else text[: n - 3].rstrip() + "..."


def rules_with_evidence(history: list[dict]) -> tuple[dict, dict]:
    """(state, evidence) where evidence = {slot: 'turn N: "span"'} for every slot in the rules' state."""
    final = baseline.predict(history)
    user_idx = [i for i, u in enumerate(history) if u["speaker"] == "USER"]
    states = [baseline.predict(history[: i + 1]) for i in user_idx]
    ev: dict = {}
    for slot in SLOTS:
        if slot not in final:
            continue
        v = final[slot]
        k = len(states) - 1
        while k > 0 and states[k - 1].get(slot) == v:
            k -= 1
        i = user_idx[k]
        user = history[i]["text"]
        span = _span(user, slot, v)
        if span is None and slot == "hotel-name":
            prev_sys = next((history[j]["text"] for j in range(i - 1, -1, -1) if history[j]["speaker"] == "SYSTEM"), "")
            sys_span = _span(prev_sys, slot, v, pad=10) if prev_sys else None
            if sys_span:
                ev[slot] = f'turn {i}: accepted the system\'s offer "{sys_span}" with "{_clip(user, 50)}"'
                continue
        ev[slot] = f'turn {i}: "{span}"' if span else f'turn {i}: "{_clip(user)}"'
    return final, ev
