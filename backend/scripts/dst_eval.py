"""Booking-state lab: run / score Claude and Claude + rules slot tracking on MultiWOZ 2.2 hotel turns.

  python -m scripts.dst_eval run   --split dev  --variant v1 [--hybrid] [--limit N] [--concurrency 12]
  python -m scripts.dst_eval score --split dev  --variant v1 [--hybrid]       # metrics from cache, no calls
  python -m scripts.dst_eval build                                           # writes data/dst/results_test.json

Prompts are tuned on DEV only; TEST is run once with the chosen variants (CHOSEN_VARIANT / CHOSEN_HYBRID in
app/dst/claude.py). Every call is cached (cache/llm/dst_claude, cache/llm/dst_hybrid), so `score` and `build` are
free and DEMO_MODE replays everything.
"""
from __future__ import annotations
import argparse, asyncio, json, statistics, sys, time
from app.config import ROOT
from app.dst import baseline
from app.dst.claude import (CHOSEN_HYBRID, CHOSEN_VARIANT, HYBRID_TASK, RULE_SLOTS_ROUTED, TASK, cache_key, extract,
                             route_one)
from app.dst.data import DST_DIR, read_jsonl, turns_list
from app.dst.evidence import rules_with_evidence
from app.dst.metrics import dialogue_bootstrap, gold_absent_fill, jga_flags
from app.dst.normalize import normalize_state
from app.dst.schema import SLOTS
from app.dst.score import evaluate, score_turn
from app.llm.service import CacheMiss, llm

OUT = DST_DIR / "results_test.json"
DEV_LOG = DST_DIR / "dev_tuning.json"



async def run(split: str, variant: str, hybrid: bool, limit: int | None, conc: int) -> dict:
    turns = turns_list(split)[: limit or None]
    sem = asyncio.Semaphore(conc)
    stats = {"calls": 0, "usd": 0.0, "fail": 0}

    async def one(t):
        key = cache_key(variant, f"{split}_{t['key']}")
        async with sem:
            cached = llm.has_cached(HYBRID_TASK if hybrid else TASK, key)
            for attempt in range(3):
                try:
                    _, r = await extract(t["history"], key=key, variant=variant, hybrid=hybrid, use_cache=attempt == 0)
                    if not cached:
                        stats["calls"] += 1
                        stats["usd"] += r.cost_usd
                    return
                except Exception as e:  # noqa: BLE001
                    if attempt == 2:
                        stats["fail"] += 1
                        print("FAIL", t["key"], repr(e)[:200], file=sys.stderr)
                    await asyncio.sleep(2 + attempt * 3)

    t0 = time.time()
    await asyncio.gather(*(one(t) for t in turns))
    stats["seconds"] = round(time.time() - t0, 1)
    return stats


def load_preds(split: str, variant: str, hybrid: bool, turns: list[dict]) -> tuple[dict, dict]:
    """key -> slots (None = missing/failed) and key -> {latency_ms, cost_usd}."""
    preds, meta = {}, {}
    task = HYBRID_TASK if hybrid else TASK
    from app.dst.claude import to_slots
    for t in turns:
        try:
            r = llm.load_cached(task, cache_key(variant, f"{split}_{t['key']}"))
            preds[t["key"]] = to_slots(r.data)
            meta[t["key"]] = {"latency_ms": r.latency_ms, "cost_usd": r.cost_usd}
        except CacheMiss:
            preds[t["key"]] = None
            meta[t["key"]] = None
    return preds, meta


def rules_preds(turns: list[dict]) -> dict:
    return {t["key"]: baseline.predict(t["history"]) for t in turns}


def routed(rules: dict, claude: dict, slots=RULE_SLOTS_ROUTED) -> dict:
    """Rules decide `slots` when they have a value; Claude decides everything else (per turn: app.dst.claude.route_one)."""
    return {k: route_one(rules[k], claude.get(k), slots) for k in rules}


def metrics(turns: list[dict], preds: dict) -> dict:
    p = {k: v for k, v in preds.items()}
    e = evaluate(turns, p)
    ci = dialogue_bootstrap(turns, jga_flags(turns, p))
    fill = gold_absent_fill(turns, p)
    return {"jga": e["jga"], "jga_ci": ci["ci95"], "slot_acc": e["mean_slot_accuracy"],
            "overfill_rate": fill["rate_per_absent_opportunity"], "overfill": [fill["fills"], fill["absent_opportunities"]],
            "parse_failures": e["parse_failures"],
            "per_slot": {s: v["accuracy"] for s, v in e["per_slot"].items()},
            "per_slot_detail": e["per_slot"]}


def score(split: str, variant: str, hybrid_variant: str | None) -> dict:
    turns = turns_list(split)
    rules = rules_preds(turns)
    claude, cmeta = load_preds(split, variant, False, turns)
    res = {"split": split, "variant": variant, "n_turns": len(turns),
           "missing_claude": sum(v is None for v in claude.values())}
    res["rules"] = metrics(turns, rules)
    if res["missing_claude"] < len(turns):
        res["claude"] = metrics(turns, claude)
        res["routed"] = metrics(turns, routed(rules, claude))
    if hybrid_variant:
        hyb, _ = load_preds(split, hybrid_variant, True, turns)
        res["hybrid_variant"] = hybrid_variant
        res["missing_hybrid"] = sum(v is None for v in hyb.values())
        if res["missing_hybrid"] < len(turns):
            res["hybrid_evidence"] = metrics(turns, hyb)
            res["hybrid_evidence_routed"] = metrics(turns, routed(rules, hyb))
    return res


def print_score(res: dict) -> None:
    print(f"split={res['split']} variant={res['variant']} n={res['n_turns']} missing_claude={res['missing_claude']}"
          f" missing_hybrid={res.get('missing_hybrid')}")
    for m in ("rules", "claude", "routed", "hybrid_evidence", "hybrid_evidence_routed"):
        if m in res:
            r = res[m]
            ps = " ".join(f"{s.removeprefix('hotel-')[:6]}={v:.3f}" for s, v in r["per_slot"].items())
            print(f"  {m:24s} JGA {r['jga']:.3f} [{r['jga_ci'][0]:.3f},{r['jga_ci'][1]:.3f}] slot {r['slot_acc']:.3f}"
                  f" overfill {r['overfill_rate']:.3f} fails {r['parse_failures']}\n      {ps}")


# ------------------------------------------------------------------------------------------ build (TEST)
ASSESS_RULES = DST_DIR / "assessment_baseline_rules.jsonl"
ASSESS_QWEN = DST_DIR / "assessment_qwen_A_sampled_run1.jsonl"


def _med(xs):
    xs = [x for x in xs if x]
    return float(statistics.median(xs)) if xs else None


def build() -> dict:
    split = "test"
    turns = turns_list(split)
    keys = [t["key"] for t in turns]
    saved_rules = {r["key"]: r for r in read_jsonl(ASSESS_RULES)}
    rules = rules_preds(turns)
    assert all(rules[k] == saved_rules[k]["parsed"] for k in keys), "rules no longer reproduce the assessment"
    qwen_rows = {r["key"]: r for r in read_jsonl(ASSESS_QWEN)}
    qwen = {k: qwen_rows[k]["parsed"] for k in keys}
    claude, cmeta = load_preds(split, CHOSEN_VARIANT, False, turns)
    hyb, hmeta = load_preds(split, CHOSEN_HYBRID, True, turns)
    if any(v is None for v in claude.values()) or any(v is None for v in hyb.values()):
        raise SystemExit("missing Claude outputs on TEST; run `run --split test` first")
    hybrid = routed(rules, hyb)
    methods = {"none": {k: {} for k in keys}, "rules": rules, "qwen": qwen, "claude": claude, "hybrid": hybrid}
    m = {mid: metrics(turns, p) for mid, p in methods.items()}
    cost_claude = round(sum(v["cost_usd"] for v in cmeta.values()), 4)
    cost_hyb = round(sum(v["cost_usd"] for v in hmeta.values()), 4)
    labels = {"none": "Predict nothing (reference)", "rules": "Rules baseline (assessment)",
              "qwen": "Qwen2.5-1.5B local LLM (assessment, sampled run 1)",
              "claude": "Claude Haiku 5.5 (structured output)",
              "hybrid": "Claude + rules (rule evidence in prompt; rules keep day/people/nights/stars)"}
    lat = {"none": None, "rules": _med([saved_rules[k]["latency_s"] * 1000 for k in keys]),
           "qwen": _med([qwen_rows[k]["latency_s"] * 1000 for k in keys]),
           "claude": _med([v["latency_ms"] for v in cmeta.values()]),
           "hybrid": _med([v["latency_ms"] for v in hmeta.values()])}
    cost = {"none": 0.0, "rules": 0.0, "qwen": 0.0, "claude": cost_claude, "hybrid": cost_hyb}
    out_methods = []
    for mid in methods:
        r = m[mid]
        out_methods.append({"id": mid, "label": labels[mid], "jga": round(r["jga"], 4),
                            "jga_ci": [round(x, 4) for x in r["jga_ci"]], "slot_acc": round(r["slot_acc"], 4),
                            "overfill_rate": None if mid == "none" else round(r["overfill_rate"], 4),
                            "overfill": None if mid == "none" else r["overfill"],
                            "parse_failures": r["parse_failures"],
                            "latency_ms_median": None if lat[mid] is None else round(lat[mid], 3),
                            "cost_usd": cost[mid],
                            "source": "assessment" if mid in ("none", "rules", "qwen") else "claude"})
    per_slot = [{"slot": s, **{mid: round(m[mid]["per_slot"][s], 4) for mid in ("rules", "qwen", "claude", "hybrid")}}
                for s in SLOTS]
    # per-turn records
    per_turn = {}
    for t in turns:
        k = t["key"]
        _, ev = rules_with_evidence(t["history"])
        per_turn[k] = {"pred": {mid: normalize_state(p[k]) if p[k] is not None else None for mid, p in methods.items()},
                       "joint_ok": {mid: all(score_turn(p[k], t["gold"]).values()) for mid, p in methods.items()},
                       "evidence": ev or None}
    dev = json.loads(DEV_LOG.read_text(encoding="utf-8")) if DEV_LOG.exists() else None
    flags = {mid: jga_flags(turns, p) for mid, p in methods.items()}
    paired = {}
    for a, b in (("claude", "rules"), ("hybrid", "rules"), ("hybrid", "claude"), ("claude", "qwen")):
        bs = dialogue_bootstrap(turns, {k: flags[a][k] - flags[b][k] for k in keys})
        paired[f"{a}_minus_{b}"] = {"jga_diff": round(bs["estimate"], 4), "ci95": [round(x, 4) for x in bs["ci95"]]}
    res = {"split": split, "n_turns": len(turns), "n_dialogues": len({t["dialogue_id"] for t in turns}),
           "methods": out_methods, "per_slot": per_slot, "per_turn": per_turn,
           "paired_jga_diff": paired, "claude_variant": CHOSEN_VARIANT, "hybrid_variant": CHOSEN_HYBRID, "dev_tuning": dev,
           "model": "claude-haiku-5-5"}
    OUT.write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    return res


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["run", "score", "build"])
    ap.add_argument("--split", default="dev")
    ap.add_argument("--variant", default=CHOSEN_VARIANT)
    ap.add_argument("--hybrid", action="store_true")
    ap.add_argument("--hybrid-variant", default=None)
    ap.add_argument("--limit", type=int, default=None)
    ap.add_argument("--concurrency", type=int, default=12)
    a = ap.parse_args()
    if a.cmd == "run":
        print(asyncio.run(run(a.split, a.variant, a.hybrid, a.limit, a.concurrency)))
    elif a.cmd == "score":
        print_score(score(a.split, a.variant, a.hybrid_variant))
    else:
        res = build()
        for mm in res["methods"]:
            print(mm["id"], mm["jga"], mm["jga_ci"], mm["slot_acc"], mm["overfill_rate"], mm["latency_ms_median"], mm["cost_usd"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
