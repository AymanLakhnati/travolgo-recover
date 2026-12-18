"""Import the 132 hotel-only MultiWOZ 2.2 dialogues (61 dev + 71 test) as a second dataset, then triage + autopsy them.

  python -m scripts.import_multiwoz            # import (idempotent) + triage all + hybrid autopsy of the not-booked
  python -m scripts.import_multiwoz --no-llm   # import only

* Rows get dataset="multiwoz", city "Cambridge", language "en", ids 5001.. (test first, then dev), persona
  "multiwoz <split> <dialogue_id>". Messages: USER -> customer, SYSTEM -> bot. MultiWOZ has no timestamps, so
  started_at is a placeholder and messages are one minute apart.
* Dialogues are rebuilt from the last user turn's history in data/dst/*.jsonl: the system's final reply is missing.
* Booked / not booked: app/dst/outcome.py (system confirmation with a reference code, else booking details given,
  else info only). gt_abandoned = not booked. gt_reason stays null: MultiWOZ has no root-cause label.
* Revenue: MultiWOZ has no prices. We use a clearly labelled ASSUMPTION (revenue_basis "assumed" in the API):
  nightly rate by the user's price range cheap/moderate/expensive = 60/100/160 GBP (rough public Cambridge
  averages; moderate when no range was given), converted at 4.65 AED per GBP (app/currency.py), x nights (gold
  bookstay, else 1), one room. All money is in UAE dirhams (AED); DB field names ending in _mad are historical.
* Triage (Haiku) runs on all 132 so its abandoned verdict can be compared with the text-derived label; the hybrid
  autopsy (Opus + rule evidence, task `autopsy_hybrid`) runs on the not-booked ones. Cache keys: mwoz_<dialogue_id>.
"""
from __future__ import annotations
import argparse, asyncio, json, sys, time
from collections import Counter
from datetime import datetime, timedelta
from sqlmodel import Session, select, delete
from app.config import ROOT
from app.db import engine, init_db
from app.dst.data import reconstruct
from app.dst.outcome import derive
from app.llm.service import CacheMiss, llm
from app.models import Autopsy, Conversation, Message, Triage, WinbackDraft
from app.services import autopsy as A, triage as T

OUT = ROOT / "data" / "multiwoz_import.json"
DATASET = "multiwoz"
FIRST_ID = 5001          # live demo chats start at 1000 (services/live.py LIVE_BASE_ID); keep clear of them
from app.currency import AED_PER_GBP, GBP_NIGHTLY
ASSUMPTION = ("MultiWOZ has no prices. Assumed nightly rate by the user's price range: cheap 60, moderate 100, "
              "expensive 160 GBP (rough public Cambridge averages; moderate when no range was given), converted at "
              f"{AED_PER_GBP} AED per GBP, x nights (the user's stated stay, else 1), one room.")
T0 = datetime(2026, 11, 2, 9, 0)


def cache_key(dialogue_id: str) -> str:
    return "mwoz_" + dialogue_id.removesuffix(".json")


def assumed_rate(gold: dict) -> tuple[str, int]:
    pr = (gold.get("hotel-pricerange") or ["moderate"])[0]
    pr = pr if pr in GBP_NIGHTLY else "moderate"
    return pr, int(round(GBP_NIGHTLY[pr] * AED_PER_GBP))


def nights_of(gold: dict) -> int:
    try:
        return max(1, int((gold.get("hotel-bookstay") or ["1"])[0]))
    except ValueError:
        return 1


def plan() -> list[dict]:
    rows = []
    for split in ("test", "dev"):
        for d in sorted(reconstruct(split), key=lambda d: d["dialogue_id"]):
            o = derive(d["utterances"], d["last_gold"])
            pr, mad = assumed_rate(d["last_gold"])
            rows.append({**d, "outcome": o, "pricerange_assumed": pr, "nightly_mad": mad,
                         "nights": nights_of(d["last_gold"]),
                         "people": int((d["last_gold"].get("hotel-bookpeople") or ["0"])[0] or 0)})
    for i, r in enumerate(rows):
        r["conv_id"] = FIRST_ID + i
    return rows


def import_rows(rows: list[dict]) -> None:
    init_db()
    with Session(engine) as s:
        old = [c.id for c in s.exec(select(Conversation).where(Conversation.dataset == DATASET)).all()]
        ids = set(old) | {r["conv_id"] for r in rows}
        clash = s.exec(select(Conversation).where(Conversation.id.in_(ids), Conversation.dataset != DATASET)).all()
        if clash:
            raise SystemExit(f"id clash with non-multiwoz rows: {[c.id for c in clash][:5]}")
        for model in (Message, Triage, Autopsy, WinbackDraft):
            s.exec(delete(model).where(model.conv_id.in_(ids)))
        s.exec(delete(Conversation).where(Conversation.id.in_(ids)))
        s.commit()
        for i, r in enumerate(rows):
            start = T0 + timedelta(hours=7 * i)
            booked = r["outcome"]["booked"]
            n_msgs = len(r["utterances"])
            lost = 0 if booked else r["nightly_mad"] * r["nights"]
            s.add(Conversation(id=r["conv_id"], city="Cambridge", language="en",
                               persona=f"multiwoz {r['split']} {r['dialogue_id']}", started_at=start, hotel_id=None,
                               nights=r["nights"], rooms=1, quoted_nightly_mad=r["nightly_mad"],
                               gt_abandoned=not booked, gt_drop_turn=None if booked else n_msgs - 1, gt_reason=None,
                               gt_lost_mad=lost, is_live=False, dataset=DATASET))
            for j, u in enumerate(r["utterances"]):
                s.add(Message(conv_id=r["conv_id"], idx=j, sender="customer" if u["speaker"] == "USER" else "bot",
                              text=u["text"], ts=start + timedelta(minutes=j)))
        s.commit()


def messages_of(conv_id: int) -> list[Message]:
    with Session(engine) as s:
        return list(s.exec(select(Message).where(Message.conv_id == conv_id).order_by(Message.idx)).all())


async def run_llm(rows: list[dict], conc: int) -> dict:
    spend = {"usd": 0.0, "calls": 0}
    sem_h, sem_o = asyncio.Semaphore(conc * 2), asyncio.Semaphore(conc)

    def note(task: str, key: str, before: bool) -> None:
        if not before and llm.has_cached(task, key):
            d = json.loads(llm._path(task, key).read_text(encoding="utf-8"))
            spend["usd"] += d.get("cost_usd", 0.0)
            spend["calls"] += 1

    async def tri(r):
        key = cache_key(r["dialogue_id"])
        async with sem_h:
            before = llm.has_cached("triage", key)
            try:
                data, _ = await T.run_triage(key, messages_of(r["conv_id"]))
            except CacheMiss:
                return
            note("triage", key, before)
        with Session(engine) as s:
            T.save_triage(s, r["conv_id"], data)
        r["triage"] = data

    async def aut(r):
        key = cache_key(r["dialogue_id"])
        msgs = messages_of(r["conv_id"])
        async with sem_o:
            before = llm.has_cached(A.HYBRID_TASK, key)
            for attempt in range(2):
                try:
                    raw, _ = await A.run_autopsy(key, msgs, rule_evidence=True, use_cache=attempt == 0)
                    if raw is None:
                        raise ValueError("empty autopsy")
                    break
                except CacheMiss:
                    return
                except Exception as e:  # noqa: BLE001
                    if attempt == 1:
                        print("autopsy failed", r["dialogue_id"], repr(e)[:200], file=sys.stderr)
                        return
            note(A.HYBRID_TASK, key, before)
        fin = A.finalize(raw, msgs, r["nightly_mad"] * r["nights"])
        with Session(engine) as s:
            A.save_autopsy(s, r["conv_id"], fin)
        r["autopsy"] = {k: fin[k] for k in ("root_cause", "recoverability", "evidence_quote", "quote_verified", "summary", "drop_turn")}

    t0 = time.time()
    await asyncio.gather(*(tri(r) for r in rows))
    await asyncio.gather(*(aut(r) for r in rows if not r["outcome"]["booked"]))
    spend["seconds"] = round(time.time() - t0, 1)
    spend["usd"] = round(spend["usd"], 4)
    return spend


def report(rows: list[dict], spend: dict | None) -> dict:
    cats = Counter(r["outcome"]["category"] for r in rows)
    tri = [r for r in rows if r.get("triage")]
    agree = sum(r["triage"]["abandoned"] == (not r["outcome"]["booked"]) for r in tri)
    disagree = [{"dialogue_id": r["dialogue_id"], "derived": r["outcome"]["category"], "triage_abandoned": r["triage"]["abandoned"]}
                for r in tri if r["triage"]["abandoned"] == r["outcome"]["booked"]]
    aut = [r for r in rows if r.get("autopsy")]
    rc_all = Counter(r["autopsy"]["root_cause"] for r in aut)
    rc_by = {c: dict(Counter(r["autopsy"]["root_cause"] for r in aut if r["outcome"]["category"] == c).most_common())
             for c in ("info_only", "booking_not_completed")}
    out = {
        "dataset": "MultiWOZ 2.2 hotel-only dialogues (dev 61 + test 71), MIT licence, https://github.com/budzianowski/multiwoz",
        "n_dialogues": len(rows), "by_split": dict(Counter(r["split"] for r in rows)),
        "outcome_counts": dict(cats), "n_booked": cats["booked"], "n_not_booked": len(rows) - cats["booked"],
        "derivation": derive.__module__ + " (see its docstring): booked = a SYSTEM turn confirms with a reference code or an explicit confirmation phrase; else booking_not_completed if the user gave booking details (gold bookday/bookpeople/bookstay); else info_only. The final system reply after the last user turn is not in the source files.",
        "revenue_basis": "assumed", "revenue_assumption": ASSUMPTION,
        "triage": {"n": len(tri), "abandoned_agrees_with_derived_label": agree,
                   "agreement": round(agree / len(tri), 4) if tri else None, "disagreements": disagree},
        "autopsy": {"n": len(aut), "task": A.HYBRID_TASK, "root_causes": dict(rc_all.most_common()), "by_category": rc_by,
                    "quotes_verified": sum(bool(r["autopsy"]["quote_verified"]) for r in aut),
                    "mean_recoverability": round(sum(r["autopsy"]["recoverability"] for r in aut) / len(aut), 1) if aut else None,
                    "note": "The taxonomy was designed for TravolGo's WhatsApp bot and has no 'only wanted information' class, so info-only MultiWOZ dialogues are forced into one of the 8 causes; read the by_category split."},
        "spend_this_run": spend,
        "dialogues": [{"conv_id": r["conv_id"], "dialogue_id": r["dialogue_id"], "split": r["split"],
                       "category": r["outcome"]["category"], "evidence": r["outcome"]["evidence"],
                       "confirm_text": r["outcome"]["confirm_text"], "pricerange_assumed": r["pricerange_assumed"],
                       "nights": r["nights"], "nightly_aed_assumed": r["nightly_mad"],
                       "triage_abandoned": r.get("triage", {}).get("abandoned"),
                       "root_cause": r.get("autopsy", {}).get("root_cause"),
                       "recoverability": r.get("autopsy", {}).get("recoverability")} for r in rows],
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-llm", action="store_true")
    ap.add_argument("--concurrency", type=int, default=6)
    a = ap.parse_args()
    rows = plan()
    import_rows(rows)
    print(f"imported {len(rows)} dialogues as dataset={DATASET} (ids {rows[0]['conv_id']}..{rows[-1]['conv_id']})")
    spend = None if a.no_llm else asyncio.run(run_llm(rows, a.concurrency))
    out = report(rows, spend)
    print(json.dumps({k: out[k] for k in ("outcome_counts", "triage", "autopsy", "spend_this_run")}, indent=1)[:3000])
    return 0


if __name__ == "__main__":
    sys.exit(main())
