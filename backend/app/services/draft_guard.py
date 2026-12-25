"""Checks a win-back message against the offer it is based on. Pure functions, no I/O.

The model writes the message, so the message cannot be trusted to match the offer. `check_message` lists every
mismatch it can find in code:
- prices and percentages, in digits or in words ("fifty percent", "ninety-nine dirhams");
- discounts without a number ("half price", "a third off", "two for one");
- free extras ("free breakfast", "dinner on us", "breakfast included") that are not in `offer["free_perks"]`.

It matches English wording, not meaning. Hints ("don't worry about paying for breakfast"), slang, typos and other
languages still pass, which is one reason a person still approves every draft.
"""
from __future__ import annotations
import re, unicodedata
from typing import Iterator

MAX_WORDS = 60
_NUM = r"(\d[\d,]*(?:\.\d+)?)"
_AED = re.compile(rf"(?:AED|Dhs?\.?|dirhams?)\s*{_NUM}|{_NUM}\s*(?:AED|Dhs?\b|dirhams?)", re.I)
_PCT = re.compile(r"(\d+(?:[.,]\d+)?)[\s-]*(?:%|per[\s-]?cent|pct\b)", re.I)
_OTHER_CURRENCY = re.compile(r"[£$€]\s*\d|\d\s*[£$€]|\b(?:GBP|USD|EUR|MAD)\b", re.I)


# ---------------- numbers written in words ----------------
_UNITS = {w: i for i, w in enumerate(
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen "
    "eighteen nineteen".split())}
_TENS = {w: 10 * i for i, w in enumerate("twenty thirty forty fifty sixty seventy eighty ninety".split(), start=2)}
_NUMWORD = rf"(?:{'|'.join(sorted([*_UNITS, *_TENS, 'hundred', 'thousand'], key=len, reverse=True))})"
_WORDED = re.compile(rf"\b{_NUMWORD}(?:(?:[\s-]+|(?:(?<=hundred)|(?<=thousand))\s+and\s+){_NUMWORD})*"
                     rf"(?:\s+point(?:\s+{_NUMWORD})+)?\b")

# ---------------- discounts without a number ----------------
_FRACTIONS = {"half": 50, "third": 100 / 3, "quarter": 25, "fifth": 20, "sixth": 100 / 6, "eighth": 12.5, "tenth": 10}
_FRAC = (rf"(?:(?P<n>a|one|two|three|four)[\s-]+)?(?P<frac>{'|'.join(_FRACTIONS)})s?\b"
         r"|(?P<num>\d)/(?P<den>[2-9]|10)\b")
_PRICE = r"(?:price[sd]?|rates?|costs?)\b"
_FEW = r"(?:one|two|three|four|five|six|[1-9])\b(?![,.]?\d)"
# Compared with the applied discount.
_FRACTION_OFF = [re.compile(p) for p in (
    rf"\b(?:{_FRAC})\s+(?:off|less|cheaper|discount|reduction)\b",
    rf"\b(?:sav(?:e|es|ing)|cut|slash(?:ed)?|reduced?|dropped|down|lowered|knock(?:ed)?)(?:\s+(?!and\b)\w+){{0,3}}?\s+(?:{_FRAC})"
    r"(?=\s*(?:[^\w\s]|$)|\s+(?:on|with|if|when|for|today|now|tonight|compared)\b)",
)]
# Always more than any discount the server can apply.
_BIG_DISCOUNT = [re.compile(p) for p in (
    rf"\b(?:half|1/2)[\s-]?{_PRICE}",
    rf"\b(?:{_FRAC})\s+(?:of\s+)?(?:the|our|your|its|their)\s+(?:\w+\s+){{0,2}}?{_PRICE}",
    r"\bhalved\b", r"\bhalf (?:as (?:much|expensive)|what you)\b", r"\bbogo\b",
    r"\b(?:two|2)[\s-]for[\s-](?:one|1)\b(?!\s+(?:nights?|rooms?|days?|weeks?|persons?|adults?|guests?|beds?)\b)",
    r"\bbuy (?:one|1)\b[^.!?]{0,20}\bget (?:one|1)\b",
    rf"\bfor the price of (?:just |only )?{_FEW}",
    rf"\bstay\s+(?:for\s+)?{_FEW}[^.!?]{{0,12}}\bpay\s+(?:only\s+|just\s+)?(?:for\s+)?{_FEW}",
)]
_ANY_DISCOUNT = re.compile(rf"\bdiscount(?:s|ed)?\b|\breduced {_PRICE}")

# ---------------- free extras ----------------
_SERVICE = (r"(?:breakfasts?|brunch|lunch(?:es)?|dinners?|meals?|half[\s-]board|full[\s-]board|drinks?|snacks?|coffee|champagne|"
            r"wine|minibar|room service|parking|wi[\s-]?fi|internet|wireless|shuttles?|transfers?|taxis?|pick[\s-]?ups?|"
            r"upgrades?|late check[\s-]?outs?|early check[\s-]?ins?|cancellations?|massages?|laundry|tours?|tickets?|"
            r"vouchers?|gifts?|bikes?)\b")
_ITEM = rf"(?:{_SERVICE}|(?:nights?|pool|gym|spa|sauna)\b)"
_AND = r"\s*(?:,\s*(?:and\s+|plus\s+)?|&\s*|\band\s+|\bplus\s+|\bor\s+)"
_LIST = rf"\b{_ITEM}(?:{_AND}(?:free\s+)?{_SERVICE})*"
# "free" + one of these means available, or belongs to another expression ("free on Friday", "free of charge").
_STOP = (r"(?:a|an|the|this|that|these|those|your|our|my|all|both|each|every|any|some|for|on|to|from|at|of|in|by|with|until|till|"
         r"between|during|before|after|and|or|but|if|when|while|as|so|because|again|now|today|tonight|tomorrow|right|just|only|"
         r"next|is|are|you|we|it|i|too|also|here|there|\d+|" + "|".join(_UNITS) +
         r"|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|january|february|march|april|may|june|july|august|september|"
         r"october|november|december)\b")
_AVAILABLE = re.compile(r"(?:rooms?|beds?|single|double|twin|triple|family|suites?|dates?|slots?|spots?|spaces?|places?|"
                        r"moments?|minutes?|mornings?|afternoons?|evenings?|days?|weekends?|hotels?|guest\s?houses?)\b")
_COPULA = re.compile(r"(?:\b(?:is|are|be|was|still|currently|feel|keep|kept|comes?|stays?|remains?|left)|'(?:s|re))\s+$")
_FREE_THING = re.compile(rf"(?<![\w-])(?:free|complimentary|gratis)(?:\s+|-(?={_SERVICE}))"
                         rf"(?P<np>(?!{_STOP})[\w'-]+(?:\s+(?!{_STOP})[\w'-]+){{0,3}})")
_LINK = (r"(?:\s+(?:is|are|be|will|comes?|also|always|both|all|even|daily|fully|totally|completely|every|each|day|morning|for|"
         r"two|you|your|guests?|everyone|already|of|course|then)\b|'s\b){0,5}")
_THING_FREE = re.compile(rf"(?P<items>{_LIST})(?P<link>{_LINK})\s+(?P<how>free|complimentary|gratis|included|on us|thrown in)\b")
_INCLUDES = re.compile(rf"\b(?:includ(?:e|es|ing|ed)|inclusive of|comes? with|throw(?:ing)? in|treat you to)\b:?\s+"
                       rf"(?:(?!(?:but|not|no|excluding)\b)[\w'-]+\s+){{0,3}}?"
                       rf"(?P<items>\b{_SERVICE}(?:{_AND}(?:(?:an?|free|daily|full)\s+)*{_SERVICE})*)(?!\s+(?:is|are|costs?)\b)")
_NO_CHARGE = re.compile(rf"\b(?:free of charge|on the house|at (?:no|zero) (?:extra |additional |added )?(?:cost|charge)|"
                        rf"for free(?=\s*(?:[^\w\s]|$)|\s+{_STOP}))")
_FREE_PHRASE = re.compile(r"\b(?:kids|children) (?:can )?(?:stay|eat|go)(?: for)? free\b|\ball[\s-]inclusive\b|\bfreebies?\b|"
                          r"\byour (?:\w+ )?stay is free\b(?!\s+\w)|"
                          r"\b(?:first|second|third|fourth|fifth|last|extra|additional|another|one) night(?:'s| is)? (?:free|on us)\b")

# ---------------- honest denials ("we can't offer free breakfast") ----------------
_CLAUSE_END = re.compile(r"[.!?;:,\n]|\s-\s|\b(?:but|and|yet)\b")
_DENIED_BEFORE = re.compile(
    r"(?:\b(?:(?:do|does|did|ca|could|is|are)n't|cannot|(?:can|could|do|does|did|is|are) not)(?: \w+ly)?"
    r"(?: (?:have|offer|include|provide|give|do|come with|promise|guarantee)(?: [\w'-]+){0,3}| any)?"
    r"|\b(?:there(?:'s| is| are)|have|has|find) no(?! (?:other|better|nicer|finer|need|doubt|reason|catch)\b)(?: [\w'-]+){0,8}"
    r"|\bno|\bwithout|(?<!why )\bnot)\s*$")
_DENIED_AFTER = re.compile(r"\s+(?:is|are)(?:n't| not)\s+(?:\w+ly )?(?:included|available|offered|possible)\b")


def _normalize(text: str) -> str:
    """Lower case, plain quotes and dashes, no WhatsApp *bold* marks, single spaces."""
    t = unicodedata.normalize("NFKC", text).casefold().replace("\u2019", "'").replace("\u2044", "/").replace("\u2010", "-")
    t = re.sub(r"[\u2013\u2014]", " - ", t)
    return re.sub(r"[^\S\n]+", " ", re.sub(r"[*_~]", "", t))


def _to_number(words: str) -> float:
    whole, _, decimals = words.replace("-", " ").partition(" point ")
    total = current = 0.0  # floats, so an absurdly long number becomes inf instead of raising
    for w in whole.split():
        if w == "hundred":
            current = max(current, 1) * 100
        elif w == "thousand":
            total, current = total + max(current, 1) * 1000, 0
        elif w != "and":
            current += _UNITS.get(w, 0) or _TENS.get(w, 0)
    return total + current + float("0." + ("".join(str(_UNITS.get(w, 0)) for w in decimals.split()) or "0"))


def _digits(text: str) -> str:
    """"fifty percent" -> "50 percent", so the digit checks also read numbers written in words."""
    return _WORDED.sub(lambda m: f"{min(_to_number(m[0]), 1e9):.10g}", _normalize(text))


def _denied(text: str, start: int, end: int) -> bool:
    clause = _CLAUSE_END.split(text[:start])[-1]
    return bool(_DENIED_BEFORE.search(clause) or _DENIED_AFTER.match(text, end))


def _fraction_pct(m: re.Match) -> float:
    if m["num"]:
        return 100 * int(m["num"]) / int(m["den"])
    return _FRACTIONS[m["frac"]] * _UNITS.get(m["n"] or "", 1)


def worded_discounts(text: str, applied_pct: float) -> list[str]:
    """Discounts such as "half price" or "a third off" that are bigger than `applied_pct`, as written."""
    t = _normalize(text)
    found = [m for p in _FRACTION_OFF for m in p.finditer(t) if _fraction_pct(m) > applied_pct]
    found += [m for p in _BIG_DISCOUNT for m in p.finditer(t)]
    return list(dict.fromkeys(m[0] for m in found if not _denied(t, *m.span())))


def _items(phrase: str) -> list[str]:
    return re.findall(rf"\b{_ITEM}", phrase)


def _free_claims(t: str) -> Iterator[str]:
    """Each thing the normalized text says is free, as written."""
    listed = 0  # end of the last list read, so "free wifi, free parking, ..." is read once
    for m in _FREE_THING.finditer(t):
        if m.start() < listed or _denied(t, m.start(), m.end()):
            continue
        # A known item can start a list: "free wifi and breakfast" promises both.
        if first := re.search(_LIST, t[m.start("np"):]):
            if first.start() < len(m["np"]):
                if not _denied(t, m.start(), m.start("np") + first.end()):
                    listed = m.start("np") + first.end()
                    yield from _items(first[0])
                continue
        if not _COPULA.search(t[:m.start()]) and not _AVAILABLE.match(m["np"]):
            yield m["np"]
    for m in _THING_FREE.finditer(t):
        # "a room with breakfast is free for your dates": the room is free, not the breakfast.
        about_room = m["how"] == "free" and m["link"] and re.search(r"\bwith (?:\w+ )?$", t[:m.start()])
        # "Both nights are free" is about availability.
        if not about_room and not _denied(t, *m.span()):
            yield from (i for i in _items(m["items"]) if not i.startswith("night"))
    for m in _INCLUDES.finditer(t):
        if not _denied(t, *m.span()):
            yield from _items(m["items"])
    for m in _NO_CHARGE.finditer(t):
        if not _denied(t, *m.span()):
            before = _CLAUSE_END.split(t[:m.start()])[-1]
            yield from _items(re.sub(r"\bpark\b", "parking", before)) or [m[0]]
    for m in _FREE_PHRASE.finditer(t):
        if not _denied(t, *m.span()):
            yield m[0]


def _perk_key(name: str) -> str:
    return "wifi" if re.fullmatch(r"wi[\s-]?fi|internet|wireless", name) else name


def unbacked_perks(text: str, free_perks: list[str]) -> list[str]:
    """Things the text says are free that are not in `free_perks`, e.g. ["free wifi"]."""
    allowed = {_perk_key(_normalize(p).removeprefix("free ")) for p in free_perks}
    return list(dict.fromkeys(c for c in _free_claims(_normalize(text)) if _perk_key(c) not in allowed))


def amounts_aed(text: str) -> list[float]:
    return [float((a or b).replace(",", "")) for a, b in _AED.findall(text)]


def percentages(text: str) -> list[float]:
    return [float(p.replace(",", ".")) for p in _PCT.findall(text)]


def check_message(text: str, offer: dict) -> list[str]:
    """Problems found in `text`, given a make_offer() result in AED. An empty list means it can be saved.

    `offer["free_perks"]` lists the extras this hotel really gives for free. Without it, no free extra is allowed."""
    problems = []
    words = len(text.split())
    if not words:
        return ["The message is empty."]
    if words > MAX_WORDS:
        problems.append(f"The message has {words} words; the maximum is {MAX_WORDS}.")

    allowed = {offer["list_nightly_aed"], offer["nightly_aed"], offer["total_aed"]}
    digits = _digits(text)
    quoted = amounts_aed(digits)
    for amount in quoted:
        if amount not in allowed:
            problems.append(f"AED {amount:g} is not in the offer. Allowed: nightly {offer['nightly_aed']}, "
                            f"total {offer['total_aed']}, list price {offer['list_nightly_aed']}.")
    if offer["nightly_aed"] not in quoted and offer["total_aed"] not in quoted:
        problems.append(f"Quote the offer: AED {offer['nightly_aed']} a night or AED {offer['total_aed']} in total.")
    applied = offer["discount_pct_applied"]
    for pct in percentages(digits):
        if pct > applied:
            problems.append(f"The message promises {pct:g}%, but the offer applies {applied:g}%.")
    for phrase in worded_discounts(text, applied):
        problems.append(f'The message promises "{phrase}", but the offer applies {applied:g}%.')
    # The hotel's own name is never a promise ("Alexander Bed and Breakfast").
    claims = re.sub(rf"{re.escape(_normalize(offer['hotel_name']))}|\bbed (?:and|&) breakfast\b", "the hotel", _normalize(text))
    if applied <= 0 and any(not _denied(claims, *m.span()) for m in _ANY_DISCOUNT.finditer(claims)):
        problems.append("The message mentions a discount, but the offer applies no discount.")
    perks = offer.get("free_perks") or []
    for perk in unbacked_perks(claims, perks):
        problems.append(f'The free extra "{perk}" is not in the offer. Free extras you may mention: {", ".join(perks) or "none"}.')
    if _OTHER_CURRENCY.search(text):
        problems.append("Quote prices in AED only.")
    if offer["hotel_name"].lower() not in text.lower():
        problems.append(f"Name the hotel in the offer: {offer['hotel_name']}.")
    return problems
