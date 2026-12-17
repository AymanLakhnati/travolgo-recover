import pytest
from pydantic import ValidationError
from app.schemas import AutopsyOut, TriageOut, EvalReport, Overview, ROOT_CAUSES
from app.llm.service import strict_schema

SAMPLE = dict(drop_turn=4, root_cause="price_too_high", evidence_quote="too expensive", lost_revenue_mad=4350,
              recoverability=72, summary="Price objection ignored.", reasoning_steps=["a", "b", "c", "d"])


def test_autopsy_valid():
    assert AutopsyOut(**SAMPLE).root_cause == "price_too_high"


def test_autopsy_rejects_unknown_cause():
    with pytest.raises(ValidationError):
        AutopsyOut(**{**SAMPLE, "root_cause": "bad_weather"})


def test_triage_valid_and_language_enum():
    assert TriageOut(abandoned=True, language="arabizi", intent="x", budget_mad=None).language == "arabizi"
    with pytest.raises(ValidationError):
        TriageOut(abandoned=True, language="klingon", intent="x")


def test_strict_schema_closed_objects():
    s = strict_schema(AutopsyOut)
    assert s["additionalProperties"] is False
    assert set(s["required"]) == set(AutopsyOut.model_fields)
    assert s["properties"]["root_cause"]["enum"] == ROOT_CAUSES


def test_eval_report_roundtrip():
    r = EvalReport(n=1, triage_abandoned_acc=1, triage_language_acc=1, root_cause_acc=1, root_cause_macro_f1=1,
                   drop_turn_exact=1, drop_turn_within1=1, revenue_mae_mad=0, confusion={})
    assert EvalReport(**r.model_dump()).n == 1
