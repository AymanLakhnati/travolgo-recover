"""Pydantic schemas = the API contract (PLAN.md §7) and the LLM structured-output schemas."""
from __future__ import annotations
from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field

RootCause = Literal[
    "price_too_high", "slow_or_no_reply", "missing_info",
    "no_availability_or_poor_alternatives", "payment_friction",
    "trust_or_safety_concern", "language_mismatch", "bot_misunderstanding",
]
ROOT_CAUSES: list[str] = list(RootCause.__args__)  # type: ignore[attr-defined]
Language = Literal["en", "fr", "ar", "darija", "arabizi"]
LANGUAGES: list[str] = list(Language.__args__)  # type: ignore[attr-defined]
CITIES = ["Dubai", "Marrakech", "Casablanca", "Istanbul"]


# ---------- LLM structured outputs ----------
class TriageOut(BaseModel):
    abandoned: bool
    language: Language
    intent: str = Field(description="short phrase, e.g. 'beach hotel, 3 nights, family'")
    budget_mad: Optional[int] = Field(default=None, description="customer's stated nightly budget in AED, null if none")


class AutopsyOut(BaseModel):
    drop_turn: int = Field(description="0-based index of the message after which the customer was lost")
    root_cause: RootCause
    evidence_quote: str = Field(description="verbatim quote from the chat that proves the root cause")
    lost_revenue_mad: int
    recoverability: int = Field(description="0-100, how likely a win-back succeeds")
    summary: str = Field(description="one sentence, plain English")
    reasoning_steps: list[str] = Field(description="3-6 short steps shown in the live UI")


class ExtractedOffer(BaseModel):
    hotel: str
    city: Optional[str] = None
    check_in: Optional[str] = None      # YYYY-MM-DD
    check_out: Optional[str] = None
    nights: Optional[int] = None
    price_total: Optional[float] = None
    price_per_night: Optional[float] = None
    currency: str = "MAD"


# ---------- API ----------
class ConvSummary(BaseModel):
    id: int
    city: str
    language: Language
    started_at: datetime
    n_messages: int
    booked: bool
    root_cause: Optional[str] = None
    recoverability: Optional[int] = None
    lost_mad: int = 0
    is_live: bool = False
    dataset: str = "synthetic"                 # synthetic | multiwoz
    revenue_basis: Optional[Literal["quoted", "assumed"]] = None   # assumed = labelled price assumption (MultiWOZ has no prices)


class MessageOut(BaseModel):
    idx: int
    sender: Literal["customer", "bot"]
    text: str
    ts: datetime


class GroundTruth(BaseModel):
    abandoned: bool
    drop_turn: Optional[int]
    reason: Optional[str]
    lost_mad: int


class SignalLanguage(BaseModel):
    label: str
    confidence: float
    scores: dict[str, float]
    source: Literal["rules", "claude", "claude+rules"]
    claude_label: Optional[str] = None


class SignalFlag(BaseModel):
    id: str
    label: str
    cause: str
    severity: Literal["low", "med", "high"]
    evidence: str
    turn: Optional[int] = None


class Signals(BaseModel):
    """Deterministic rule-engine output for one chat (computed live, no model call) next to Claude's verdicts."""
    language: SignalLanguage
    flags: list[SignalFlag]
    rule_cause: Optional[str] = None
    claude_cause: Optional[str] = None
    agrees: Optional[bool] = None


class ConvDetail(BaseModel):
    conv: ConvSummary
    messages: list[MessageOut]
    triage: Optional[TriageOut] = None
    autopsy: Optional[AutopsyOut] = None
    autopsy_source: Optional[str] = None
    quote_verified: Optional[bool] = None
    gt: GroundTruth
    signals: Optional[Signals] = None
    dataset: str = "synthetic"
    revenue_basis: Optional[Literal["quoted", "assumed"]] = None
    revenue_note: Optional[str] = None


class ConvList(BaseModel):
    items: list[ConvSummary]
    total: int


class ToolStep(BaseModel):
    tool: str
    input: dict
    output: dict


class Offer(BaseModel):
    hotel_id: int
    hotel_name: str
    city: str
    nights: int
    nightly_mad: int = 0                 # legacy (synthetic MAD inventory); 0 for AED offers
    discount_pct_requested: float
    discount_pct_applied: float
    capped: bool
    total_mad: int = 0
    note: str = ""
    currency: str = "MAD"                # "AED" for the Cambridge (MultiWOZ) inventory
    list_nightly: Optional[int] = None   # in `currency`
    nightly: Optional[int] = None        # in `currency`, after the capped discount
    total: Optional[int] = None          # in `currency`
    rooms: int = 1
    rate_basis: Optional[str] = None     # "assumed rate ..." for MultiWOZ hotels (the dataset has no prices)


class WinbackDraftOut(BaseModel):
    id: int
    conv_id: int
    city: str
    language: Language
    root_cause: Optional[str]
    recoverability: Optional[int]
    lost_mad: int
    body: str
    edited_body: Optional[str] = None
    offer: Optional[Offer] = None
    tool_trace: list[ToolStep] = []
    status: Literal["draft", "approved", "sent"]
    source: str = "model"
    lost_aed: int = 0                      # assumed lost revenue in AED (MultiWOZ has no prices)
    category: Optional[str] = None         # MultiWOZ outcome: info_only | booking_not_completed
    dialogue_id: Optional[str] = None      # MultiWOZ dialogue file, e.g. PMUL1804.json
    summary: Optional[str] = None          # autopsy one-liner (internal)
    dataset: str = "multiwoz"


class WinbackPatch(BaseModel):
    edited_body: Optional[str] = None
    status: Optional[Literal["draft", "approved"]] = None


class SendResult(BaseModel):
    draft_id: int
    status: Literal["sent"]
    to: str
    body: str
    sent_at: datetime


class PriceBeatResult(BaseModel):
    extracted: ExtractedOffer
    alternatives: list[dict]
    offer: Optional[Offer]
    message: str
    language: str
    tool_trace: list[ToolStep]
    source: str = "model"


class Sim(BaseModel):
    conv_id: int
    before_outcome: str
    after_outcome: str
    before_transcript: list[dict]
    after_transcript: list[dict]
    judge_note: str = ""


class ClusterOut(BaseModel):
    id: int
    rank: int
    label: str
    root_cause: str
    size: int
    lost_mad: int
    patch_text: str
    sims: list[Sim]
    lost_aed: int = 0
    member_conv_ids: list[int] = []
    rationale: str = ""


class CoachOut(BaseModel):
    clusters: list[ClusterOut]
    before_booked: int
    after_booked: int
    n_sims: int
    dataset: str = "multiwoz"
    n_failed: int = 0                     # real not-booked dialogues clustered
    method: str = ""
    note: str = ""
    source: str = "model"


class Kpis(BaseModel):
    total: int
    abandoned: int
    abandon_rate: float
    lost_mad: int
    recoverable_mad: int          # sum(lost * recoverability/100)


class SankeyNode(BaseModel):
    name: str


class SankeyLink(BaseModel):
    source: int
    target: int
    value: int                     # lost AED


class HeatCell(BaseModel):
    city: str
    language: str
    lost_mad: int
    count: int


class EvalReport(BaseModel):
    n: int
    triage_abandoned_acc: float
    triage_language_acc: float
    root_cause_acc: float
    root_cause_macro_f1: float
    drop_turn_exact: float
    drop_turn_within1: float
    revenue_mae_mad: float
    confusion: dict[str, dict[str, int]]
    source: str = "model"
    note: str = ""
    hard_set: Optional[dict] = None   # same metrics on the 40-chat messy set + n_abandoned, primary_or_secondary_acc, misses[]
    #                                   + language_by_method {claude, rules, hybrid}
    hybrid: Optional[dict] = None     # Claude + rules engine eval: {hard_set, synthetic, threshold, n_rules_decided, n_claude_decided, note}


class CostSummary(BaseModel):
    calls: int
    total_usd: float
    p50_ms: int
    by_task: dict[str, dict]


class Overview(BaseModel):
    kpis: Kpis
    sankey_nodes: list[SankeyNode]
    sankey_links: list[SankeyLink]
    heatmap: list[HeatCell]
    by_cause: list[dict]
    eval: Optional[EvalReport] = None
    cost: CostSummary
    source: str = "model"
    dataset: str = "synthetic"
    revenue_basis: Optional[Literal["quoted", "assumed"]] = None
    revenue_note: Optional[str] = None
    dataset_note: Optional[str] = None
    outcomes: Optional[dict] = None        # MultiWOZ: {"booked": 90, "info_only": 39, "booking_not_completed": 3}
    currency: str = "AED"                  # all money fields (lost_mad, recoverable_mad, ...) are UAE dirhams; names are historical


class Health(BaseModel):
    ok: bool
    demo_mode: bool
    has_key: bool
    cache_source: str


class LiveStart(BaseModel):
    conv_id: int
