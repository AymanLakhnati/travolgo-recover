"""Deterministic rule engine (pure Python): language ID + friction signals + rule-level root cause.
Rules run first; when confident they decide, otherwise their evidence is handed to Claude."""
from .engine import LANG_THRESHOLD, analyze, chat_language, evidence_text, flags_summary
from .language import LABELS, detect_chat, detect_message

__all__ = ["LANG_THRESHOLD", "LABELS", "analyze", "chat_language", "detect_chat", "detect_message", "evidence_text", "flags_summary"]
