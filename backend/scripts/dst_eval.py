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
from app.dst.claude import (MODELS, FEWSHOT_VARIANTS, fewshot_split, task_for, CHOSEN_HYBRID, CHOSEN_VARIANT, HYBRID_TASK, RULE_SLOTS_ROUTED, TASK, cache_key, extract,
                             route_one)
from app.dst.data import DST_DIR, read_jsonl, turns_list
from app.dst.evidence import rules_with_evidence
from app.dst.metrics import complementary, dialogue_bootstrap, gold_absent_fill, jga_flags
from app.dst.normalize import normalize_state
from app.dst.schema import SLOTS
from app.dst.score import evaluate, score_turn
from app.llm.service import CacheMiss, llm

OUT = DST_DIR / "results_test.json"
DEV_LOG = DST_DIR / "dev_tuning.json"



async def run(split: str, variant: str, hybrid: bool, limit: int | None, conc: int, model: str = "haiku") -> dict:
    turns = turns_list(split)
    if split == "dev" and variant in FEWSHOT_VARIANTS:      # never run on the dialogues used as examples
        pool = set(fewshot_split()[0])
        turns = [t for t in turns if t["dialogue_id"] not in pool]
    turns = turns[: limit or None]
    sem = asyncio.Semaphore(conc)
    stats = {"calls": 0, "usd": 0.0, "fail": 0}

    async def one(t):
        key = cache_key(variant, f"{split}_{t['key']}")
        async with sem:
            cached = llm.has_cached(task_for(hybrid, model), key)
            for attempt in range(3):
                try:
                    _, r = await extract(t["history"], key=key, variant=variant, hybrid=hybrid, use_cache=attempt == 0,
                                         model=model)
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


def load_preds(split: str, variant: str, hybrid: bool, turns: list[dict], model: str = "haiku") -> tuple[dict, dict]:
    """key -> slots (None = missing/failed) and key -> {latency_ms, cost_usd}."""
    preds, meta = {}, {}
    task = task_for(hybrid, model)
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


# Methods added after the Haiku study (chosen on DEV; see data/dst/dev_tuning.json): id -> config.
NEW_METHODS: dict[str, dict] = {
    "opus": {"model": "opus", "variant": "v3b", "hybrid": True, "routed": True,
             "label": "Claude Opus 5.5 + rules (same hybrid prompt and routing; chosen on DEV)"},
}


def method_preds(cfg: dict, split: str, turns: list[dict], rules: dict) -> tuple[dict, dict]:
    raw, meta = load_preds(split, cfg["variant"], cfg["hybrid"], turns, cfg["model"])
    return (routed(rules, raw, cfg.get("routed_slots", RULE_SLOTS_ROUTED)) if cfg.get("routed") else raw), meta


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
            "parse_failures": e["parse_failures"], **complementary(turns, p),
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


def _r4(x):
    return None if x is None else round(x, 4)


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
    new_meta = {}
    for mid, cfg in NEW_METHODS.items():
        methods[mid], new_meta[mid] = method_preds(cfg, split, turns, rules)
        if any(v is None for v in methods[mid].values()):
            raise SystemExit(f"missing {mid} outputs on TEST; run `run --split test --model {cfg['model']}` first")
    m = {mid: metrics(turns, p) for mid, p in methods.items()}
    cost_claude = round(sum(v["cost_usd"] for v in cmeta.values()), 4)
    cost_hyb = round(sum(v["cost_usd"] for v in hmeta.values()), 4)
    labels = {"none": "Predict nothing (reference)", "rules": "Rules baseline (assessment)",
              "qwen": "Qwen2.5-1.5B local LLM (assessment, sampled run 1)",
              "claude": "Claude Haiku 5.5 (structured output)",
              "hybrid": "Claude + rules (rule evidence in prompt; rules keep day/people/nights/stars)", **{mid: c["label"] for mid, c in NEW_METHODS.items()}}
    lat = {"none": None, "rules": _med([saved_rules[k]["latency_s"] * 1000 for k in keys]),
           "qwen": _med([qwen_rows[k]["latency_s"] * 1000 for k in keys]),
           "claude": _med([v["latency_ms"] for v in cmeta.values()]),
           "hybrid": _med([v["latency_ms"] for v in hmeta.values()]),
           **{mid: _med([v["latency_ms"] for v in mm.values()]) for mid, mm in new_meta.items()}}
    cost = {"none": 0.0, "rules": 0.0, "qwen": 0.0, "claude": cost_claude, "hybrid": cost_hyb,
            **{mid: round(sum(v["cost_usd"] for v in mm.values()), 4) for mid, mm in new_meta.items()}}
    models = {"claude": "claude-haiku-5-5", "hybrid": "claude-haiku-5-5",
              **{mid: MODELS[c["model"]] for mid, c in NEW_METHODS.items()}}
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
                            "source": "assessment" if mid in ("none", "rules", "qwen") else "claude",
                            # complementary metrics (labelled in the UI; strict JGA stays the headline)
                            "slot_precision": _r4(r["slot_precision"]), "slot_recall": _r4(r["slot_recall"]),
                            "slot_f1": round(r["slot_f1"], 4), "final_state_acc": round(r["final_state_acc"], 4),
                            "final_state_acc_ci": [round(x, 4) for x in r["final_state_acc_ci"]],
                            "jga_no_type": round(r["jga_no_type"], 4),
                            "jga_no_type_ci": [round(x, 4) for x in r["jga_no_type_ci"]],
                            **({"model": models[mid]} if mid in models else {})})
    per_slot = [{"slot": s, **{mid: round(m[mid]["per_slot"][s], 4) for mid in ("rules", "qwen", "claude", "hybrid", *NEW_METHODS)}}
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
    pairs = [("claude", "rules"), ("hybrid", "rules"), ("hybrid", "claude"), ("claude", "qwen")]
    for mid in NEW_METHODS:
        pairs += [(mid, "rules"), (mid, "qwen"), (mid, "hybrid")]
    for a, b in pairs:
        bs = dialogue_bootstrap(turns, {k: flags[a][k] - flags[b][k] for k in keys})
        paired[f"{a}_minus_{b}"] = {"jga_diff": round(bs["estimate"], 4), "ci95": [round(x, 4) for x in bs["ci95"]]}
    res = {"split": split, "n_turns": len(turns), "n_dialogues": len({t["dialogue_id"] for t in turns}),
           "methods": out_methods, "per_slot": per_slot, "per_turn": per_turn,
           "paired_jga_diff": paired, "claude_variant": CHOSEN_VARIANT, "hybrid_variant": CHOSEN_HYBRID, "dev_tuning": dev,
           "model": "claude-haiku-5-5", "new_methods": {mid: {k: v for k, v in c.items() if k != "label"} for mid, c in NEW_METHODS.items()},
           "best_method": max((x for x in out_methods if x["source"] == "claude"), key=lambda x: x["jga"])["id"]}
    OUT.write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    return res


def devrow(split: str, cfg: dict, name: str | None, desc: str | None, subset: str = "all") -> dict:
    """Score one configuration (from cache) with all metrics; with --log, append/replace a row in dev_tuning.json.
    subset="val": only the DEV dialogues outside the few-shot pool (the fair comparison set for few-shot variants)."""
    turns = turns_list(split)
    if subset == "val":
        pool = set(fewshot_split()[0])
        turns = [t for t in turns if t["dialogue_id"] not in pool]
    rules = rules_preds(turns)
    preds, meta = (rules, None) if cfg["model"] == "rules" else method_preds(cfg, split, turns, rules)
    missing = sum(v is None for v in preds.values())
    r = metrics(turns, preds)
    row = {"name": name, "description": desc, "jga": round(r["jga"], 4), "jga_ci": [round(x, 4) for x in r["jga_ci"]],
           "slot_acc": round(r["slot_acc"], 4), "overfill_rate": round(r["overfill_rate"], 4),
           "slot_f1": round(r["slot_f1"], 4), "final_state_acc": round(r["final_state_acc"], 4),
           "jga_no_type": round(r["jga_no_type"], 4), "missing": missing, "subset": subset, "n_turns": len(turns),
           "cost_usd": round(sum(v["cost_usd"] for v in meta.values() if v), 4) if meta else 0.0}
    print(f"{split} {name or cfg}: JGA {row['jga']:.3f} {row['jga_ci']} slot {row['slot_acc']:.3f} F1 {row['slot_f1']:.3f}"
          f" final {row['final_state_acc']:.3f} noType {row['jga_no_type']:.3f} overfill {row['overfill_rate']:.3f}"
          f" missing {missing} cost ${row['cost_usd']}")
    if name and split == "dev":
        log = json.loads(DEV_LOG.read_text(encoding="utf-8"))
        log["rows"] = [x for x in log["rows"] if x["name"] != name] + [row]
        log.setdefault("fewshot", {"pool_dialogues": fewshot_split()[0], "rule": "DEV dialogues sorted by id, every 3rd "
                       "(offset 0) is the few-shot example pool; rows with subset=val are scored on the other DEV dialogues only"})
        DEV_LOG.write_text(json.dumps(log, ensure_ascii=False, indent=1), encoding="utf-8")
    return row


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["run", "score", "build", "devrow"])
    ap.add_argument("--split", default="dev")
    ap.add_argument("--variant", default=CHOSEN_VARIANT)
    ap.add_argument("--hybrid", action="store_true")
    ap.add_argument("--hybrid-variant", default=None)
    ap.add_argument("--limit", type=int, default=None)
    ap.add_argument("--concurrency", type=int, default=12)
    ap.add_argument("--model", default="haiku", choices=["haiku", "sonnet", "opus", "rules"])
    ap.add_argument("--routed", action="store_true")
    ap.add_argument("--subset", default="all", choices=["all", "val"])
    ap.add_argument("--log", nargs=2, default=None, metavar=("NAME", "DESCRIPTION"))
    a = ap.parse_args()
    if a.cmd == "run":
        print(asyncio.run(run(a.split, a.variant, a.hybrid, a.limit, a.concurrency, a.model)))
    elif a.cmd == "devrow":
        devrow(a.split, {"model": a.model, "variant": a.variant, "hybrid": a.hybrid, "routed": a.routed},
               *(a.log or (None, None)), a.subset)
    elif a.cmd == "score":
        print_score(score(a.split, a.variant, a.hybrid_variant))
    else:
        res = build()
        for mm in res["methods"]:
            print(mm["id"], mm["jga"], mm["jga_ci"], mm["slot_acc"], mm["overfill_rate"], mm["latency_ms_median"], mm["cost_usd"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
