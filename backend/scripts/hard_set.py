"""Hard eval set: 40 NEW messy chats written by claude-sonnet-5-5 from hidden labels, then run through the
normal triage (Haiku) + autopsy (Opus) pipeline, which sees ONLY the chat text.

  python -m scripts.hard_set --gen     # writes data/hard_set.json (specs + chats + hidden labels)
  python -m scripts.hard_set --eval    # runs pipeline (cached), merges `hard_set` into data/eval.json
Conventions (same as the synthetic set): gt_drop_turn = index of the LAST message; primary reason = the one the
customer actually leaves over. 6 of 40 chats end in a booking (tests false 'abandoned' calls).
Honest caveat: the writer is told the same 8-class taxonomy the autopsy uses, so this is harder and more varied than
the template set, but still LLM-written.
"""
import argparse, asyncio, json, random, sys
from datetime import datetime, timedelta
from pathlib import Path
from pydantic import BaseModel
from sqlmodel import Session, select
from app.config import settings, ROOT
from app.db import engine
from app.llm.service import llm
from app.models import Hotel, Message
from app.schemas import ROOT_CAUSES, LANGUAGES
from app.services.autopsy import finalize, run_autopsy
from app.services.revenue import lost_revenue
from app.services.triage import run_triage
from scripts.eval import compute_report, OUT as EVAL_OUT

HARD = ROOT / "data" / "hard_set.json"
WRITER = "claude-sonnet-5-5"

REASON_DEF = {
    "price_too_high": "the quoted price is above the customer's budget/expectation and they leave over it",
    "slow_or_no_reply": "the bot took hours to answer or never answered; the customer gave up waiting (use big gap_minutes)",
    "missing_info": "the bot could not/would not answer a concrete question (amenities, policy, location, halal, cancellation) so the customer left",
    "no_availability_or_poor_alternatives": "the wanted hotel/dates were unavailable and the alternatives offered were poor",
    "payment_friction": "the customer was ready to book but payment failed or wasn't possible their way (cash, card declined, 3DS code, link broken)",
    "trust_or_safety_concern": "the customer doubted legitimacy/safety (is this real? scam? why pay upfront? no reviews)",
    "language_mismatch": "the customer writes Arabic/Darija/Arabizi/French and the bot keeps answering in a language they struggle with",
    "bot_misunderstanding": "the bot misread dates/guests/city/request, repeated itself or answered the wrong question, customer gave up",
}
MIXES = [
    ("fr", "French with Darija words mixed in, Latin script"),
    ("darija", "Moroccan Darija in Arabic script with some French words and Latin numerals"),
    ("arabizi", "Arabizi (Darija in Latin letters with 3/7/9 digits) mixed with French"),
    ("arabizi", "Arabizi mixed with English"),
    ("ar", "Gulf Arabic in Arabic script with English hotel/place names and a few English words"),
    ("en", "English with Arabizi interjections (wallah, inchallah, khoya) and typos"),
    ("fr", "French with English words and heavy typos / SMS spelling"),
    ("darija", "Darija in Arabic script, the customer switches to Arabizi midway"),
]
ENDINGS = [
    "the customer simply stops replying after the bot's last message, no goodbye",
    "a vague 'ok, I'll think about it' / 'we'll see' / 'inchallah' with no stated reason",
    "the customer's last message is only an emoji or 'ok'",
    "the customer changes topic (asks something unrelated) and never comes back to the booking",
    "the customer says they must ask their husband/wife/friends first",
    "the customer's last message is a half-typed fragment or a seen-but-unanswered question",
]
STYLE = ["moderate typos and dropped punctuation", "heavy typos, SMS spelling and voice-note stubs like '🎤 (voice note 0:09)'", "light typos, some emoji"]


class HMsg(BaseModel):
    sender: str          # customer | bot
    text: str
    gap_minutes: int     # minutes since the previous message (0 for the first)


class HChat(BaseModel):
    messages: list[HMsg]


def build_specs() -> list[dict]:
    rng = random.Random(7)
    with Session(engine) as s:
        hotels = s.exec(select(Hotel)).all()
    primaries = []
    for i in range(34):
        primaries.append(ROOT_CAUSES[i % 8])
    primaries += ["price_too_high", "missing_info"]  # 34 = 8*4 + 2
    primaries = primaries[:34]
    rng.shuffle(primaries)
    specs = []
    for i in range(40):
        booked = i >= 34
        h = rng.choice(hotels)
        lang, mix = MIXES[i % len(MIXES)]
        spec = dict(
            id=f"hard_{i + 1:02d}", city=h.city, hotel_id=h.id, hotel=h.name, stars=h.stars, nightly_mad=h.price_mad_night,
            nights=rng.randint(1, 6), rooms=rng.choice([1, 1, 1, 2]), language=lang, mix=mix,
            style=rng.choice(STYLE), n_messages=rng.randint(7, 14), gt_abandoned=not booked,
        )
        if booked:
            spec.update(gt_reason=None, secondary=None, ending="the customer hesitates (mention a worry about price or an unanswered detail) but then clearly books and pays; end with the bot's confirmation")
        else:
            prim = primaries[i]
            sec = rng.choice([r for r in ROOT_CAUSES if r != prim]) if i % 3 != 2 else None   # ~2/3 have a competing reason
            spec.update(gt_reason=prim, secondary=sec, ending=rng.choice(ENDINGS))
        specs.append(spec)
    return specs


SYS = """You write realistic, messy WhatsApp chats between a customer and TravolGo's hotel-booking assistant (the 'bot': warm, brief, quotes concrete hotels and MAD prices) for a test set. Output JSON only.
Rules:
- Make it read like a real chat: code-switching, typos, dropped punctuation, fragments, emoji, occasional voice-note stubs. Not tidy.
- NEVER state the underlying reason as a label or explain it. Show it the way real people do (indirectly, in passing, sometimes only implied).
- If a competing (secondary) reason is given, include a weaker complaint or friction of that kind earlier in the chat, but the customer finally leaves over the PRIMARY reason.
- The bot must state the concrete quote at some point: the hotel name and the nightly price in MAD given in the brief (exactly that number).
- The chat must END at the moment described by the ending style (that last message is where the customer is lost). Do not add a closing summary.
- gap_minutes = minutes since the previous message; normal exchanges 1-5; for slow_or_no_reply use gaps of several hours.
- Alternate roughly customer/bot but real chats are uneven (two customer messages in a row is fine). Start with the customer."""


def brief(sp: dict) -> str:
    d = "BOOKED (the customer completes the booking)" if not sp["gt_abandoned"] else f"ABANDONED. PRIMARY reason: {sp['gt_reason']} = {REASON_DEF[sp['gt_reason']]}."
    sec = f"\nSECONDARY (weaker, earlier) friction: {sp['secondary']} = {REASON_DEF[sp['secondary']]}." if sp.get("secondary") else "\nNo secondary reason."
    return (f"City: {sp['city']}. Hotel quoted by the bot: {sp['hotel']} ({sp['stars']} stars) at {sp['nightly_mad']} MAD per night; "
            f"{sp['nights']} night(s), {sp['rooms']} room(s). Customer's language: {sp['mix']}. Typing style: {sp['style']}.\n"
            f"Outcome: {d}{sec}\nEnding style: {sp['ending']}.\nTarget length: about {sp['n_messages']} messages.")


async def gen() -> None:
    specs = build_specs()
    sem = asyncio.Semaphore(5)

    async def one(sp):
        async with sem:
            r = await llm.complete(task="hard_gen", key=sp["id"], model=WRITER, system=SYS,
                                   messages=[{"role": "user", "content": brief(sp)}], schema=HChat, max_tokens=4000)
            return r.data["messages"]
    chats = await asyncio.gather(*[one(sp) for sp in specs])
    out = []
    for sp, msgs in zip(specs, chats):
        sp = dict(sp, messages=msgs, gt_drop_turn=len(msgs) - 1,
                  gt_lost_mad=lost_revenue(sp["nightly_mad"], sp["nights"], sp["rooms"]) if sp["gt_abandoned"] else 0)
        out.append(sp)
    HARD.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print("wrote", HARD, len(out), "chats")


def to_messages(sp: dict) -> list[Message]:
    t = datetime(2026, 12, 1, 12, 0)
    out = []
    for i, m in enumerate(sp["messages"]):
        t += timedelta(minutes=int(m.get("gap_minutes", 2) or 0))
        out.append(Message(conv_id=0, idx=i, sender=m["sender"] if m["sender"] in ("customer", "bot") else "customer", text=m["text"], ts=t))
    return out


async def evaluate() -> None:
    data = json.loads(HARD.read_text(encoding="utf-8"))
    sem = asyncio.Semaphore(6)

    async def one(sp):
        msgs = to_messages(sp)
        async with sem:
            tri, _ = await run_triage(sp["id"], msgs)
            aut = None
            if tri["abandoned"]:
                raw, _ = await run_autopsy(sp["id"], msgs)
                aut = finalize(raw, msgs, lost_revenue(sp["nightly_mad"], sp["nights"], sp["rooms"]))
                aut["_raw_lost"] = raw.get("lost_revenue_mad")
            return tri, aut
    res = await asyncio.gather(*[one(sp) for sp in data])
    rows, misses, sec_hits, n_ab = [], [], 0, 0
    for sp, (tri, aut) in zip(data, res):
        rows.append(dict(gt_abandoned=sp["gt_abandoned"], gt_reason=sp["gt_reason"], gt_drop_turn=sp["gt_drop_turn"], gt_lost=sp["gt_lost_mad"],
                         language=sp["language"], tri_abandoned=tri["abandoned"], tri_language=tri["language"],
                         root_cause=aut["root_cause"] if aut else None, drop_turn=aut["drop_turn"] if aut else None,
                         model_lost=aut["_raw_lost"] if aut else None))
        if sp["gt_abandoned"]:
            n_ab += 1
            pred = aut["root_cause"] if aut else None
            if pred == sp["secondary"] and pred != sp["gt_reason"]:
                pass
            if pred in (sp["gt_reason"], sp["secondary"]):
                sec_hits += 1
            if pred != sp["gt_reason"]:
                misses.append(dict(id=sp["id"], gt=sp["gt_reason"], secondary=sp["secondary"], predicted=pred,
                                   language=sp["language"], quote=(aut or {}).get("evidence_quote", "")[:120]))
        sp["_pred"] = dict(abandoned=tri["abandoned"], language=tri["language"], root_cause=aut["root_cause"] if aut else None,
                           drop_turn=aut["drop_turn"] if aut else None)
    rep = compute_report(rows).model_dump()
    rep["note"] = ("40 messy chats written by claude-sonnet-5-5 from hidden labels (code-switching, typos, vague endings, ~2/3 with a competing "
                   "secondary reason, 6 that end in a booking). The pipeline saw only the chat text. Primary reason = what the customer leaves over; "
                   "language = dominant language, ambiguous for code-switched chats. LLM-written, same taxonomy as the autopsy: harder than the "
                   "template set, still not real customer data.")
    rep["n_abandoned"] = n_ab
    rep["primary_or_secondary_acc"] = round(sec_hits / n_ab, 4) if n_ab else 0.0
    rep["misses"] = misses
    rep["writer_model"] = WRITER
    ev = json.loads(EVAL_OUT.read_text(encoding="utf-8"))
    if (ev.get("hard_set") or {}).get("language_by_method"):     # written by scripts.hybrid_eval; keep it
        rep["language_by_method"] = ev["hard_set"]["language_by_method"]
    ev["hard_set"] = rep
    EVAL_OUT.write_text(json.dumps(ev, ensure_ascii=False, indent=1), encoding="utf-8")
    json.dump(data, open(HARD, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print({k: v for k, v in rep.items() if k not in ("confusion", "note", "misses")})
    for m in misses:
        print("MISS", m)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--gen", action="store_true")
    ap.add_argument("--eval", action="store_true")
    a = ap.parse_args()
    if a.gen or not (a.gen or a.eval):
        asyncio.run(gen())
    if a.eval or not (a.gen or a.eval):
        asyncio.run(evaluate())
