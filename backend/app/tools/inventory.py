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


# ---------------- Cambridge inventory (real MultiWOZ hotel_db attributes, ASSUMED AED rates) ----------------
import json as _json
from functools import lru_cache as _lru
from app.config import ROOT as _ROOT

CAMBRIDGE_FILE = _ROOT / "data" / "cambridge_hotels.json"
CAMBRIDGE_ID_MIN = 9000
RATE_NOTE = "assumed rate (MultiWOZ has no prices): cheap 279 / moderate 465 / expensive 744 AED per night"


@_lru(maxsize=1)
def cambridge_hotels() -> tuple:
    d = _json.loads(CAMBRIDGE_FILE.read_text(encoding="utf-8"))
    return tuple(d["hotels"])


def _cd(h: dict) -> dict:
    tags = [h["type"], h["area"]] + (["free parking"] if h["parking"] else []) + (["free wifi"] if h["internet"] else [])
    return dict(id=h["id"], city="Cambridge", name=h["name"], stars=h["stars"], area=h["area"], type=h["type"],
                pricerange=h["pricerange"], parking=h["parking"], internet=h["internet"],
                price_aed_night=h["price_aed_night"], currency="AED", rate_basis=RATE_NOTE, tags=tags, neighborhood=h["area"])


def find_cambridge(name: str) -> Optional[dict]:
    n = (name or "").lower().replace("&", "and").replace("guesthouse", "guest house").strip()
    n = n.removeprefix("the ")
    for h in cambridge_hotels():
        for cand in (h["multiwoz_name"], h["name"].lower()):
            c = cand.replace("guesthouse", "guest house").removeprefix("the ")
            if n and (n in c or c in n):
                return _cd(h)
    return None


def search_cambridge(max_price=None, area=None, type=None, min_stars=None, pricerange=None, parking=None, internet=None,
                     limit: int = 5) -> list[dict]:
    """Filter the 33 Cambridge hotels. Ranked: closest to budget (if max_price) else stars desc, price asc."""
    out = []
    for h in cambridge_hotels():
        if max_price is not None and h["price_aed_night"] > max_price: continue
        if area and h["area"] != str(area).lower().replace("center", "centre"): continue
        if type and h["type"] != str(type).lower().replace("guest house", "guesthouse"): continue
        if min_stars is not None and h["stars"] < min_stars: continue
        if pricerange and h["pricerange"] != str(pricerange).lower(): continue
        if parking and not h["parking"]: continue
        if internet and not h["internet"]: continue
        out.append(h)
    if max_price is not None:
        out.sort(key=lambda h: (-h["price_aed_night"], -h["stars"]))
    else:
        out.sort(key=lambda h: (-h["stars"], h["price_aed_night"]))
    return [_cd(h) for h in out[:max(0, int(limit))]]


def get_hotel(hotel_id: int) -> Optional[dict]:
    if int(hotel_id) > CAMBRIDGE_ID_MIN:
        m = [h for h in cambridge_hotels() if h["id"] == int(hotel_id)]
        return _cd(m[0]) if m else None
    with Session(engine) as s:
        h = s.get(Hotel, int(hotel_id))
        return _d(h) if h else None


def search_hotels(city: str, max_price: Optional[int] = None, tags: Optional[Iterable[str]] = None,
                  limit: int = 5) -> list[dict]:
    """Hotels in `city` at or under `max_price` MAD/night having ALL `tags`.
    Ranked closest-to-budget first (best value under the cap), then by stars."""
    if (city or "").strip().lower() == "cambridge":
        hs = search_cambridge(max_price=max_price, limit=50)
        want = {t.lower() for t in (tags or [])}
        return [h for h in hs if want <= {t.lower() for t in h["tags"]}][:max(0, int(limit))]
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
    if h.get("currency") == "AED":
        base = h["price_aed_night"]
        current = int(round(base * (1 - drop_pct / 100)))
        return dict(hotel_id=hotel_id, hotel=h["name"], check_in=ci.isoformat(), check_out=co.isoformat(), nights=nights,
                    currency="AED", base_price_aed=base, current_price_aed=current, drop_pct=drop_pct,
                    total_aed=current * nights, available=True, source="simulated feed on an assumed rate")
    base = h["price_mad_night"]
    current = int(round(base * (1 - drop_pct / 100)))
    return dict(hotel_id=hotel_id, hotel=h["name"], check_in=ci.isoformat(), check_out=co.isoformat(), nights=nights,
                base_price_mad=base, current_price_mad=current, drop_pct=drop_pct,
                total_mad=current * nights, available=True, source="simulated")
