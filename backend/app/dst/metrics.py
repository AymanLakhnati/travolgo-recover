# Metrics helpers copied from the author's TravolGo take-home assessment: gold_absent_fill from
# travolgo/analysis.py, quantile + dialogue_bootstrap (and its constants) from travolgo/results.py.
# Same definitions, so numbers here are comparable with the assessment's report.
import random

from .normalize import normalize_state
from .schema import SLOTS
from .score import check_complete, gold_present, ratio, score_turn

BOOTSTRAP_REPS = 4000
BOOTSTRAP_SEED = 12345


def quantile(values: list, q: float) -> float:
    """Linear-interpolation quantile (the numpy default)."""
    ordered = sorted(values)
    position = q * (len(ordered) - 1)
    low = int(position)
    high = min(low + 1, len(ordered) - 1)
    return ordered[low] + (ordered[high] - ordered[low]) * (position - low)


def dialogue_bootstrap(turns: list, score: dict) -> dict:
    """Mean of a per-turn score with a 95% interval from resampling whole dialogues."""
    groups = {}
    for turn in turns:
        total, count = groups.get(turn["dialogue_id"], (0.0, 0))
        groups[turn["dialogue_id"]] = (total + score[turn["key"]], count + 1)
    clusters = [groups[name] for name in sorted(groups)]
    rng = random.Random(BOOTSTRAP_SEED)
    means = []
    for _ in range(BOOTSTRAP_REPS):
        picked = rng.choices(clusters, k=len(clusters))
        means.append(sum(c[0] for c in picked) / sum(c[1] for c in picked))
    return {"estimate": sum(c[0] for c in clusters) / sum(c[1] for c in clusters),
            "ci95": [quantile(means, 0.025), quantile(means, 0.975)],
            "dialogues": len(clusters), "turns": len(turns)}


def jga_flags(turns: list, preds: dict) -> dict:
    return {t["key"]: float(all(score_turn(preds[t["key"]], t["gold"]).values())) for t in turns}


def gold_absent_fill(turns: list, preds: dict) -> dict:
    """Predicted slots that gold leaves absent: a proxy for unsupported fills.

    It is only a proxy: annotation gaps in gold also show up here, and a wrong
    value for a slot that gold does fill does not. Parse-failure turns are left
    out of every count and denominator.
    """
    check_complete(turns, preds)
    per_slot = {slot: {"fills": 0, "absent_opportunities": 0} for slot in SLOTS}
    examples = []
    predicted = scored = failures = turns_with_fill = 0
    for turn in turns:
        pred = preds[turn["key"]]
        if pred is None:
            failures += 1
            continue
        scored += 1
        state = normalize_state(pred)
        predicted += len(state)
        before = len(examples)
        for slot in SLOTS:
            if gold_present(turn["gold"], slot):
                continue
            per_slot[slot]["absent_opportunities"] += 1
            if slot in state:
                per_slot[slot]["fills"] += 1
                examples.append({"key": turn["key"], "slot": slot, "value": state[slot]})
        turns_with_fill += len(examples) > before

    for counts in per_slot.values():
        counts["rate"] = ratio(counts["fills"], counts["absent_opportunities"])
    fills = len(examples)
    opportunities = sum(c["absent_opportunities"] for c in per_slot.values())
    return {
        "fills": fills,
        "absent_opportunities": opportunities,
        "predicted_slots": predicted,
        "rate_per_absent_opportunity": ratio(fills, opportunities),
        "share_of_predicted_slots": ratio(fills, predicted),
        "turns_with_fill": turns_with_fill,
        "turns_scored": scored,
        "parse_failures_excluded": failures,
        "per_slot": per_slot,
        "examples": examples,
    }
