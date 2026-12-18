"""Booking-state lab: the ported rules baseline reproduces the assessment, metrics, cached Claude runs, API shapes."""
import json

import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.dst import baseline
from app.dst.claude import CHOSEN_HYBRID, CHOSEN_VARIANT, route_one
from app.dst.data import DST_DIR, dialogues, read_jsonl, reconstruct, turns_list
from app.dst.evidence import rules_with_evidence
from app.dst.metrics import dialogue_bootstrap, gold_absent_fill, jga_flags
from app.dst.score import evaluate
from app.llm import live as L
from app.main import app

client = TestClient(app)
TEST = turns_list("test")


def _preds(path):
    return {r["key"]: r["parsed"] for r in read_jsonl(DST_DIR / path)}


def test_splits_match_assessment_manifest():
    assert len(TEST) == 399 and len(dialogues("test")) == 71
    assert len(turns_list("dev")) == 313 and len(dialogues("dev")) == 61
    assert len(reconstruct("dev")) + len(reconstruct("test")) == 132


def test_rules_reproduce_saved_assessment_predictions():
    saved = _preds("assessment_baseline_rules.jsonl")
    assert all(baseline.predict(t["history"]) == saved[t["key"]] for t in TEST)


def test_rules_metrics_match_assessment_report():
    preds = {t["key"]: baseline.predict(t["history"]) for t in TEST}
    e = evaluate(TEST, preds)
    assert e["jga_correct"] == 196 and round(e["jga"], 6) == 0.491228          # 49.1%
    assert round(e["mean_slot_accuracy"], 5) == 0.92406                         # 92.4%
    ci = dialogue_bootstrap(TEST, jga_flags(TEST, preds))["ci95"]
    assert [round(x, 6) for x in ci] == [0.408627, 0.577119]                    # 40.9 to 57.7
    f = gold_absent_fill(TEST, preds)
    assert (f["fills"], f["absent_opportunities"]) == (99, 2077)                # 4.8%


def test_qwen_reference_run_matches_assessment():
    q = _preds("assessment_qwen_A_sampled_run1.jsonl")
    e = evaluate(TEST, q)
    assert round(e["jga"], 6) == 0.165414 and e["parse_failures"] == 12
    f = gold_absent_fill(TEST, q)
    assert (f["fills"], f["absent_opportunities"]) == (401, 2020)               # 19.9%


def test_claude_runs_are_cached_for_replay():
    from scripts.dst_eval import load_preds
    for variant, hybrid in ((CHOSEN_VARIANT, False), (CHOSEN_HYBRID, True)):
        p, meta = load_preds("test", variant, hybrid, TEST)
        assert all(v is not None for v in p.values()), (variant, hybrid)
        assert all(m["cost_usd"] > 0 for m in meta.values())


def test_results_file_recomputes_from_cache():
    from scripts.dst_eval import load_preds, metrics, routed
    res = json.loads((DST_DIR / "results_test.json").read_text(encoding="utf-8"))
    m = {x["id"]: x for x in res["methods"]}
    claude, _ = load_preds("test", CHOSEN_VARIANT, False, TEST)
    hyb, _ = load_preds("test", CHOSEN_HYBRID, True, TEST)
    rules = {t["key"]: baseline.predict(t["history"]) for t in TEST}
    assert round(metrics(TEST, claude)["jga"], 4) == m["claude"]["jga"]
    assert round(metrics(TEST, routed(rules, hyb))["jga"], 4) == m["hybrid"]["jga"]
    assert m["rules"]["jga"] == 0.4912 and m["qwen"]["jga"] == 0.1654


def test_route_one_rules_keep_numbers():
    rules = {"hotel-bookstay": "3", "hotel-area": "north"}
    claude = {"hotel-bookstay": "2", "hotel-area": "south", "hotel-bookday": "monday", "hotel-name": "allenbell"}
    assert route_one(rules, claude) == {"hotel-area": "south", "hotel-name": "allenbell", "hotel-bookday": "monday",
                                        "hotel-bookstay": "3"}
    assert route_one(rules, None) == rules


def test_rules_evidence_covers_every_predicted_slot():
    for d in list(dialogues("test").values())[:15]:
        h = d[-1]["history"]
        state, ev = rules_with_evidence(h)
        assert set(ev) == set(state)
        assert all(v.startswith("turn ") for v in ev.values())


# ------------------------------------------------------------------ API
def test_summary_shape():
    s = client.get("/api/dst/summary").json()
    assert s["split"] == "test" and s["n_turns"] == 399 and s["n_dialogues"] == 71
    assert [m["id"] for m in s["methods"]] == ["none", "rules", "qwen", "claude", "hybrid", "opus"]
    base = {"id", "label", "jga", "jga_ci", "slot_acc", "overfill_rate", "latency_ms_median", "cost_usd", "source"}
    extra = {"slot_precision", "slot_recall", "slot_f1", "final_state_acc", "final_state_acc_ci", "jga_no_type",
             "jga_no_type_ci", "model"}
    for m in s["methods"]:
        assert base <= set(m) <= base | extra
        assert 0 <= m["final_state_acc"] <= 1 and m["jga"] <= m["jga_no_type"]
        assert m["source"] in ("assessment", "claude") and len(m["jga_ci"]) == 2
        assert m["jga_ci"][0] <= m["jga"] <= m["jga_ci"][1]
    assert len(s["per_slot"]) == 10 and {"slot", "rules", "claude", "hybrid"} <= set(s["per_slot"][0])
    assert s["dataset"]["license"] == "MIT" and s["note"]


def test_dialogues_list_and_detail():
    ds = client.get("/api/dst/dialogues").json()
    assert len(ds) == 71 and sum(d["n_turns"] for d in ds) == 399
    s = client.get("/api/dst/summary").json()
    jga = {m["id"]: m["jga"] for m in s["methods"]}
    for mid in ("rules", "hybrid", "opus"):
        assert round(sum(d["correct"][mid] for d in ds) / 399, 4) == jga[mid]
    d = client.get(f"/api/dst/dialogues/{ds[0]['dialogue_id']}").json()
    assert len(d["turns"]) == ds[0]["n_turns"]
    t = d["turns"][0]
    assert t["system_before"] is None and t["user"]
    assert set(t["pred"]) == set(t["joint_ok"]) == {"none", "rules", "qwen", "claude", "hybrid", "opus"}
    assert sum(t2["joint_ok"]["rules"] for t2 in d["turns"]) == ds[0]["correct"]["rules"]
    assert client.get("/api/dst/dialogues/NOPE.json").status_code == 404


def test_extract_rules_only_in_demo_mode(monkeypatch):
    monkeypatch.setattr(settings, "demo_mode", True)
    monkeypatch.setattr(settings, "live_enabled", False)
    r = client.post("/api/dst/extract", json={"history": [
        {"speaker": "USER", "text": "I need a cheap guesthouse in the north for 3 nights from friday, 2 people"}]}).json()
    assert r["source"] == "unavailable" and r["claude"] is None and r["hybrid"] is None
    assert r["rules"] == {"hotel-area": "north", "hotel-pricerange": "cheap", "hotel-type": "guesthouse",
                          "hotel-bookday": "friday", "hotel-bookpeople": "2", "hotel-bookstay": "3"}


def test_extract_rejects_history_not_ending_with_user():
    r = client.post("/api/dst/extract", json={"history": [{"speaker": "SYSTEM", "text": "hi"}]})
    assert r.status_code == 422


def test_extract_live_path_uses_rate_limit(monkeypatch):
    monkeypatch.setattr(settings, "demo_mode", True)
    monkeypatch.setattr(settings, "live_enabled", True)
    monkeypatch.setattr(settings, "anthropic_api_key", "sk-test")
    monkeypatch.setattr(settings, "live_per_ip_hour", 0)
    L._by_ip.clear()
    r = client.post("/api/dst/extract", json={"history": [{"speaker": "USER", "text": "a hotel in the east"}]}).json()
    assert r["source"] == "unavailable" and "per hour" in r["reason"] and r["rules"] == {"hotel-area": "east"}


@pytest.mark.parametrize("path", ["/api/dst/summary", "/api/dst/dialogues"])
def test_dst_endpoints_need_no_model(monkeypatch, path):
    monkeypatch.setattr(settings, "demo_mode", True)
    monkeypatch.setattr(settings, "anthropic_api_key", "")
    assert client.get(path).status_code == 200


# ------------------------------------------------------------------ complementary metrics
def _t(key, did, tid, gold):
    return {"key": key, "dialogue_id": did, "turn_id": tid, "gold": gold}


def test_slot_prf_counts_non_empty_values():
    from app.dst.metrics import slot_prf
    turns = [_t("a", "d1", 0, {"hotel-area": ["north"], "hotel-stars": ["4"]}),
             _t("b", "d1", 2, {"hotel-area": ["north"]})]
    preds = {"a": {"hotel-area": "north", "hotel-stars": "3"},        # 1 TP, 1 wrong value
             "b": {"hotel-area": "north", "hotel-parking": "yes"}}    # 1 TP, 1 over-fill
    r = slot_prf(turns, preds)
    assert (r["tp"], r["predicted"], r["gold"]) == (2, 4, 3)
    assert r["precision"] == 0.5 and round(r["recall"], 4) == 0.6667 and round(r["f1"], 4) == 0.5714
    r = slot_prf(turns, {"a": None, "b": {}})                          # parse failure = predicts nothing
    assert (r["tp"], r["predicted"], r["precision"], r["f1"]) == (0, 0, None, 0.0)


def test_final_turn_and_no_type_flags():
    from app.dst.metrics import final_turn_flags, jga_flags_excluding
    turns = [_t("a", "d1", 0, {"hotel-type": ["hotel"]}), _t("b", "d1", 2, {"hotel-type": ["hotel"], "hotel-area": ["east"]}),
             _t("c", "d2", 0, {"hotel-area": ["west"]})]
    preds = {"a": {}, "b": {"hotel-area": "east"}, "c": {"hotel-area": "west"}}
    assert jga_flags_excluding(turns, preds) == {"a": 1.0, "b": 1.0, "c": 1.0}     # only type is wrong
    assert jga_flags(turns, preds) == {"a": 0.0, "b": 0.0, "c": 1.0}
    last, flags = final_turn_flags(turns, preds)
    assert [t["key"] for t in last] == ["b", "c"] and flags == {"b": 0.0, "c": 1.0}


def test_results_file_new_metrics_recompute():
    from app.dst.metrics import complementary
    from scripts.dst_eval import NEW_METHODS, method_preds
    res = json.loads((DST_DIR / "results_test.json").read_text(encoding="utf-8"))
    m = {x["id"]: x for x in res["methods"]}
    rules = {t["key"]: baseline.predict(t["history"]) for t in TEST}
    c = complementary(TEST, rules)
    assert round(c["slot_f1"], 4) == m["rules"]["slot_f1"] and round(c["final_state_acc"], 4) == m["rules"]["final_state_acc"]
    assert c["final_state_n"] == 71
    opus, _ = method_preds(NEW_METHODS["opus"], "test", TEST, rules)
    assert all(v is not None for v in opus.values())
    assert round(evaluate(TEST, opus)["jga"], 4) == m["opus"]["jga"]
