"""Booking-state lab API: slot tracking on real MultiWOZ 2.2 hotel dialogues (TEST split).

Everything except POST /dst/extract is served from data/dst/results_test.json (built by `python -m scripts.dst_eval
build` from cached outputs), so it works in DEMO_MODE with no network.
"""
from __future__ import annotations
import json
from functools import lru_cache
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from ..dst import baseline
from ..dst.claude import CHOSEN_HYBRID, CHOSEN_VARIANT, extract, live_key, route_one
from ..dst.data import DST_DIR, dialogues
from ..dst.evidence import rules_with_evidence
from ..llm.live import client_ip, live_available, live_call, try_acquire

router = APIRouter(tags=["dst"])
RESULTS = DST_DIR / "results_test.json"
METHOD_IDS = ("none", "rules", "qwen", "claude", "hybrid")     # original methods; newer ones come from the results file
OPTIONAL = ("slot_precision", "slot_recall", "slot_f1", "final_state_acc", "final_state_acc_ci", "jga_no_type",
            "jga_no_type_ci", "model")


def _ids() -> list[str]:
    return [m["id"] for m in _results()["methods"]]
DATASET = {"name": "MultiWOZ 2.2 (hotel domain)", "license": "MIT", "url": "https://github.com/budzianowski/multiwoz"}


@lru_cache(maxsize=1)
def _results() -> dict:
    if not RESULTS.exists():
        raise HTTPException(503, "DST results not built (python -m scripts.dst_eval build)")
    return json.loads(RESULTS.read_text(encoding="utf-8"))


def _note(r: dict) -> str:
    m = {x["id"]: x for x in r["methods"]}
    p = r.get("paired_jga_diff", {}).get("hybrid_minus_rules")
    diff = (f" Paired by-dialogue bootstrap, hybrid minus rules: {p['jga_diff'] * 100:+.1f} pts "
            f"(95% CI {p['ci95'][0] * 100:+.1f} to {p['ci95'][1] * 100:+.1f}), so the gain is not statistically clear.") if p else ""
    return (f"All {r['n_turns']} user turns of the {r['n_dialogues']} hotel-only MultiWOZ 2.2 test dialogues. JGA = all 10 slots "
            "right after a turn; slot accuracy = mean over slots; over-fill = share of gold-empty slots a method filled "
            "(the assessment's hallucination proxy). CIs: 4,000 bootstrap resamples of whole dialogues (seed 12345), "
            "same code as the assessment. Rules and Qwen rows are the assessment's saved predictions (rules re-run here "
            "and reproduce them exactly). Claude = Haiku 5.5 with structured output; prompts and the hybrid design were "
            "chosen on the DEV split only, then TEST was run once. Hybrid = Claude reads the rules' state and evidence "
            "spans, and the rules keep weekday, guests, nights and stars when they found one."
            f" Hybrid JGA {m['hybrid']['jga'] * 100:.1f}% vs rules {m['rules']['jga'] * 100:.1f}% and Claude alone "
            f"{m['claude']['jga'] * 100:.1f}%; hybrid has the lowest over-fill ({m['hybrid']['overfill_rate'] * 100:.1f}%)."
            + diff + " On DEV the rules (written against train+dev) scored highest. Claude latency is per API call; "
            "rules latency is the assessment's CPU timing; Qwen ran on a local GTX 1650 Ti." + _note_round2(r, m))


def _note_round2(r: dict, m: dict) -> str:
    o = m.get("opus")
    if not o:
        return ""
    p = r.get("paired_jga_diff", {}).get("opus_minus_hybrid")
    return (f" Round 2: Sonnet 5.5, Opus 5.5 and few-shot prompts were compared on DEV; Opus + rules won there, so it was run "
            f"once on TEST: {o['jga'] * 100:.1f}% JGA" + (f" ({p['jga_diff'] * 100:+.1f} pts vs the Haiku hybrid, CI "
            f"{p['ci95'][0] * 100:+.1f} to {p['ci95'][1] * 100:+.1f})" if p else "") +
            f" at {o['cost_usd'] / max(m['hybrid']['cost_usd'], 1e-9):.0f}x the cost, so the cheap Haiku hybrid stays the pick. "
            "Complementary metrics (diagnostics, not the headline): slot F1 over non-empty values; final-state accuracy = "
            "all 10 slots right after the last user turn of each dialogue; JGA without type drops the hotel-type slot, which "
            "MultiWOZ annotators label inconsistently (a generic 'a hotel' is labelled type=hotel in some dialogues and "
            "left empty in others).")


@router.get("/dst/summary")
def summary() -> dict:
    r = _results()
    keep = ("id", "label", "jga", "jga_ci", "slot_acc", "overfill_rate", "latency_ms_median", "cost_usd", "source")
    return {"split": r["split"], "n_turns": r["n_turns"], "n_dialogues": r["n_dialogues"],
            "methods": [{**{k: m[k] for k in keep}, **{k: m[k] for k in OPTIONAL if k in m}} for m in r["methods"]],
            "best_method": r.get("best_method"),
            "per_slot": r["per_slot"], "note": _note(r), "dataset": DATASET,
            "paired_jga_diff": r.get("paired_jga_diff"), "dev_tuning": r.get("dev_tuning")}


@router.get("/dst/dialogues")
def list_dialogues() -> list[dict]:
    pt = _results()["per_turn"]
    out = []
    for did, turns in dialogues("test").items():
        correct = {mid: sum(bool(pt[t["key"]]["joint_ok"][mid]) for t in turns) for mid in _ids()}
        out.append({"dialogue_id": did, "n_turns": len(turns), "correct": correct})
    return out


@router.get("/dst/dialogues/{dialogue_id}")
def dialogue_detail(dialogue_id: str) -> dict:
    d = dialogues("test")
    if dialogue_id not in d:
        raise HTTPException(404, "dialogue not found in the test split")
    pt = _results()["per_turn"]
    turns = []
    for t in d[dialogue_id]:
        h = t["history"]
        rec = pt[t["key"]]
        turns.append({"turn_id": t["turn_id"], "user": h[-1]["text"],
                      "system_before": h[-2]["text"] if len(h) >= 2 and h[-2]["speaker"] == "SYSTEM" else None,
                      "gold": {s: v[0] for s, v in t["gold"].items() if v},
                      "pred": {mid: rec["pred"][mid] for mid in _ids()},
                      "joint_ok": {mid: bool(rec["joint_ok"][mid]) for mid in _ids()},
                      "evidence": rec.get("evidence")})
    return {"dialogue_id": dialogue_id, "turns": turns}


class Utterance(BaseModel):
    speaker: Literal["USER", "SYSTEM"]
    text: str


class ExtractIn(BaseModel):
    history: list[Utterance]


@router.post("/dst/extract")
async def extract_state(body: ExtractIn, request: Request) -> dict:
    hist = [{"speaker": u.speaker, "text": u.text[:2000]} for u in body.history][-30:]
    if not hist or hist[-1]["speaker"] != "USER":
        raise HTTPException(422, "history must end with a USER turn")
    rules = baseline.predict(hist)
    _, evidence = rules_with_evidence(hist)
    out: dict = {"rules": rules, "claude": None, "hybrid": None, "source": "unavailable", "evidence": evidence or None}
    if not live_available():
        out["reason"] = "live Claude calls are disabled on this deployment; the rules ran locally"
        return out
    ok, why = try_acquire(client_ip(request))
    if not ok:
        out["reason"] = why
        return out
    try:
        with live_call():
            claude, _ = await extract(hist, key=live_key(CHOSEN_VARIANT, hist), variant=CHOSEN_VARIANT)
            hyb_raw, _ = await extract(hist, key=live_key(CHOSEN_HYBRID, hist), variant=CHOSEN_HYBRID, hybrid=True)
    except Exception as e:  # noqa: BLE001  (model/network failure: still return the rules)
        out["reason"] = f"Claude call failed: {type(e).__name__}"
        return out
    out.update(claude=claude, hybrid=route_one(rules, hyb_raw), source="live")
    return out
