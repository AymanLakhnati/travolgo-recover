"""The two conversation datasets and how their revenue figures were obtained."""
from __future__ import annotations
from typing import Optional
from ..models import Conversation
from ..currency import AED_PER_GBP, AED_NIGHTLY, GBP_NIGHTLY

DATASETS = ("synthetic", "multiwoz")
# The product serves the real MultiWOZ data only; "synthetic" stays reachable via ?dataset= for tests and evals.
DEFAULT_DATASET = "multiwoz"
DATASET_PATTERN = "^(synthetic|multiwoz)$"

MULTIWOZ_REVENUE_NOTE = (
    "Assumed, not quoted: MultiWOZ has no prices. Nightly rate by the user's price range cheap/moderate/expensive = "
    f"{GBP_NIGHTLY['cheap']}/{GBP_NIGHTLY['moderate']}/{GBP_NIGHTLY['expensive']} GBP (rough public Cambridge averages; "
    f"moderate when no range was given) at {AED_PER_GBP} AED per GBP = {AED_NIGHTLY['cheap']}/{AED_NIGHTLY['moderate']}/"
    f"{AED_NIGHTLY['expensive']} AED a night, x nights stated (else 1), one room. All amounts in UAE dirhams (AED).")
MULTIWOZ_NOTE = (
    "132 real hotel-only dialogues from MultiWOZ 2.2 (dev 61 + test 71, MIT licence), Cambridge UK, English, "
    "crowd-sourced Wizard-of-Oz chats. Booked = a system turn confirms with a reference code; the system's final "
    "reply after the last user turn is not in the source data. Root causes come from Claude Opus with rule evidence; "
    "most not-booked chats were information-only requests, which the 8-cause taxonomy has no class for.")


def is_multiwoz(c: Conversation) -> bool:
    return getattr(c, "dataset", "synthetic") == "multiwoz"


def revenue_basis(c: Conversation) -> Optional[str]:
    if is_multiwoz(c):
        return "assumed" if c.quoted_nightly_mad > 0 else None
    return "quoted"


def revenue_note(c: Conversation) -> Optional[str]:
    return MULTIWOZ_REVENUE_NOTE if is_multiwoz(c) else None
