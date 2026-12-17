import json
from app.config import ROOT, settings
from app.llm.service import llm
from app.schemas import EvalReport, ROOT_CAUSES


def test_hard_set_shape_and_labels():
    d = json.loads((ROOT / "data" / "hard_set.json").read_text(encoding="utf-8"))
    assert len(d) == 40
    assert sum(1 for x in d if not x["gt_abandoned"]) == 6
    assert all(x["gt_reason"] in ROOT_CAUSES for x in d if x["gt_abandoned"])
    assert all(x["gt_drop_turn"] == len(x["messages"]) - 1 for x in d)
    assert sum(1 for x in d if x.get("secondary")) >= 15          # competing reasons present


def test_eval_json_has_hard_set_and_validates():
    ev = EvalReport(**json.loads((ROOT / "data" / "eval.json").read_text(encoding="utf-8")))
    assert ev.hard_set and ev.hard_set["n"] == 40 and "misses" in ev.hard_set
    assert 0.0 <= ev.hard_set["root_cause_acc"] <= 1.0


def test_hard_set_outputs_replayable_in_demo_mode(monkeypatch):
    monkeypatch.setattr(settings, "demo_mode", True)
    monkeypatch.setattr(settings, "anthropic_api_key", "")
    for i in (1, 20, 40):
        assert llm.load_cached("triage", f"hard_{i:02d}").data is not None
    assert llm.load_cached("autopsy", "hard_01").data["root_cause"] in ROOT_CAUSES
