"""Idempotent seeding: `python -m scripts.seed` (from backend/). Regenerates data only if the DB is missing/empty."""
from __future__ import annotations

from pathlib import Path

from sqlalchemy import inspect, text

from app.config import settings


def db_ready() -> bool:
    p = Path(settings.db_path)
    if not p.exists() or p.stat().st_size == 0:
        return False
    from app.db import engine
    try:
        if "conversation" not in inspect(engine).get_table_names():
            return False
        with engine.connect() as c:
            return c.execute(text("select count(*) from conversation")).scalar() >= 300
    except Exception:
        return False


def main(force: bool = False) -> None:
    if db_ready() and not force:
        print("seed: data/travolgo.db already populated, nothing to do")
        return
    from scripts import gen_data
    _, convs, _, _ = gen_data.write_all()
    gen_data.print_stats(convs)


if __name__ == "__main__":
    import sys
    main(force="--force" in sys.argv)
