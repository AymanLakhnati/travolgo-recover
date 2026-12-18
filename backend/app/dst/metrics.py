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


# ---------------------------------------------------------------------------------------------------------------
# Complementary metrics (added for the lab; NOT part of the assessment). Strict JGA above stays the headline.

def slot_prf(turns: list, preds: dict) -> dict:
    """Turn-level micro precision / recall / F1 over non-empty values.

    A predicted (slot, value) is a true positive when gold has that slot and the value matches a gold alternative.
    Precision = TP / predicted non-empty slots; recall = TP / gold non-empty slots. Parse failures predict nothing
    (they cost recall). Same normaliser as the scorer.
    """
    tp = n_pred = n_gold = 0
    for turn in turns:
        pred = preds[turn["key"]]
        state = {} if pred is None else normalize_state(pred)
        correct = score_turn(pred, turn["gold"])
        for slot in SLOTS:
            present = gold_present(turn["gold"], slot)
            n_gold += present
            n_pred += slot in state
            tp += present and slot in state and correct[slot]
    p, r = ratio(tp, n_pred), ratio(tp, n_gold)
    f1 = 2 * p * r / (p + r) if p and r else 0.0
    return {"precision": p, "recall": r, "f1": f1, "tp": tp, "predicted": n_pred, "gold": n_gold}


def jga_flags_excluding(turns: list, preds: dict, exclude: tuple = ("hotel-type",)) -> dict:
    """Diagnostic only: joint accuracy over the slots NOT in `exclude` (default: drops the inconsistently
    annotated hotel-type slot)."""
    return {t["key"]: float(all(ok for s, ok in score_turn(preds[t["key"]], t["gold"]).items() if s not in exclude))
            for t in turns}


def final_turn_flags(turns: list, preds: dict) -> tuple[list, dict]:
    """Per dialogue: is the state right (all 10 slots) after the LAST user turn? Returns (last turns, flags) so the
    dialogue bootstrap can be reused (one turn per dialogue)."""
    last = {}
    for t in turns:
        if t["dialogue_id"] not in last or t["turn_id"] > last[t["dialogue_id"]]["turn_id"]:
            last[t["dialogue_id"]] = t
    lt = [last[d] for d in sorted(last)]
    return lt, jga_flags(lt, preds)


def complementary(turns: list, preds: dict) -> dict:
    """All complementary metrics for one method, with by-dialogue bootstrap CIs."""
    prf = slot_prf(turns, preds)
    nt = dialogue_bootstrap(turns, jga_flags_excluding(turns, preds))
    lt, ff = final_turn_flags(turns, preds)
    fin = dialogue_bootstrap(lt, ff)
    return {"slot_precision": prf["precision"], "slot_recall": prf["recall"], "slot_f1": prf["f1"],
            "jga_no_type": nt["estimate"], "jga_no_type_ci": nt["ci95"],
            "final_state_acc": fin["estimate"], "final_state_acc_ci": fin["ci95"], "final_state_n": len(lt)}
