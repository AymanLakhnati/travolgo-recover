"""'Beat this price': Opus vision extracts the competitor offer from a screenshot, an agent loop builds a counter-offer
from OUR inventory (discount cap enforced in code), and honestly says when we cannot win."""
from __future__ import annotations
import base64, hashlib, io, json, math
from pathlib import Path
from typing import Optional
from sqlmodel import Session, select
from ..config import settings
from ..llm.service import llm, CacheMiss
from ..models import Hotel
from ..schemas import ExtractedOffer, PriceBeatResult
from ..tools import offers as T
from . import winback as W

# Stated FX constants (to MAD). Fixed in code so the demo is reproducible; shown in the sample images' footers.
FX_TO_MAD = {"MAD": 1.0, "AED": 2.72, "USD": 10.0, "EUR": 10.8, "TRY": 0.23}

# Real-data product (Cambridge, MultiWOZ): everything in AED. Fixed demo rates, printed on the sample screenshots.
FX_TO_AED = {"AED": 1.0, "GBP": 4.65, "EUR": 4.0, "USD": 3.67, "MAD": 0.37}

EXTRACT_SYSTEM = ("You read screenshots of hotel booking offers. Extract exactly what is visible: hotel name, city, check-in and "
                  "check-out dates as YYYY-MM-DD, number of nights, total price, price per night and the 3-letter currency code. "
                  "Use null for anything not visible. Never guess a price.")

BEAT_SYSTEM = """You are TravolGo's price-match agent on WhatsApp. A customer showed us a competitor's price for a hotel. \
Build the best HONEST counter-offer from TravolGo's own inventory using the tools.

Steps: (1) search_alternatives in the competitor's city (use name_contains with the hotel name to find the same hotel; otherwise search \
similar stars/price). (2) check_price_drop for the best candidate. (3) make_offer for the hotel you recommend, requesting only the \
discount actually needed to match or slightly undercut the competitor's nightly price. The system enforces a hard maximum discount of \
{cap:g}% in code; make_offer returns what was really applied and you must only quote that.

Honesty rules: if even the capped discount cannot match the competitor's price, say so plainly and present our best price or a cheaper \
alternative that does beat it, with what the customer gets (e.g. free cancellation, WhatsApp support) without inventing facts. \
Never claim to beat a price we do not beat. All prices in MAD; mention the competitor price converted to MAD.

Write the customer message in the language of the screenshot (French screenshot -> French, otherwise English), max 70 words, at most \
1 emoji, WhatsApp tone. Never mention internal tools.

Finish with ONLY a JSON object: {{"message": "<WhatsApp message>", "offer_hotel_id": <id or null>, "language": "<en|fr|ar|darija|arabizi>"}}"""


def media_type(b: bytes) -> str:
    if b[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if b[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if b[:4] == b"RIFF" and b[8:12] == b"WEBP":
        return "image/webp"
    if b[:4] == b"GIF8":
        return "image/gif"
    return "image/png"


def nightly_aed(ex: ExtractedOffer) -> Optional[float]:
    fx = FX_TO_AED.get((ex.currency or "AED").upper())
    if fx is None:
        return None
    if ex.price_per_night:
        return round(ex.price_per_night * fx, 2)
    if ex.price_total and ex.nights:
        return round(ex.price_total / ex.nights * fx, 2)
    return None


BEAT_SYSTEM_MWOZ = """You are TravolGo's price-match agent on WhatsApp. A customer showed us a competitor's price for a hotel in Cambridge (UK). \
Build the best HONEST counter-offer from TravolGo's own Cambridge inventory using the tools. Our prices are in AED.

Steps: (1) search_alternatives with city Cambridge and name_contains = the hotel name to find the same hotel; also search similar hotels \
(same area/type/stars or cheaper) with the filters. (2) check_price_drop for the best candidate. (3) make_offer for the hotel you recommend, \
requesting only the discount actually needed to match or slightly undercut the competitor's nightly price. The system enforces a hard \
maximum discount of {cap:g}% in code; make_offer returns what was really applied and you must only quote that.

Honesty rules: if even the capped discount cannot match the competitor's price on the same hotel, say so plainly and present our best price \
on it AND/OR a comparable alternative that does beat it (say what differs: area, stars, type). Never claim to beat a price we do not beat. \
Quote all prices in AED and mention the competitor price converted to AED.

Write the customer message in English, max 70 words, at most 1 emoji, WhatsApp tone. Never mention internal tools.

Finish with ONLY a JSON object: {{"message": "<WhatsApp message>", "offer_hotel_id": <id or null>, "language": "en"}}"""


def nightly_mad(ex: ExtractedOffer) -> Optional[float]:
    fx = FX_TO_MAD.get((ex.currency or "MAD").upper())
    if fx is None:
        return None
    if ex.price_per_night:
        return round(ex.price_per_night * fx, 2)
    if ex.price_total and ex.nights:
        return round(ex.price_total / ex.nights * fx, 2)
    return None


async def extract(img: bytes, key: str, use_cache: bool = True) -> ExtractedOffer:
    content = [{"type": "image", "source": {"type": "base64", "media_type": media_type(img),
                                            "data": base64.b64encode(img).decode()}},
               {"type": "text", "text": "Extract the offer shown in this screenshot."}]
    r = await llm.complete(task="vision", key=f"{key}:extract", model=settings.opus_model, system=EXTRACT_SYSTEM,
                           messages=[{"role": "user", "content": content}], schema=ExtractedOffer, max_tokens=800,
                           effort="low", use_cache=use_cache)
    return ExtractedOffer(**r.data)


async def beat(img: bytes, key: str, use_cache: bool = True) -> PriceBeatResult:
    """Cambridge (real MultiWOZ inventory) price-beat, all money in AED."""
    ex = await extract(img, key, use_cache)
    na = nightly_aed(ex)
    nights = ex.nights or 1
    comp = (f"{na:.0f} AED per night (converted from {ex.price_per_night or ex.price_total} {ex.currency} at the fixed rate "
            f"1 {ex.currency} = {FX_TO_AED.get(ex.currency.upper())} AED)" if na else "not readable")
    user = (f"COMPETITOR OFFER extracted from the customer's screenshot: hotel '{ex.hotel}', city {ex.city}, check-in {ex.check_in}, "
            f"check-out {ex.check_out}, {nights} night(s). Competitor nightly price: {comp}.\n"
            f"If dates are missing use check_in 2027-03-05 and check_out for {nights} night(s). "
            f"Find our best honest counter-offer, then output the final JSON.")
    res = await W.run_agent(task="price_beat", key_prefix=key, system=BEAT_SYSTEM_MWOZ.format(cap=T.effective_cap_pct()),
                            user_content=user, use_cache=use_cache, tools=T.TOOLS_CAMBRIDGE)
    fj = res["final_json"] or {}
    offer = W.pick_offer(res, fj.get("offer_hotel_id"))
    msg = str(fj.get("message") or res["final_text"] or "").strip()
    allowed = offer["discount_pct_applied"] if offer else 0.0
    if any(p > allowed + 1e-6 for p in W.promised_pcts(msg)):
        import re
        msg = re.sub(r"\s*\d+(?:[.,]\d+)?\s*%", "", msg)
    seen, alts = set(), []
    for h in res["searched"]:
        if h["id"] not in seen:
            seen.add(h["id"]); alts.append(h)
    return PriceBeatResult(extracted=ex, alternatives=alts[:6], offer=W.to_offer_dict(offer), message=msg,
                           language="en", tool_trace=res["tool_trace"], source="model")


# ---------------- sample screenshots ----------------
SAMPLES_META = lambda: settings.samples_dir / "mwoz_samples.json"     # Cambridge samples (real-data product)


def list_samples() -> list[dict]:
    p = SAMPLES_META()
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else []


def sample_path(sid: str) -> Path:
    return settings.samples_dir / f"{sid}.png"


def _fonts():
    from PIL import ImageFont
    base = Path("C:/Windows/Fonts")
    def f(names, size):
        for n in names:
            for d in (base, Path("/usr/share/fonts/truetype/dejavu")):
                if (d / n).exists():
                    return ImageFont.truetype(str(d / n), size)
        return ImageFont.load_default()
    reg, bold = ["segoeui.ttf", "arial.ttf", "DejaVuSans.ttf"], ["segoeuib.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf"]
    return {"s": f(reg, 20), "m": f(reg, 26), "b": f(bold, 34), "xl": f(bold, 58), "h": f(bold, 24)}


def _star(d, cx, cy, r, fill):
    pts = []
    for i in range(10):
        ang = -math.pi / 2 + i * math.pi / 5
        rr = r if i % 2 == 0 else r * 0.45
        pts.append((cx + rr * math.cos(ang), cy + rr * math.sin(ang)))
    d.polygon(pts, fill=fill)


def draw_card(path: Path, *, brand: str, hotel: str, stars: int, area: str, dates: str, nights_txt: str, price: str,
              per: str, total: str, cancel: str, rating: str, fx_note: str, accent: tuple) -> None:
    from PIL import Image, ImageDraw
    F = _fonts()
    W_, H_ = 980, 560
    im = Image.new("RGB", (W_, H_), (232, 236, 242))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W_, 70], fill=accent)
    d.text((32, 18), brand, font=F["h"], fill="white")
    d.rounded_rectangle([32, 100, W_ - 32, H_ - 40], 18, fill="white")
    d.rounded_rectangle([52, 120, 352, 400], 14, fill=(208, 218, 232))      # photo placeholder
    d.polygon([(52, 400), (152, 270), (222, 340), (272, 290), (352, 400)], fill=(160, 180, 205))
    d.ellipse([280, 150, 320, 190], fill=(250, 220, 140))
    x = 384
    d.text((x, 122), hotel, font=F["b"], fill=(20, 28, 40))
    for i in range(stars):
        _star(d, x + 14 + i * 32, 190, 13, (245, 175, 25))
    d.text((x, 212), area, font=F["s"], fill=(90, 100, 115))
    d.rounded_rectangle([x, 252, x + 74, 292], 8, fill=accent)
    d.text((x + 14, 256), rating.split()[0], font=F["m"], fill="white")
    d.text((x + 90, 258), " ".join(rating.split()[1:]), font=F["s"], fill=(60, 70, 85))
    d.text((x, 312), dates, font=F["m"], fill=(30, 40, 55))
    d.text((x, 350), nights_txt, font=F["s"], fill=(90, 100, 115))
    d.text((x, 392), cancel, font=F["m"], fill=(18, 140, 70))
    d.line([(W_ - 340, 420), (W_ - 60, 420)], fill=(225, 229, 236), width=2)
    d.text((W_ - 60, 134), per, font=F["s"], fill=(90, 100, 115), anchor="ra")
    d.text((W_ - 60, 160), price, font=F["xl"], fill=(20, 28, 40), anchor="ra")
    d.text((W_ - 60, 236), total, font=F["m"], fill=(90, 100, 115), anchor="ra")
    d.rounded_rectangle([W_ - 340, 450, W_ - 60, 500], 10, fill=accent)
    d.text((W_ - 200, 462), "Réserver" if "Annul" in cancel else "Reserve", font=F["h"], fill="white", anchor="ma")
    d.text((52, H_ - 74), fx_note, font=F["s"], fill=(120, 130, 145))
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path)


def build_samples(s: Session) -> list[dict]:
    """3 competitor screenshots on Cambridge hotels that exist in OUR (MultiWOZ) inventory, priced in GBP, EUR and AED.
    Sample 3 is deliberately NOT beatable on the same hotel at the discount cap."""
    import datetime as _dt
    from ..tools.inventory import cambridge_hotels
    cap = T.effective_cap_pct()
    by_name = {h["multiwoz_name"]: h for h in cambridge_hotels()}
    plan = [
        ("mwoz_1", "university arms hotel", "GBP", 0.93, ("2027-02-12", "2027-02-15"), "Stayfinder", (0, 53, 128), "8.9 Excellent"),
        ("mwoz_2", "acorn guest house", "EUR", 0.90, ("2027-03-05", "2027-03-07"), "Voyagia", (200, 70, 60), "8.6 Fabulous"),
        ("mwoz_3", "gonville hotel", "AED", 0.80, ("2027-04-02", "2027-04-04"), "RoomRadar", (30, 120, 90), "8.4 Very good"),
    ]
    meta = []
    for sid, hname, cur, ratio, (ci, co), brand, accent, rating in plan:
        h = by_name[hname]
        nights = (_dt.date.fromisoformat(co) - _dt.date.fromisoformat(ci)).days
        fx = FX_TO_AED[cur]
        per = round(h["price_aed_night"] * ratio / fx)
        total = per * nights
        sym = {"AED": "AED", "EUR": "€", "GBP": "£"}[cur]
        mon = {"02": "Feb", "03": "Mar", "04": "Apr"}
        fmt = lambda d_: f"{int(d_[8:])} {mon[d_[5:7]]} 2027"
        price = f"{sym} {per}" if cur == "AED" else f"{sym}{per}"
        draw_card(sample_path(sid), brand=brand, hotel=h["name"], stars=h["stars"],
                  area=f"{h['area'].capitalize()} Cambridge · {h['type']}", dates=f"{fmt(ci)} - {fmt(co)}",
                  nights_txt=f"{nights} nights, 2 adults", price=price, per="per night",
                  total=(f"{sym} {total} total" if cur == "AED" else f"{sym}{total} total"), cancel="Free cancellation",
                  rating=rating, fx_note=f"Prices shown in {cur}. TravolGo demo rate 1 {cur} = {fx} AED", accent=accent)
        comp_aed = round(per * fx)
        gap = (1 - comp_aed / h["price_aed_night"]) * 100
        meta.append({"id": sid, "label": f"{h['name']} · Cambridge ({cur})", "url": f"/api/price/samples/{sid}.png",
                     "hotel_id": h["id"], "hotel": h["name"], "city": "Cambridge", "currency": cur, "per_night": per, "nights": nights,
                     "check_in": ci, "check_out": co, "competitor_nightly_aed": comp_aed, "our_list_aed": h["price_aed_night"],
                     "gap_pct": round(gap, 1), "beatable_at_cap": gap <= cap})
    SAMPLES_META().write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")
    return meta


def nearest_sample(img: bytes) -> Optional[str]:
    """Tiny perceptual match for DEMO_MODE uploads: 24x24 grayscale L1 distance to the sample PNGs."""
    from PIL import Image
    def vec(b):
        return list(Image.open(io.BytesIO(b)).convert("L").resize((24, 24)).getdata())
    try:
        v = vec(img)
    except Exception:
        v = None
    best, bd = None, 1e18
    for m in list_samples():
        p = sample_path(m["id"])
        if not p.exists():
            continue
        if v is None:
            return m["id"]
        w = vec(p.read_bytes())
        dist = sum(abs(a - b) for a, b in zip(v, w))
        if dist < bd:
            best, bd = m["id"], dist
    return best


def upload_key(img: bytes) -> str:
    return "upload_" + hashlib.sha256(img).hexdigest()[:20]
