"""Win-back agent: Opus tool loop (search_alternatives / check_price_drop / make_offer) -> WhatsApp follow-up draft.
Every model step is one `llm.complete` call keyed f"{conv_id}:step{n}" so DEMO_MODE replays the full loop."""
from __future__ import annotations
import json, re
from datetime import datetime
from typing import Any, Optional
from sqlmodel import Session, select
from ..config import settings
from ..llm.service import llm, CacheMiss
from ..models import Autopsy, Conversation, Hotel, Message, WinbackDraft
from ..tools import offers as T
from .transcript import render_transcript

MIN_RECOVERABILITY = 40
MAX_ITERS = 5

SYSTEM = """You are TravolGo's win-back agent. TravolGo is a WhatsApp AI assistant that books hotels. A customer abandoned a booking chat. \
Write ONE follow-up WhatsApp message that wins them back, after using your tools.

Process: read the chat and the internal autopsy (root cause). Use the tools to build a concrete, honest offer: \
search_alternatives (cheaper or better-fitting hotels in the same city), check_price_drop (is the hotel's price now lower?), \
make_offer (the ONLY source of any price or discount you may quote). Call make_offer for exactly the hotel you recommend. \
Tool results are authoritative. If make_offer says the discount was capped, quote the applied value only. \
Never promise a discount, price or availability that make_offer or the other tools did not return. Do not request more than ~12% discount; \
prefer a cheaper alternative or a real price drop first and use a discount only when it genuinely helps.

Fix the root cause concretely:
- price_too_high: cheaper alternative within the customer's stated budget, or a price drop / capped discount.
- slow_or_no_reply: apologise briefly for the wait, say you can confirm availability right now, give the offer.
- missing_info: answer the question they never got answered, then the offer.
- no_availability_or_poor_alternatives: a better-fitting alternative that matches their must-haves (tags, area, stars).
- payment_friction: reassure with a simple payment path (pay on arrival / secure payment link) plus the offer.
- trust_or_safety_concern: reassure (free cancellation, verified property) without inventing facts.
- language_mismatch / bot_misunderstanding: apologise for the confusion and restate their request correctly.

Message rules:
- Write in the customer's language AND register, mirroring how they wrote: Moroccan Darija in Arabic script stays in Arabic script; \
Arabizi (Darija in Latin letters with digits like 3, 7, 9) must be answered in the same Arabizi style, not in French or MSA; \
Modern Standard Arabic stays MSA (use Gulf-friendly warmth if they wrote Gulf); French keeps the vous/tu they used; English stays English.
- Max 60 words, at most 1 emoji, warm and natural for WhatsApp, address the customer by name only if the chat showed it.
- Include the concrete offer: hotel name, nightly price in MAD (use MAD figures) and total, from make_offer.
- Never mention internal analysis, autopsy, scores or "recoverability".

When finished, reply with ONLY a JSON object, no prose, no code fences: \
{"body": "<the WhatsApp message>", "offer_hotel_id": <hotel id of the make_offer you used, or null>, "language": "<en|fr|ar|darija|arabizi>"}"""


# ---------------- generic tool loop (shared with vision) ----------------
def _clean_blocks(blocks: list[dict]) -> list[dict]:
    out = []
    for b in blocks:
        t = b.get("type")
        if t == "text":
            out.append({"type": "text", "text": b.get("text", "")})
        elif t == "tool_use":
            out.append({"type": "tool_use", "id": b["id"], "name": b["name"], "input": b.get("input", {})})
        elif t in ("thinking", "redacted_thinking"):
            out.append(b)
    return out


def parse_final_json(text: str) -> Optional[dict]:
    """Robustly pull the last JSON object out of a text block."""
    if not text:
        return None
    t = re.sub(r"```(?:json)?", "", text).strip()
    try:
        d = json.loads(t)
        return d if isinstance(d, dict) else None
    except Exception:
        pass
    for m in reversed([m.start() for m in re.finditer(r"\{", t)]):
        depth, in_str, esc = 0, False, False
        for i in range(m, len(t)):
            c = t[i]
            if in_str:
                esc = (c == "\\" and not esc)
                if c == '"' and not esc:
                    in_str = False
                continue
            if c == '"':
                in_str = True
            elif c == "{":
                depth += 1
            elif c == "}":
                depth -= 1
                if depth == 0:
                    try:
                        d = json.loads(t[m:i + 1])
                        if isinstance(d, dict):
                            return d
                    except Exception:
                        pass
                    break
    return None


async def run_agent(*, task: str, key_prefix: str, system: str, user_content: Any, max_iters: int = MAX_ITERS,
                    effort: str = "medium", use_cache: bool = True, tools: Optional[list] = None) -> dict:
    """-> {final_text, final_json, tool_trace, messages_made(list of make_offer results), searched(list of hotels)}.
    Raises CacheMiss in DEMO_MODE when the loop was never recorded."""
    messages: list[dict] = [{"role": "user", "content": user_content}]
    trace: list[dict] = []
    final_text = ""
    for n in range(max_iters):
        r = await llm.complete(task=task, key=f"{key_prefix}:step{n}", model=settings.opus_model, system=system,
                               messages=messages, tools=tools or T.TOOLS, max_tokens=2500, effort=effort, use_cache=use_cache)
        content = _clean_blocks(r.content)
        messages.append({"role": "assistant", "content": content})
        uses = [b for b in content if b["type"] == "tool_use"]
        if not uses:
            final_text = r.text
            break
        results = []
        for u in uses:
            out = T.execute_tool(u["name"], u["input"])
            trace.append({"tool": u["name"], "input": u["input"], "output": out})
            results.append({"type": "tool_result", "tool_use_id": u["id"], "content": T.tool_result_text(out)})
        if n == max_iters - 2:
            results.append({"type": "text", "text": "Tool budget exhausted. Do not call tools again: reply now with the final JSON only."})
        messages.append({"role": "user", "content": results})
    offers_made = [t["output"] for t in trace if t["tool"] == "make_offer" and "error" not in t["output"]]
    searched = [h for t in trace if t["tool"] == "search_alternatives" for h in t["output"].get("hotels", [])]
    return {"final_text": final_text, "final_json": parse_final_json(final_text), "tool_trace": trace,
            "offers": offers_made, "searched": searched, "messages": messages}


_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")


def promised_pcts(body: str) -> list[float]:
    b = body.translate(_DIGITS)
    out = []
    for m in re.finditer(r"(\d+(?:[.,]\d+)?)\s*(?:%|٪|pour\s*cent|percent|بالمئة)", b, flags=re.I):
        out.append(float(m.group(1).replace(",", ".")))
    return out


def pick_offer(result: dict, hotel_id: Any) -> Optional[dict]:
    offs = result["offers"]
    if not offs:
        return None
    try:
        hid = int(hotel_id)
        m = [o for o in offs if o["hotel_id"] == hid]
        if m:
            return m[-1]
    except (TypeError, ValueError):
        pass
    return offs[-1] if hotel_id is not None else None


def to_offer_dict(o: Optional[dict]) -> Optional[dict]:
    """make_offer output -> schemas.Offer dict (currency-aware; AED for the Cambridge inventory)."""
    if not o:
        return None
    cur = o.get("currency", "MAD")
    k = "aed" if cur == "AED" else "mad"
    return {"hotel_id": o["hotel_id"], "hotel_name": o["hotel_name"], "city": o["city"], "nights": o["nights"],
            "rooms": o.get("rooms", 1), "discount_pct_requested": o["discount_pct_requested"],
            "discount_pct_applied": o["discount_pct_applied"], "capped": o["capped"], "note": o["note"],
            "currency": cur, "list_nightly": o.get(f"list_nightly_{k}"), "nightly": o[f"nightly_{k}"], "total": o[f"total_{k}"],
            "nightly_mad": o.get("nightly_mad", 0), "total_mad": o.get("total_mad", 0), "rate_basis": o.get("rate_basis")}


# ---------------- lead context ----------------
def lead_rows(s: Session, min_recov: int = MIN_RECOVERABILITY) -> list[tuple[Conversation, Autopsy]]:
    rows = s.exec(select(Conversation, Autopsy).where(Conversation.id == Autopsy.conv_id,
                                                      Autopsy.recoverability >= min_recov)).all()
    rows = [(c, a) for c, a in rows if getattr(c, "dataset", "synthetic") == "synthetic"]   # live chats included; MultiWOZ not
    return sorted(rows, key=lambda r: -(r[1].lost_revenue_mad * r[1].recoverability))


def _user_prompt(s: Session, conv: Conversation, a: Autopsy) -> str:
    msgs = s.exec(select(Message).where(Message.conv_id == conv.id)).all()
    hotel = s.get(Hotel, conv.hotel_id) if conv.hotel_id else None
    ci, co = T.default_stay(conv.started_at, conv.nights)
    return (
        f"CHAT (conversation {conv.id}, city {conv.city}, customer language label: {conv.language}):\n{render_transcript(msgs)}\n\n"
        f"BOOKING CONTEXT: hotel quoted: {hotel.name + ' (id %d)' % hotel.id if hotel else 'none'}; nightly quoted: {conv.quoted_nightly_mad} MAD; "
        f"nights: {conv.nights}; rooms: {conv.rooms}. If the chat gives no dates, use check_in {ci}, check_out {co}.\n\n"
        f"INTERNAL AUTOPSY (never mention to the customer): root_cause={a.root_cause}; summary={a.summary}; "
        f"evidence=\"{a.evidence_quote}\"; lost revenue {a.lost_revenue_mad} MAD.\n\n"
        f"Customer language/register must match the chat. Now use the tools, then output the final JSON.")


async def generate(s: Session, conv_id: int, use_cache: bool = True) -> dict:
    """Run the agent loop; returns {body, language, offer, tool_trace, source}. May raise CacheMiss (DEMO)."""
    conv, a = s.get(Conversation, conv_id), s.get(Autopsy, conv_id)
    if conv is not None and getattr(conv, "dataset", "synthetic") == "multiwoz":
        return await generate_mwoz(s, conv_id, use_cache)
    if not conv or not a:
        raise LookupError(f"no autopsy for conversation {conv_id}")
    user = _user_prompt(s, conv, a)
    res = await run_agent(task="winback", key_prefix=str(conv_id), system=SYSTEM, user_content=user, use_cache=use_cache)
    fj = res["final_json"] or {}
    body = str(fj.get("body") or res["final_text"] or "").strip()
    offer = pick_offer(res, fj.get("offer_hotel_id"))
    # code-side honesty check: never promise a % beyond what make_offer applied
    allowed = offer["discount_pct_applied"] if offer else 0.0
    bad = [p for p in promised_pcts(body) if p > allowed + 1e-6]
    if bad:
        body = re.sub(r"\s*\d+(?:[.,]\d+)?\s*%", "", body)  # strip unbacked percentages as last resort
        fj["_guard"] = f"stripped unbacked percentages {bad}"
    lang = fj.get("language") if fj.get("language") in ("en", "fr", "ar", "darija", "arabizi") else conv.language
    return {"body": body, "language": conv.language if conv.language else lang, "offer": to_offer_dict(offer),
            "tool_trace": res["tool_trace"], "source": "model"}


def stub_body(conv: Conversation, a: Autopsy) -> str:
    t = {"en": "Hi! We saw your chat about {c} wasn't finished. Can we help you complete your booking? We have options available now.",
         "fr": "Bonjour ! Votre demande pour {c} n'a pas abouti. Pouvons-nous vous aider à finaliser ? Nous avons des disponibilités.",
         "ar": "مرحبا! لم تكتمل رحلتك إلى {c}. هل نساعدك في إتمام الحجز؟ لدينا غرف متاحة الآن.",
         "darija": "السلام! الحجز ديالك فـ {c} ما كملش. واش نعاونوك نكملوه؟ عندنا بيوت خاوية دابا.",
         "arabizi": "Salam! Le booking dyalk f {c} ma kmelch. Wach n3awnouk nkmlouh? 3ndna blayss dba."}
    return t.get(conv.language, t["en"]).format(c=conv.city)


def persist(s: Session, conv_id: int, gen: dict) -> WinbackDraft:
    d = s.exec(select(WinbackDraft).where(WinbackDraft.conv_id == conv_id)).first()
    if d is None:
        d = WinbackDraft(conv_id=conv_id, language=gen["language"], body=gen["body"])
    d.language, d.body, d.offer, d.tool_trace, d.source = gen["language"], gen["body"], gen["offer"], gen["tool_trace"], gen["source"]
    d.edited_body, d.status = None, "draft"
    s.add(d); s.commit(); s.refresh(d)
    return d


def phone_for(conv: Conversation) -> str:
    if getattr(conv, "dataset", "") == "multiwoz":           # Cambridge customers: UK mobile format, deterministic, fictitious
        n = (conv.id or 0) * 7919 % 1_000_000
        return f"+44 7700 9{n // 100_000 % 10}{n // 10_000 % 10} {n % 10_000:04d}"
    prefix = {"Dubai": "+971 5", "Marrakech": "+212 6", "Casablanca": "+212 6", "Istanbul": "+90 5"}.get(conv.city, "+212 6")
    n = (conv.id or 0) * 7919 % 100_000_000
    return f"{prefix}{n // 10_000_000 % 10}{n // 1_000_000 % 10} {n // 10_000 % 100:02d} {n // 100 % 100:02d} {n % 100:02d}"


# ================= Real data: MultiWOZ 2.2 Cambridge dialogues (the product's only dataset) =================
from functools import lru_cache
from ..config import ROOT as _R

from ..currency import AED_NIGHTLY as AED_RATE      # assumed nightly AED by price range (279/465/744)
MWOZ_MIN_RECOV = 20          # below this the autopsy says the customer only wanted info and got it: no follow-up

SYSTEM_MWOZ = """You are TravolGo's win-back agent. TravolGo runs a WhatsApp AI assistant that books hotels. This customer chatted with \
the assistant about a hotel in Cambridge (UK) and left WITHOUT booking. Write ONE short follow-up WhatsApp message that wins them back, \
after using your tools.

Process: read the chat and the internal autopsy (root cause). Use the tools on the Cambridge inventory: search_alternatives \
(name_contains to look up the hotel they discussed; filters area/type/min_stars/pricerange/parking/internet to match what they asked for), \
check_price_drop, and make_offer, the ONLY source of any price or discount you may quote. Call make_offer for exactly the hotel you \
recommend. Tool results are authoritative: never contradict the inventory (area, stars, parking, wifi). If make_offer says the discount \
was capped, quote the applied value only. Request a discount only when it genuinely helps (usually 0-10%); a concrete price and the \
missing answer are worth more than a discount.

Fix the root cause concretely:
- missing_info: the chat never gave them a real price or a clear answer. Give the concrete nightly price and total in AED from \
make_offer, answer what they asked (stars, parking, wifi, area) from the tool data, and offer to hold the room.
- no_availability_or_poor_alternatives: propose the best-fitting alternative that matches their stated must-haves (area, type, stars, \
price range, parking, wifi), say briefly why it fits.
- bot_misunderstanding: apologise in a few words for the confusion and restate their request correctly, then the offer.
- trust_or_safety_concern: reassure (book in one tap on WhatsApp, confirmation code sent instantly) without inventing policies.
- slow_or_no_reply: apologise briefly for the missing reply, then answer and give the offer.

Message rules: English, warm, natural WhatsApp tone, max 55 words, at most 1 emoji, no customer name (the chat has none). \
Include hotel name, nightly price in AED and the total for their nights, from make_offer. Prices are TravolGo rates in AED \
(write e.g. "AED 465/night"). Never mention internal analysis, autopsy, scores, tools or "assumed". End with a simple yes/no call to action.

When finished, reply with ONLY a JSON object, no prose, no code fences: \
{"body": "<the WhatsApp message>", "offer_hotel_id": <hotel id of the make_offer you used, or null>, "language": "en"}"""


@lru_cache(maxsize=1)
def mwoz_meta() -> dict:
    """conv_id -> MultiWOZ import record (dialogue_id, category, pricerange_assumed, nights, ...)."""
    p = _R / "data" / "multiwoz_import.json"
    if not p.exists():
        return {}
    return {d["conv_id"]: d for d in json.loads(p.read_text(encoding="utf-8")).get("dialogues", [])}


def lost_aed(conv_id: int) -> int:
    m = mwoz_meta().get(conv_id) or {}
    return AED_RATE.get(m.get("pricerange_assumed") or "moderate", AED_RATE["moderate"]) * int(m.get("nights") or 1)


def mwoz_leads(s: Session, min_recov: int = MWOZ_MIN_RECOV) -> list[tuple[Conversation, Autopsy]]:
    """Not-booked real dialogues where a follow-up makes sense; booking-intent first, then recoverability x revenue."""
    rows = s.exec(select(Conversation, Autopsy).where(Conversation.id == Autopsy.conv_id, Conversation.dataset == "multiwoz",
                                                      Autopsy.recoverability >= min_recov)).all()
    meta = mwoz_meta()
    rows = [(c, a) for c, a in rows if (meta.get(c.id) or {}).get("category", "info_only") != "booked"]
    return sorted(rows, key=lambda r: ((meta.get(r[0].id) or {}).get("category") != "booking_not_completed",
                                       -(r[1].recoverability * lost_aed(r[0].id))))


def _user_prompt_mwoz(s: Session, conv: Conversation, a: Autopsy) -> str:
    msgs = s.exec(select(Message).where(Message.conv_id == conv.id)).all()
    m = mwoz_meta().get(conv.id) or {}
    ci, co = T.default_stay(conv.started_at, conv.nights)
    cat = {"info_only": "asked for information only, never gave booking details",
           "booking_not_completed": "gave booking details (day/people/stay) but no booking was confirmed"}.get(m.get("category"), "not booked")
    return (
        f"CHAT (real MultiWOZ dialogue {m.get('dialogue_id', conv.id)}, Cambridge UK; 'bot' is the hotel assistant):\n{render_transcript(msgs)}\n\n"
        f"OUTCOME: not booked; the customer {cat}. Price range they asked for (or moderate if none): {m.get('pricerange_assumed', 'moderate')}; "
        f"nights: {conv.nights}; rooms: 1. If the chat gives no dates, use check_in {ci}, check_out {co}.\n\n"
        f"INTERNAL AUTOPSY (never mention to the customer): root_cause={a.root_cause}; summary={a.summary}; evidence=\"{a.evidence_quote}\".\n\n"
        f"Now use the tools, then output the final JSON.")


async def generate_mwoz(s: Session, conv_id: int, use_cache: bool = True) -> dict:
    conv, a = s.get(Conversation, conv_id), s.get(Autopsy, conv_id)
    if not conv or not a:
        raise LookupError(f"no autopsy for conversation {conv_id}")
    res = await run_agent(task="winback", key_prefix=f"mwoz_{conv_id}", system=SYSTEM_MWOZ,
                          user_content=_user_prompt_mwoz(s, conv, a), use_cache=use_cache, tools=T.TOOLS_CAMBRIDGE)
    fj = res["final_json"] or {}
    body = str(fj.get("body") or res["final_text"] or "").strip()
    offer = pick_offer(res, fj.get("offer_hotel_id"))
    allowed = offer["discount_pct_applied"] if offer else 0.0
    bad = [p for p in promised_pcts(body) if p > allowed + 1e-6]
    if bad:
        body = re.sub(r"\s*\d+(?:[.,]\d+)?\s*%", "", body)
    return {"body": body, "language": "en", "offer": to_offer_dict(offer), "tool_trace": res["tool_trace"], "source": "model"}


def stub_body_mwoz(conv: Conversation) -> str:
    return ("Hi! You were looking at hotels in Cambridge with us earlier. Rooms are still available and I can confirm a price "
            "in AED and hold one for you right now. Want me to?")


# ---------------- snapshot (survives a DB reseed; committed with the cache) ----------------
from ..config import ROOT as _ROOT
SNAPSHOT = _ROOT / "cache" / "winback_drafts.json"


def _is_mwoz(s: Session, conv_id: int) -> bool:
    c = s.get(Conversation, conv_id)
    return c is not None and getattr(c, "dataset", "") == "multiwoz"


def write_snapshot(s: Session) -> int:
    rows = [{"conv_id": d.conv_id, "language": d.language, "body": d.body, "edited_body": d.edited_body, "offer": d.offer,
             "tool_trace": d.tool_trace, "status": d.status, "source": d.source}
            for d in s.exec(select(WinbackDraft).order_by(WinbackDraft.conv_id)).all() if _is_mwoz(s, d.conv_id)]
    SNAPSHOT.write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
    return len(rows)


def restore_snapshot(s: Session) -> int:
    """If the DB has no drafts (e.g. reseeded) but a snapshot exists, load it. Only for conversations that still exist."""
    if not SNAPSHOT.exists() or any(_is_mwoz(s, d.conv_id) for d in s.exec(select(WinbackDraft)).all()):
        return 0
    n = 0
    for r in json.loads(SNAPSHOT.read_text(encoding="utf-8")):
        if s.get(Conversation, r["conv_id"]) is not None:
            s.add(WinbackDraft(**{**r, "status": "draft", "edited_body": None})); n += 1
    s.commit()
    return n
