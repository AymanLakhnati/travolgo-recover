from ..models import Message


def render_transcript(messages: list[Message]) -> str:
    """Canonical chat rendering fed to every model: '[idx] sender: text' per line."""
    return "\n".join(f"[{m.idx}] {m.sender}: {m.text}" for m in sorted(messages, key=lambda m: m.idx))
