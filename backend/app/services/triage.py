"""Haiku triage: is the chat abandoned, which language, what intent/budget. Never sees ground truth."""
from __future__ import annotations
from typing import Sequence
from sqlmodel import Session
from ..config import settings
from ..llm.service import llm, LLMResult
from ..models import Message, Triage
from ..schemas import TriageOut
from .transcript import render_transcript

SYSTEM = """You triage WhatsApp conversations between customers and TravolGo's hotel-booking assistant bot (cities: Dubai, Marrakech, Casablanca, Istanbul).

Each message is rendered as `[index] sender: text`, sender being `customer` or `bot`.

Return:
- abandoned: true if the conversation ended WITHOUT a confirmed booking (the customer never confirmed or paid, went silent, declined, or left unhappy). false only if the booking was clearly confirmed/paid/completed in the chat.
- language: the language the CUSTOMER writes in. One of:
  - en: English
  - fr: French
  - ar: Arabic in Arabic script (Modern Standard or Gulf/Levantine/Egyptian dialect)
  - darija: Moroccan Darija written in Arabic script
  - arabizi: Arabic or Moroccan Darija written in Latin letters with digits (3afak, bghit, chhal, wakha, salam, mzyan, 9...)
  If the customer mixes languages, choose the one used for most of their messages.
- intent: a short phrase (max 12 words) describing what they want, e.g. 'beach hotel in Dubai, 3 nights, family of 4'.
- budget_mad: the customer's stated nightly budget in UAE dirhams (AED; the field name is historical) as an integer, or null if none was stated. Convert only if the customer gives an explicit amount in another currency using rough rates (1 USD ~ 3.67 AED, 1 EUR ~ 4 AED, 1 GBP ~ 4.65 AED, 1 MAD ~ 0.37 AED, 1 TRY ~ 0.11 AED); otherwise null. A per-stay total must be divided by the number of nights.
"""


async def run_triage(key: str, messages: Sequence[Message], use_cache: bool = True) -> tuple[dict, LLMResult]:
    r = await llm.complete(
        task="triage", key=key, model=settings.haiku_model, system=SYSTEM,
        messages=[{"role": "user", "content": render_transcript(list(messages))}],
        schema=TriageOut, max_tokens=512, use_cache=use_cache,
    )
    return r.data, r


def triage_request(messages: Sequence[Message]) -> list[dict]:
    return [{"role": "user", "content": render_transcript(list(messages))}]


def save_triage(session: Session, conv_id: int, data: dict, source: str = "model") -> None:
    session.merge(Triage(conv_id=conv_id, abandoned=bool(data["abandoned"]), language=data["language"],
                         intent=data.get("intent", ""), budget_mad=data.get("budget_mad"), source=source))
    session.commit()


# ---------------------------------------------------------------- hybrid: rules first, Claude when unsure
HYBRID_TASK = "triage_hybrid"
HYBRID_MAX_TOKENS = 3000
SYSTEM_HYBRID = SYSTEM + """
A deterministic rule engine has already looked at the customer's messages. Its evidence is appended after the
transcript under "Rule engine evidence". It is reliable on script (Arabic letters vs Latin letters) and on marker
words, but it is unsure about this chat, which is why you are asked. Use it as evidence, not as the answer:
- darija means Moroccan Darija written in ARABIC script. Darija written in Latin letters (bghit, wach, 3afak, chhal) is arabizi.
- ar means Arabic script that is not Moroccan (MSA, Gulf: ابي, وين, هل, كم, الحين, وايد).
- Pan-Arabic interjections (wallah, inchallah, khoya, salam, yallah, shukran) do not make an English or French chat arabizi.
- If the customer switches script mid-chat, pick the script/language that carries most of their words.
"""


def hybrid_request(messages: Sequence[Message], evidence: str) -> list[dict]:
    return [{"role": "user", "content": render_transcript(list(messages)) + "\n\nRule engine evidence:\n" + evidence}]


async def run_triage_hybrid(key: str, messages: Sequence[Message], use_cache: bool = True,
                            threshold: float | None = None, rules: dict | None = None) -> tuple[dict, dict]:
    """Rules decide the language when confident; otherwise Claude (Haiku) decides with the rule evidence attached.

    Returns (triage_data, meta). meta = {source: rules|claude|claude+rules, rule_language, claude_label, rules}.
    abandoned / intent / budget always come from Claude: from the plain `triage` call when the rules decide the
    language (same cache as before, so DEMO_MODE replays keep working), from the `triage_hybrid` call otherwise.
    If no `triage_hybrid` output exists (DEMO_MODE cache miss) it falls back to the plain Claude triage."""
    from ..llm.service import CacheMiss
    from ..rules import LANG_THRESHOLD, analyze, evidence_text
    th = LANG_THRESHOLD if threshold is None else threshold
    rules = rules or analyze(messages)
    lg = rules["language"]
    meta: dict = {"rule_language": lg, "rules": rules, "threshold": th}
    if lg["label"] and lg["confidence"] >= th:
        base, _ = await run_triage(key, messages, use_cache=use_cache)
        data = dict(base, language=lg["label"])
        meta.update(source="rules", claude_label=base.get("language"))
        return data, meta
    try:
        req = hybrid_request(messages, evidence_text(rules, th))
        # Haiku may think before answering on these ambiguous chats, so leave room beyond the JSON itself
        kw = dict(task=HYBRID_TASK, key=key, model=settings.haiku_model, system=SYSTEM_HYBRID, messages=req,
                  schema=TriageOut, max_tokens=HYBRID_MAX_TOKENS)
        try:
            r = await llm.complete(**kw, use_cache=use_cache)
            if r.data is None:
                raise ValueError("empty structured output")
        except ValueError:      # truncated/empty structured output: retry once, uncached
            r = await llm.complete(**kw, use_cache=False)
            if r.data is None:
                raise
        meta.update(source="claude+rules", claude_label=r.data.get("language"))
        return r.data, meta
    except CacheMiss:
        base, _ = await run_triage(key, messages, use_cache=use_cache)
        meta.update(source="claude", claude_label=base.get("language"))
        return base, meta
