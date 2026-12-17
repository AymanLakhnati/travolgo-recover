"""Deterministic synthetic data generator for TravolGo Recover (no model calls).

Writes data/travolgo.db (Hotel, Conversation, Message), data/conversations.json and data/live_scenarios.json.

GROUND TRUTH CONVENTIONS (the autopsy prompt should use the same wording)
-------------------------------------------------------------------------
* Ground truth is assigned FIRST (language, city, abandoned?, reason), then the chat is rendered to match it.
* gt_drop_turn = 0-based index of the LAST message of the chat, i.e. "the index of the last message before
  the customer disappears or declines". It is a bot message when the bot's reply went unanswered
  (late reply, non-answer, wrong answer) and a customer message when the customer declined/complained and left.
* gt_lost_mad = quoted_nightly_mad * nights * rooms for abandoned chats, 0 for booked.
* Language buckets: en, fr, ar (MSA/Gulf, Arabic script), darija (Moroccan, Arabic script),
  arabizi (Moroccan Darija in Latin script: 3afak, bghit, chhal, wakha...).
* ~10% of abandoned chats contain a secondary, weaker complaint (price/payment/info aside) so the
  dominant reason is mildly ambiguous. gt_reason is always the dominant one.
* slow_or_no_reply chats carry timestamps with a gap of several hours (bot reply 6h+ late or never).
* language_mismatch: the customer writes in fr/ar/darija/arabizi while the bot keeps answering in English.

Run: python -m scripts.gen_data   (from backend/)
"""
from __future__ import annotations

import json
import random
import re
import string
from datetime import datetime, timedelta
from pathlib import Path

from sqlmodel import Session

from app.config import settings
from app.db import engine, init_db
from app.models import Conversation, Hotel, Message
from app.schemas import CITIES, LANGUAGES, ROOT_CAUSES
from scripts.data_banks import B, CITY_NAMES, GUESTS, MONTHS_EN, MONTHS_FR, TOPICS, WANT

SEED = 20260214
ANCHOR = datetime(2026, 12, 14, 12, 0, 0)   # "now" for the synthetic dataset
N_CONV = 300
N_ABANDONED = 195
LANG_COUNTS = {"en": 90, "fr": 75, "ar": 45, "darija": 30, "arabizi": 60}
REASON_COUNTS = {
    "price_too_high": 54, "slow_or_no_reply": 31, "missing_info": 27, "no_availability_or_poor_alternatives": 23,
    "payment_friction": 20, "trust_or_safety_concern": 16, "language_mismatch": 12, "bot_misunderstanding": 12,
}
CITY_W = {
    "en": {"Dubai": .40, "Istanbul": .30, "Marrakech": .15, "Casablanca": .15},
    "fr": {"Casablanca": .35, "Marrakech": .35, "Istanbul": .15, "Dubai": .15},
    "ar": {"Dubai": .45, "Casablanca": .30, "Istanbul": .15, "Marrakech": .10},
    "darija": {"Marrakech": .45, "Casablanca": .45, "Istanbul": .05, "Dubai": .05},
    "arabizi": {"Marrakech": .45, "Casablanca": .45, "Istanbul": .05, "Dubai": .05},
}
PAY_CASH_BOT = {
    "en": "Sorry, bookings are confirmed with online payment only. You can use the secure link above 🙏",
    "fr": "Désolé, les réservations ne sont confirmées qu'avec un paiement en ligne. Vous pouvez utiliser le lien sécurisé ci-dessus 🙏",
    "ar": "آسف، الحجز يتأكد بالدفع الإلكتروني فقط. تقدر تستخدم الرابط الآمن أعلاه 🙏",
    "darija": "سمح ليا، الحجز كيتأكد غير بالأداء أونلاين. تقدر تستعمل الرابط الآمن لفوق 🙏",
    "arabizi": "Smeh liya, l7ejz kayt2akkad ghir b l'ada2 online. T9der tst3mel rabit l'amin lfouq 🙏",
}
PERSONAS = ["Budget traveler", "Family planner", "Business traveler", "Couple on a getaway", "Last-minute booker",
            "Group organizer", "Repeat visitor", "First-time visitor"]

# ---------------------------------------------------------------- hotels
HOTEL_NAMES = {
    "Dubai": (["Azure", "Golden Dune", "Pearl", "Falcon", "Mirage", "Skyline", "Oasis", "Majlis", "Coral", "Saffron",
               "Crescent", "Marina Bay", "Desert Rose", "Sapphire"],
              ["Palm Resort", "Suites", "Towers", "Beach Hotel", "Residence", "Grand Hotel", "Creek Inn", "Boutique Hotel"]),
    "Marrakech": (["Riad Yasmine", "Riad Atlas", "Dar Zitoun", "Palmeraie", "Jnane", "Kasbah", "Medina", "Saffran",
                   "Majorelle", "Menara", "Koutoubia", "Al Andalous", "Noor", "Bahia"],
                  ["Palace", "Resort & Spa", "Hotel", "Lodge", "Retreat", "Suites", "Garden Hotel"]),
    "Casablanca": (["Corniche", "Anfa", "Habous", "Maarif", "Ain Diab", "Racine", "Atlantic", "Hassan II",
                    "Gauthier", "Oasis", "Bouskoura", "Twin Center", "Mers Sultan", "Sindbad"],
                   ["Hotel", "Suites", "Plaza", "Residence", "Business Hotel", "Beach Hotel", "Grand Hotel"]),
    "Istanbul": (["Galata", "Bosphorus", "Sultanahmet", "Taksim", "Karakoy", "Pera", "Golden Horn", "Topkapi",
                  "Bebek", "Ortakoy", "Moda", "Cihangir", "Besiktas", "Sirkeci"],
                 ["Palace Hotel", "Suites", "Boutique Hotel", "Residence", "Grand Hotel", "Inn", "Terrace Hotel"]),
}
HOODS = {
    "Dubai": ["Dubai Marina", "Downtown", "Deira", "JBR", "Palm Jumeirah", "Al Barsha", "Business Bay"],
    "Marrakech": ["Medina", "Gueliz", "Palmeraie", "Hivernage", "Agdal", "Route de l'Ourika"],
    "Casablanca": ["Corniche", "Maarif", "Centre-ville", "Ain Diab", "Habous", "Bouskoura"],
    "Istanbul": ["Sultanahmet", "Taksim", "Galata", "Besiktas", "Kadikoy", "Sisli"],
}
PRICE_RANGE = {  # nightly MAD by stars
    "Dubai": {2: (450, 700), 3: (700, 1100), 4: (1100, 1800), 5: (1900, 4500)},
    "Marrakech": {2: (220, 380), 3: (380, 650), 4: (700, 1300), 5: (1400, 3500)},
    "Casablanca": {2: (250, 420), 3: (420, 700), 4: (750, 1250), 5: (1300, 2600)},
    "Istanbul": {2: (300, 500), 3: (500, 850), 4: (850, 1500), 5: (1500, 3200)},
}
EXTRA_TAGS = {
    "Dubai": ["beach", "pool", "halal", "family", "spa", "city-center", "breakfast", "airport-shuttle", "sea-view"],
    "Marrakech": ["riad", "pool", "spa", "halal", "family", "city-center", "breakfast", "airport-shuttle"],
    "Casablanca": ["beach", "pool", "halal", "family", "city-center", "breakfast", "airport-shuttle", "sea-view", "spa"],
    "Istanbul": ["city-center", "family", "halal", "breakfast", "airport-shuttle", "spa", "sea-view", "pool"],
}


def make_hotels(rng: random.Random) -> list[Hotel]:
    hotels, hid = [], 1
    for city in CITIES:
        pre, suf = HOTEL_NAMES[city]
        combos = [(a, b) for a in pre for b in suf]
        rng.shuffle(combos)
        for i in range(25):
            a, b = combos[i]
            stars = rng.choices([2, 3, 4, 5], weights=[2, 6, 7, 3])[0]
            lo, hi = PRICE_RANGE[city][stars]
            price = int(round(rng.uniform(lo, hi) / 10) * 10)
            tags = set(rng.sample(EXTRA_TAGS[city], rng.randint(2, 4)))
            if stars >= 4:
                tags.add("pool" if city != "Marrakech" or rng.random() < .7 else "spa")
            if stars == 5:
                tags.add("spa")
            if city == "Marrakech" and "riad" in tags:
                tags.discard("beach")
            hotels.append(Hotel(id=hid, city=city, name=f"{a} {b}", stars=stars, price_mad_night=price,
                                tags=sorted(tags), neighborhood=rng.choice(HOODS[city])))
            hid += 1
    return hotels


# ---------------------------------------------------------------- helpers
def nights_str(lang: str, n: int) -> str:
    if lang == "en":
        return f"{n} night" + ("s" if n > 1 else "")
    if lang == "fr":
        return f"{n} nuit" + ("s" if n > 1 else "")
    if lang == "ar":
        return {1: "ليلة واحدة", 2: "ليلتين"}.get(n, f"{n} ليالٍ")
    if lang == "darija":
        return {1: "ليلة", 2: "جوج د الليالي"}.get(n, f"{n} د الليالي")
    return {1: "lila", 2: "2 lyali"}.get(n, f"{n} lyali")


def rooms_str(lang: str, r: int) -> str:
    return {
        "en": ["1 room", "2 rooms"], "fr": ["1 chambre", "2 chambres"], "ar": ["غرفة", "غرفتين"],
        "darija": ["بيت", "جوج بيوت"], "arabizi": ["chambre", "2 chambres"],
    }[lang][r - 1]


def dates_str(lang: str, ci: datetime, co: datetime) -> tuple[str, str]:
    if lang == "en":
        a = f"{ci.day} {MONTHS_EN[ci.month - 1]}"
        full = f"{ci.day}-{co.day} {MONTHS_EN[ci.month - 1]}" if ci.month == co.month else f"{a}-{co.day} {MONTHS_EN[co.month - 1]}"
        return full, a
    if lang == "fr":
        a = f"{ci.day} {MONTHS_FR[ci.month - 1]}"
        full = f"du {ci.day} au {co.day} {MONTHS_FR[co.month - 1]}" if ci.month == co.month else f"du {a} au {co.day} {MONTHS_FR[co.month - 1]}"
        return full, a
    a, b = ci.strftime("%d/%m"), co.strftime("%d/%m")
    if lang == "ar":
        return f"من {a} إلى {b}", a
    if lang == "darija":
        return f"من {a} حتى {b}", a
    return f"mn {a} 7ta {b}", a


def apply_noise(text: str, lang: str, rng: random.Random) -> str:
    """Human noise for customer messages: casing, dropped punctuation, typos, emoji."""
    if text.startswith("🎤") or "pay.travolgo" in text:
        return text
    if lang in ("en", "fr", "arabizi"):
        if rng.random() < .30 and text[:1].isupper() and not text.startswith("I "):
            text = text[0].lower() + text[1:]
        if rng.random() < .12:
            words = text.split(" ")
            idxs = [i for i, w in enumerate(words) if len(w) > 4 and w.isalpha()]
            if idxs:
                i = rng.choice(idxs)
                w = words[i]
                j = rng.randint(1, len(w) - 3)
                words[i] = w[:j] + w[j + 1] + w[j] + w[j + 2:]
                text = " ".join(words)
    if rng.random() < .2 and text.endswith((".", "?")) and len(text) > 25:
        text = text[:-1]
    if rng.random() < .12 and not re.search(r"[\U0001F300-\U0001FAFF]", text):
        text += " " + rng.choice(["🙏", "👍", "😊", "🙂", "🤔"])
    return text


def secs(rng, lo, hi):
    return rng.randint(lo, hi)


# ---------------------------------------------------------------- chat rendering
class Chat:
    def __init__(self, rng, spec, hotel, alt, hotels_other_city):
        self.rng = rng
        self.s = spec
        self.h = hotel
        self.alt = alt
        self.steps: list[dict] = []
        L = spec["language"]
        self.L = L
        self.ci = spec["checkin"]
        self.co = self.ci + timedelta(days=spec["nights"])
        self.gi = rng.randrange(len(GUESTS["en"]))
        tags = [t for t in hotel.tags if t in WANT["en"]]
        self.want_tag = rng.choice(tags) if tags else None
        self.topic_i = rng.randrange(len(TOPICS["en"]))
        self.wrongcity = rng.choice([c for c in CITIES if c != hotel.city])
        self.wn_n = rng.choice([n for n in range(1, 8) if n != spec["nights"]])
        self.ref = "TG" + "".join(rng.choices(string.ascii_uppercase + string.digits, k=6))
        self.price = spec["quoted"]

    def ctx(self, lang: str) -> dict:
        s, h = self.s, self.h
        dates, dates1 = dates_str(lang, self.ci, self.co)
        want = WANT[lang].get(self.want_tag, "") if self.want_tag else ""
        alt = self.alt
        total = self.price * s["nights"] * s["rooms"]
        return dict(
            city=CITY_NAMES[lang][h.city], hotel=h.name, stars=h.stars, hood=h.neighborhood, price=self.price,
            total=total, nights=nights_str(lang, s["nights"]), rooms_s=rooms_str(lang, s["rooms"]),
            guests=GUESTS[lang][self.gi], want=want, dates=dates, dates1=dates1, budget=s["budget"],
            comp=int(round(self.price * .8 / 10) * 10), alt=alt.name, alt_price=alt.price_mad_night,
            alt_hood=alt.neighborhood, topic=TOPICS[lang][self.topic_i], ref=self.ref,
            wrongcity=CITY_NAMES[lang][self.wrongcity], wn=nights_str(lang, self.wn_n),
        )

    def add(self, sender, key, lang=None, gap=None, variant=None, noise=True):
        lang = lang or self.L
        opts = B[lang][key]
        tpl = opts[variant % len(opts)] if variant is not None else self.rng.choice(opts)
        text = tpl.format(**self.ctx(lang)).replace("  ", " ").strip().rstrip(",").strip()
        if sender == "customer" and noise:
            text = apply_noise(text, lang, self.rng)
        if gap is None:
            gap = secs(self.rng, 20, 240) if sender == "customer" else secs(self.rng, 3, 45)
        self.steps.append(dict(sender=sender, text=text, gap=gap))

    def raw(self, sender, text, gap=None):
        if gap is None:
            gap = secs(self.rng, 20, 240) if sender == "customer" else secs(self.rng, 3, 45)
        self.steps.append(dict(sender=sender, text=text, gap=gap))

    # ---- blocks
    def pre(self, bot_lang, allow_voice=True, short=False):
        self.add("customer", "open")
        self.add("bot", "ask", lang=bot_lang)
        if allow_voice and not short and self.rng.random() < .07:
            self.raw("customer", "🎤 (voice note 0:%02d)" % self.rng.randint(6, 28))
            self.add("bot", "voice_bot", lang=bot_lang)
        self.add("customer", "details")
        self.add("bot", "quote", lang=bot_lang)

    def aside(self, kind):
        self.add("customer", f"as_{kind}_c")
        self.add("bot", f"as_{kind}_b")

    def tail(self, reason, short=False):
        r, rng = self.rng, self.rng
        full = not short
        if reason == "price_too_high":
            self.add("customer", "price_obj")
            self.add("bot", "price_bot")
            if full and r.random() < .55:
                self.add("customer", "price_cust2")
                self.add("bot", "price_bot2")
            self.add("customer", "price_end")
        elif reason == "slow_or_no_reply":
            if short or r.random() < .45:
                self.add("customer", "slow_q", gap=secs(r, 60, 240))
                self.add("customer", "slow_nudge", gap=secs(r, 40 * 60, 90 * 60))
                self.add("customer", "slow_nudge2", gap=secs(r, 3 * 3600, 5 * 3600))
                self.add("customer", "slow_bye", gap=secs(r, 2 * 3600, 6 * 3600))
            else:
                self.add("customer", "slow_q", gap=secs(r, 60, 240))
                self.add("customer", "slow_nudge", gap=secs(r, 40 * 60, 90 * 60))
                self.add("customer", "slow_nudge2", gap=secs(r, 3 * 3600, 5 * 3600))
                self.add("bot", "slow_late", gap=secs(r, 4 * 3600, 15 * 3600))
        elif reason == "missing_info":
            self.add("customer", "info_q")
            self.add("bot", "info_bot")
            if full and r.random() < .6:
                self.add("customer", "info_cust2")
                self.add("bot", "info_bot2")
            self.add("customer", "info_end")
        elif reason == "no_availability_or_poor_alternatives":
            self.add("customer", "book_yes")
            self.add("bot", "na_bot")
            self.add("customer", "na_cust")
            if full:
                self.add("bot", "na_bot2")
            self.add("customer", "na_end")
        elif reason == "payment_friction":
            self.add("customer", "book_yes")
            self.add("bot", "pay_bot")
            v = r.randrange(len(B[self.L]["pay_cust"]))
            self.add("customer", "pay_cust", gap=secs(r, 120, 900), variant=v)
            if v == 2:   # asked to pay cash at the hotel: bot insists on online payment
                self.raw("bot", PAY_CASH_BOT[self.L])
                self.add("customer", "pay_end", variant=2)
            else:
                self.add("bot", "pay_bot2")
                self.add("customer", "pay_end", variant=r.randrange(2))
        elif reason == "trust_or_safety_concern":
            self.add("customer", "trust_cust")
            self.add("bot", "trust_bot", variant=0)
            if full and r.random() < .6:
                self.add("customer", "trust_cust2")
                self.add("bot", "trust_bot", variant=1)
            self.add("customer", "trust_end")
        elif reason == "language_mismatch":
            self.add("customer", "mm_cust")
            self.add("bot", "mm_bot2", lang="en")
            if full and r.random() < .6:
                self.add("customer", "mm_cust2")
                self.add("bot", "mm_bot2", lang="en", variant=1)
            self.add("customer", "mm_end")
        elif reason == "bot_misunderstanding":
            self.add("customer", "mi_change")
            self.add("bot", "mi_bot")
            self.add("customer", "mi_cust")
            if full:
                self.add("bot", "mi_bot2")
                self.add("customer", "mi_cust2" if r.random() < .5 else "mi_end")
            else:
                self.add("customer", "mi_end")

    def render_abandoned(self, reason, short=False):
        r = self.rng
        bot_lang = "en" if reason == "language_mismatch" else self.L
        self.pre(bot_lang, allow_voice=reason != "bot_misunderstanding" and reason != "language_mismatch", short=short)
        if not short and r.random() < .12:
            kinds = [k for k in ("price", "pay", "info") if {"price": "price_too_high", "pay": "payment_friction",
                     "info": "missing_info"}[k] != reason]
            if reason != "slow_or_no_reply" or True:
                self.aside(r.choice(kinds))
                self.s["ambiguous"] = True
        self.tail(reason, short=short)

    def render_booked(self, short=False):
        r = self.rng
        self.pre(self.L, short=short)
        if not short and r.random() < .35:
            self.add("customer", "info_q")
            self.add("bot", "info_ans")
            self.add("customer", "info_thanks")
        self.add("customer", "book_yes")
        self.add("bot", "pay_bot")
        self.add("customer", "book_paid", gap=secs(r, 60, 600))
        self.add("bot", "book_conf")

    def messages(self, start: datetime) -> list[dict]:
        t, out = start, []
        for i, st in enumerate(self.steps):
            t = t + timedelta(seconds=st["gap"] if i else 0)
            out.append(dict(idx=i, sender=st["sender"], text=st["text"], ts=t))
        return out


# ---------------------------------------------------------------- spec building
def largest_remainder_choice(rng, items, weights, n):
    return [rng.choices(items, weights=weights)[0] for _ in range(n)]


def build_specs(rng: random.Random):
    langs = [l for l, n in LANG_COUNTS.items() for _ in range(n)]
    rng.shuffle(langs)
    specs = []
    for lang in langs:
        w = CITY_W[lang]
        city = rng.choices(list(w), weights=list(w.values()))[0]
        specs.append(dict(language=lang, city=city))
    idx = list(range(N_CONV))
    rng.shuffle(idx)
    abandoned = set(idx[:N_ABANDONED])
    # reasons: language_mismatch only to non-English abandoned chats
    ab_list = sorted(abandoned)
    non_en = [i for i in ab_list if specs[i]["language"] != "en"]
    rng.shuffle(non_en)
    lm = non_en[:REASON_COUNTS["language_mismatch"]]
    rest = [i for i in ab_list if i not in set(lm)]
    pool = [r for r, n in REASON_COUNTS.items() if r != "language_mismatch" for _ in range(n)]
    rng.shuffle(pool)
    assert len(pool) == len(rest)
    for i in lm:
        specs[i].update(abandoned=True, reason="language_mismatch")
    for i, r in zip(rest, pool):
        specs[i].update(abandoned=True, reason=r)
    for i, s in enumerate(specs):
        if i not in abandoned:
            s.update(abandoned=False, reason=None)
        s["nights"] = rng.choices([1, 2, 3, 4, 5, 6, 7], weights=[8, 18, 25, 20, 14, 8, 7])[0]
        s["rooms"] = rng.choices([1, 2], weights=[78, 22])[0]
        s["started_at"] = ANCHOR - timedelta(minutes=rng.randint(30, 60 * 24 * 60))
        s["checkin"] = (s["started_at"] + timedelta(days=rng.randint(5, 50))).replace(hour=0, minute=0, second=0)
        s["persona"] = rng.choice(PERSONAS)
    return specs


def pick_hotel(rng, hotels, spec):
    pool = [h for h in hotels if h.city == spec["city"]]
    # budget-conscious chats lean to cheaper hotels, others spread out
    h = rng.choice(pool)
    quoted = int(round(h.price_mad_night * rng.choice([1, 1, 1, 1.05, 1.1, 0.95]) / 5) * 5)
    spec["quoted"] = quoted
    if spec.get("reason") == "price_too_high":
        spec["budget"] = int(round(quoted * rng.uniform(.62, .8) / 10) * 10)
    else:
        spec["budget"] = int(round(quoted * rng.uniform(1.0, 1.2) / 10) * 10)
    others = [x for x in pool if x.id != h.id]
    poor = [x for x in others if x.stars < h.stars or x.neighborhood != h.neighborhood] or others
    return h, rng.choice(poor)


def build_conversation(rng, hotels, spec, short=False):
    h, alt = pick_hotel(rng, hotels, spec)
    chat = Chat(rng, spec, h, alt, None)
    if spec["abandoned"]:
        chat.render_abandoned(spec["reason"], short=short)
    else:
        chat.render_booked(short=short)
    return h, chat


LIVE_PLAN = [  # (language, city, reason)  -- ids live_01..live_12
    ("en", "Dubai", "price_too_high"), ("fr", "Casablanca", "payment_friction"),
    ("arabizi", "Marrakech", "language_mismatch"), ("darija", "Casablanca", "missing_info"),
    ("ar", "Dubai", "trust_or_safety_concern"), ("arabizi", "Casablanca", "price_too_high"),
    ("en", "Istanbul", "no_availability_or_poor_alternatives"), ("fr", "Marrakech", "bot_misunderstanding"),
    ("darija", "Marrakech", "payment_friction"), ("ar", "Casablanca", "language_mismatch"),
    ("en", "Marrakech", "missing_info"), ("arabizi", "Marrakech", "trust_or_safety_concern"),
]


def generate():
    rng = random.Random(SEED)
    hotels = make_hotels(rng)
    specs = build_specs(rng)
    built = []
    for sp in specs:
        h, chat = build_conversation(rng, hotels, sp)
        msgs = chat.messages(sp["started_at"])
        built.append((sp, h, msgs))
    built.sort(key=lambda x: x[0]["started_at"])
    convs, allmsgs = [], []
    for cid, (sp, h, msgs) in enumerate(built, start=1):
        gt_lost = sp["quoted"] * sp["nights"] * sp["rooms"] if sp["abandoned"] else 0
        convs.append(Conversation(
            id=cid, city=sp["city"], language=sp["language"], persona=sp["persona"], started_at=sp["started_at"],
            hotel_id=h.id, nights=sp["nights"], rooms=sp["rooms"], quoted_nightly_mad=sp["quoted"],
            gt_abandoned=sp["abandoned"], gt_drop_turn=len(msgs) - 1 if sp["abandoned"] else None,
            gt_reason=sp["reason"], gt_lost_mad=gt_lost, is_live=False))
        for m in msgs:
            allmsgs.append(Message(conv_id=cid, idx=m["idx"], sender=m["sender"], text=m["text"], ts=m["ts"]))
    # live scenarios (separate rng so the 300 are unaffected)
    lrng = random.Random(SEED + 1)
    live = []
    for n, (lang, city, reason) in enumerate(LIVE_PLAN, start=1):
        sp = dict(language=lang, city=city, abandoned=True, reason=reason, persona=lrng.choice(PERSONAS),
                  nights=lrng.choice([2, 3, 4, 5]), rooms=lrng.choice([1, 1, 2]),
                  started_at=ANCHOR, checkin=ANCHOR + timedelta(days=lrng.randint(7, 30)))
        h, chat = build_conversation(lrng, hotels, sp, short=True)
        live.append(dict(
            id=f"live_{n:02d}", city=city, language=lang, hotel_id=h.id, nights=sp["nights"], rooms=sp["rooms"],
            quoted_nightly_mad=sp["quoted"], gt_reason=reason, gt_drop_turn=len(chat.steps) - 1,
            gt_lost_mad=sp["quoted"] * sp["nights"] * sp["rooms"],
            messages=[dict(sender=s["sender"], text=s["text"]) for s in chat.steps]))
    return hotels, convs, allmsgs, live


def write_all():
    hotels, convs, allmsgs, live = generate()
    db = Path(settings.db_path)
    if db.exists():
        engine.dispose()
        db.unlink()
    init_db()
    with Session(engine, expire_on_commit=False) as s:
        s.add_all(hotels)
        s.add_all(convs)
        s.commit()
        s.add_all(allmsgs)
        s.commit()
    data_dir = db.parent
    by_conv: dict[int, list] = {}
    for m in allmsgs:
        by_conv.setdefault(m.conv_id, []).append(m)
    dump = []
    for c in convs:
        d = c.model_dump(mode="json")
        d["messages"] = [dict(idx=m.idx, sender=m.sender, text=m.text, ts=m.ts.isoformat()) for m in by_conv[c.id]]
        dump.append(d)
    (data_dir / "conversations.json").write_text(json.dumps(dump, ensure_ascii=False, indent=1), encoding="utf-8")
    (data_dir / "live_scenarios.json").write_text(json.dumps(live, ensure_ascii=False, indent=1), encoding="utf-8")
    (data_dir / "hotels.json").write_text(json.dumps([h.model_dump() for h in hotels], ensure_ascii=False, indent=1),
                                          encoding="utf-8")
    (data_dir / "READY").write_text(datetime.now().isoformat(timespec="seconds"), encoding="utf-8")
    return hotels, convs, allmsgs, live


def print_stats(convs):
    from collections import Counter, defaultdict
    ab = [c for c in convs if c.gt_abandoned]
    print(f"conversations={len(convs)} abandoned={len(ab)} ({len(ab) / len(convs):.0%}) "
          f"lost_MAD={sum(c.gt_lost_mad for c in ab):,}")
    for title, key in (("language", lambda c: c.language), ("city", lambda c: c.city)):
        t, a, m = Counter(), Counter(), defaultdict(int)
        for c in convs:
            t[key(c)] += 1
            if c.gt_abandoned:
                a[key(c)] += 1
                m[key(c)] += c.gt_lost_mad
        print(f"\n{title:<12}{'total':>6}{'aband':>7}{'lost MAD':>12}")
        for k in t:
            print(f"{k:<12}{t[k]:>6}{a[k]:>7}{m[k]:>12,}")
    rc, rm = Counter(c.gt_reason for c in ab), defaultdict(int)
    for c in ab:
        rm[c.gt_reason] += c.gt_lost_mad
    print(f"\n{'reason':<40}{'n':>5}{'lost MAD':>12}")
    for r in ROOT_CAUSES:
        print(f"{r:<40}{rc[r]:>5}{rm[r]:>12,}")


if __name__ == "__main__":
    h, c, m, l = write_all()
    print_stats(c)
    print(f"\nhotels={len(h)} messages={len(m)} live_scenarios={len(l)}")
