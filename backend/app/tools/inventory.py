"""Hotel inventory tools (read-only, SQLite-backed). Wrapped by the win-back agent's tools."""
from __future__ import annotations

import hashlib
from datetime import date, datetime
from typing import Iterable, Optional

from sqlmodel import Session, select

from app.db import engine
from app.models import Hotel


def _d(h: Hotel) -> dict:
    return dict(id=h.id, city=h.city, name=h.name, stars=h.stars, price_mad_night=h.price_mad_night,
                tags=list(h.tags or []), neighborhood=h.neighborhood)


def get_hotel(hotel_id: int) -> Optional[dict]:
    with Session(engine) as s:
        h = s.get(Hotel, int(hotel_id))
        return _d(h) if h else None


def search_hotels(city: str, max_price: Optional[int] = None, tags: Optional[Iterable[str]] = None,
                  limit: int = 5) -> list[dict]:
    """Hotels in `city` at or under `max_price` MAD/night having ALL `tags`.
    Ranked closest-to-budget first (best value under the cap), then by stars."""
    want = {t.lower() for t in (tags or [])}
    with Session(engine) as s:
        rows = s.exec(select(Hotel).where(Hotel.city == _canon_city(city))).all()
    out = [h for h in rows
           if (max_price is None or h.price_mad_night <= max_price)
           and want <= {t.lower() for t in (h.tags or [])}]
    if max_price is not None:
        out.sort(key=lambda h: (-h.price_mad_night, -h.stars))
    else:
        out.sort(key=lambda h: (-h.stars, h.price_mad_night))
    return [_d(h) for h in out[:max(0, int(limit))]]


def _canon_city(city: str) -> str:
    c = (city or "").strip().lower()
    for name in ("Dubai", "Marrakech", "Casablanca", "Istanbul"):
        if c == name.lower():
            return name
    return {"casa": "Casablanca", "marrakesh": "Marrakech", "dubaï": "Dubai", "istanbul": "Istanbul"}.get(c, city)


def _as_date(v) -> date:
    if isinstance(v, datetime):
        return v.date()
    if isinstance(v, date):
        return v
    return date.fromisoformat(str(v)[:10])


def price_feed(hotel_id: int, check_in, check_out) -> dict:
    """Deterministic simulated live price. drop_pct in [0, 15] seeded by hotel_id + dates."""
    h = get_hotel(hotel_id)
    if h is None:
        return {"hotel_id": hotel_id, "error": "unknown hotel"}
    ci, co = _as_date(check_in), _as_date(check_out)
    nights = max(1, (co - ci).days)
    digest = hashlib.sha256(f"{hotel_id}|{ci.isoformat()}|{co.isoformat()}".encode()).digest()
    drop_pct = round((int.from_bytes(digest[:4], "big") % 1501) / 100, 1)       # 0.0 .. 15.0
    base = h["price_mad_night"]
    current = int(round(base * (1 - drop_pct / 100)))
    return dict(hotel_id=hotel_id, hotel=h["name"], check_in=ci.isoformat(), check_out=co.isoformat(), nights=nights,
                base_price_mad=base, current_price_mad=current, drop_pct=drop_pct,
                total_mad=current * nights, available=True, source="simulated")
