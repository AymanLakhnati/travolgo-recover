"""Opus autopsy of an abandoned chat + deterministic post-validation."""
from __future__ import annotations
import difflib, re
from typing import Optional, Sequence
from sqlmodel import Session
from ..config import settings
from ..llm.service import llm, LLMResult
from ..models import Autopsy, Conversation, Message
from ..schemas import AutopsyOut
from .revenue import lost_revenue, clamp_recoverability
from .transcript import render_transcript

SYSTEM = """You are the lead conversation analyst at TravolGo, a WhatsApp AI assistant that books hotels in Dubai, Marrakech, Casablanca and Istanbul. You perform a post-mortem ("autopsy") on ONE booking conversation that did not end in a confirmed booking, and explain precisely why the customer was lost.

# Input
The transcript is rendered one message per line as `[index] sender: text`, where sender is `customer` or `bot`. Indices are 0-based. Customers write in English, French, Arabic, Moroccan Darija (Arabic script) or Arabizi (Arabic/Darija in Latin letters with digits, e.g. "3afak", "bghit", "chhal", "wakha", "mzyan", "ghali"). Read the customer's language natively; do not translate evidence quotes. Timestamps are not shown per line; instead, when consecutive messages are 30 minutes or more apart, a `Time gaps` section after the transcript lists them (e.g. `between [3] bot and [4] customer: 7h 12m`). A long gap before or after a bot reply, a reply that never came, or customer chasers ("hello??", "still waiting", "anyone there?") are the evidence for slowness.

# Root-cause taxonomy (choose exactly ONE)
1. price_too_high - The customer objects to, hesitates over, or leaves because of the price or total cost (hidden fees, taxes, "too expensive", "ghali", "trop cher", asks for a discount or compares with another site/price) and the bot does not resolve it (no cheaper option, no flexibility, or ignores the objection).
2. slow_or_no_reply - The customer was kept waiting or got no answer: they chase ("hello?", "??", "any update?", "wach kayn chi wahed"), complain about waiting, or the chat dies right after a customer message the bot never answered. The cause is the bot's latency or silence, not the content of its answers.
3. missing_info - The customer asks a concrete factual question (cancellation policy, breakfast, pool, halal food, distance to the beach/airport/souk, parking, check-in time, child policy, wifi, prayer facilities, what is included) and the bot cannot answer, answers vaguely, or answers something else, and the customer leaves without it.
4. no_availability_or_poor_alternatives - The requested hotel, dates, room type or budget cannot be satisfied, and the bot offers nothing, or offers alternatives that clearly miss the customer's stated needs (wrong area, wrong stars, far over budget, no pool when they need one).
5. payment_friction - The customer was ready to book but payment blocked them: unsupported card or method, no cash/at-hotel option, payment link failing or expiring, a deposit or prepayment they refuse, 3D-secure/OTP problems, currency confusion at checkout, fear of entering card details in WhatsApp.
6. trust_or_safety_concern - The customer doubts legitimacy or safety: "is this a scam?", wants proof, wants to speak to a human, wants to check the hotel on Booking or Google first, worries about the area or the hotel's reviews, or does not trust sending money to a bot.
7. language_mismatch - The customer writes in a language/dialect and the bot answers in another one (e.g. English or formal French to a Darija speaker), or the customer asks to switch language and the bot ignores it, and the friction about language is why they leave.
8. bot_misunderstanding - The bot misreads the request (wrong city, wrong dates, wrong number of guests/rooms, ignores a stated constraint), repeats the same question, loops, gives irrelevant answers, and the customer gives up or corrects it in frustration.

## Decision rules
- Pick the PROXIMATE cause: the first unresolved failure that directly precedes the customer's disappearance or refusal, not a background grievance that the bot had already resolved.
- A price complaint only counts as price_too_high if the price itself is what the customer rejects. If they leave because the bot cannot find anything in budget, prefer no_availability_or_poor_alternatives only when the bot failed to find options at all; if the bot found options and the customer rejects their price, it is price_too_high.
- If the customer asks about payment methods or refuses a deposit, it is payment_friction even if the word "price" appears.
- If the bot answers in the wrong language AND misreads the request, choose language_mismatch only when the language itself is what the customer complains about or visibly struggles with; otherwise bot_misunderstanding.
- If the customer says they will "think about it" or "ask my husband/wife/friend" with no concrete objection, look at the last bot message for the unresolved issue (usually price or missing info); if none, choose the cause that best matches the last unresolved question.
- Never choose a cause that is not supported by a quotable line in the transcript.

# drop_turn
`drop_turn` is the 0-based index of the LAST message of the conversation before the customer disappears or declines, that is, the final message exchanged in the transcript. It is the turn after which nothing more happens; the real failure often occurred a message or two earlier, which you describe in the quote and reasoning.

# evidence_quote
A VERBATIM, contiguous excerpt copied character-for-character from ONE message in the transcript (do not include the `[index] sender:` prefix, do not translate, do not fix typos, do not merge lines, no ellipses). Prefer the shortest excerpt (usually 4-15 words) that proves the root cause. It will be machine-checked as an exact substring of the transcript.

# lost_revenue_mad
Estimate the booking value lost in UAE dirhams (AED; the field name is historical): the last nightly price the bot quoted in the chat x number of nights x number of rooms. Convert from other currencies at about 1 USD = 3.67 AED, 1 EUR = 4 AED, 1 GBP = 4.65 AED, 1 MAD = 0.37 AED, 1 TRY = 0.11 AED. If a total was quoted use the total. If no price was ever quoted, estimate from the customer's budget and stay length, else 0. It will be recomputed from the booking record, so be reasonable rather than precise.

# recoverability (integer 0-100)
Probability that a well-targeted WhatsApp follow-up within 48 hours wins the booking back. Calibrate:
- 80-95: the customer was clearly ready to book and one fixable obstacle remained (a small price gap, one missing fact, a broken payment link, a bot mistake they politely corrected).
- 60-79: genuine interest and a concrete, addressable objection, but some uncertainty (needs a discount, needs a human to confirm, needs an alternative property).
- 40-59: lukewarm: price-shopping, "I'll think about it", vague hesitation, or the need cannot be met exactly but a close alternative might work.
- 20-39: strong distrust, large mismatch between budget and market price, or the customer clearly went elsewhere.
- 0-19: hostile exit, explicit refusal ("never", "cancel everything", insults), customer already booked elsewhere, or no real intent.
Use the full range; do not default to the middle.

# reasoning_steps
Provide 4-6 short steps (each at most 20 words) that narrate your analysis in order, as shown live to a manager: (1) what the customer wanted, (2) where the conversation turned, (3) what the bot did or failed to do, (4) why this root cause beats the closest alternative, (5) what was quoted and the revenue at stake, (6) how recoverable it is and why. Plain English even if the chat is in another language.

# summary
One plain-English sentence (max 30 words) naming the cause and the failure.

# Worked examples (illustrative, not from the dataset)

Example A
[0] customer: Hi, looking for a hotel in Dubai Marina, 3 nights from 12 May, 2 adults
[1] bot: Welcome! The Marina Pearl Hotel is available at 540 AED per night.
[2] customer: That's way over what I wanted. Anything under 330?
[3] bot: The Marina Pearl Hotel is a great choice with a pool and sea view. Shall I book it?
[4] customer: No thanks, I'll look elsewhere
=> root_cause price_too_high; the customer stated a budget, the bot ignored it and repeated the same offer. evidence_quote "That's way over what I wanted". drop_turn 4. lost = 540 x 3 = 1620 AED. recoverability about 72 (clear budget, a cheaper alternative could close it).

Example B
[0] customer: salam bghit chambre f marrakech 2 nuits
[1] bot: Hello! I can help. What are your travel dates and the number of guests?
[2] customer: ghda w ba3d ghda, juj dyal nas
[3] bot: Sorry, I did not understand. Please write the dates in English like 10 June.
[4] customer: wach katfhem darija?
[5] bot: Please provide check-in and check-out dates.
=> root_cause language_mismatch; the customer writes Darija in Latin letters and asks whether the bot understands Darija, while the bot keeps answering formally in English. evidence_quote "wach katfhem darija?". drop_turn 5. No price quoted so lost is small or 0 unless a budget is known. recoverability about 60 (interest is real, a Darija reply would restart the chat).

Example C
[0] customer: Bonjour, chambre a Istanbul pour 4 nuits
[1] bot: Le Bosphorus Suites est disponible a 365 AED la nuit.
[2] customer: Quelle est la politique d'annulation ? Et le petit-dejeuner est inclus ?
[3] bot: Je peux vous aider a reserver cet hotel. Voulez-vous continuer ?
[4] customer: Vous n'avez pas repondu a ma question. Je vais voir ailleurs.
=> root_cause missing_info; two concrete questions were dodged. evidence_quote "Quelle est la politique d'annulation ?". drop_turn 4. lost = 365 x 4 = 1460 AED. recoverability about 78.

Example D
[0] customer: Need a room in Casablanca tonight, 1 person
[1] bot: I have the Anfa Business Hotel at 260 AED. Ready to book? I will send a payment link.
[2] customer: Ok send it
[3] bot: Here is your link: pay.example/xyz. A 100% prepayment by card is required.
[4] customer: I only have a card that doesn't work online. Can I pay at the hotel?
[5] bot: Prepayment is required to confirm the reservation.
=> root_cause payment_friction; the customer wanted to book, the only blocker is the payment method. evidence_quote "Can I pay at the hotel?". drop_turn 5. lost = 260 x 1 = 260 AED. recoverability about 70.

Respond only with the structured result.
"""


def expected_lost(conv: Conversation) -> int:
    return lost_revenue(conv.quoted_nightly_mad, conv.nights, conv.rooms)


def _norm(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip().casefold()


def verify_quote(quote: str, messages: Sequence[Message]) -> tuple[str, bool]:
    """Return (quote_to_store, verified). Exact substring of a message (or of the whole transcript) = verified.
    Otherwise fall back to the closest message text (verified=False)."""
    q = (quote or "").strip()
    texts = [m.text for m in sorted(messages, key=lambda m: m.idx)]
    if q and any(q in t for t in texts):
        return q, True
    nq = _norm(q)
    if nq:
        for t in texts:
            if nq in _norm(t):
                return q, True   # differs only by case/whitespace
    best, best_r = q, 0.0
    for t in texts:
        r = difflib.SequenceMatcher(None, nq, _norm(t)).ratio() if nq else 0.0
        if r > best_r:
            best, best_r = t, r
    if best_r >= 0.5:
        return best, False
    return q, False


def finalize(raw: dict, messages: Sequence[Message], expected: Optional[int]) -> dict:
    """Post-validate a raw AutopsyOut dict. Returns AutopsyOut fields + quote_verified + model_lost_mad."""
    out = dict(raw)
    n = len(messages)
    out["drop_turn"] = max(0, min(int(raw["drop_turn"]), max(n - 1, 0)))
    out["recoverability"] = clamp_recoverability(raw["recoverability"])
    out["evidence_quote"], out["quote_verified"] = verify_quote(raw.get("evidence_quote", ""), messages)
    out["model_lost_mad"] = int(raw.get("lost_revenue_mad", 0))
    if expected is not None:
        out["lost_revenue_mad"] = int(expected)
    out["reasoning_steps"] = [str(s) for s in raw.get("reasoning_steps", [])]
    return out


def time_gaps(messages: Sequence[Message], min_minutes: int = 30) -> list[str]:
    ms = sorted(messages, key=lambda m: m.idx)
    out = []
    for a, b in zip(ms, ms[1:]):
        mins = int((b.ts - a.ts).total_seconds() // 60)
        if mins >= min_minutes:
            out.append(f"between [{a.idx}] {a.sender} and [{b.idx}] {b.sender}: {mins // 60}h {mins % 60:02d}m")
    return out


def autopsy_request(messages: Sequence[Message]) -> list[dict]:
    text = "Transcript to analyse:\n\n" + render_transcript(list(messages))
    gaps = time_gaps(messages)
    if gaps:
        text += "\n\nTime gaps:\n" + "\n".join(gaps)
    return [{"role": "user", "content": text}]


AUTOPSY_MAX_TOKENS = 2048
HYBRID_TASK = "autopsy_hybrid"


def autopsy_request_hybrid(messages: Sequence[Message], rules: Optional[dict] = None) -> list[dict]:
    """Same request plus a block of deterministic rule evidence (flags with turn + verbatim snippet)."""
    from ..rules import analyze, evidence_text
    rules = rules or analyze(messages)
    req = autopsy_request(messages)
    req[0]["content"] += ("\n\nRule engine evidence (deterministic detectors run before you; they can be incomplete or wrong, so "
                          "verify every item against the transcript and choose the proximate cause yourself):\n"
                          + evidence_text(rules, include_language=False))
    return req


async def run_autopsy(key: str, messages: Sequence[Message], use_cache: bool = True,
                      rule_evidence: bool = False, rules: Optional[dict] = None) -> tuple[dict, LLMResult]:
    """rule_evidence=True: hybrid autopsy (rule flags appended), cached under task `autopsy_hybrid` so the existing
    `autopsy` replays stay valid. Default False keeps the original behaviour."""
    r = await llm.complete(
        task=HYBRID_TASK if rule_evidence else "autopsy", key=key, model=settings.opus_model, system=SYSTEM,
        messages=autopsy_request_hybrid(messages, rules) if rule_evidence else autopsy_request(messages),
        schema=AutopsyOut, effort="medium", max_tokens=AUTOPSY_MAX_TOKENS, use_cache=use_cache,
    )
    return r.data, r


def save_autopsy(session: Session, conv_id: int, final: dict, source: str = "model") -> None:
    session.merge(Autopsy(
        conv_id=conv_id, drop_turn=final["drop_turn"], root_cause=final["root_cause"],
        evidence_quote=final["evidence_quote"], lost_revenue_mad=final["lost_revenue_mad"],
        recoverability=final["recoverability"], summary=final.get("summary", ""),
        reasoning_steps=final["reasoning_steps"], quote_verified=final["quote_verified"], source=source))
    session.commit()
