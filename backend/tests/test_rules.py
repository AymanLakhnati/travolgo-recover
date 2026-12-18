"""Rule engine (language ID + friction signals), hybrid triage/autopsy wiring, API `signals`, eval keys."""
import json
from datetime import datetime, timedelta
from pathlib import Path
import pytest
from app.config import ROOT, settings
from app.llm.service import LLMResult, llm
from app.models import Message
from app.rules import LANG_THRESHOLD, analyze, detect_chat, detect_message, evidence_text, flags_summary
from app.rules.language import clean_text, is_linguistic
from app.schemas import ROOT_CAUSES, EvalReport, Signals
from app.services import autopsy as A, triage as T


def chat(*turns, gaps=None):
    """chat(("customer", "hi"), ("bot", "hello"), ...) -> list[Message] with optional per-message gap minutes."""
    t = datetime(2026, 12, 1, 12, 0)
    out = []
    for i, (s, txt) in enumerate(turns):
        t += timedelta(minutes=(gaps or {}).get(i, 2))
        out.append(Message(conv_id=0, idx=i, sender=s, text=txt, ts=t))
    return out


def ids(r):
    return {f["id"] for f in r["flags"]}


# ---------------------------------------------------------------- language
@pytest.mark.parametrize("texts,label", [
    (["Hi, I need a hotel in Dubai for 2 nights, is breakfast included?", "that's too much for me"], "en"),
    (["Bonjour, je cherche un hôtel à Casablanca pour 3 nuits", "c'est un peu cher pour moi, vous avez moins cher ?"], "fr"),
    (["السلام عليكم، أبي أحجز فندق في دبي", "هل الإفطار مشمول؟ وكم السعر لليلة؟"], "ar"),
    (["سلام، بغيت شي أوطيل فكازا ليلتين", "واش كاين الفطور؟ شحال الثمن ديال الليلة؟"], "darija"),
    (["salam bghit chambre f marrakech 2 lyali", "wach kayn ftour? chhal 3afak", "ghalya bzaf, ma3ndich had lflous"], "arabizi"),
])
def test_language_basic(texts, label):
    r = detect_chat(texts)
    assert r.label == label
    assert 0.0 <= r.confidence <= 1.0 and r.confidence >= LANG_THRESHOLD
    assert set(r.scores) == {"en", "fr", "ar", "darija", "arabizi"}
    assert abs(sum(r.scores.values()) - 1.0) < 0.01


def test_english_with_arabizi_interjections_stays_english():
    r = detect_chat(["hi salam khoya, im looking for a hotel in marrakech for 2 nights",
                     "wallah i was thinking more like 450 max, ill ask my wife first inchallah"])
    assert r.label == "en"


def test_french_with_interjections_stays_french():
    assert detect_chat(["salam, je voudrais une chambre pour une nuit", "wallah j'ai peur de me faire arnaquer, je vais voir inchallah"]).label == "fr"


def test_digit_letters_are_arabizi_evidence():
    r = detect_message("3afak wa7ed lila 9rib")
    assert r.label == "arabizi" and r.scores["arabizi"] > 0.9
    assert detect_message("it asks for a 3DS code").label == "en"      # tech tokens are not Arabizi


def test_voice_notes_and_emoji_are_skipped():
    assert clean_text("🎤 (voice note 0:09)") == ""
    assert not is_linguistic("👍") and not is_linguistic("🎤 (voice note 0:12)")
    r = detect_chat(["👍", "🎤 (voice note 0:09)"])
    assert r.label is None and r.confidence == 0.0
    # a stub inside a real message does not hide the text
    assert detect_message("wach lftour m3ah? 🎤 (voice note 0:09)").label == "arabizi"


def test_code_switching_is_low_confidence():
    r = detect_chat(["سلام بغيت نحجز أوطيل فالدار البيضاء", "la ghorfa wahda a khouya, ana w mrati. w wach kayn petit dej?"])
    assert r.label in ("darija", "arabizi") and r.confidence < 0.5


# ---------------------------------------------------------------- signals
def test_price_shock_and_objection():
    r = analyze(chat(("customer", "hi, 2 nights in marrakech, 450 max per night"),
                     ("bot", "I can offer Riad Atlas (4 stars) at 780 MAD per night"),
                     ("customer", "780?? too expensive for me")))
    f = next(x for x in r["flags"] if x["id"] == "price_shock")
    assert "+73%" in f["label"] and f["severity"] == "high" and f["turn"] == 1 and f["cause"] == "price_too_high"
    assert "price_objection" in ids(r) and r["rule_cause"] == "price_too_high"


def test_slow_reply_and_chasers():
    r = analyze(chat(("customer", "need a room in casa"), ("bot", "sure, 610 MAD per night"), ("customer", "is breakfast included?"),
                     ("customer", "hello?? anyone there"), ("customer", "still waiting..."), ("customer", "never mind"),
                     gaps={3: 90, 4: 200, 5: 300}))
    assert {"slow_reply", "customer_chaser", "unanswered_tail"} <= ids(r)
    assert r["rule_cause"] == "slow_or_no_reply"
    assert next(f for f in r["flags"] if f["id"] == "slow_reply")["severity"] == "high"


def test_darija_chaser():
    r = analyze(chat(("customer", "salam bghit chambre"), ("bot", "Marhba!"), ("customer", "wach kayn chi wahed? 3 sa3at w ana ntsenna")))
    assert "customer_chaser" in ids(r)


@pytest.mark.parametrize("text", ["it asks for a 3D secure code that never arrives", "carte refusée, code 3DS jamais reçu",
                                  "jrabt 2 mrrat w mat9blch", "دزيت الكرت بس ما يمشي يقول declined"])
def test_payment_failure(text):
    r = analyze(chat(("customer", "ok book it"), ("bot", "Here is your payment link"), ("customer", text)))
    assert "payment_failure" in ids(r) and r["rule_cause"] == "payment_friction"


def test_payment_method_cash():
    r = analyze(chat(("customer", "ok"), ("bot", "link: pay.example"), ("customer", "can I pay in cash at the hotel?")))
    assert "payment_method" in ids(r)


@pytest.mark.parametrize("text", ["is this a scam?", "c'est une arnaque ou quoi", "سمعت بزاف د النصب فهاد الحجوزات", "is this a real hotel? never heard of you"])
def test_trust(text):
    r = analyze(chat(("customer", "hi"), ("bot", "Hotel X at 700 MAD per night"), ("customer", text)))
    assert "trust_doubt" in ids(r) and r["rule_cause"] == "trust_or_safety_concern"


def test_missing_info_dodge_and_reask():
    r = analyze(chat(("customer", "is breakfast included?"), ("bot", "Sorry, I don't have that detail right now."),
                     ("customer", "you didn't answer my question")))
    assert {"bot_dodged", "question_reasked"} <= ids(r) and r["rule_cause"] == "missing_info"


def test_missing_info_unanswered_question():
    r = analyze(chat(("customer", "wach kayn piscine f l'otel?"), ("bot", "L'hotel dyalna mzyan bzaf, n7bsoha lik?")))
    assert "question_unanswered" in ids(r)


def test_language_request_and_mismatch():
    r = analyze(chat(("customer", "salam bghit chambre f casa"), ("bot", "Hello! What is your budget per night?"),
                     ("customer", "ma fhemtch, wach momkin b darija 3afak"), ("bot", "No problem, would you like to proceed with the booking?"),
                     ("customer", "ma fhemt walo"), ("bot", "No problem, would you like to proceed with the booking?")))
    f = next(x for x in r["flags"] if x["id"] == "language_request")
    assert f["severity"] == "high" and r["rule_cause"] == "language_mismatch"


def test_bot_misunderstanding_wrong_city_and_correction():
    r = analyze(chat(("customer", "hotel in Dubai, 4 nights"), ("bot", "Great pick: Desert Rose at 1030 MAD/night"),
                     ("customer", "can I move it one day later?"), ("bot", "Perfect, noting 6 nights in Marrakech."),
                     ("customer", "no, Dubai! I said Dubai")))
    assert {"wrong_city", "customer_correction"} <= ids(r) and r["rule_cause"] == "bot_misunderstanding"


def test_no_availability():
    r = analyze(chat(("customer", "book it"), ("bot", "Sorry, it just sold out. The closest is Coral Suites at 1500 MAD/night."),
                     ("customer", "no pool there. anything similar?"), ("bot", "That's the only availability I have")))
    f = next(x for x in r["flags"] if x["id"] == "no_availability")
    assert f["severity"] == "high" and r["rule_cause"] == "no_availability_or_poor_alternatives"


def test_flag_shape_and_evidence_is_verbatim():
    msgs = chat(("customer", "budget around 500 MAD per night"), ("bot", "Hotel Y at 900 MAD per night"),
                ("customer", "hello?? anyone there"), ("customer", "is this a scam"), gaps={2: 120})
    r = analyze(msgs)
    texts = [m.text for m in msgs]
    for f in r["flags"]:
        assert set(f) == {"id", "label", "cause", "severity", "evidence", "turn"}
        assert f["cause"] in ROOT_CAUSES and f["severity"] in ("low", "med", "high")
        assert any(f["evidence"].rstrip("…") in t for t in texts)
    assert r["rule_cause"] in ROOT_CAUSES


def test_booked_clean_chat_has_no_cause():
    r = analyze(chat(("customer", "hi, room in Istanbul 1 night, budget around 800 per night"), ("bot", "Hotel Z at 760 MAD per night. Book?"),
                     ("customer", "yes"), ("bot", "Done, confirmed ✅")))
    assert r["rule_cause"] is None and r["flags"] == []


def test_dict_messages_and_evidence_text():
    r = analyze([{"idx": 0, "sender": "customer", "text": "too expensive"}, {"idx": 1, "sender": "bot", "text": "ok"}])
    assert r["rule_cause"] is None or r["rule_cause"] == "price_too_high"
    txt = evidence_text(r)
    assert "language guess" in txt and "Customer objects to the price" in txt
    assert "language guess" not in evidence_text(r, include_language=False)
    assert flags_summary(r["flags"]).startswith("Customer objects")


def test_rules_do_not_hardcode_chat_ids():
    src = "".join(p.read_text(encoding="utf-8") for p in (ROOT / "backend" / "app" / "rules").glob("*.py"))
    assert "hard_" not in src and "conv_id ==" not in src


# ---------------------------------------------------------------- hybrid triage / autopsy wiring
class Fake:
    def __init__(self, lang="darija"):
        self.calls = []
        self.lang = lang

    async def complete(self, **kw):
        self.calls.append(kw)
        return LLMResult(data={"abandoned": True, "language": self.lang, "intent": "x", "budget_mad": None})


async def test_hybrid_triage_rules_decide_when_confident(monkeypatch):
    fake = Fake(lang="arabizi")
    monkeypatch.setattr(llm, "complete", fake.complete)
    msgs = chat(("customer", "hi, I need a hotel in Dubai for 2 nights, is breakfast included?"), ("bot", "sure"),
                ("customer", "wallah that is too much for me, I will think about it inchallah"))
    data, meta = await T.run_triage_hybrid("k1", msgs)
    assert meta["source"] == "rules" and data["language"] == "en" and meta["claude_label"] == "arabizi"
    assert [c["task"] for c in fake.calls] == ["triage"]          # other fields still from the original cached triage


async def test_hybrid_triage_asks_claude_with_evidence_when_unsure(monkeypatch):
    fake = Fake(lang="darija")
    monkeypatch.setattr(llm, "complete", fake.complete)
    msgs = chat(("customer", "سلام بغيت نحجز أوطيل فالدار البيضاء"), ("bot", "Salam!"),
                ("customer", "la ghorfa wahda a khouya, ana w mrati. w wach kayn petit dej?"))
    data, meta = await T.run_triage_hybrid("k2", msgs)
    assert meta["source"] == "claude+rules" and data["language"] == "darija"
    call = fake.calls[0]
    assert call["task"] == "triage_hybrid" and "Rule engine evidence:" in call["messages"][0]["content"]


async def test_hybrid_triage_demo_fallback_to_plain_triage(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "demo_mode", True)
    monkeypatch.setattr(settings, "cache_dir", tmp_path)
    (tmp_path / "triage").mkdir()
    (tmp_path / "triage" / "k3.json").write_text(json.dumps({"text": "", "data": {"abandoned": True, "language": "arabizi", "intent": "x",
                                                            "budget_mad": None}, "content": [], "stop_reason": "", "usage": {},
                                                            "cost_usd": 0, "latency_ms": 0}), encoding="utf-8")
    msgs = chat(("customer", "سلام بغيت نحجز أوطيل فالدار البيضاء"), ("customer", "la ghorfa wahda a khouya, ana w mrati"))
    data, meta = await T.run_triage_hybrid("k3", msgs)
    assert meta["source"] == "claude" and data["language"] == "arabizi"


async def test_run_triage_unchanged(monkeypatch):
    fake = Fake()
    monkeypatch.setattr(llm, "complete", fake.complete)
    await T.run_triage("k4", chat(("customer", "hi")))
    assert fake.calls[0]["task"] == "triage" and "Rule engine" not in fake.calls[0]["messages"][0]["content"]


async def test_autopsy_hybrid_uses_new_task_and_evidence(monkeypatch):
    seen = []

    async def complete(**kw):
        seen.append(kw)
        return LLMResult(data={})
    monkeypatch.setattr(llm, "complete", complete)
    msgs = chat(("customer", "budget 450 max per night"), ("bot", "Riad X at 780 MAD per night"), ("customer", "too expensive"))
    await A.run_autopsy("k5", msgs)
    await A.run_autopsy("k5", msgs, rule_evidence=True)
    assert [c["task"] for c in seen] == ["autopsy", "autopsy_hybrid"]
    assert "Rule engine evidence" not in seen[0]["messages"][0]["content"]
    assert "Price shock" in seen[1]["messages"][0]["content"] and seen[0]["system"] == seen[1]["system"]


# ---------------------------------------------------------------- API + eval
def test_conversation_detail_has_signals():
    from fastapi.testclient import TestClient
    from app.main import app
    with TestClient(app) as c:
        items = c.get("/api/conversations?status=abandoned&limit=3").json()["items"]
        if not items:
            pytest.skip("no seeded data")
        d = c.get(f"/api/conversations/{items[0]['id']}").json()
    s = Signals(**d["signals"])
    assert s.language.source in ("rules", "claude", "claude+rules")
    assert set(d["signals"]) == {"language", "flags", "rule_cause", "claude_cause", "agrees"}
    assert set(d["signals"]["language"]) == {"label", "confidence", "scores", "source", "claude_label"}
    if s.rule_cause and s.claude_cause:
        assert s.agrees == (s.rule_cause == s.claude_cause)


def test_eval_json_has_hybrid_block():
    ev = json.loads((ROOT / "data" / "eval.json").read_text(encoding="utf-8"))
    rep = EvalReport(**ev)
    lbm = rep.hard_set["language_by_method"]
    assert set(lbm) == {"claude", "rules", "hybrid"} and all(0 <= v <= 1 for v in lbm.values())
    h = rep.hybrid
    assert {"hard_set", "synthetic", "threshold", "n_rules_decided", "n_claude_decided", "note"} <= set(h)
    assert h["hard_set"]["n"] == 40 and h["synthetic"]["n"] == 300
    assert h["n_rules_decided"] + h["n_claude_decided"] == 340


def test_price_shock_in_aed():
    msgs = chat(("customer", "budget around 300 AED per night"), ("bot", "Hotel Y at 520 AED per night"), ("customer", "too expensive"))
    ids = {f["id"] for f in analyze(msgs)["flags"]}
    assert "price_shock" in ids
