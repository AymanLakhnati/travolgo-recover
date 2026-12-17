"""Rule engine entry point: language + friction flags + a rule-level root cause, all deterministic and cheap."""
from __future__ import annotations
from collections import defaultdict
from typing import Any, Iterable, Optional
from . import signals as S
from .language import LangResult, detect_chat

LANG_THRESHOLD = 0.30        # rules decide the language at or above this confidence
CAUSE_MIN_SCORE = 1.5        # below this the rule engine abstains (rule_cause = None)


def chat_language(messages: Iterable[Any]) -> LangResult:
    ms = S.normalize(messages)
    return detect_chat([m.text for m in ms if m.sender == "customer"])


def detect_flags(ms: list[S.M], customer_lang: Optional[str]) -> list[dict]:
    flags: list[dict] = []
    flags += S.detect_price(ms)
    flags += S.detect_slow(ms)
    flags += S.detect_payment(ms)
    flags += S.detect_trust(ms)
    flags += S.detect_missing_info(ms)
    flags += S.detect_language_mismatch(ms, customer_lang)
    flags += S.detect_misunderstanding(ms)
    flags += S.detect_availability(ms)
    return sorted(flags, key=lambda f: (f["turn"] if f["turn"] is not None else 10 ** 6, f["id"]))


def cause_scores(flags: list[dict], n_messages: int) -> dict[str, float]:
    """Severity weight x recency (later friction is more likely the proximate cause)."""
    sc: dict[str, float] = defaultdict(float)
    last = max(n_messages - 1, 1)
    for f in flags:
        t = f["turn"] if f["turn"] is not None else last
        sc[f["cause"]] += S.SEV_W[f["severity"]] * (0.6 + 0.4 * min(t, last) / last)
    return {k: round(v, 3) for k, v in sorted(sc.items(), key=lambda kv: -kv[1])}


def pick_cause(scores: dict[str, float]) -> Optional[str]:
    if not scores:
        return None
    cause, s = next(iter(scores.items()))
    return cause if s >= CAUSE_MIN_SCORE else None


def analyze(messages: Iterable[Any]) -> dict:
    """{language: {label, confidence, scores}, flags: [...], cause_scores: {...}, rule_cause}"""
    ms = S.normalize(messages)
    lang = detect_chat([m.text for m in ms if m.sender == "customer"])
    flags = detect_flags(ms, lang.label)
    cs = cause_scores(flags, len(ms))
    return {"language": lang.as_dict(), "language_markers": {k: sorted(set(v))[:8] for k, v in lang.markers.items() if v},
            "flags": flags, "cause_scores": cs, "rule_cause": pick_cause(cs)}


def evidence_text(result: dict, threshold: float = LANG_THRESHOLD, include_language: bool = True) -> str:
    """Compact, model-readable summary of what the rules found (appended to Claude prompts)."""
    lines = []
    if include_language:
        lg = result["language"]
        sc = ", ".join(f"{k} {v:.2f}" for k, v in sorted(lg["scores"].items(), key=lambda kv: -kv[1]) if v > 0)
        lines.append(f"- language guess: {lg['label']} (confidence {lg['confidence']:.2f}, threshold {threshold:.2f}); share of evidence: {sc}")
        mk = result.get("language_markers") or {}
        if mk:
            lines.append("- language markers seen: " + "; ".join(f"{k}: {' '.join(v)}" for k, v in mk.items()))
    for f in result["flags"]:
        lines.append(f"- [{f['severity']}] {f['label']} -> {f['cause']} (turn {f['turn']}): \"{f['evidence']}\"")
    if result.get("rule_cause"):
        lines.append(f"- rule-level cause (highest weighted): {result['rule_cause']}")
    return "\n".join(lines) if lines else "- no rule signals fired"


def flags_summary(flags: list[dict], limit: int = 4) -> str:
    """'price shock +73% (turn 4), customer chaser (turn 6)' style one-liner for the live stream."""
    parts = []
    for f in sorted(flags, key=lambda f: -S.SEV_W[f["severity"]])[:limit]:
        parts.append(f"{f['label']}" + (f" (turn {f['turn']})" if f["turn"] is not None else ""))
    return ", ".join(parts)
