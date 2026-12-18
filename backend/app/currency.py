"""Money is shown in UAE dirhams (AED) everywhere in the product.

The real MultiWOZ dialogues (Cambridge, UK) contain no prices, so the value at stake is an explicit assumption:
a nightly rate in GBP by the user's price range, converted at a fixed, stated rate. Internal field names such as
`lost_mad` / `quoted_nightly_mad` are historical; their values are AED.
"""
CURRENCY = "AED"
AED_PER_GBP = 4.65          # fixed demo rate (approx. market rate, Dec 2026), stated in the UI revenue note
GBP_NIGHTLY = {"cheap": 60, "moderate": 100, "expensive": 160}
AED_NIGHTLY = {k: int(round(v * AED_PER_GBP)) for k, v in GBP_NIGHTLY.items()}   # 279 / 465 / 744
MAD_PER_AED = 2.7           # legacy: the original synthetic generator priced in MAD


def fmt_aed(n: int | float) -> str:
    return f"{int(round(n)):,} AED"
