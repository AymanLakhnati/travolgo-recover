"""SQLModel tables. Source of truth for storage. JSON columns are stored as TEXT via sa_column."""
from datetime import datetime
from pydantic import NaiveDatetime
from typing import Optional
from sqlalchemy import Column, JSON
from sqlmodel import SQLModel, Field


class Hotel(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    city: str = Field(index=True)
    name: str
    stars: int
    price_mad_night: int
    tags: list = Field(default_factory=list, sa_column=Column(JSON))   # e.g. ["pool","beach","halal","family"]
    neighborhood: str = ""


class Conversation(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    city: str = Field(index=True)
    language: str = Field(index=True)          # en | fr | ar | darija | arabizi
    persona: str = ""
    started_at: NaiveDatetime
    hotel_id: Optional[int] = None
    nights: int = 1
    rooms: int = 1
    quoted_nightly_mad: int = 0
    # --- ground truth (hidden from the pipeline, used only by eval) ---
    gt_abandoned: bool
    gt_drop_turn: Optional[int] = None         # index into messages (0-based) of last customer-visible turn before drop
    gt_reason: Optional[str] = None            # taxonomy value
    gt_lost_mad: int = 0                       # = quoted_nightly_mad * nights * rooms if abandoned else 0
    is_live: bool = False
    # "synthetic" (generated WhatsApp chats) | "multiwoz" (real MultiWOZ 2.2 hotel dialogues, scripts/import_multiwoz.py)
    dataset: str = Field(default="synthetic", index=True)


class Message(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    conv_id: int = Field(foreign_key="conversation.id", index=True)
    idx: int
    sender: str                                # customer | bot
    text: str
    ts: NaiveDatetime


class Triage(SQLModel, table=True):
    conv_id: int = Field(primary_key=True, foreign_key="conversation.id")
    abandoned: bool
    language: str
    intent: str
    budget_mad: Optional[int] = None
    source: str = "model"                      # model | stub


class Autopsy(SQLModel, table=True):
    conv_id: int = Field(primary_key=True, foreign_key="conversation.id")
    drop_turn: int
    root_cause: str
    evidence_quote: str
    lost_revenue_mad: int
    recoverability: int
    summary: str = ""
    reasoning_steps: list = Field(default_factory=list, sa_column=Column(JSON))
    quote_verified: bool = True
    source: str = "model"


class WinbackDraft(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    conv_id: int = Field(foreign_key="conversation.id", index=True)
    language: str
    body: str
    edited_body: Optional[str] = None
    offer: Optional[dict] = Field(default=None, sa_column=Column(JSON))
    tool_trace: list = Field(default_factory=list, sa_column=Column(JSON))
    status: str = "draft"                      # draft | approved | sent
    source: str = "model"


class CoachCluster(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    rank: int
    label: str
    root_cause: str
    size: int
    lost_mad: int
    patch_text: str
    sample_conv_ids: list = Field(default_factory=list, sa_column=Column(JSON))
    source: str = "model"


class CoachSim(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    cluster_id: int = Field(foreign_key="coachcluster.id", index=True)
    conv_id: int
    before_outcome: str                        # booked | abandoned
    after_outcome: str
    before_transcript: list = Field(default_factory=list, sa_column=Column(JSON))   # [{sender,text}]
    after_transcript: list = Field(default_factory=list, sa_column=Column(JSON))
    judge_note: str = ""


class LLMCall(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    ts: NaiveDatetime = Field(default_factory=datetime.utcnow)
    task: str
    model: str
    in_tok: int = 0
    out_tok: int = 0
    cache_read_tok: int = 0
    cache_write_tok: int = 0
    cost_usd: float = 0.0
    latency_ms: int = 0
    replay: bool = False                       # served from cache (DEMO_MODE)
