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
- budget_mad: the customer's stated nightly budget in Moroccan dirhams (MAD) as an integer, or null if none was stated. Convert only if the customer gives an explicit amount in another currency using rough rates (1 USD ~ 10 MAD, 1 EUR ~ 11 MAD, 1 AED ~ 2.7 MAD, 1 TRY ~ 0.3 MAD); otherwise null. A per-stay total must be divided by the number of nights.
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
