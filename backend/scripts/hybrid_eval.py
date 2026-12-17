"""Claude-only vs rules-only vs hybrid ("Claude + rules") on language ID, plus rule-cause agreement.

  python -m scripts.hybrid_eval            # uses cached outputs; live Haiku calls only for low-confidence chats
                                           # that have no `triage_hybrid` cache yet (DEMO_MODE=1: never calls)

Sets: data/hard_set.json (40 messy chats; Claude-only predictions in each item's `_pred`) and the 300 synthetic chats
(data/conversations.json; Claude-only predictions from the cached `triage` outputs). Hybrid = rules decide the
language when their confidence >= threshold, otherwise Haiku decides with the rule evidence appended.
Writes data/eval.json: hard_set.language_by_method and a top-level `hybrid` block.
"""
from __future__ import annotations
import asyncio, json, sys
from collections import Counter
from datetime import datetime
from app.config import ROOT
from app.llm.service import CacheMiss, llm
from app.models import Message
from app.rules import LANG_THRESHOLD, analyze
from app.rules.language import _ARABIC_CH, tokens
from app.services.triage import run_triage_hybrid
from scripts.eval import OUT as EVAL_OUT
from scripts.hard_set import HARD, to_messages

CONVS = ROOT / "data" / "conversations.json"


def conv_messages(c: dict) -> list[Message]:
    return [Message(conv_id=c["id"], idx=m["idx"], sender=m["sender"], text=m["text"],
                    ts=datetime.fromisoformat(m["ts"]) if isinstance(m["ts"], str) else m["ts"]) for m in c["messages"]]


def arabic_share(msgs: list[Message]) -> float:
    toks = [t for m in msgs if m.sender == "customer" for t in tokens(m.text) if not t.isdigit()]
    return round(sum(1 for t in toks if _ARABIC_CH.search(t)) / len(toks), 2) if toks else 0.0


def claude_cause(key: str):
    try:
        return llm.load_cached("autopsy", key).data["root_cause"]
    except (CacheMiss, Exception):  # noqa: BLE001
        return None


async def run_set(name: str, items: list[dict], th: float) -> tuple[dict, list[dict]]:
    sem = asyncio.Semaphore(4)
    spend = {"usd": 0.0, "calls": 0}

    async def one(it):
        msgs = it["msgs"]
        r = analyze(msgs)
        async with sem:
            before = llm.has_cached("triage_hybrid", it["key"])
            try:
                tri, meta = await run_triage_hybrid(it["key"], msgs, threshold=th, rules=r)
                hyb, src = tri["language"], meta["source"]
            except CacheMiss:
                hyb, src = it["claude"], "claude"
            if src == "claude+rules" and not before and llm.has_cached("triage_hybrid", it["key"]):
                d = json.loads(llm._path("triage_hybrid", it["key"]).read_text(encoding="utf-8"))
                spend["usd"] += d.get("cost_usd", 0.0)
                spend["calls"] += 1
        return r, hyb, src

    res = await asyncio.gather(*[one(it) for it in items])
    n = len(items)
    acc = {"claude": 0, "rules": 0, "hybrid": 0}
    rows, noise = [], []
    src_count = Counter()
    conf_hits = conf_n = 0
    cause_n = cause_ok = cause_abst = cause_sec = cl_n = cl_agree = 0
    for it, (r, hyb, src) in zip(items, res):
        gt = it["language"]
        lg = r["language"]
        acc["claude"] += it["claude"] == gt
        acc["rules"] += lg["label"] == gt
        acc["hybrid"] += hyb == gt
        src_count[src] += 1
        if lg["confidence"] >= th:
            conf_n += 1
            conf_hits += lg["label"] == gt
        if it["gt_reason"]:
            cause_n += 1
            rc = r["rule_cause"]
            cause_ok += rc == it["gt_reason"]
            cause_abst += rc is None
            cause_sec += rc is not None and rc in (it["gt_reason"], it.get("secondary"))
            cc = it.get("claude_cause")
            if rc and cc:
                cl_n += 1
                cl_agree += rc == cc
        if hyb != gt:
            sh = arabic_share(it["msgs"])
            why = ""
            if gt == "darija" and sh < 0.2:
                why = f"labelled darija (Arabic script) but only {round(sh * 100)}% of the customer's words are in Arabic script"
            elif gt in ("en", "fr") and lg["scores"].get("arabizi", 0) > lg["scores"].get(gt, 0):
                why = f"labelled {gt} but Arabizi markers outweigh {gt} words ({lg['scores']['arabizi']:.2f} vs {lg['scores'].get(gt, 0):.2f})"
            elif gt in ("en", "fr") and lg["scores"].get("arabizi", 0) >= 0.3:
                why = f"code-switched: labelled {gt}, but {round(lg['scores']['arabizi'] * 100)}% of the language evidence is Arabizi"
            elif gt in ("darija", "arabizi") and 0.2 <= sh <= 0.8:
                why = f"code-switched: {round(sh * 100)}% Arabic-script words, the rest Latin (darija vs arabizi is a judgement call)"
            rows.append({"id": it["key"], "gt": gt, "claude": it["claude"], "rules": lg["label"], "rules_conf": lg["confidence"],
                         "hybrid": hyb, "source": src, "arabic_script_share": sh, "possible_label_noise": why or None})
            if why:
                noise.append(f"{it['key']}: {why}")
    out = {
        "n": n,
        "language_by_method": {k: round(v / n, 4) for k, v in acc.items()},
        "rules_confident": conf_n, "rules_confident_acc": round(conf_hits / conf_n, 4) if conf_n else None,
        "n_rules_decided": src_count["rules"], "n_claude_decided": src_count["claude+rules"] + src_count["claude"],
        "decided_by": dict(src_count),
        "rule_cause": {"n_abandoned": cause_n, "agreement_with_ground_truth": round(cause_ok / cause_n, 4) if cause_n else None,
                       "abstained": cause_abst,
                       "primary_or_secondary": round(cause_sec / cause_n, 4) if cause_n and name == "hard_set" else None,
                       "agreement_with_claude": round(cl_agree / cl_n, 4) if cl_n else None, "n_both": cl_n},
        "hybrid_errors": rows, "possible_label_noise": noise,
        "live_spend_usd": round(spend["usd"], 4), "live_calls": spend["calls"],
    }
    return out, rows


async def main(th: float = LANG_THRESHOLD) -> dict:
    hard = json.loads(HARD.read_text(encoding="utf-8"))
    h_items = [{"key": sp["id"], "msgs": to_messages(sp), "language": sp["language"], "claude": sp["_pred"]["language"],
                "gt_reason": sp["gt_reason"] if sp["gt_abandoned"] else None, "secondary": sp.get("secondary"),
                "claude_cause": sp["_pred"].get("root_cause")} for sp in hard]
    convs = json.loads(CONVS.read_text(encoding="utf-8"))
    s_items = []
    for c in convs:
        key = str(c["id"])
        try:
            cl = llm.load_cached("triage", key).data["language"]
        except CacheMiss:
            cl = None
        s_items.append({"key": key, "msgs": conv_messages(c), "language": c["language"], "claude": cl,
                        "gt_reason": c["gt_reason"] if c["gt_abandoned"] else None, "claude_cause": claude_cause(key)})
    hs, _ = await run_set("hard_set", h_items, th)
    sy, _ = await run_set("synthetic", s_items, th)
    note = (
        "Hybrid = deterministic rules decide the customer's language when their confidence >= threshold; otherwise Claude Haiku "
        "decides with the rule evidence appended (and a prompt that spells out the script convention: darija = Arabic script, "
        "arabizi = Latin letters, interjections like wallah/inchallah/khoya do not make a chat Arabizi). Caveats: (1) the rules "
        "were written and tuned while looking at BOTH sets, including the 40 hard chats, so the hard-set rules/hybrid numbers are "
        "optimistic, not a held-out test; the synthetic set is template-generated, so 100% there only shows the rules do not break "
        "the clean case. (2) The hard set's language labels are noisy: each label comes from the generation brief, not from reading "
        "the chat, and several chats were written in a different script than briefed (listed under possible_label_noise; they are "
        "counted as errors, not special-cased). (3) Root cause stays with Claude Opus: rule_cause agreement is reported as a "
        "sanity/explainability signal, not as a replacement. No chat ids are hard-coded anywhere in the rules.")
    block = {"threshold": th, "hard_set": hs, "synthetic": sy,
             "n_rules_decided": hs["n_rules_decided"] + sy["n_rules_decided"],
             "n_claude_decided": hs["n_claude_decided"] + sy["n_claude_decided"], "note": note}
    ev = json.loads(EVAL_OUT.read_text(encoding="utf-8"))
    ev.setdefault("hard_set", {})["language_by_method"] = hs["language_by_method"]
    ev["hybrid"] = block
    EVAL_OUT.write_text(json.dumps(ev, ensure_ascii=False, indent=1), encoding="utf-8")
    return block


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    th = float(sys.argv[1]) if len(sys.argv) > 1 else LANG_THRESHOLD
    b = asyncio.run(main(th))
    for k in ("hard_set", "synthetic"):
        s = b[k]
        print(k, s["language_by_method"], "rules decided", s["n_rules_decided"], "claude decided", s["n_claude_decided"],
              "rule_cause", s["rule_cause"], "spend", s["live_spend_usd"], s["live_calls"])
        for r in s["hybrid_errors"]:
            print("   ERR", r)
