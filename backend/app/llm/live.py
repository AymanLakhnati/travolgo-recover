"""Opt-in live Claude calls on a DEMO_MODE deployment, with a server-side rate limit.

DEMO_MODE=1 replays cached model outputs. With LIVE_ENABLED=1 and an API key, a few endpoints (screenshot
price-beat, win-back regenerate) may run a real call for one request: they wrap the call in `live_call()`, which
sets `force_live` for that request only. Limits are per IP per hour and per process per day, so a public link
cannot run up the bill. (On serverless each warm instance keeps its own counters; set a spend limit on the key too.)
"""
from __future__ import annotations
import time
from collections import defaultdict, deque
from contextlib import contextmanager
from contextvars import ContextVar
from datetime import date
from typing import Iterator, Optional
from ..config import settings

force_live: ContextVar[bool] = ContextVar("force_live", default=False)

_by_ip: dict[str, deque] = defaultdict(deque)
_day: list = [date.today(), 0]


def live_available() -> bool:
    """True when a visitor can trigger real model calls on this server."""
    if not settings.anthropic_api_key:
        return False
    return (not settings.demo_mode) or settings.live_enabled


def try_acquire(ip: Optional[str]) -> tuple[bool, str]:
    """Reserve one live call for this IP. Returns (ok, reason_if_not)."""
    if not settings.demo_mode:
        return True, ""                     # local/dev with a key: no limit
    if not live_available():
        return False, "live calls are disabled on this deployment"
    today = date.today()
    if _day[0] != today:
        _day[0], _day[1] = today, 0
    if _day[1] >= settings.live_daily_cap:
        return False, "the daily live-call budget for this demo is used up"
    q = _by_ip[ip or "?"]
    now = time.time()
    while q and now - q[0] > 3600:
        q.popleft()
    if len(q) >= settings.live_per_ip_hour:
        return False, f"limit of {settings.live_per_ip_hour} live calls per hour reached"
    q.append(now)
    _day[1] += 1
    return True, ""


@contextmanager
def live_call() -> Iterator[None]:
    tok = force_live.set(True)
    try:
        yield
    finally:
        force_live.reset(tok)


def client_ip(request) -> str:
    fwd = request.headers.get("x-forwarded-for", "")
    return fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else "?")
