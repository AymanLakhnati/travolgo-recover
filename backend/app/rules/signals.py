"""Deterministic friction detectors over one chat. Each returns flags:
{id, label, cause (one of schemas.ROOT_CAUSES), severity low|med|high, evidence (verbatim snippet), turn (idx)}.
All patterns are multilingual (en / fr / Darija in Arabic script / Arabizi / Gulf-MSA Arabic)."""
from __future__ import annotations
import difflib, re
from datetime import datetime
from typing import Any, Iterable, Optional
from .language import FAMILY, detect_chat, detect_message, is_linguistic

SEV_W = {"low": 1.0, "med": 2.0, "high": 3.0}


# ---------------------------------------------------------------- message normalisation
class M:
    __slots__ = ("idx", "sender", "text", "ts")

    def __init__(self, idx: int, sender: str, text: str, ts: Optional[datetime]):
        self.idx, self.sender, self.text, self.ts = idx, sender, text or "", ts


def normalize(messages: Iterable[Any]) -> list[M]:
    out = []
    for i, m in enumerate(messages):
        g = (lambda k, d=None: m.get(k, d)) if isinstance(m, dict) else (lambda k, d=None: getattr(m, k, d))
        ts = g("ts")
        if isinstance(ts, str):
            try:
                ts = datetime.fromisoformat(ts.replace("Z", ""))
            except ValueError:
                ts = None
        idx = g("idx")
        sender = g("sender", "customer")
        out.append(M(int(idx) if idx is not None else i, sender if sender in ("customer", "bot") else "customer", g("text", ""), ts))
    return sorted(out, key=lambda x: x.idx)


def _flag(fid: str, label: str, cause: str, sev: str, evidence: str, turn: Optional[int]) -> dict:
    return {"id": fid, "label": label, "cause": cause, "severity": sev, "evidence": _snip(evidence), "turn": turn}


def _snip(text: str, n: int = 140) -> str:
    t = (text or "").strip()
    return t if len(t) <= n else t[: n - 1].rstrip() + "…"


def _rx(*pats: str) -> re.Pattern:
    return re.compile("|".join(pats), re.I)


def _excerpt(text: str, rx: re.Pattern, width: int = 60) -> str:
    """Verbatim window around the first match (whole message if short)."""
    if len(text) <= 120:
        return text.strip()
    m = rx.search(text)
    if not m:
        return _snip(text)
    a, b = max(0, m.start() - width), min(len(text), m.end() + width)
    return text[a:b].strip()


# ---------------------------------------------------------------- price
_NUM = r"(\d{1,3}(?:[ ,. ]\d{3})+|\d{2,6})"
_CUR = r"(?:aed|mad|dh|dhs|dirhams?|درهم|د\.م|د\.إ|dirham)"
_NIGHT = r"(?:/\s*(?:night|nuit|nite|lila)|per\s+ni(?:ght|te)|a\s+night|la\s+nuit|par\s+nuit|/nuit|f\s+lila|l\s*lila|للّيلة|لليلة|الليلة|ليلة|ف\s*الليلة|للغرفة|par\s+chambre|per\s+room)"
QUOTE_RX = re.compile(_NUM + r"\s*" + _CUR + r"[^\n.!?]{0,25}?" + _NIGHT, re.I)
QUOTE_ANY_RX = re.compile(_NUM + r"\s*" + _CUR, re.I)
_TOTAL_CUE = _rx(r"\btotal\b", r"\bau total\b", r"للكل", r"\blkol\b", r"\bkamla\b", r"المجموع", r"إجمال", r"الاجمالي", r"l'total", r"for \d+ nights", r"pour \d+ nuits")
_BUDGET_CUE = _rx(
    r"\bmax(imum)?\b", r"\bbudget\b", r"\bbugdet\b", r"\baround\b", r"\babout\b", r"\benviron\b", r"\bautour\b", r"\bunder\b",
    r"moins de", r"less than", r"\btqriban\b", r"\b7dod\b", r"ماكسيموم", r"حوالي", r"تقريبا", r"تقريباً", r"الميزانية", r"ميزانيتي",
    r"الحد الأقصى", r"\bthinking\b", r"\bpensais\b", r"\bmfakkr\b", r"\bm7addid\b", r"\bkont\b", r"ناوي", r"ماشي على", r"\bplanned\b",
    r"\bf rassi\b", r"كنت ماشي", r"\bmkhttet\b")
PRICE_OBJ_RX = _rx(
    r"too expensive", r"\bexpensive\b", r"\bpricey\b", r"\ba lot\b", r"\balot\b", r"too much", r"over (my )?budget", r"more than i (planned|wanted)",
    r"way more", r"\bcheaper\b", r"trop cher", r"un peu cher", r"\bcher\b", r"moins cher", r"\bghali\b", r"\bghalya\b", r"\bghalia\b",
    r"\bghalyin\b", r"fouq budget", r"fou9 budget", r"\brkhs\b", r"\brkhis\b", r"kter mn li", r"\bkbir\b", r"غالي", r"غالية", r"أرخص",
    r"ارخص", r"واجد", r"ماتسوى", r"فوق الميزانية", r"شوي غالي", r"\bnot worth\b", r"\bpas donné\b")


def _num(s: str) -> int:
    return int(re.sub(r"[ ,. ]", "", s))


def first_nightly_quote(ms: list[M]) -> Optional[tuple[int, M]]:
    for m in ms:
        if m.sender != "bot":
            continue
        q = QUOTE_RX.search(m.text)
        if q:
            return _num(q.group(1)), m
    for m in ms:     # fallback: a dirham price (AED or MAD) in a bot message that is not a total
        if m.sender == "bot":
            for q in QUOTE_ANY_RX.finditer(m.text):
                ctx = m.text[max(0, q.start() - 20): q.end() + 20]
                if not _TOTAL_CUE.search(ctx):
                    return _num(q.group(1)), m
    return None


def customer_budget(ms: list[M]) -> Optional[tuple[int, M]]:
    for m in ms:
        if m.sender != "customer" or not _BUDGET_CUE.search(m.text) or _TOTAL_CUE.search(m.text):
            continue
        nums = [_num(n) for n in re.findall(_NUM, m.text)]
        nums = [n for n in nums if 100 <= n <= 50000 and not (1990 <= n <= 2100)]
        if nums:
            return nums[-1] if len(nums) == 1 else min(nums), m
    return None


def detect_price(ms: list[M]) -> list[dict]:
    out = []
    q, b = first_nightly_quote(ms), customer_budget(ms)
    if q and b and b[0] > 0:
        gap = (q[0] - b[0]) / b[0]
        if gap >= 0.10:
            sev = "high" if gap >= 0.5 else "med" if gap >= 0.25 else "low"
            out.append(_flag("price_shock", f"Price shock +{round(gap * 100)}% ({q[0]} vs budget {b[0]})", "price_too_high", sev,
                             _excerpt(q[1].text, QUOTE_RX), q[1].idx))
    for m in ms:
        if m.sender == "customer" and PRICE_OBJ_RX.search(m.text):
            out.append(_flag("price_objection", "Customer objects to the price", "price_too_high", "med", _excerpt(m.text, PRICE_OBJ_RX), m.idx))
            break
    return out


# ---------------------------------------------------------------- slow reply
CHASER_RX = _rx(
    r"^\s*(hello|allo|allô|alo|hey|hi)\s*\?{1,}", r"^\s*\?{2,}", r"anyone (there|tehre|here)", r"any update", r"still (there|waiting)",
    r"are you (still )?there", r"j'attends", r"jai attendu", r"j'ai attendu", r"y a (quelqu|kelqu)", r"quelqu'un \?", r"toujours une réponse",
    r"wach kayn (chi|shi) (wahed|7ed|had)", r"kayn chi 7ed", r"\bfin (nta|kount|kounti)\b", r"\bfinaa? kount", r"tsenna", r"tssana", r"tsnna",
    r"mazal ka", r"mazal kan", r"\d+\s*sa3at", r"ألو", r"في أحد", r"هل أنت موجود", r"كاين شي واحد", r"took ages", r"hours?\s+(bro|now|already)",
    r"been like \d+ hours", r"\d+ ?h(ours)? (w ana|and i)", r"\ballo\s*\?", r"تأخرتوا", r"ساعات", r"trop long")


def detect_slow(ms: list[M]) -> list[dict]:
    out = []
    worst = None
    for a, b in zip(ms, ms[1:]):
        if a.ts is None or b.ts is None:
            continue
        mins = (b.ts - a.ts).total_seconds() / 60
        # the bot kept the customer waiting: gap before a bot turn, or customer had to write again
        if a.sender == "customer" and mins >= 60 and (worst is None or mins > worst[0]):
            worst = (mins, a, b)
    if worst:
        mins, a, b = worst
        h = mins / 60
        sev = "high" if mins >= 180 else "med"
        who = "bot replied" if b.sender == "bot" else "customer wrote again"
        out.append(_flag("slow_reply", f"Bot silent {h:.1f}h ({who})", "slow_or_no_reply", sev, a.text, a.idx))
    chasers = [m for m in ms if m.sender == "customer" and CHASER_RX.search(m.text)]
    if chasers:
        m = chasers[0]
        out.append(_flag("customer_chaser", "Customer chasing for a reply" + (f" ({len(chasers)}x)" if len(chasers) > 1 else ""),
                         "slow_or_no_reply", "high" if len(chasers) >= 2 else "med", _excerpt(m.text, CHASER_RX), m.idx))
    # chat ends on 2+ customer messages the bot never answered
    tail = 0
    for m in reversed(ms):
        if m.sender != "customer":
            break
        tail += 1
    if tail >= 3 and ms and any(m.sender == "bot" for m in ms):
        last = ms[-tail]
        out.append(_flag("unanswered_tail", f"Last {tail} customer messages never answered", "slow_or_no_reply", "med", last.text, last.idx))
    return out


# ---------------------------------------------------------------- payment
PAY_FAIL_RX = _rx(
    r"\b3d ?s(ecure)?\b", r"\botp\b", r"declined", r"\brefus", r"refusée", r"doesn'?t work", r"not working", r"never arrives", r"errors?\b",
    r"\berreur\b", r"makhdamach", r"ma khdamch", r"khdamch", r"mat9blch", r"ma bghach", r"ما يمشي", r"ما وصلني", r"وصلنيش", r"وصلنيش",
    r"code.{0,30}(sms|tel|phone)", r"(sms|code).{0,20}(jamais|never|ma ja|ma wsl|ما)", r"\bjatnich\b", r"\bwslnich\b", r"keeps loading",
    r"kat9ra", r"payment failed", r"paiement (refusé|échoué)", r"ne (marche|passe) pas", r"carte.{0,20}(marche|passe) pas", r"link (expired|broken)",
    r"lien.{0,25}(expir|marche|ma bghach)", r"ترفضات", r"رفضات", r"مرفوض", r"ما خدامش", r"ما خدمش", r"ما مشاش", r"ما عنديش visa", r"pas de visa", r"no visa", r"visa international")
PAY_METHOD_RX = _rx(
    r"\bcash\b", r"pay (at|in) the hotel", r"at the hotel\?", r"pay on arrival", r"sur place", r"à l'arrivée", r"a l'arrivee", r"payer à l'hôtel",
    r"عند الوصول", r"كاش", r"\bvirement\b", r"cash ?plus", r"\bdeposit\b", r"\bacompte\b", r"prepay", r"prépaiement", r"f l'otel", r"blsat online",
    r"nkhlles f", r"don'?t like paying online", r"esp[èe]ces", r"payer en ligne", r"نخلص ف ?الأوطيل", r"ف ?الأوطيل\?", r"في الفندق\?", r"carte dyal lbank lmaghribiya", r"البنك المغربي", r"how (do )?i pay", r"kifach ndfa3", r"kifach nkhelles")


def detect_payment(ms: list[M]) -> list[dict]:
    out = []
    for m in ms:
        if m.sender == "customer" and PAY_FAIL_RX.search(m.text):
            out.append(_flag("payment_failure", "Payment failed (card / 3DS / link)", "payment_friction", "high", _excerpt(m.text, PAY_FAIL_RX), m.idx))
            break
    for m in ms:
        if m.sender == "customer" and PAY_METHOD_RX.search(m.text):
            sev = "med" if re.search(r"cash|hotel|hôtel|arriv|place|esp[èe]ces|en ligne|كاش|الوصول|الأوطيل|الفندق|deposit|acompte|prepay|l'otel|online|virement", m.text, re.I) else "low"
            out.append(_flag("payment_method", "Wants another payment method", "payment_friction", sev, _excerpt(m.text, PAY_METHOD_RX), m.idx))
            break
    return out


# ---------------------------------------------------------------- trust
TRUST_RX = _rx(
    r"\bscam\b", r"arnaque", r"arnaker", r"arnaques", r"\bnssb\b", r"\bnsb\b", r"النصب", r"نصب", r"\breal\b\s*\??", r"real hotel", r"\blegit",
    r"\bfake\b", r"vrai (hotel|hôtel)", r"vraie agence", r"bien réel", r"\bserieux\b", r"sérieux", r"never (heard|herad|haerd)", r"jamais entendu",
    r"jconnai pa", r"أول مرة نسمع", r"ماسمعت عنكم", r"شكون انتوما", r"\bsafe\b", r"to be safe", r"\btrust\b", r"confiance", r"pas (tro |trop )?(a|à) l'aise",
    r"not comfortable", r"machi mrta7", r"ma mrtahch", r"khayf", r"why pay (before|upfront|first)", r"pourquoi payer", r"pourkoi payer",
    r"payer (avant|dabord|d'abord)", r"علاش خاصني نخلص", r"ليش تبون دفع", r"doesn'?t prove", r"ma kayt2bet", r"proof", r"preuve", r"\bhuman\b",
    r"\bhumain\b", r"real person", r"are you a bot", r"أنت روبوت", r"aucun avis", r"no reviews", r"pas trouvé bcp d'?avis", r"ما لقيت شي في قوقل",
    r"ما كاينش بزاف ديال les avis", r"tqyimat", r"is this real", r"avis sur", r"j'hésite à payer", r"plus sûr", r"بصح\b", r"ما سمعتش", r"ماشي مرتاح", r"مرتاحش",
    r"\bsûr que ce n'est pas", r"باش نتأكد", r"site exactement", r"cé koi ce site", r"\bpeur\b")


def detect_trust(ms: list[M]) -> list[dict]:
    hits = [m for m in ms if m.sender == "customer" and TRUST_RX.search(m.text)]
    if not hits:
        return []
    m = hits[0]
    sev = "high" if len(hits) >= 2 or re.search(r"scam|arnaq|arnak|نصب|nssb|fake", m.text, re.I) else "med"
    return [_flag("trust_doubt", "Customer doubts legitimacy / safety" + (f" ({len(hits)}x)" if len(hits) > 1 else ""),
                  "trust_or_safety_concern", sev, _excerpt(m.text, TRUST_RX), m.idx)]


# ---------------------------------------------------------------- missing info
CONCEPTS = {
    "breakfast": r"breakfast|petit[ -]?d[ée]j|ptit d[ée]j|\bftour\b|lftour|ltfour|fetour|فطور|الفطور|الإفطار|افطار",
    "pool": r"\bpool\b|piscine|مسبح|بيسين",
    "halal": r"halal|hlaal|7alal|حلال|alcohol|alcool|كحول|للمسلمين|khanzir|\blbar\b",
    "cancellation": r"cancel|annul|الغاء|إلغاء|الإلغاء",
    "wifi": r"wi-?fi",
    "parking": r"parking|مواقف",
    "location": r"\bfar\b|\bnear\b|close to|distance|\bloin\b|proche|\bb3id\b|\b9rib\b|\bqrib\b|بعيد|قريب|\bmetro\b|métro|walk",
    "transfer": r"shuttle|navette|airport|a[ée]roport|مطار|نافيت|transfer|taxi",
    "checkin": r"check[ -]?in",
}
_CONCEPT_RX = {k: re.compile(v, re.I) for k, v in CONCEPTS.items()}
QUESTION_RX = _rx(r"\?", r"؟", r"^\s*(wach|wash|is|does|do|est[- ]ce|hal|هل|واش|fih|kayn|y a)\b", r"\bwach\b", r"\bwash\b", r"واش", r"هل")
DODGE_RX = _rx(
    r"don'?t have (that|this|information|info)", r"can'?t confirm", r"cannot confirm", r"contact the hotel", r"let me continue",
    r"i'?ll note that", r"n'ai pas cette information", r"ne peux pas (le confirmer|y répondre|confirmer)", r"j'ai noté votre question",
    r"contacter l'h[ôo]tel", r"ma3ndich tafasil", r"ma nqdersh", r"tcontacti", r"ما أقدر أأكد", r"ما عنديش (المعلومة|التفاصيل)", r"ما عنديش هاد",
    r"تواصل مع الفندق", r"ليس لدي", r"ما عندي (تفاصيل|هذه المعلومة|معلومات)", r"ما عنديش تفاصيل", r"ما أقدر أجاوب", r"ما نقدرش (نجاوب|نأكد)",
    r"تتصل ب ?الأوطيل", r"سجلت (سؤالك|السؤال)", r"pas de détails", r"don'?t have (any )?(details|info)", r"no (details|information) (about|on)", r"لا أملك", r"التفاصيل تظهر", r"details (will )?(appear|show) (in|on)")
REASK_RX = _rx(
    r"didn'?t answer", r"you (did not|didnt) answer", r"pas répondu", r"pas repondu", r"ma jawbtini", r"ma jawbtinich", r"ما جاوبتني", r"jawbti 3la chi",
    r"\bi asked\b", r"sowelt", r"swelt", r"je t'ai demandé", r"tu sais pas", r"donc tu sais pas", r"ما عرفتيش", r"ma 3reftich",
    r"mchi hadchi li sowelt", r"but (halal|breakfast)", r"answer my question", r"ma question")


def detect_missing_info(ms: list[M]) -> list[dict]:
    out = []
    for i, m in enumerate(ms):
        if m.sender != "customer":
            continue
        if REASK_RX.search(m.text):
            out.append(_flag("question_reasked", "Customer re-asks an unanswered question", "missing_info", "high", _excerpt(m.text, REASK_RX), m.idx))
            break
    for i, m in enumerate(ms):
        if m.sender == "bot" and DODGE_RX.search(m.text) and any(
                c.sender == "customer" and c.idx < m.idx and any(rx.search(c.text) for rx in _CONCEPT_RX.values()) for c in ms):
            out.append(_flag("bot_dodged", "Bot could not answer a factual question", "missing_info", "high", _excerpt(m.text, DODGE_RX), m.idx))
            break
    if out:
        return out
    for i, m in enumerate(ms):
        if m.sender != "customer" or not QUESTION_RX.search(m.text):
            continue
        asked = [k for k, rx in _CONCEPT_RX.items() if rx.search(m.text)]
        if not asked:
            continue
        nxt = next((b for b in ms[i + 1:] if b.sender == "bot"), None)
        if nxt is None:
            out.append(_flag("question_unanswered", f"Question about {', '.join(asked)} never answered", "missing_info", "low", m.text, m.idx))
            break
        missed = [k for k in asked if not _CONCEPT_RX[k].search(nxt.text)]
        if missed:
            out.append(_flag("question_unanswered", f"Question about {', '.join(missed)} not addressed in the next bot reply", "missing_info", "low", m.text, m.idx))
            break
    return out


# ---------------------------------------------------------------- language mismatch
LANG_REQ_RX = _rx(
    r"b ?darija", r"bdarija", r"bel darija", r"en fran[çc]ais", r"b ?fran[çc]ais", r"wla fran[çc]ais", r"english pls", r"in english",
    r"بالدارجة", r"بالعربية", r"بالعربي", r"يتكلم عربي", r"كيهضر بالدارجة", r"ما أفهم إنجليزي", r"ما نفهمش الإنجليزية", r"parle arabe", r"b ?l?3arbiya", r"l3arabiya", r"parlez fran[çc]ais", r"répondre en", r"tahder bdarija", r"kayhder darija",
    r"katfhem darija", r"my english is not", r"my english machi", r"l'anglais (shwiya|chwiya)? ?sa3b", r"ma kanfhemch l'anglais", r"je ne comprends pas bien l'anglais",
    r"tdiffer m3ak bl", r"kanhder b darija", r"frensh is not good", r"french is not good")
NOT_UNDERSTAND_RX = _rx(r"je ne comprends (pas|rien)", r"ma fhemt(ch|ouch)?\b", r"ma fhmtch", r"mafhamtch", r"ma fhemt walo", r"ما فهمت",
                        r"مب فاهم", r"ما أفهم", r"ma kanfhemch", r"i don'?t understand")


def detect_language_mismatch(ms: list[M], customer_lang: Optional[str]) -> list[dict]:
    out = []
    req = next((m for m in ms if m.sender == "customer" and LANG_REQ_RX.search(m.text)), None)
    mism = []
    if customer_lang:
        fam = FAMILY[customer_lang]
        first_c = next((m.idx for m in ms if m.sender == "customer"), 0)
        for m in ms:
            if m.sender == "bot" and m.idx > first_c and is_linguistic(m.text):
                r = detect_message(m.text)
                if r.label and r.confidence >= 0.3 and FAMILY[r.label] != fam:
                    mism.append((m, r.label))
    if req:
        after = [m for m, _ in mism if m.idx > req.idx]
        sev = "high" if after or len(mism) >= 2 else "med"
        lbl = "Customer asks for another language" + (f"; bot kept answering in {mism[-1][1]}" if after else "")
        out.append(_flag("language_request", lbl, "language_mismatch", sev, _excerpt(req.text, LANG_REQ_RX), req.idx))
    elif len(mism) >= 2:
        m, lab = mism[0]
        nu = next((c for c in ms if c.sender == "customer" and NOT_UNDERSTAND_RX.search(c.text)), None)
        out.append(_flag("language_mismatch", f"Bot answers in {lab}, customer writes {customer_lang} ({len(mism)} turns)", "language_mismatch",
                         "med" if nu else "low", (nu or m).text if nu else m.text, (nu or m).idx))
    return out


# ---------------------------------------------------------------- bot misunderstanding
CORRECTION_RX = _rx(
    r"\bi said\b", r"i told you", r"j'ai dit", r"\bjai dit\b", r"ana galt", r"galt lik", r"golt lik", r"gelt lik", r"قلت ليك", r"قلت لك", r"kteb lik",
    r"you don'?t understand", r"vous ne comprenez", r"ma fhemtini", r"ma fhamtini", r"ما فهمتيني", r"tu lis pas",
    r"^\s*(no|non|not)\s*,?\s*[A-Z؀-ۿ]?[a-zA-Z؀-ۿ]+!", r"^\s*(no|non|la|لا)[,،]\s*\S+!", r"^\s*not \w+, i'?m",
    r"\bla la\b", r"\bmashi \d", r"\bnon \d", r"\?\?\s*(قلت|jai dit|i said)", r"kifach \d+ chambres", r"3lach\?\?")
# "not what I asked for": a misunderstanding, unless the bot had just said the hotel was unavailable (then it rejects the alternative)
NOT_ASKED_RX = _rx(r"not what i asked", r"pas ce que j'ai demandé", r"ma?chi hadchi li (tlebt|bghit)", r"ماشي هادشي", r"مو اللي طلبته")
CITY_RX = {
    "dubai": r"dubai|dubaï|dubaï|دبي", "marrakech": r"marrakech|marrakesh|مراكش", "casablanca": r"casablanca|\bcasa\b|الدار البيضاء|كازا",
    "istanbul": r"istanbul|itsanbul|إسطنبول|اسطنبول", "abu dhabi": r"abu dhabi|أبوظبي|ابوظبي",
}


def detect_misunderstanding(ms: list[M]) -> list[dict]:
    out = []
    first_noavail = next((m.idx for m in ms if NOAVAIL_RX.search(m.text)), None)
    cm = next((m for m in ms if m.sender == "customer" and (CORRECTION_RX.search(m.text) or (
        NOT_ASKED_RX.search(m.text) and (first_noavail is None or m.idx < first_noavail)))), None)
    if cm:
        rx = CORRECTION_RX if CORRECTION_RX.search(cm.text) else NOT_ASKED_RX
        out.append(_flag("customer_correction", "Customer corrects the bot", "bot_misunderstanding", "high", _excerpt(cm.text, rx), cm.idx))
    said: set[str] = set()
    for m in ms:
        cities = {c for c, rx in CITY_RX.items() if re.search(rx, m.text, re.I)}
        if m.sender == "customer":
            said |= cities
        elif said and cities - said:
            out.append(_flag("wrong_city", f"Bot switched to {', '.join(sorted(cities - said)).title()} (customer asked {', '.join(sorted(said)).title()})",
                             "bot_misunderstanding", "high", m.text, m.idx))
            break
    bots = [m for m in ms if m.sender == "bot" and len(m.text) > 15]
    for a_i, a in enumerate(bots):
        dup = next((b for b in bots[a_i + 1:] if difflib.SequenceMatcher(None, a.text.lower(), b.text.lower()).ratio() >= 0.85), None)
        if dup:
            out.append(_flag("bot_repeats", "Bot repeats the same message", "bot_misunderstanding", "low", dup.text, dup.idx))
            break
    return out


# ---------------------------------------------------------------- availability
NOAVAIL_RX = _rx(
    r"sold out", r"fully booked", r"not available", r"no availability", r"only availability", r"last room was taken", r"\bcomplet\b",
    r"pas disponible", r"plus de chambre", r"akhir chambre t7jzat", r"ma kanchoufch options", r"makaynach", r"ma kaynach", r"\bfull too\b",
    r"is full", r"ممعمرش", r"مكتمل", r"آخر غرفة انحجزت", r"الوحيد المتاح", r"ما أشوف خيارات", r"la dernière chambre", r"seule disponibilit",
    r"pas d'autres options", r"only one available", r"ما كنشوفش", r"آخر بيت", r"غير متوفر", r"محجوز بالكامل", r"ما كاينش بلاصة", r"t7jzat", r"\bfull\b.{0,20}(dates|friday|weekend)", r"indisponible")
REJECT_ALT_RX = _rx(
    r"no pool there", r"much worse", r"anything similar", r"machi hadchi li bghit", r"mchi hadchi li tlebt", r"pas ce que je (veux|voulais)",
    r"not what i (want|wanted)", r"\bb3ida\b", r"\bloin\b", r"\bfar\b", r"ma fihach", r"old looking", r"bzaf 3la li bghit", r"ماشي اللي بغيت",
    r"no sofitel", r"autres hotels", r"ma?chi hadchi li (bghit|tlebt)", r"not what i asked", r"other ones", r"بعيد عن اللي", r"ما فيه مسبح", r"أقل بكثير", r"moins bien", r"loin de ce que",
    r"rien d'autre", r"ماشي هو", r"ما فيهش", r"شي حاجة بحالو")


def detect_availability(ms: list[M]) -> list[dict]:
    hit = next((m for m in ms if NOAVAIL_RX.search(m.text)), None)
    if not hit:
        return []
    rej = next((m for m in ms if m.idx > hit.idx and m.sender == "customer" and REJECT_ALT_RX.search(m.text)), None)
    return [_flag("no_availability", "Requested hotel/dates unavailable" + ("; customer rejects the alternative" if rej else ""),
                  "no_availability_or_poor_alternatives", "high" if rej else "med", _excerpt(hit.text, NOAVAIL_RX), hit.idx)]
