"""Revenue math. Pure functions, no I/O (unit-tested in tests/test_revenue.py)."""
from __future__ import annotations
from typing import Iterable, Tuple


def lost_revenue(quoted_nightly_mad: int, nights: int, rooms: int = 1) -> int:
    """Lost booking value = last quoted nightly rate x nights x rooms (never negative)."""
    if quoted_nightly_mad <= 0 or nights <= 0 or rooms <= 0:
        return 0
    return int(quoted_nightly_mad) * int(nights) * int(rooms)


def clamp_recoverability(r: float) -> int:
    return max(0, min(100, int(round(r))))


def expected_recoverable(lost_mad: int, recoverability: int) -> float:
    """Expected value of a win-back = lost * recoverability/100."""
    return lost_mad * clamp_recoverability(recoverability) / 100.0


def recoverable_mad(items: Iterable[Tuple[int, int]]) -> int:
    """sum(lost * recoverability/100) over (lost_mad, recoverability) pairs, rounded to whole AED (field names say _mad for historical reasons)."""
    return int(round(sum(expected_recoverable(l, r) for l, r in items)))


def band(recoverability: int) -> str:
    """Recoverability band used by the Sankey."""
    if recoverability >= 70:
        return "High (70+)"
    if recoverability >= 40:
        return "Medium (40-69)"
    return "Low (<40)"


BANDS = ["High (70+)", "Medium (40-69)", "Low (<40)"]
