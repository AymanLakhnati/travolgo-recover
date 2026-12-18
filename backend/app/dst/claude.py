"""Claude (Haiku) dialogue state tracking for the 10 MultiWOZ hotel slots, alone and combined with the rules.

Every call goes through llm.complete, cached under cache/llm/dst_claude/ and cache/llm/dst_hybrid/, so a DEMO_MODE
deployment replays them. Prompts were tuned on the DEV split only (scripts/dst_eval.py --split dev) and the chosen
variant was then run once on TEST.
"""
from __future__ import annotations
import json
from typing import Literal, Optional

from pydantic import BaseModel, Field

from ..config import settings
from ..llm.service import llm, stable_hash
from .evidence import _aliases, rules_with_evidence
from .schema import SLOTS

Area = Literal["centre", "east", "north", "south", "west", "dontcare"]
Price = Literal["cheap", "moderate", "expensive", "dontcare"]
HType = Literal["hotel", "guesthouse", "dontcare"]
Stars = Literal["0", "1", "2", "3", "4", "5", "dontcare"]
YesNo = Literal["yes", "no", "dontcare"]
Day = Literal["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "dontcare"]
Count = Literal["1", "2", "3", "4", "5", "6", "7", "8"]


class DSTState(BaseModel):
    reasoning: str = Field(description="at most 40 words: which user turns set or changed which slots")
    area: Optional[Area]
    pricerange: Optional[Price]
    type: Optional[HType]
    stars: Optional[Stars]
    parking: Optional[YesNo]
    internet: Optional[YesNo]
    name: Optional[str] = Field(description="canonical hotel name from the list, lower case, or null")
    bookday: Optional[Day]
    bookpeople: Optional[Count]
    bookstay: Optional[Count]


def to_slots(data: Optional[dict]) -> Optional[dict]:
    """Structured output -> {hotel-slot: value} with nulls dropped (same shape as the rules' predictions)."""
    if data is None:
        return None
    return {s: str(data[s.removeprefix("hotel-")]) for s in SLOTS if data.get(s.removeprefix("hotel-")) not in (None, "")}


def hotel_list() -> str:
    return ", ".join(sorted(_aliases()))


_CONVENTIONS = """You track the hotel-booking constraints of the USER in a Cambridge (UK) tourist-information dialogue (MultiWOZ). After the latest USER turn, output the cumulative state: every constraint the user has expressed or accepted so far, in this turn or any earlier turn.

Slots (null = the user has not expressed it):
- area: centre | north | south | east | west. "city centre", "central", "in town centre" -> centre.
- pricerange: cheap | moderate | expensive. "inexpensive"/"budget" -> cheap, "moderately priced"/"mid-range" -> moderate, "upscale"/"luxury" -> expensive.
- type: guesthouse | hotel. guesthouse for "guest house", "guesthouse", "B&B", "bed and breakfast". hotel only when the user specifically wants a hotel as opposed to a guesthouse (e.g. "it should be a hotel", "the hotel should include ...", "I'd prefer a hotel"); a casual "I need a hotel / a place to stay" alone is NOT a type constraint.
- stars: 0-5 as a digit.
- parking / internet: yes when the user wants (free) parking / wifi or internet; no when they explicitly do not need it; dontcare when they say it does not matter or is optional ("doesn't have to have free parking").
- name: the specific hotel the user is interested in. Set it when the user names a hotel, or when the user accepts / asks to book a single hotel the system just suggested ("yes, book it", "that sounds good, I need it for 3 nights"). Use the canonical name from the hotel list below. When the user later asks for a different hotel, replace it; when they reject it and restart the search, set null.
- bookday: the check-in weekday, lower case.
- bookpeople: number of guests as a digit. bookstay: number of nights as a digit.

Rules:
- Only USER statements set slots. Facts the SYSTEM mentions (a hotel's area, stars, parking...) are NOT constraints unless the user asks for them. Questions like "does it have parking?" or "what area is it in?" are requests for information, not constraints.
- Keep earlier values unless the user changes them; a correction overwrites ("actually make it 3 nights").
- If a booking fails and the user offers a fallback ("try 2 nights then", "what about Tuesday"), use the new value.
- dontcare only when the user says that slot does not matter (directly, or as the answer to the system's question about that slot: "any area is fine", "I don't care about the price").
- Do not guess. If the user has not said it, leave it null.

Hotel list (canonical names): {hotels}
"""

_V2 = """You track the hotel-booking state of the USER in a Cambridge (UK) tourist-information dialogue, following the MultiWOZ 2.2 annotation conventions. After the latest USER turn, output the cumulative state: every hotel constraint the user has expressed so far, in this turn or any earlier turn.

Slots (null = not expressed):
- area: centre | north | south | east | west ("city centre", "central", "in town" -> centre).
- pricerange: cheap | moderate | expensive ("inexpensive"/"budget" -> cheap, "moderately priced"/"mid-range" -> moderate, "upscale"/"luxury" -> expensive).
- type: guesthouse | hotel. guesthouse for "guest house", "guesthouse", "B&B", "bed and breakfast". hotel when the user asks for a hotel in contrast to a guesthouse, or phrases the request around the property being a hotel ("the hotel should include free wifi", "do you have a hotel that is 4 stars", "is it a hotel?", "I don't want a guesthouse"). A plain "I need a place to stay" is not a type.
- stars: 0-5 as a digit ("at least 4 stars" -> 4).
- parking / internet: yes when the user wants or ASKS ABOUT (free) parking / wifi / internet ("do any of them have free parking?" -> parking yes); no only when they say they do not need it; dontcare when they say it is optional ("it doesn't have to have free parking").
- name: the specific hotel the user is focused on: set it when the user names a hotel, or when the user goes ahead with a single hotel the system just proposed (asks to book it, gives booking details for it, or says yes to it). Use the canonical lower-case name from the hotel list. If the user later asks for a different hotel, replace it; if they reject it and ask for other options, set null.
- bookday: check-in weekday, lower case. bookpeople: number of guests as a digit. bookstay: number of nights as a digit.

Conventions that matter for scoring:
- The user asking whether something has a property counts as wanting that property ("Is it in the cheap price range?" -> pricerange cheap; "Does it have 4 stars?" -> stars 4).
- Facts the SYSTEM volunteers (a hotel's area, stars, parking, price) are NOT user constraints.
- Keep earlier values unless the user changes them; the newest value wins ("actually make it 3 nights", "try Tuesday instead", "how about 1 night?").
- dontcare is rare. Use it only when the user explicitly says that a specific slot does not matter, naming it ("the area doesn't matter", "I don't care about the price"). A bare "no preference" / "doesn't matter" / "no" in answer to the system's question leaves the slot null.
- Never guess: if the user did not say it, leave it null.

Hotel list (canonical names): {hotels}
"""

_V3 = (_V2
    .replace("""- type: guesthouse | hotel. guesthouse for "guest house", "guesthouse", "B&B", "bed and breakfast". hotel when the user asks for a hotel in contrast to a guesthouse, or phrases the request around the property being a hotel ("the hotel should include free wifi", "do you have a hotel that is 4 stars", "is it a hotel?", "I don't want a guesthouse"). A plain "I need a place to stay" is not a type.""",
             """- type: guesthouse | hotel. guesthouse for "guest house", "guesthouse", "B&B", "bed and breakfast". hotel ONLY when the user explicitly insists on a hotel rather than a guesthouse ("it should be a hotel", "I'd prefer a hotel", "I don't want a guesthouse", "is it a hotel?", "the hotel should include ..."). The word "hotel" used generically ("a cheap hotel in the east", "a 4 star hotel", "I need a hotel") is NOT a type constraint: leave type null.""")
    .replace("""- dontcare is rare. Use it only when the user explicitly says that a specific slot does not matter, naming it ("the area doesn't matter", "I don't care about the price"). A bare "no preference" / "doesn't matter" / "no" in answer to the system's question leaves the slot null.""",
             """- dontcare: when the user says a NAMED slot does not matter, set that slot to dontcare ("price doesn't really matter" -> pricerange dontcare; "the area doesn't matter" -> area dontcare; "any star rating is fine" -> stars dontcare). A bare "no preference" / "doesn't matter" / "no" that does not name the slot leaves it null, even if it answers the system's question."""))

PROMPTS: dict[str, str] = {"v1": _CONVENTIONS, "v2": _V2, "v3": _V3}

HYBRID_ADDENDUM = """
A deterministic rule engine has already read the same dialogue. Its state and the text span behind each value are given after the dialogue under "Rule engine". The rules are very precise on explicit numbers, weekdays, star ratings, areas, price words and hotel names, but they miss paraphrases, can mis-handle negation or changes of mind, and sometimes treat a casual "hotel" as a type constraint or a mentioned hotel as accepted. Check each rule value against the dialogue: keep it when the cited span supports it, fix it when it is wrong, and add anything the rules missed. Output your final state.
"""

HYBRID_ADDENDUM_B = """
A deterministic rule engine has already read the same dialogue. Its state and the text span behind each value are given after the dialogue under "Rule engine". On this dataset the rules are more accurate than a model reading alone, so START FROM THE RULE STATE and change it only with a clear reason:
- Keep a rule value when its cited span supports it. Numbers, weekdays, star ratings, areas, price words and hotel names from the rules are almost always right.
- Remove a rule value only if the dialogue clearly contradicts it (the user negated it, changed their mind later, or the span is about something else).
- Add a slot the rules missed only when a user turn states it clearly (a paraphrase the rules could not parse).
Output your final state.
"""

# ---- few-shot (v4fs): annotated DEV dialogues teach the MultiWOZ labelling conventions -------------------------
# DEV is split by dialogue: every 3rd dialogue (sorted ids, offset 0) is the few-shot POOL, the rest is the
# VALIDATION part on which the few-shot variants are compared. TEST never contributes examples.
FEWSHOT_EVERY = 3


def fewshot_split() -> tuple[list[str], list[str]]:
    from .data import dialogues
    ids = sorted(dialogues("dev"))
    pool = [d for i, d in enumerate(ids) if i % FEWSHOT_EVERY == 0]
    return pool, [d for d in ids if d not in pool]


def _fmt_gold(gold: dict) -> str:
    st = {s.removeprefix("hotel-"): v[0] for s, v in sorted(gold.items()) if v}
    return json.dumps(st, ensure_ascii=False) if st else "{}"


def fewshot_block() -> str:
    from .data import dialogues
    d = dialogues("dev")
    parts = []
    for did in fewshot_split()[0]:
        ts = d[did]
        hist = ts[-1]["history"]
        gold_by_len = {len(t["history"]): t["gold"] for t in ts}
        lines = [f"### Example {did}"]
        for i, u in enumerate(hist, 1):
            lines.append(f"{u['speaker']}: {' '.join(u['text'].split())}")
            if i in gold_by_len:
                lines.append(f"  => STATE {_fmt_gold(gold_by_len[i])}")
        parts.append("\n".join(lines))
    return "\n\n".join(parts)


FEWSHOT_INTRO = """
Below are real dialogues from the same dataset with the gold state the annotators wrote after every USER turn. They are the ground truth you are scored against, so copy their conventions exactly: when "hotel" counts as a type, when dontcare is used, when a suggested hotel's name enters the state, when booking slots appear, and how values are spelled. Where the instructions above and the examples disagree, follow the examples.

"""

# hybrid variant -> (base prompt variant, addendum)
HYBRID_VARIANTS: dict[str, tuple[str, str]] = {"v1": ("v1", HYBRID_ADDENDUM), "v3": ("v3", HYBRID_ADDENDUM),
                                               "v3b": ("v3", HYBRID_ADDENDUM_B), "v4fs": ("v3", HYBRID_ADDENDUM_B)}
FEWSHOT_VARIANTS = {"v4fs"}

CHOSEN_VARIANT = "v3"          # chosen on DEV (see data/dst/dev_tuning.json), then run once on TEST
CHOSEN_HYBRID = "v3b"
TASK = "dst_claude"
HYBRID_TASK = "dst_hybrid"
MAX_TOKENS = 3000     # Haiku 5.5 may think before answering; leave room beyond the JSON


def render(history: list[dict]) -> str:
    return "\n".join(f"{u['speaker']}: {' '.join(u['text'].split())}" for u in history)


def system_prompt(variant: str, hybrid: bool = False) -> str:
    if hybrid:
        base, add = HYBRID_VARIANTS[variant]
        out = PROMPTS[base].replace("{hotels}", hotel_list()) + add
        if variant in FEWSHOT_VARIANTS:
            out += FEWSHOT_INTRO + fewshot_block()
        return out
    return PROMPTS[variant].replace("{hotels}", hotel_list())


def rules_block(history: list[dict]) -> str:
    state, ev = rules_with_evidence(history)
    if not state:
        return "Rule engine: (no slots found)"
    lines = [f"- {s.removeprefix('hotel-')} = {state[s]}   evidence {ev.get(s, '')}" for s in SLOTS if s in state]
    return "Rule engine:\n" + "\n".join(lines)


def request(history: list[dict], hybrid: bool = False) -> list[dict]:
    if not history or history[-1]["speaker"] != "USER":
        raise ValueError("history must end with a USER turn")
    text = "Dialogue so far:\n" + render(history)
    if hybrid:
        text += "\n\n" + rules_block(history)
    text += "\n\nState after the latest USER turn:"
    return [{"role": "user", "content": text}]


def cache_key(variant: str, turn_key: str) -> str:
    return f"{variant}_{turn_key}"


def live_key(variant: str, history: list[dict]) -> str:
    return f"{variant}_live_{stable_hash(history)}"


# Stronger-model runs (added after the Haiku study): model id -> cache task prefix. Haiku keeps the original tasks.
MODELS: dict[str, str] = {"haiku": "claude-haiku-5-5", "sonnet": "claude-sonnet-5-5", "opus": "claude-opus-5-5"}


def task_for(hybrid: bool, model: str = "haiku") -> str:
    if model == "haiku":
        return HYBRID_TASK if hybrid else TASK
    return f"dst_{model}_hybrid" if hybrid else f"dst_{model}"


async def extract(history: list[dict], *, key: str, variant: str = CHOSEN_VARIANT, hybrid: bool = False,
                  use_cache: bool = True, model: str = "haiku"):
    """Returns (slots_or_None, LLMResult)."""
    model_id = settings.haiku_model if model == "haiku" else MODELS[model]
    r = await llm.complete(task=task_for(hybrid, model), key=key, model=model_id,
                           system=system_prompt(variant, hybrid), messages=request(history, hybrid),
                           schema=DSTState, max_tokens=MAX_TOKENS, use_cache=use_cache)
    if r.data is None:
        raise ValueError(f"empty structured output ({r.stop_reason})")
    return to_slots(r.data), r


# Slots the rules keep in the chosen hybrid when they have a value (explicit numbers and weekdays).
RULE_SLOTS_ROUTED = ("hotel-bookday", "hotel-bookpeople", "hotel-bookstay", "hotel-stars")


def route_one(rules: dict, claude: Optional[dict], slots=RULE_SLOTS_ROUTED) -> dict:
    """Chosen hybrid for one turn: Claude's state (made with the rule evidence in its prompt), except that the rules
    decide `slots` whenever they have a value. Falls back to the rules if Claude produced nothing."""
    if claude is None:
        return dict(rules)
    st = {s: v for s, v in claude.items() if s not in slots}
    for s in slots:
        if s in rules:
            st[s] = rules[s]
        elif s in claude:
            st[s] = claude[s]
    return {s: st[s] for s in SLOTS if s in st}


def dumps(o) -> str:
    return json.dumps(o, ensure_ascii=False, sort_keys=True)
