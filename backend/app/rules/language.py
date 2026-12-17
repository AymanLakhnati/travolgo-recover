"""Deterministic language ID for customer messages: en | fr | ar | darija | arabizi.

Per message: Arabic-script tokens are split between `ar` and `darija` by dialect markers; Latin tokens score
`en` / `fr` / `arabizi` from lexicons, digit-as-letter tokens (3afak, wa7ed, 9rib) and Darija negation
(ma...ch). Pan-Arabic interjections (wallah, inchallah, khoya, salam) count only a little, so English or
French with a few interjections stays en/fr. Per chat: scores are summed over customer messages (longer
messages carry more evidence). Confidence comes from the margin between the top two labels, damped when
there is little evidence overall.
"""
from __future__ import annotations
import re
from dataclasses import dataclass, field
from . import lexicons as L

LABELS = ("en", "fr", "ar", "darija", "arabizi")
WEAK_W = 0.4
INTERJ_W = 0.25          # towards arabizi (Latin) / nothing (Arabic script)
DIGIT_W = 1.5            # 3afak, wa7ed, 9rib ...
NEG_W = 1.5              # makaynch, mafhamtch, makhdamach ...

_ARABIC_CH = re.compile(r"[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]")
_LATIN_CH = re.compile(r"[a-zà-ÿœæç]", re.I)
_TOKEN = re.compile(r"[a-zà-ÿœæç0-9']+|[ء-ي٠-٩ٱ-ۓـً-ٟ]+", re.I)
_VOICE = re.compile(r"🎤?\s*\(?\s*(voice note|vocal|note vocale|audio)\s*\d+:\d+\s*\)?|🎤", re.I)
_DIGIT_WORD = re.compile(r"^(?=.*[a-z])(?=.*[235789])[a-z235789']+$")
_DARIJA_NEG = re.compile(r"^ma[a-z0-9]{3,}(ch|sh)$")
_DIACRITICS = re.compile(r"[ً-ٟـ]")


def clean_text(text: str) -> str:
    """Strip voice-note stubs; return '' when nothing linguistic is left (emoji-only, 'ok', digits)."""
    return _VOICE.sub(" ", text or "").strip()


def is_linguistic(text: str) -> bool:
    t = clean_text(text)
    return bool(_ARABIC_CH.search(t) or len(_LATIN_CH.findall(t)) >= 2)


def tokens(text: str) -> list[str]:
    return [t for t in _TOKEN.findall(clean_text(text).lower().replace("’", "'"))]


def _w(tok: str, strong: set, weak: set) -> float:
    if tok in weak:
        return WEAK_W
    return 1.0 if tok in strong else 0.0


@dataclass
class LangResult:
    label: str | None
    confidence: float
    scores: dict[str, float]
    markers: dict[str, list[str]] = field(default_factory=dict)

    def as_dict(self) -> dict:
        return {"label": self.label, "confidence": self.confidence, "scores": self.scores}


def score_message(text: str) -> tuple[dict[str, float], dict[str, list[str]]]:
    """Raw (unnormalised) label scores for one message + the tokens that produced them."""
    sc = {k: 0.0 for k in LABELS}
    mk: dict[str, list[str]] = {k: [] for k in LABELS}
    if not is_linguistic(text):
        return sc, mk
    n_arabic_tok = 0
    dm = am = 0.0
    for raw in tokens(text):
        if _ARABIC_CH.search(raw):
            tok = _DIACRITICS.sub("", raw)
            if tok in L.AR_INTERJECTIONS:
                continue
            n_arabic_tok += 1
            d = _w(tok, L.DARIJA_AR, L.DARIJA_AR_WEAK)
            a = _w(tok, L.AR, L.AR_WEAK)
            if d:
                dm += d
                mk["darija"].append(tok)
            if a:
                am += a
                mk["ar"].append(tok)
            continue
        tok = raw.strip("'")
        if not tok or tok.isdigit():
            continue
        if tok in L.INTERJECTIONS:
            sc["arabizi"] += INTERJ_W
            continue
        if "'" in tok and tok not in L.FR and tok not in L.EN:
            pre, _, rest = tok.partition("'")
            if pre in L.FR_ELISION:
                sc["fr"] += 0.3 if pre == "l" else 1.0
                mk["fr"].append(pre + "'")
            elif pre == "l":
                pass
            tok = rest
            if not tok:
                continue
        e = _w(tok, L.EN, L.EN_WEAK)
        f = _w(tok, L.FR, L.FR_WEAK)
        z = _w(tok, L.ARABIZI, L.ARABIZI_WEAK)
        if not z and tok not in L.ARABIZI_DIGIT_EXCLUDE and _DIGIT_WORD.match(tok) and not re.match(r"^\d+(am|pm|h|k|x|mad|dh|dhs|aed|eur|usd|€|nuits?|nights?|etoiles?|stars?|er|eme|ème)$", tok):
            z = DIGIT_W
        elif not z and _DARIJA_NEG.match(tok) and not e and not f:
            z = NEG_W
        for lab, w in (("en", e), ("fr", f), ("arabizi", z)):
            if w:
                sc[lab] += w
                mk[lab].append(tok)
    if n_arabic_tok:
        # every Arabic-script token is evidence for the Arabic family; split it by dialect markers
        share = (dm + 0.5) / (dm + am + 1.0)
        base = 0.5 * n_arabic_tok
        sc["darija"] += base * share + dm
        sc["ar"] += base * (1 - share) + am
    return sc, mk


def _confidence(sc: dict[str, float]) -> tuple[str | None, float]:
    ranked = sorted(sc.items(), key=lambda kv: -kv[1])
    (top, s1), (_, s2) = ranked[0], ranked[1]
    if s1 <= 0:
        return None, 0.0
    margin = (s1 - s2) / (s1 + s2)
    evidence = min(1.0, s1 / 4.0)
    return top, round(margin * evidence, 3)


def detect_message(text: str) -> LangResult:
    sc, mk = score_message(text)
    lab, conf = _confidence(sc)
    tot = sum(sc.values()) or 1.0
    return LangResult(lab, conf, {k: round(v / tot, 3) for k, v in sc.items()}, mk)


def detect_chat(texts: list[str]) -> LangResult:
    """texts = the CUSTOMER messages of one chat, in order."""
    tot = {k: 0.0 for k in LABELS}
    mk: dict[str, list[str]] = {k: [] for k in LABELS}
    for t in texts:
        sc, m = score_message(t)
        for k in LABELS:
            tot[k] += sc[k]
            mk[k].extend(m[k])
    lab, conf = _confidence(tot)
    s = sum(tot.values()) or 1.0
    return LangResult(lab, conf, {k: round(v / s, 3) for k, v in tot.items()}, mk)


FAMILY = {"en": "en", "fr": "fr", "ar": "arabic", "darija": "arabic", "arabizi": "arabic"}
