"""Precompute the three agent features on the REAL MultiWOZ 2.2 Cambridge dialogues (win-back drafts, bot coach, price-beat
samples). Idempotent: every model call goes through app.llm.service and is cached under keys prefixed mwoz_.
Usage (from backend/, DEMO_MODE=0):  ../.venv/Scripts/python -m scripts.precompute_mwoz [--only winback|coach|price]
                                      [--limit 40] [--coach-sims 10] [--coach-iters 1]"""
import argparse, asyncio, json, time
from sqlmodel import Session, select
from app.db import engine, init_db
from app.models import LLMCall
from app.services import coach as C, vision as V, winback as W


def spend_since(t0) -> float:
    with Session(engine) as s:
        return round(sum(r.cost_usd for r in s.exec(select(LLMCall).where(LLMCall.ts >= t0)).all()), 4)


async def do_winback(limit: int) -> dict:
    with Session(engine) as s:
        leads = [c.id for c, _ in W.mwoz_leads(s)[:limit]]
    print(f"[winback] {len(leads)} real leads")
    sem = asyncio.Semaphore(5)
    stats = {"ok": 0, "fail": 0}

    async def one(cid: int):
        async with sem:
            try:
                with Session(engine) as s:
                    W.persist(s, cid, await W.generate(s, cid))
                stats["ok"] += 1
            except Exception as e:  # noqa: BLE001
                stats["fail"] += 1
                print(f"  conv {cid} failed: {type(e).__name__}: {e}")
    await asyncio.gather(*[one(c) for c in leads])
    with Session(engine) as s:
        stats["snapshot_rows"] = W.write_snapshot(s)
    return stats


async def do_price() -> dict:
    with Session(engine) as s:
        meta = V.build_samples(s)
    out = {}
    for m in meta:
        r = await V.beat(V.sample_path(m["id"]).read_bytes(), m["id"])
        out[m["id"]] = {"extracted": r.extracted.model_dump(), "offer": r.offer.model_dump() if r.offer else None, "message": r.message}
    return out


async def do_coach(n_sims: int, iters: int) -> dict:
    with Session(engine) as s:
        return await C.run_coach_mwoz(s, max_iters=iters, n_sims=n_sims)


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default=None)
    ap.add_argument("--limit", type=int, default=40)
    ap.add_argument("--coach-sims", type=int, default=10)
    ap.add_argument("--coach-iters", type=int, default=1)
    a = ap.parse_args()
    init_db()
    from datetime import datetime
    t0 = datetime.utcnow()
    res = {}
    if a.only in (None, "winback"):
        res["winback"] = await do_winback(a.limit)
    if a.only in (None, "price"):
        res["price"] = await do_price()
    if a.only in (None, "coach"):
        res["coach"] = await do_coach(a.coach_sims, a.coach_iters)
    res["spend_usd"] = spend_since(t0)
    print(json.dumps(res, ensure_ascii=False, indent=1, default=str))


if __name__ == "__main__":
    asyncio.run(main())
