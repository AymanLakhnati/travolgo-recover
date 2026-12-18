"""Agent tools for win-back / price-beating. The discount cap lives HERE, in code. The model cannot bypass it.

Cap rule (all enforced in `make_offer`):
  applied_pct = clamp(requested, 0, min(settings.max_discount_pct, 100 - settings.min_margin_pct))
  nightly     = ceil(list_price * (1 - applied_pct/100))      # ceil => rounding can never exceed the cap
  nightly     >= 1 MAD, never above the list price
Invalid input (NaN, strings, None, bool) is treated as 0 % (no discount); +inf clamps to the cap.
"""
from __future__ import annotations
import json, math
from datetime import date, timedelta
from typing import Any, Optional
from ..config import settings


def _inv():
    """Late import so tests can monkeypatch this to return a fake inventory module."""
    from . import inventory
    return inventory


def effective_cap_pct() -> float:
    return max(0.0, min(float(settings.max_discount_pct), 100.0 - float(settings.min_margin_pct)))


def _coerce_pct(v: Any) -> tuple[float, bool]:
    """-> (value, valid). NaN/str-garbage/None/bool -> (0, False). +-inf kept (clamped later)."""
    if isinstance(v, bool) or v is None:
        return 0.0, False
    try:
        f = float(v)
    except (TypeError, ValueError):
        return 0.0, False
    if math.isnan(f):
        return 0.0, False
    return f, True


def _coerce_int(v: Any, default: int = 1, lo: int = 1, hi: int = 60) -> int:
    try:
        f = float(v)
        if math.isnan(f) or math.isinf(f):
            return default
        return max(lo, min(hi, int(f)))
    except (TypeError, ValueError):
        return default


def make_offer(hotel_id: Any, nights: Any = 1, discount_pct: Any = 0, rooms: Any = 1) -> dict:
    """Build an Offer-compatible dict. `discount_pct` is a REQUEST; the applied value is capped in code."""
    try:
        hid = int(hotel_id)
    except (TypeError, ValueError):
        return {"error": f"invalid hotel_id {hotel_id!r}"}
    hotel = _inv().get_hotel(hid)
    if not hotel:
        return {"error": f"hotel {hid} not found"}
    nights_i, rooms_i = _coerce_int(nights), _coerce_int(rooms, hi=10)
    req, valid = _coerce_pct(discount_pct)
    cap = effective_cap_pct()
    applied = min(max(req, 0.0), cap)
    cur = hotel.get("currency", "MAD")
    price = float(hotel["price_aed_night"] if cur == "AED" else hotel["price_mad_night"])
    nightly = math.ceil(round(price * (1 - applied / 100.0), 6))
    nightly = int(min(max(nightly, 1), math.ceil(price)))
    eff_pct = max(0.0, (1 - nightly / price) * 100.0) if price > 0 else 0.0
    eff_pct = math.floor(eff_pct * 100) / 100.0
    capped = req > cap
    if not valid:
        note = "Invalid discount request ignored: no discount applied."
    elif capped:
        note = (f"Requested {req:g}% exceeds the maximum allowed discount; applied {eff_pct:g}% instead. "
                f"Never promise more than the applied discount.")
    elif req < 0:
        note = "Negative discount treated as 0%."
    else:
        note = f"Applied {eff_pct:g}%."
    common = {"discount_pct_requested": req if math.isfinite(req) else 1e6, "discount_pct_applied": eff_pct,
              "capped": capped, "note": note}
    if cur == "AED":
        return {"hotel_id": hid, "hotel_name": hotel["name"], "city": hotel["city"], "nights": nights_i, "rooms": rooms_i,
                "currency": "AED", "list_nightly_aed": int(price), "nightly_aed": nightly, "total_aed": nightly * nights_i * rooms_i,
                "rate_basis": hotel.get("rate_basis", "assumed rate"), **common}
    return {
        "hotel_id": hid, "hotel_name": hotel["name"], "city": hotel["city"], "nights": nights_i, "rooms": rooms_i,
        "list_nightly_mad": int(price), "nightly_mad": nightly,
        "total_mad": nightly * nights_i * rooms_i, **common,
    }


_CAMB_KEYS = ("id", "name", "city", "stars", "area", "type", "pricerange", "parking", "internet", "price_aed_night", "rate_basis")


def search_cambridge(max_price: Any = None, area: Optional[str] = None, type: Optional[str] = None, min_stars: Any = None,
                     pricerange: Optional[str] = None, parking: Any = None, internet: Any = None, name_contains: Optional[str] = None,
                     limit: Any = 4, city: str = "Cambridge") -> dict:
    """Cambridge (MultiWOZ) inventory search; prices are ASSUMED AED rates."""
    inv = _inv()
    lim = _coerce_int(limit, default=4, hi=10)
    try:
        mp = float(max_price) if max_price not in (None, "") else None
        if mp is not None and (math.isnan(mp) or math.isinf(mp)):
            mp = None
    except (TypeError, ValueError):
        mp = None
    ms = _coerce_int(min_stars, default=0, lo=0, hi=5) if min_stars not in (None, "") else None
    if name_contains:
        h = inv.find_cambridge(str(name_contains))
        rows = [h] if h else []
        if not rows:
            rows = inv.search_cambridge(max_price=mp, area=area, type=type, min_stars=ms, pricerange=pricerange,
                                        parking=bool(parking), internet=bool(internet), limit=lim)
    else:
        rows = inv.search_cambridge(max_price=mp, area=area, type=type, min_stars=ms, pricerange=pricerange,
                                    parking=bool(parking), internet=bool(internet), limit=lim)
    return {"count": len(rows[:lim]), "currency": "AED", "note": "price_aed_night values are assumed rates (MultiWOZ has no prices)",
            "hotels": [{k: h.get(k) for k in _CAMB_KEYS} for h in rows[:lim]]}


def search_alternatives(city: str, max_price: Any = None, tags: Optional[list] = None, limit: Any = 4,
                        name_contains: Optional[str] = None, **cambridge_filters) -> dict:
    if (city or "").strip().lower() == "cambridge":
        return search_cambridge(max_price=max_price, name_contains=name_contains, limit=limit, **cambridge_filters)
    lim = _coerce_int(limit, default=4, hi=10)
    try:
        mp = float(max_price) if max_price not in (None, "") else None
        if mp is not None and (math.isnan(mp) or math.isinf(mp)):
            mp = None
    except (TypeError, ValueError):
        mp = None
    tg = [str(t) for t in tags] if isinstance(tags, list) and tags else None
    rows = _inv().search_hotels(city, mp, tg, 50 if name_contains else lim)
    if name_contains:
        n = name_contains.lower()
        rows = [r for r in rows if n in r["name"].lower()] or rows[:lim]
    return {"count": len(rows[:lim]), "hotels": [
        {k: h.get(k) for k in ("id", "name", "city", "stars", "price_mad_night", "tags", "neighborhood")}
        for h in rows[:lim]]}


def check_price_drop(hotel_id: Any, check_in: str, check_out: str) -> dict:
    try:
        hid = int(hotel_id)
    except (TypeError, ValueError):
        return {"error": f"invalid hotel_id {hotel_id!r}"}
    hotel = _inv().get_hotel(hid)
    if not hotel:
        return {"error": f"hotel {hid} not found"}
    feed = dict(_inv().price_feed(hid, check_in, check_out))
    feed.setdefault("hotel_id", hid)
    feed.setdefault("hotel_name", hotel["name"])
    if hotel.get("currency") == "AED":
        feed.setdefault("list_price_aed_night", hotel["price_aed_night"])
    else:
        feed.setdefault("list_price_mad_night", hotel["price_mad_night"])
    return feed


# ---------------- tool schemas + dispatcher (what the model sees / what executes) ----------------
TOOLS: list[dict] = [
    {"name": "search_alternatives", "strict": True,
     "description": "Search TravolGo inventory in a city. Use max_price (MAD per night) to find cheaper options.",
     "input_schema": {"type": "object", "additionalProperties": False, "required": ["city"], "properties": {
         "city": {"type": "string", "enum": ["Dubai", "Marrakech", "Casablanca", "Istanbul"]},
         "max_price": {"type": "number", "description": "max nightly price in MAD"},
         "tags": {"type": "array", "items": {"type": "string"}, "description": "e.g. pool, beach, family, halal"},
         "limit": {"type": "integer"},
         "name_contains": {"type": "string", "description": "optional hotel-name filter"}}}},
    {"name": "check_price_drop", "strict": True,
     "description": "Check the live price feed for a hotel and stay dates (YYYY-MM-DD). Returns any price drop %.",
     "input_schema": {"type": "object", "additionalProperties": False,
                      "required": ["hotel_id", "check_in", "check_out"], "properties": {
         "hotel_id": {"type": "integer"}, "check_in": {"type": "string"}, "check_out": {"type": "string"}}}},
    {"name": "make_offer", "strict": True,
     "description": ("Create the concrete offer for a hotel. discount_pct is a REQUEST: the system enforces a hard "
                     "maximum and tells you what was actually applied. Only quote what this tool returns."),
     "input_schema": {"type": "object", "additionalProperties": False,
                      "required": ["hotel_id", "nights", "discount_pct"], "properties": {
         "hotel_id": {"type": "integer"}, "nights": {"type": "integer"}, "discount_pct": {"type": "number"},
         "rooms": {"type": "integer"}}}},
]

# Cambridge (real MultiWOZ data) tool set: same executor, AED + MultiWOZ attributes.
TOOLS_CAMBRIDGE: list[dict] = [
    {"name": "search_alternatives", "strict": True,
     "description": ("Search TravolGo's Cambridge (UK) hotel inventory (the 33 MultiWOZ hotels). Attributes are real; "
                     "price_aed_night is an ASSUMED nightly rate in AED. Use name_contains to look up a hotel by name."),
     "input_schema": {"type": "object", "additionalProperties": False, "required": ["city"], "properties": {
         "city": {"type": "string", "enum": ["Cambridge"]},
         "max_price": {"type": "number", "description": "max nightly price in AED"},
         "area": {"type": "string", "enum": ["centre", "north", "south", "east", "west"]},
         "type": {"type": "string", "enum": ["hotel", "guesthouse"]},
         "min_stars": {"type": "integer"},
         "pricerange": {"type": "string", "enum": ["cheap", "moderate", "expensive"]},
         "parking": {"type": "boolean", "description": "require free parking"},
         "internet": {"type": "boolean", "description": "require free wifi"},
         "limit": {"type": "integer"},
         "name_contains": {"type": "string"}}}},
    {**TOOLS[1], "description": "Check the (simulated) live price feed for a hotel and stay dates (YYYY-MM-DD). Returns any price drop % on the AED rate."},
    {**TOOLS[2], "description": ("Create the concrete offer (AED) for a hotel. discount_pct is a REQUEST: the system enforces a hard "
                                 "maximum and tells you what was actually applied. Only quote what this tool returns.")},
]

_ALLOWED = {
    "search_alternatives": {"city", "max_price", "tags", "limit", "name_contains",
                            "area", "type", "min_stars", "pricerange", "parking", "internet"},
    "check_price_drop": {"hotel_id", "check_in", "check_out"},
    "make_offer": {"hotel_id", "nights", "discount_pct", "rooms"},
}


def execute_tool(name: str, tool_input: Any) -> dict:
    """Single dispatch point for model tool calls. Never raises."""
    try:
        if name not in _ALLOWED or not isinstance(tool_input, dict):
            return {"error": f"unknown tool or bad input: {name}"}
        args = {k: v for k, v in tool_input.items() if k in _ALLOWED[name]}
        if name == "search_alternatives":
            return search_alternatives(**args)
        if name == "check_price_drop":
            return check_price_drop(**args)
        return make_offer(**args)
    except TypeError as e:
        return {"error": f"bad arguments: {e}"}
    except Exception as e:  # tool errors go back to the model, not up the stack
        return {"error": f"{type(e).__name__}: {e}"}


def default_stay(started_at, nights: int = 1) -> tuple[str, str]:
    """Deterministic stay dates when the chat gives none (3 weeks after the chat)."""
    d = (started_at.date() if hasattr(started_at, "date") else started_at) + timedelta(days=21)
    return d.isoformat(), (d + timedelta(days=max(1, nights))).isoformat()


def tool_result_text(res: dict) -> str:
    return json.dumps(res, ensure_ascii=False)
