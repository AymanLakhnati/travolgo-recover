"""Load the MultiWOZ 2.2 hotel-only evaluation turns (copied from the assessment's data/eval/*.jsonl).

Each jsonl row is one USER turn: {key, dialogue_id, turn_id, history (all utterances up to and including that
turn), gold ({slot: [alternatives]})}. Dialogues are reconstructed from the history of their LAST user turn, so the
system's final reply after the last user turn is not available (the jsonl never contained it).
"""
from __future__ import annotations
import json
from functools import lru_cache
from pathlib import Path

from ..config import ROOT

DST_DIR = ROOT / "data" / "dst"
SPLITS = ("dev", "test")


def split_path(split: str) -> Path:
    if split not in SPLITS:
        raise ValueError(f"unknown split {split}")
    return DST_DIR / f"{split}_hotel.jsonl"


def read_jsonl(path: Path) -> list[dict]:
    with Path(path).open(encoding="utf-8") as fh:
        return [json.loads(line) for line in fh if line.strip()]


@lru_cache(maxsize=4)
def load_turns(split: str) -> tuple[dict, ...]:
    return tuple(read_jsonl(split_path(split)))


def turns_list(split: str) -> list[dict]:
    return list(load_turns(split))


def dialogues(split: str) -> dict[str, list[dict]]:
    """dialogue_id -> its user-turn records in order."""
    out: dict[str, list[dict]] = {}
    for t in load_turns(split):
        out.setdefault(t["dialogue_id"], []).append(t)
    for v in out.values():
        v.sort(key=lambda t: t["turn_id"])
    return out


def reconstruct(split: str) -> list[dict]:
    """[{dialogue_id, split, utterances: [{speaker, text}], last_gold}] built from each dialogue's last user turn."""
    out = []
    for did, ts in dialogues(split).items():
        last = ts[-1]
        out.append({"dialogue_id": did, "split": split, "utterances": [dict(u) for u in last["history"]],
                    "last_gold": last["gold"], "n_user_turns": len(ts)})
    return out
