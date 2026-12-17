"""Precompute agent C artifacts: win-back drafts, price-beat samples, bot coach. Idempotent (LLM cache).
Usage (from backend/):  ..\\.venv\\Scripts\\python -m scripts.precompute_c [--limit 25] [--only winback|price|coach] [--coach-sims 10]"""
import argparse, asyncio, json, sys, time
from sqlmodel import Session, select
from app.config import ROOT, settings
from app.db import engine, init_db
from app.models import LLMCall, WinbackDraft
from app.services import coach as C, vision as V, winback as W


async def do_winback(limit: int) -> dict:
    with Session(engine) as s:
        leads = W.lead_rows(s)[:limit]
    print(f"[winback] {len(leads)} leads")
    sem = asyncio.Semaphore(4)
    stats = {"ok": 0, "fail": 0}

    async def one(cid: int):
        async with sem:
            try:
                with Session(engine) as s:
                    gen = await W.generate(s, cid)
                    W.persist(s, cid, gen)
                stats["ok"] += 1
            except Exception as e:
                stats["fail"] += 1
                print(f"  conv {cid} failed: {type(e).__name__}: {e}")
    await asyncio.gather(*[one(c.id) for c, _ in leads])
    with Session(engine) as s:
        stats["snapshot_rows"] = W.write_snapshot(s)
    return stats


async def do_price() -> dict:
    with Session(engine) as s:
        meta = V.build_samples(s)
    out = {}
    for m in meta:
        r = await V.beat(V.sample_path(m["id"]).read_bytes(), m["id"])
        out[m["id"]] = {"extracted": r.extracted.model_dump(), "offer": r.offer and r.offer.model_dump(), "message": r.message, "beatable_at_cap": m["beatable_at_cap"]}
        print(f"[price] {m['id']}: {r.extracted.hotel} -> offer {r.offer and (r.offer.nightly_mad, r.offer.discount_pct_applied)}")
    return out


async def do_coach(n: int) -> dict:
    with Session(engine) as s:
        res = await C.run_coach(s, n_cap=n if n < 10 else None)
        out = C.build_out(s)
    res.update(before_booked=out.before_booked, after_booked=out.after_booked, n_sims=out.n_sims)
    print(f"[coach] {res}")
    return res


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=25)
    ap.add_argument("--only", choices=["winback", "price", "coach"])
    ap.add_argument("--coach-sims", type=int, default=10)
    a = ap.parse_args()
    init_db()
    t0 = time.time()
    summary = {}
    if a.only in (None, "winback"):
        summary["winback"] = await do_winback(a.limit)
    if a.only in (None, "price"):
        summary["price"] = await do_price()
    if a.only in (None, "coach"):
        summary["coach"] = await do_coach(a.coach_sims)
    with Session(engine) as s:
        summary["spend_usd_logged"] = round(sum(c.cost_usd for c in s.exec(select(LLMCall)).all()), 3)
    summary["seconds"] = round(time.time() - t0)
    print(json.dumps(summary, ensure_ascii=False, indent=1, default=str))
    if a.only is None and a.limit >= 25 and a.coach_sims >= 10:
        (ROOT / "data" / "precompute_c.done").write_text(json.dumps(summary, ensure_ascii=False, default=str), encoding="utf-8")


if __name__ == "__main__":
    asyncio.run(main())
