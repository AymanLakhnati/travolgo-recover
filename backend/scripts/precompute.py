"""Precompute triage (Haiku) + autopsy (Opus) for all conversations and the live scenarios.

  python -m scripts.precompute --sync                # real bulk run (idempotent, cached)
  python -m scripts.precompute --limit 5 --sync
  python -m scripts.precompute --batch --limit 6     # Message Batches API path (50% cost, slower)
  python -m scripts.precompute --only autopsy --force
"""
from __future__ import annotations
import argparse, asyncio, sys, time
from pathlib import Path
from sqlmodel import Session, select, func
from app.config import settings, ROOT
from app.db import engine, init_db
from app.llm.service import llm
from app.models import Autopsy, Conversation, LLMCall, Message, Triage
from app.services import autopsy as A, triage as T
from app.services.live import load_scenarios, scenario_messages

DONE = ROOT / "data" / "precompute_b.done"


def targets(limit: int | None):
    """[(key, conv_id|None, messages, conv|scenario)] real convs first, then live scenarios."""
    out = []
    with Session(engine) as s:
        convs = s.exec(select(Conversation).where(Conversation.is_live == False, Conversation.dataset == "synthetic").order_by(Conversation.id)).all()  # noqa: E712
        if limit:
            convs = convs[:limit]
        for c in convs:
            msgs = s.exec(select(Message).where(Message.conv_id == c.id).order_by(Message.idx)).all()
            out.append((str(c.id), c.id, list(msgs), A.expected_lost(c)))
    if not limit:
        for sc in load_scenarios():
            lost = int(sc["quoted_nightly_mad"]) * int(sc["nights"]) * int(sc.get("rooms", 1))
            out.append((sc["id"], None, scenario_messages(sc), lost))
    return out


async def bounded(sem, coro):
    async with sem:
        return await coro


async def run(args) -> int:
    init_db()
    use_cache = not args.force
    items = targets(args.limit)
    print(f"{len(items)} items ({sum(1 for i in items if i[1] is None)} live scenarios); mode={'batch' if args.batch else 'sync'}")
    sem = asyncio.Semaphore(args.concurrency)
    t0 = time.time()
    tri_data: dict[str, dict] = {}

    # ---------------- triage ----------------
    if args.only in (None, "triage"):
        if args.batch:
            todo = [i for i in items if args.force or not llm.has_cached("triage", i[0])]
            if todo:
                print(f"batch triage: {len(todo)} requests ...")
                await llm.run_batch("triage", settings.haiku_model, T.SYSTEM,
                                    [{"key": k, "messages": T.triage_request(m)} for k, _, m, _ in todo],
                                    schema=T.TriageOut, max_tokens=512)
        async def one_t(i):
            k, cid, msgs, _ = i
            for attempt in range(3):
                try:
                    d, _ = await bounded(sem, T.run_triage(k, msgs, use_cache=use_cache or args.batch))
                    return k, d
                except Exception as e:  # noqa: BLE001
                    print(f"  triage {k} attempt {attempt + 1} failed: {type(e).__name__}: {str(e)[:120]}")
            return k, None
        res = await asyncio.gather(*[one_t(i) for i in items])
        tri_data = {k: d for k, d in res if d}
        with Session(engine) as s:
            for k, cid, _, _ in items:
                if cid is not None and k in tri_data:
                    T.save_triage(s, cid, tri_data[k])
        print(f"triage done: {len(tri_data)}/{len(items)} in {time.time() - t0:.0f}s")
    else:
        for k, *_ in items:
            if llm.has_cached("triage", k):
                tri_data[k] = llm.load_cached("triage", k).data

    # ---------------- autopsy ----------------
    if args.only in (None, "autopsy"):
        ab_items = [i for i in items if tri_data.get(i[0], {}).get("abandoned")]
        print(f"autopsy on {len(ab_items)} abandoned chats")
        if args.batch:
            todo = [i for i in ab_items if args.force or not llm.has_cached("autopsy", i[0])]
            if todo:
                print(f"batch autopsy: {len(todo)} requests ...")
                await llm.run_batch("autopsy", settings.opus_model, A.SYSTEM,
                                    [{"key": k, "messages": A.autopsy_request(m)} for k, _, m, _ in todo],
                                    schema=A.AutopsyOut, max_tokens=A.AUTOPSY_MAX_TOKENS, effort="medium")
        async def one_a(i):
            k, cid, msgs, lost = i
            for attempt in range(3):
                try:
                    raw, _ = await bounded(sem, A.run_autopsy(k, msgs, use_cache=use_cache or args.batch))
                    return k, cid, A.finalize(raw, msgs, lost)
                except Exception as e:  # noqa: BLE001
                    print(f"  autopsy {k} attempt {attempt + 1} failed: {type(e).__name__}: {str(e)[:120]}")
            return k, cid, None
        res = await asyncio.gather(*[one_a(i) for i in ab_items])
        ok = 0
        with Session(engine) as s:
            for k, cid, fin in res:
                if fin and cid is not None:
                    A.save_autopsy(s, cid, fin)
                ok += bool(fin)
        print(f"autopsy done: {ok}/{len(ab_items)} in {time.time() - t0:.0f}s")

    # ---------------- completeness marker ----------------
    with Session(engine) as s:
        convs = s.exec(select(Conversation).where(Conversation.is_live == False, Conversation.dataset == "synthetic")).all()  # noqa: E712
        tri = {t.conv_id: t for t in s.exec(select(Triage)).all()}
        aut = {a.conv_id for a in s.exec(select(Autopsy)).all()}
        complete = (all(c.id in tri for c in convs) and all(c.id in aut for c in convs if c.id in tri and tri[c.id].abandoned)
                    and all(llm.has_cached("autopsy", sc["id"]) and llm.has_cached("triage", sc["id"]) for sc in load_scenarios()))
        spend = s.exec(select(func.sum(LLMCall.cost_usd))).one() or 0
    print(f"total logged spend so far: ${spend:.4f}")
    if complete and not args.limit:
        DONE.write_text("ok\n")
        print("wrote", DONE)
    return 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int)
    g = ap.add_mutually_exclusive_group()
    g.add_argument("--sync", action="store_true", help="async with a semaphore (default)")
    g.add_argument("--batch", action="store_true", help="Message Batches API")
    ap.add_argument("--only", choices=["triage", "autopsy"])
    ap.add_argument("--force", action="store_true", help="ignore cache and re-call the model")
    ap.add_argument("--concurrency", type=int, default=8)
    return asyncio.run(run(ap.parse_args()))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
