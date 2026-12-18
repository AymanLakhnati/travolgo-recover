"""One-off, idempotent: move the real MultiWOZ dataset's money from MAD to UAE dirhams (AED).

  cd backend && ../.venv/Scripts/python -m scripts.convert_to_aed

The product now serves only the real MultiWOZ 2.2 hotel dialogues (ids 5001-5132). Their value at stake was an
assumed GBP nightly rate converted at 12.5 MAD/GBP (750 / 1250 / 2000 MAD). It becomes 4.65 AED/GBP
(279 / 465 / 744 AED, app/currency.py). What changes:

* conversation.quoted_nightly_mad / gt_lost_mad for dataset="multiwoz" (values are AED; column names are historical)
* autopsy.lost_revenue_mad = nightly x nights for those chats; "MAD" -> "AED" in their summaries / reasoning steps
* cache/llm/autopsy_hybrid/mwoz_*.json and cache/llm/triage/mwoz_*.json: "MAD" -> "AED" in the replayed text
  (cache keys are file names = dialogue ids, so replay still hits)
* data/multiwoz_import.json: revenue assumption + nightly_aed_assumed

Idempotent: rows are only converted when they still hold a MAD rate; a marker file records the run.
The synthetic dataset is left untouched (it is no longer served by the product).
"""
from __future__ import annotations
import json, os, re, shutil, sys, tempfile
from pathlib import Path
from sqlmodel import Session, select
from app.config import ROOT, settings
from app.currency import AED_NIGHTLY, AED_PER_GBP, GBP_NIGHTLY
from app.db import engine
from app.models import Autopsy, Conversation

MARKER = ROOT / "data" / ".aed_converted"
BACKUP = Path(os.environ.get("AED_BACKUP", Path(tempfile.gettempdir()) / "travolgo.pre-aed.db"))   # DB copy taken before the first run
MAD_RATE = {int(round(v * 12.5)): k for k, v in GBP_NIGHTLY.items()}     # 750 / 1250 / 2000 -> price range
_MAD = re.compile(r"\bMAD\b")


def _aed_text(s: str) -> str:
    return _MAD.sub("AED", s)


def convert_db() -> dict:
    n_conv = n_aut = 0
    with Session(engine) as s:
        convs = s.exec(select(Conversation).where(Conversation.dataset == "multiwoz")).all()
        for c in convs:
            if c.quoted_nightly_mad in MAD_RATE:
                c.quoted_nightly_mad = AED_NIGHTLY[MAD_RATE[c.quoted_nightly_mad]]
                n_conv += 1
            c.gt_lost_mad = c.quoted_nightly_mad * c.nights * c.rooms if c.gt_abandoned else 0
            s.add(c)
            a = s.get(Autopsy, c.id)
            if a:
                lost = c.quoted_nightly_mad * c.nights * c.rooms
                summ, steps = _aed_text(a.summary or ""), [_aed_text(x) for x in (a.reasoning_steps or [])]
                if a.lost_revenue_mad != lost or summ != a.summary or steps != a.reasoning_steps:
                    a.lost_revenue_mad, a.summary, a.reasoning_steps = lost, summ, steps
                    s.add(a)
                    n_aut += 1
        s.commit()
    return {"conversations": n_conv, "autopsies": n_aut}


def convert_cache() -> int:
    n = 0
    for sub in ("autopsy_hybrid", "triage"):
        for p in sorted((settings.cache_dir / sub).glob("mwoz_*.json")):
            raw = p.read_text(encoding="utf-8")
            d = json.loads(raw)
            new = json.loads(_aed_text(json.dumps(d, ensure_ascii=False)))
            if new != d:
                p.write_text(json.dumps(new, ensure_ascii=False, indent=1), encoding="utf-8")
                n += 1
    return n


def convert_report() -> bool:
    p = ROOT / "data" / "multiwoz_import.json"
    d = json.loads(p.read_text(encoding="utf-8"))
    before = json.dumps(d, sort_keys=True)
    d["revenue_assumption"] = (
        "MultiWOZ has no prices. Assumed nightly rate by the user's price range: cheap 60, moderate 100, expensive 160 GBP "
        "(rough public Cambridge averages; moderate when no range was given), converted at "
        f"{AED_PER_GBP} AED per GBP, x nights (the user's stated stay, else 1), one room.")
    for r in d.get("dialogues", []):
        if "nightly_mad_assumed" in r:
            v = r.pop("nightly_mad_assumed")
            r["nightly_aed_assumed"] = AED_NIGHTLY[MAD_RATE[v]] if v in MAD_RATE else v
    if json.dumps(d, sort_keys=True) == before:
        return False
    p.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")
    return True


def main() -> int:
    if not BACKUP.exists() and settings.db_path.exists():
        BACKUP.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(settings.db_path, BACKUP)
        print("backup:", BACKUP)
    out = {"db": convert_db(), "cache_files": convert_cache(), "report": convert_report()}
    MARKER.write_text(json.dumps({"aed_per_gbp": AED_PER_GBP, "nightly_aed": AED_NIGHTLY, "last_run": out}, indent=1),
                      encoding="utf-8")
    print(json.dumps(out))
    return 0


if __name__ == "__main__":
    sys.exit(main())
