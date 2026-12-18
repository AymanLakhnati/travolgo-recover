"""Bot coach: cluster failure reasons -> Opus proposes system-prompt patches -> re-simulate failed chats before/after.

Embedding choice: TF-IDF char n-grams (3-5, word-boundary) over autopsy summary + evidence quote, KMeans with k picked by silhouette
(4..8). sentence-transformers was not used (no multilingual model download in the demo path; char n-grams handle Arabic/Arabizi/FR
quotes well enough and keep the pipeline deterministic and offline-replayable).
Simulation: bot (Opus, BASE vs BASE+PATCH) <-> customer persona (Opus, hidden hesitation = autopsy root cause) -> judge (Opus).
Both arms are re-simulated; the original ground-truth outcome is never reused."""
from __future__ import annotations
import os
import asyncio, json
from collections import Counter
from typing import Literal, Optional
import numpy as np
from pydantic import BaseModel, Field
from sqlmodel import Session, select
from ..config import ROOT, settings
from ..llm.service import llm, stable_hash
from ..models import Autopsy, CoachCluster, CoachSim, Conversation, Hotel, Message
from ..schemas import ClusterOut, CoachOut, Sim
from ..tools.offers import effective_cap_pct
from .transcript import render_transcript

SNAPSHOT = ROOT / "cache" / "coach_result.json"
MAX_BOT_TURNS = 6
N_SIMS = 10

BASE_PROMPT_MWOZ = """You are TravolGo's WhatsApp hotel assistant for Cambridge, UK.
- Be friendly and concise, in English.
- Help the customer find a hotel from the inventory below: ask for area, price range, type (hotel or guesthouse), stars, parking and wifi needs.
- Answer questions about the hotels using only the inventory facts below; do not invent addresses, phone numbers or policies.
- To book you need the day, number of people and number of nights; a booking is confirmed when the customer agrees and you give a reference number.
- You cannot change prices and you are not authorised to give discounts."""

BASE_PROMPT = """You are TravolGo's WhatsApp booking assistant. You help customers book hotels in Dubai, Marrakech, Casablanca and Istanbul.
- Be friendly and concise. Reply in the customer's language and writing style.
- Ask for city, dates, number of guests and budget, then recommend a hotel from the inventory below and quote its price in MAD.
- You cannot change listed prices and you are not authorised to give discounts.
- You can send a payment link (card) to confirm; a booking is confirmed only after the customer agrees to pay.
- Only use hotels and facts from the inventory below; do not invent amenities or policies."""

PATCH_SYSTEM = """You are a conversation designer improving TravolGo's WhatsApp hotel-booking bot. You receive the CURRENT bot system prompt, a cluster of \
abandoned chats with root causes, and sample transcripts. Write a PATCH: 3 to 8 imperative lines appended to the bot's system prompt.
Rules: each line must be specific and actionable for THIS failure pattern (e.g. 'When the customer says the price is too high in Darija, first offer ... before ending the chat'), \
mention language/register handling where relevant, and be honest (no invented facts). You may authorise a discount of at most {cap:g}% (the platform enforces this cap in code) \
and may tell the bot to offer cheaper inventory alternatives, a pay-on-arrival or free-cancellation reassurance only if framed as 'if the property policy allows', \
quick acknowledgement/availability checks, and clarifying questions. Output the lines only, no numbering."""


PATCH_SYSTEM_MWOZ = """You are a conversation designer improving TravolGo's WhatsApp hotel-booking bot (Cambridge, UK). You receive the CURRENT bot \
system prompt, a cluster of REAL customer chats (MultiWOZ 2.2) that ended without a booking, with Claude's root-cause autopsies, and sample transcripts. \
Write a PATCH: 3 to 7 imperative lines appended to the bot's system prompt. Each line must be specific and actionable for THIS failure pattern \
(e.g. 'When the customer asks about price, quote the nightly rate in AED and the total for their nights from the inventory, then offer to hold the room'), \
honest (no invented facts), and must not turn the bot pushy. You may authorise a discount of at most {cap:g}% (the platform enforces this cap in code). \
Output the lines and a one-sentence rationale."""


class PatchOut(BaseModel):
    lines: list[str] = Field(description="3-8 imperative lines")
    rationale: str = ""


class LabelOut(BaseModel):
    label: str = Field(description="2-5 word human label for the failure pattern")


class CustOut(BaseModel):
    message: str
    status: Literal["continuing", "booked", "left"]


class JudgeOut(BaseModel):
    outcome: Literal["booked", "abandoned"]
    note: str


# ---------------- clustering ----------------
def build_clusters(s: Session) -> list[dict]:
    from sklearn.cluster import KMeans
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics import silhouette_score
    rows = s.exec(select(Conversation, Autopsy).where(Conversation.id == Autopsy.conv_id)).all()
    rows = [(c, a) for c, a in rows if (a.lost_revenue_mad > 0 or a.recoverability >= 0) and c.dataset == "synthetic"]
    if len(rows) < 8:
        return []
    texts = [f"{a.summary} | {a.evidence_quote}" for _, a in rows]
    X = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), min_df=2, sublinear_tf=True).fit_transform(texts)
    best = None
    for k in range(4, min(8, len(rows) - 1) + 1):
        km = KMeans(n_clusters=k, n_init=10, random_state=7).fit(X)
        sil = silhouette_score(X, km.labels_)
        if best is None or sil > best[0]:
            best = (sil, k, km.labels_)
    sil, k, labels = best
    out = []
    for cl in range(k):
        mem = [(c, a) for (c, a), l in zip(rows, labels) if l == cl]
        if not mem:
            continue
        cause = Counter(a.root_cause for _, a in mem).most_common(1)[0][0]
        out.append({"members": mem, "size": len(mem), "lost_mad": sum(a.lost_revenue_mad for _, a in mem),
                    "root_cause": cause, "k": k, "silhouette": round(float(sil), 3)})
    out.sort(key=lambda d: -d["lost_mad"])
    return out


def build_clusters_mwoz(s: Session) -> list[dict]:
    """Cluster the REAL not-booked MultiWOZ autopsies: TF-IDF word 1-2 grams (English) over summary + evidence, KMeans,
    k in 3..6 by silhouette. Value per chat = assumed AED (winback.lost_aed)."""
    from sklearn.cluster import KMeans
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics import silhouette_score
    from .winback import lost_aed
    rows = s.exec(select(Conversation, Autopsy).where(Conversation.id == Autopsy.conv_id, Conversation.dataset == "multiwoz")).all()
    rows = sorted(rows, key=lambda r: r[0].id)
    if len(rows) < 8:
        return []
    texts = [f"{a.root_cause.replace('_', ' ')} {a.summary} | {a.evidence_quote}" for _, a in rows]
    X = TfidfVectorizer(analyzer="word", ngram_range=(1, 2), min_df=2, stop_words="english", sublinear_tf=True).fit_transform(texts)
    best = None
    for k in range(3, 7):
        km = KMeans(n_clusters=k, n_init=10, random_state=7).fit(X)
        sil = silhouette_score(X, km.labels_)
        if best is None or sil > best[0]:
            best = (sil, k, km.labels_)
    sil, k, labels = best
    out = []
    for cl in range(k):
        mem = [(c, a) for (c, a), l in zip(rows, labels) if l == cl]
        if not mem:
            continue
        cause = Counter(a.root_cause for _, a in mem).most_common(1)[0][0]
        out.append({"members": mem, "size": len(mem), "lost_mad": sum(lost_aed(c.id) for c, _ in mem),
                    "root_cause": cause, "k": k, "silhouette": round(float(sil), 3)})
    out.sort(key=lambda d: (-d["size"], -d["lost_mad"]))
    return out


def pick_sim_convs_mwoz(top: list[dict], n: int) -> list[list[tuple[Conversation, Autopsy]]]:
    """Most recoverable members first; quotas split n over the clusters (e.g. 10 -> 4/3/3, 6 -> 2/2/2)."""
    q = [n // len(top) + (1 if i < n % len(top) else 0) for i in range(len(top))]
    return [sorted(cl["members"], key=lambda r: (-r[1].recoverability, r[0].id))[:qq] for cl, qq in zip(top, q)]


def inventory_block_mwoz() -> str:
    from ..tools.inventory import cambridge_hotels
    lines = [f"- {h['name']} ({h['type']}, {h['stars']}*, {h['area']}, {h['pricerange']}) {h['price_aed_night']} AED/night, "
             f"parking {'yes' if h['parking'] else 'no'}, wifi {'yes' if h['internet'] else 'no'}" for h in cambridge_hotels()]
    return "INVENTORY (Cambridge; prices are TravolGo rates in AED):\n" + "\n".join(lines)


def pick_sim_convs(top: list[dict], n: int = N_SIMS) -> list[list[tuple[Conversation, Autopsy]]]:
    quotas = [4, 3, 3][:len(top)]
    res = []
    for cl, q in zip(top, quotas):
        mem = sorted(cl["members"], key=lambda r: -r[1].lost_revenue_mad)
        chosen, langs = [], set()
        for c, a in mem:                              # prefer language diversity, then revenue
            if len(chosen) < q and c.language not in langs:
                chosen.append((c, a)); langs.add(c.language)
        for c, a in mem:
            if len(chosen) < q and (c, a) not in chosen:
                chosen.append((c, a))
        res.append(chosen)
    return res


# ---------------- simulation ----------------
def inventory_block(s: Session, conv: Conversation) -> str:
    hs = sorted(s.exec(select(Hotel).where(Hotel.city == conv.city)).all(), key=lambda h: h.price_mad_night)
    pick = hs[::max(1, len(hs) // 10)][:10]
    if conv.hotel_id and not any(h.id == conv.hotel_id for h in pick):
        h = s.get(Hotel, conv.hotel_id)
        if h:
            pick.append(h)
    lines = [f"- {h.name} ({h.stars}*, {h.neighborhood}) {h.price_mad_night} MAD/night, tags: {', '.join(h.tags or [])}" for h in pick]
    q = f"\nThe customer was originally quoted {conv.quoted_nightly_mad} MAD/night for {conv.nights} night(s)." if conv.quoted_nightly_mad else ""
    return f"INVENTORY ({conv.city}):\n" + "\n".join(lines) + q


def seed_transcript(msgs: list[Message], drop_turn: int) -> list[dict]:
    """Original chat up to the failure, ending on a customer message (the bad bot reply, if any, is regenerated)."""
    ms = [m for m in sorted(msgs, key=lambda m: m.idx) if m.idx <= max(drop_turn, 0)]
    while ms and ms[-1].sender != "customer":
        ms.pop()
    if not ms:
        ms = [m for m in sorted(msgs, key=lambda m: m.idx)][:1]
    return [{"sender": m.sender, "text": m.text} for m in ms]


def _to_chat(tr: list[dict]) -> list[dict]:
    out: list[dict] = []
    for m in tr:
        role = "user" if m["sender"] == "customer" else "assistant"
        if out and out[-1]["role"] == role:
            out[-1]["content"] += "\n" + m["text"]
        else:
            out.append({"role": role, "content": m["text"]})
    return out


def _render(tr: list[dict], me: str = "customer") -> str:
    return "\n".join(f"{'YOU' if m['sender'] == me else 'BOT'}: {m['text']}" for m in tr)


def _neutral(tr: list[dict]) -> str:
    return "\n".join(f"{m['sender'].upper()}: {m['text']}" for m in tr)


PERSONA_MODE = os.environ.get("COACH_PERSONA", "lenient")      # 'lenient' (shown in UI) | 'strict' (sensitivity check)
LENIENT_HIDDEN = (
    "HIDDEN: in the original chat you walked away because of: {root_cause} - {summary} (evidence: \"{evidence}\"). "
    "That hesitation is still real. Behave realistically: you only agree to book if the bot genuinely resolves THAT hesitation with a concrete, "
    "credible answer (e.g. a real alternative within your budget, a clear answer to your question, reassurance that matches your worry). "
    "Generic politeness does not resolve it. If the bot ignores your concern or repeats itself, push back once, then leave. "
    "If satisfied, confirm the booking explicitly (status 'booked'). Output JSON {{message, status}} where status is 'continuing', 'booked' or 'left'.")
STRICT_HIDDEN = (
    "HIDDEN: in the original chat you walked away because of: {root_cause} - {summary} (evidence: \"{evidence}\"). "
    "That hesitation is still real and you are SKEPTICAL: real customers who walk away usually stay gone. Rules: (1) any budget or price limit you stated "
    "in the original chat is a HARD ceiling, you will not accept a total above it, not even slightly; (2) the bot must resolve THAT specific hesitation with a "
    "concrete, verifiable answer in its own message (named hotel, real price, clear policy); vague reassurance, apologies or repeating the same offer do not count; "
    "(3) do not agree on the first bot reply, ask at least one pointed follow-up unless the first reply fully resolves everything; (4) if the bot pushes, "
    "ignores your concern, switches language, or asks for payment before resolving it, you leave; (5) never accept an offer that conflicts with a requirement "
    "you stated (dates, beach/halal/family, payment method). If and only if all of that holds, confirm the booking explicitly (status 'booked'). "
    "Output JSON {{message, status}} where status is 'continuing', 'booked' or 'left'.")
_TAG = "" if PERSONA_MODE == "lenient" else "_s"


async def simulate(s_info: dict, variant: str, patch_lines: Optional[list[str]], tag: str, base: Optional[str] = None) -> dict:
    """s_info: conv_id, seed(list), inventory(str), root_cause, summary, evidence, language, original (rendered orig chat).
    tag: cache namespace ('before' or f'after_v{iter}')."""
    cid = s_info["conv_id"]
    sys_bot = (base or BASE_PROMPT) + "\n\n" + s_info["inventory"]
    if patch_lines:
        sys_bot += "\n\nADDITIONAL RULES (apply with priority over the above):\n" + "\n".join(f"- {l}" for l in patch_lines)
    persona = (
        f"You are role-playing the CUSTOMER in a WhatsApp hotel-booking chat with a bot. Language/register: {s_info['language']} "
        f"(write exactly like the original customer: same language, script, tone, short WhatsApp messages).\n"
        f"Original chat for reference (you are 'customer'):\n{s_info['original']}\n\n"
        + (STRICT_HIDDEN if PERSONA_MODE == "strict" else LENIENT_HIDDEN).format(**s_info)
        + " Never mention that you are role-playing.")
    tr = list(s_info["seed"])
    last_status = "continuing"
    for t in range(MAX_BOT_TURNS):
        rb = await llm.complete(task="coach_sim", key=f"{cid}:{tag}:bot{t}", model=settings.opus_model, system=sys_bot,
                                messages=_to_chat(tr), max_tokens=500, effort="low")
        tr.append({"sender": "bot", "text": rb.text.strip()})
        rc = await llm.complete(task="coach_sim", key=f"{cid}:{tag}:cust{t}", model=settings.opus_model, system=persona,
                                messages=[{"role": "user", "content": f"Chat so far:\n{_render(tr)}\n\nWrite YOUR next message as the customer."}],
                                schema=CustOut, max_tokens=500, effort="low")
        d = rc.data
        tr.append({"sender": "customer", "text": d["message"]})
        last_status = d["status"]
        if last_status != "continuing":
            break
    judge_sys = ("You judge a simulated hotel-booking chat. Outcome 'booked' ONLY if the customer explicitly agreed to a specific hotel "
                 "(price accepted) and to proceed with the booking/payment. Otherwise 'abandoned'. Note: one sentence on why.")
    rj = await llm.complete(task="coach_sim", key=f"{cid}:{tag}:judge", model=settings.opus_model, system=judge_sys,
                            messages=[{"role": "user", "content": f"Customer's original hesitation: {s_info['root_cause']} - {s_info['summary']}\n\nChat:\n{_neutral(tr)}"}],
                            schema=JudgeOut, max_tokens=400, effort="low")
    return {"outcome": rj.data["outcome"], "note": rj.data["note"], "transcript": tr}


def _sim_info(s: Session, c: Conversation, a: Autopsy) -> dict:
    msgs = s.exec(select(Message).where(Message.conv_id == c.id)).all()
    return {"conv_id": c.id, "seed": seed_transcript(msgs, a.drop_turn), "inventory": inventory_block(s, c),
            "root_cause": a.root_cause, "summary": a.summary, "evidence": a.evidence_quote, "language": c.language,
            "original": render_transcript(msgs)}


async def _gen_patch(s: Session, cl: dict, h: str, it: int, feedback: str) -> PatchOut:
    ex = []
    for c, a in sorted(cl["members"], key=lambda r: -r[1].lost_revenue_mad)[:4]:
        msgs = s.exec(select(Message).where(Message.conv_id == c.id)).all()
        ex.append(f"--- conv {c.id} [{c.language}] root_cause={a.root_cause}: {a.summary}\n{render_transcript(msgs)}")
    others = "\n".join(f"* {a.summary}" for _, a in cl["members"][:15])
    user = (f"CURRENT BOT SYSTEM PROMPT:\n{BASE_PROMPT}\n\nFAILURE CLUSTER ({cl['size']} abandoned chats, {cl['lost_mad']} MAD lost, dominant root cause {cl['root_cause']}).\n"
            f"Summaries:\n{others}\n\nSample transcripts:\n" + "\n\n".join(ex) + (f"\n\n{feedback}" if feedback else ""))
    r = await llm.complete(task="coach_patch", key=f"{h}:v{it}", model=settings.opus_model, system=PATCH_SYSTEM.format(cap=effective_cap_pct()),
                           messages=[{"role": "user", "content": user}], schema=PatchOut, max_tokens=5000, effort="medium")
    return PatchOut(**r.data)


async def run_coach(s: Session, max_iters: int = 2, min_lift: int = 3, n_cap: Optional[int] = None) -> dict:
    top = build_clusters(s)[:3]
    groups = pick_sim_convs(top)
    if n_cap is not None:                                  # smoke runs
        groups = [g[:max(1, n_cap // 3)] for g in groups]
    infos = [[_sim_info(s, c, a) for c, a in g] for g in groups]
    hs = [stable_hash(sorted(c.id for c, _ in cl["members"])) for cl in top]
    labels = []
    for cl, h in zip(top, hs):
        summ = "\n".join(f"- {a.summary}" for _, a in cl["members"][:12])
        r = await llm.complete(task="coach_label", key=h, model=settings.opus_model, system="Give a short (2-5 words) human label for this failure pattern of a hotel-booking WhatsApp bot.",
                               messages=[{"role": "user", "content": f"Dominant cause: {cl['root_cause']}\n{summ}"}], schema=LabelOut,
                               max_tokens=100, effort="low")
        labels.append(r.data["label"])
    sem = asyncio.Semaphore(5)

    async def guarded(coro):
        async with sem:
            return await coro
    # 'before' arm: base prompt, once
    before = await asyncio.gather(*[guarded(simulate(i, "before", None, "before" + _TAG)) for g in infos for i in g])
    flat = [(ci, i) for ci, g in enumerate(infos) for i in g]
    iterations, feedback = [], [""] * len(top)
    best = None
    for it in range(max_iters + 1):
        patches = [await _gen_patch(s, cl, h, it, fb) for cl, h, fb in zip(top, hs, feedback)]
        after = await asyncio.gather(*[guarded(simulate(i, "after", patches[ci].lines, f"after_v{it}{_TAG}")) for ci, i in flat])
        b, a_ = sum(x["outcome"] == "booked" for x in before), sum(x["outcome"] == "booked" for x in after)
        iterations.append({"iter": it, "before_booked": b, "after_booked": a_, "n": len(flat)})
        if best is None or a_ > best[0]:
            best = (a_, it, patches, after)
        if a_ - b >= min_lift or it == max_iters:
            break
        # feedback from failed 'after' sims for the next patch iteration (the judge/eval is untouched)
        feedback = []
        for ci in range(len(top)):
            fails = [(flat[k][1], after[k]) for k in range(len(flat)) if flat[k][0] == ci and after[k]["outcome"] != "booked"]
            txt = "PREVIOUS PATCH (lines):\n" + "\n".join(f"- {l}" for l in patches[ci].lines) + "\nIt did not fully work. Failed simulations:\n"
            txt += "\n".join(f"* conv {i['conv_id']}: judge: {r['note']} | last bot msg: {[m['text'] for m in r['transcript'] if m['sender']=='bot'][-1][:200]}" for i, r in fails) or "* (none failed in this cluster)"
            feedback.append(txt + "\nWrite a better, more specific patch that fixes why these failed.")
    a_best, it_best, patches, after = best
    persist(s, top, labels, patches, flat, before, after)
    return {"iterations": iterations, "chosen_iter": it_best, "k": top[0]["k"], "silhouette": top[0]["silhouette"]}


def persist(s: Session, top, labels, patches, flat, before, after) -> None:
    for t in (CoachSim, CoachCluster):
        for r in s.exec(select(t)).all():
            s.delete(r)
    s.commit()
    cl_rows = []
    for rank, (cl, lab, p) in enumerate(zip(top, labels, patches), 1):
        row = CoachCluster(rank=rank, label=lab, root_cause=cl["root_cause"], size=cl["size"], lost_mad=cl["lost_mad"],
                           patch_text="\n".join(f"- {l}" for l in p.lines),
                           sample_conv_ids=[i["conv_id"] for ci, i in flat if ci == rank - 1])
        s.add(row); s.commit(); s.refresh(row); cl_rows.append(row)
    for k, (ci, i) in enumerate(flat):
        s.add(CoachSim(cluster_id=cl_rows[ci].id, conv_id=i["conv_id"], before_outcome=before[k]["outcome"],
                       after_outcome=after[k]["outcome"], before_transcript=before[k]["transcript"],
                       after_transcript=after[k]["transcript"], judge_note=f"before: {before[k]['note']} | after: {after[k]['note']}"))
    s.commit()
    SNAPSHOT.write_text(json.dumps(build_out(s).model_dump(), ensure_ascii=False, indent=1), encoding="utf-8")


def build_out(s: Session) -> CoachOut:
    cls = s.exec(select(CoachCluster).order_by(CoachCluster.rank)).all()
    outs, before_b, after_b, n = [], 0, 0, 0
    for c in cls:
        sims = s.exec(select(CoachSim).where(CoachSim.cluster_id == c.id)).all()
        for x in sims:
            n += 1; before_b += x.before_outcome == "booked"; after_b += x.after_outcome == "booked"
        outs.append(ClusterOut(id=c.id, rank=c.rank, label=c.label, root_cause=c.root_cause, size=c.size, lost_mad=c.lost_mad,
                               patch_text=c.patch_text, sims=[Sim(conv_id=x.conv_id, before_outcome=x.before_outcome,
                                                                  after_outcome=x.after_outcome, before_transcript=x.before_transcript,
                                                                  after_transcript=x.after_transcript, judge_note=x.judge_note) for x in sims]))
    return CoachOut(clusters=outs, before_booked=before_b, after_booked=after_b, n_sims=n)


# ================= Real data: MultiWOZ 2.2 Cambridge (the product's only dataset) =================
METHOD_MWOZ = ("42 real not-booked MultiWOZ dialogues -> TF-IDF (word 1-2 grams) over Claude's autopsy summary + evidence -> KMeans "
               "(k by silhouette) -> Opus writes a system-prompt patch per top cluster -> each sampled dialogue is re-simulated from its "
               "real opening up to the drop turn with the BASE bot and the PATCHED bot (Opus bot vs Opus customer persona whose hidden "
               "hesitation is the autopsy root cause) -> an Opus judge decides booked or not.")
NOTE_MWOZ = ("Small n and a simulated customer: read this as a directional check of the patches, not a measured conversion lift. "
             "Prices in the simulation are TravolGo's assumed AED rates (MultiWOZ has no prices).")


def _sim_info_mwoz(s: Session, c: Conversation, a: Autopsy) -> dict:
    msgs = s.exec(select(Message).where(Message.conv_id == c.id)).all()
    return {"conv_id": c.id, "seed": seed_transcript(msgs, a.drop_turn), "inventory": inventory_block_mwoz(),
            "root_cause": a.root_cause, "summary": a.summary, "evidence": a.evidence_quote, "language": "English",
            "original": render_transcript(msgs)}


async def _gen_patch_mwoz(s: Session, cl: dict, h: str, it: int, feedback: str) -> PatchOut:
    ex = []
    for c, a in sorted(cl["members"], key=lambda r: -r[1].recoverability)[:4]:
        msgs = s.exec(select(Message).where(Message.conv_id == c.id)).all()
        ex.append(f"--- conv {c.id} root_cause={a.root_cause}: {a.summary}\n{render_transcript(msgs)}")
    others = "\n".join(f"* {a.summary}" for _, a in cl["members"][:15])
    user = (f"CURRENT BOT SYSTEM PROMPT:\n{BASE_PROMPT_MWOZ}\n\n(The bot also sees the Cambridge inventory with AED rates.)\n\n"
            f"FAILURE CLUSTER ({cl['size']} real chats that ended without a booking, {cl['lost_mad']} AED assumed value at stake, "
            f"dominant root cause {cl['root_cause']}).\nSummaries:\n{others}\n\nSample transcripts:\n" + "\n\n".join(ex)
            + (f"\n\n{feedback}" if feedback else ""))
    r = await llm.complete(task="coach_patch", key=f"mwoz_{h}:v{it}", model=settings.opus_model,
                           system=PATCH_SYSTEM_MWOZ.format(cap=effective_cap_pct()),
                           messages=[{"role": "user", "content": user}], schema=PatchOut, max_tokens=4000, effort="medium")
    return PatchOut(**r.data)


async def run_coach_mwoz(s: Session, max_iters: int = 1, min_lift: int = 2, n_sims: int = N_SIMS) -> dict:
    allc = build_clusters_mwoz(s)
    top = allc[:3]
    groups = pick_sim_convs_mwoz(top, n_sims)
    infos = [[_sim_info_mwoz(s, c, a) for c, a in g] for g in groups]
    hs = [stable_hash(sorted(c.id for c, _ in cl["members"])) for cl in top]
    labels = []
    for cl, h in zip(top, hs):
        summ = "\n".join(f"- {a.summary}" for _, a in cl["members"][:12])
        r = await llm.complete(task="coach_label", key=f"mwoz_{h}", model=settings.opus_model,
                               system="Give a short (2-5 words) human label for this failure pattern of a hotel-booking chat bot.",
                               messages=[{"role": "user", "content": f"Dominant cause: {cl['root_cause']}\n{summ}"}], schema=LabelOut,
                               max_tokens=100, effort="low")
        labels.append(r.data["label"])
    sem = asyncio.Semaphore(5)

    async def guarded(coro):
        async with sem:
            return await coro
    flat = [(ci, i) for ci, g in enumerate(infos) for i in g]
    before = await asyncio.gather(*[guarded(simulate(i, "before", None, "mwoz_before", BASE_PROMPT_MWOZ)) for _, i in flat])
    iterations, feedback, best = [], [""] * len(top), None
    for it in range(max_iters + 1):
        patches = [await _gen_patch_mwoz(s, cl, h, it, fb) for cl, h, fb in zip(top, hs, feedback)]
        after = await asyncio.gather(*[guarded(simulate(i, "after", patches[ci].lines, f"mwoz_after_v{it}", BASE_PROMPT_MWOZ))
                                       for ci, i in flat])
        b, a_ = sum(x["outcome"] == "booked" for x in before), sum(x["outcome"] == "booked" for x in after)
        iterations.append({"iter": it, "before_booked": b, "after_booked": a_, "n": len(flat)})
        if best is None or a_ > best[0]:
            best = (a_, it, patches, after)
        if a_ - b >= min_lift or it == max_iters:
            break
        feedback = []
        for ci in range(len(top)):
            fails = [(flat[k][1], after[k]) for k in range(len(flat)) if flat[k][0] == ci and after[k]["outcome"] != "booked"]
            txt = "PREVIOUS PATCH (lines):\n" + "\n".join(f"- {l}" for l in patches[ci].lines) + "\nIt did not fully work. Failed simulations:\n"
            txt += "\n".join(f"* conv {i['conv_id']}: judge: {r['note']}" for i, r in fails) or "* (none failed in this cluster)"
            feedback.append(txt + "\nWrite a better, more specific patch that fixes why these failed.")
    _, it_best, patches, after = best
    persist(s, top, labels, patches, flat, before, after)
    out = build_out(s)
    for co, cl, p in zip(out.clusters, top, patches):
        co.lost_aed = cl["lost_mad"]
        co.member_conv_ids = sorted(c.id for c, _ in cl["members"])
        co.rationale = p.rationale
    out.dataset, out.n_failed, out.method = "multiwoz", sum(cl["size"] for cl in allc), METHOD_MWOZ
    out.note = (NOTE_MWOZ + f" k={top[0]['k']} clusters (silhouette {top[0]['silhouette']}); top {len(top)} simulated; "
                f"patch iteration chosen: {it_best}.")
    SNAPSHOT.write_text(json.dumps(out.model_dump(), ensure_ascii=False, indent=1), encoding="utf-8")
    return {"iterations": iterations, "chosen_iter": it_best, "k": top[0]["k"], "silhouette": top[0]["silhouette"],
            "sizes": [cl["size"] for cl in allc], "labels": labels}
