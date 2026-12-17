from datetime import datetime
from app.models import Message
from app.services.autopsy import finalize, verify_quote
from scripts.eval import compute_report, confusion_matrix, macro_f1
from app.schemas import ROOT_CAUSES


def msgs(*texts):
    return [Message(conv_id=1, idx=i, sender="customer" if i % 2 == 0 else "bot", text=t, ts=datetime(2026, 1, 1))
            for i, t in enumerate(texts)]


M = msgs("Hi, need a room", "Hotel X is 1450 MAD per night", "That's way over what I wanted", "ok bye")
RAW = dict(drop_turn=3, root_cause="price_too_high", evidence_quote="way over what I wanted", lost_revenue_mad=999,
           recoverability=72, summary="s", reasoning_steps=["a"])


def test_quote_verbatim():
    out = finalize(RAW, M, 4350)
    assert out["quote_verified"] is True and out["evidence_quote"] == "way over what I wanted"


def test_quote_case_whitespace_tolerated():
    assert verify_quote("WAY  over what i wanted", M)[1] is True


def test_quote_fuzzy_fallback():
    q, ok = verify_quote("That is way over what I wanted!!", M)
    assert ok is False and q == "That's way over what I wanted"


def test_quote_hopeless():
    q, ok = verify_quote("completely invented sentence about pools", M)
    assert ok is False


def test_drop_turn_clamped_and_revenue_recomputed():
    out = finalize({**RAW, "drop_turn": 99, "recoverability": 140}, M, 4350)
    assert out["drop_turn"] == 3 and out["recoverability"] == 100
    assert out["lost_revenue_mad"] == 4350 and out["model_lost_mad"] == 999
    assert finalize({**RAW, "drop_turn": -3}, M, 10)["drop_turn"] == 0


def test_macro_f1_and_confusion():
    yt = ["price_too_high", "price_too_high", "missing_info"]
    yp = ["price_too_high", "missing_info", "missing_info"]
    # price: P=1 R=.5 F=.667 ; missing: P=.5 R=1 F=.667
    assert abs(macro_f1(yt, yp, ROOT_CAUSES) - 2 / 3) < 1e-9
    c = confusion_matrix(yt, yp + [], ROOT_CAUSES)
    assert c["price_too_high"]["missing_info"] == 1 and c["missing_info"]["missing_info"] == 1


def row(**kw):
    base = dict(gt_abandoned=True, gt_reason="price_too_high", gt_drop_turn=5, gt_lost=1000, language="en",
                tri_abandoned=True, tri_language="en", root_cause="price_too_high", drop_turn=5, model_lost=1000)
    return {**base, **kw}


def test_compute_report():
    rep = compute_report([row(), row(drop_turn=6, model_lost=1200, root_cause="missing_info"),
                          row(tri_abandoned=False, root_cause=None, drop_turn=None, model_lost=None),
                          row(gt_abandoned=False, gt_reason=None, gt_drop_turn=None, gt_lost=0, tri_abandoned=False,
                              root_cause=None, drop_turn=None, model_lost=None)])
    assert rep.n == 4 and rep.triage_abandoned_acc == 0.75
    assert rep.root_cause_acc == round(1 / 3, 4)           # 3 gt-abandoned, one right
    assert rep.drop_turn_exact == round(1 / 3, 4) and rep.drop_turn_within1 == round(2 / 3, 4)
    assert rep.revenue_mae_mad == 100.0                     # (0 + 200) / 2
    assert rep.confusion["price_too_high"]["none"] == 1
