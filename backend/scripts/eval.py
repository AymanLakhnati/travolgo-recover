"""Compare pipeline output to ground truth -> data/eval.json (schemas.EvalReport) + readable table.

  python -m scripts.eval
Ground truth is used ONLY here."""
from __future__ import annotations
import json, sys
from sqlmodel import Session, select
from app.config import ROOT
from app.db import engine
from app.llm.service import llm
from app.models import Autopsy, Conversation, Triage
from app.schemas import ROOT_CAUSES, EvalReport

OUT = ROOT / "data" / "eval.json"
NONE = "none"   # predicted label when the pipeline produced no autopsy


def confusion_matrix(y_true: list[str], y_pred: list[str], labels: list[str]) -> dict[str, dict[str, int]]:
    cols = labels + [NONE]
    m = {t: {p: 0 for p in cols} for t in labels}
    for t, p in zip(y_true, y_pred):
        if t in m:
            m[t][p if p in cols else NONE] += 1
    return m


def macro_f1(y_true: list[str], y_pred: list[str], labels: list[str]) -> float:
    """Macro-F1 over labels that appear in truth or prediction (absent-everywhere classes are skipped)."""
    f1s = []
    for l in labels:
        tp = sum(1 for t, p in zip(y_true, y_pred) if t == l and p == l)
        fp = sum(1 for t, p in zip(y_true, y_pred) if t != l and p == l)
        fn = sum(1 for t, p in zip(y_true, y_pred) if t == l and p != l)
        if tp + fp + fn == 0:
            continue
        pr = tp / (tp + fp) if tp + fp else 0.0
        rc = tp / (tp + fn) if tp + fn else 0.0
        f1s.append(2 * pr * rc / (pr + rc) if pr + rc else 0.0)
    return sum(f1s) / len(f1s) if f1s else 0.0


def frac(num: int, den: int) -> float:
    return round(num / den, 4) if den else 0.0


def compute_report(rows: list[dict]) -> EvalReport:
    """rows: one per real conversation: {gt_abandoned, gt_reason, gt_drop_turn, gt_lost, language,
    tri_abandoned|None, tri_language|None, root_cause|None, drop_turn|None, model_lost|None}"""
    n = len(rows)
    tri_ab = sum(1 for r in rows if r["tri_abandoned"] is not None and r["tri_abandoned"] == r["gt_abandoned"])
    tri_lang = sum(1 for r in rows if r["tri_language"] == r["language"])
    gt_ab = [r for r in rows if r["gt_abandoned"]]
    yt = [r["gt_reason"] for r in gt_ab]
    yp = [r["root_cause"] or NONE for r in gt_ab]
    rc_ok = sum(1 for a, b in zip(yt, yp) if a == b)
    exact = sum(1 for r in gt_ab if r["drop_turn"] is not None and r["drop_turn"] == r["gt_drop_turn"])
    w1 = sum(1 for r in gt_ab if r["drop_turn"] is not None and r["gt_drop_turn"] is not None
             and abs(r["drop_turn"] - r["gt_drop_turn"]) <= 1)
    errs = [abs(r["model_lost"] - r["gt_lost"]) for r in gt_ab if r["model_lost"] is not None]
    return EvalReport(
        n=n, triage_abandoned_acc=frac(tri_ab, n), triage_language_acc=frac(tri_lang, n),
        root_cause_acc=frac(rc_ok, len(gt_ab)), root_cause_macro_f1=round(macro_f1(yt, yp, ROOT_CAUSES), 4),
        drop_turn_exact=frac(exact, len(gt_ab)), drop_turn_within1=frac(w1, len(gt_ab)),
        revenue_mae_mad=round(sum(errs) / len(errs), 1) if errs else 0.0,
        confusion=confusion_matrix(yt, yp, ROOT_CAUSES), source="model",
        note=(f"{len(gt_ab)} ground-truth-abandoned chats; chats triaged as booked count as misses. Revenue MAE is the model's "
              "own raw estimate vs ground truth (the stored figure is recomputed deterministically, MAE 0). "
              "Synthetic data: measures the pipeline on this distribution, not production."),
    )


def load_rows() -> list[dict]:
    rows = []
    with Session(engine) as s:
        convs = s.exec(select(Conversation).where(Conversation.is_live == False, Conversation.dataset == "synthetic").order_by(Conversation.id)).all()  # noqa: E712
        tri = {t.conv_id: t for t in s.exec(select(Triage)).all()}
        aut = {a.conv_id: a for a in s.exec(select(Autopsy)).all()}
        for c in convs:
            t, a = tri.get(c.id), aut.get(c.id)
            model_lost = None
            if a is not None:
                model_lost = a.lost_revenue_mad
                if llm.has_cached("autopsy", str(c.id)):
                    model_lost = int(llm.load_cached("autopsy", str(c.id)).data.get("lost_revenue_mad", model_lost))
            rows.append(dict(gt_abandoned=c.gt_abandoned, gt_reason=c.gt_reason, gt_drop_turn=c.gt_drop_turn, gt_lost=c.gt_lost_mad,
                             language=c.language, tri_abandoned=t.abandoned if t else None, tri_language=t.language if t else None,
                             root_cause=a.root_cause if a else None, drop_turn=a.drop_turn if a else None, model_lost=model_lost))
    return rows


def print_report(rep: EvalReport) -> None:
    print(f"\n=== TravolGo Recover eval (n={rep.n}) ===")
    for k in ("triage_abandoned_acc", "triage_language_acc", "root_cause_acc", "root_cause_macro_f1",
              "drop_turn_exact", "drop_turn_within1"):
        print(f"{k:24s} {getattr(rep, k):7.1%}")
    print(f"{'revenue_mae_mad':24s} {rep.revenue_mae_mad:7.1f} MAD")
    cols = ROOT_CAUSES + [NONE]
    print("\nConfusion (rows = ground truth, cols = predicted):")
    print(f"{'':38s}" + "".join(f"{c[:6]:>7s}" for c in cols))
    for t, row in rep.confusion.items():
        print(f"{t:38s}" + "".join(f"{row.get(c, 0):7d}" for c in cols))


def main() -> int:
    rep = compute_report(load_rows())
    d = rep.model_dump()
    if OUT.exists():                                   # keep the hard set (written by scripts.hard_set)
        prev = json.loads(OUT.read_text(encoding="utf-8"))
        if prev.get("hybrid"):                         # keep the Claude + rules eval (written by scripts.hybrid_eval)
            d["hybrid"] = prev["hybrid"]
        old = prev.get("hard_set")
        if old:
            d["hard_set"] = old
    OUT.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")
    print_report(rep)
    print("\nwrote", OUT)
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
