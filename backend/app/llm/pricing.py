"""USD per 1M tokens: (input, output, cache_read, cache_write_5m). Verified against claude-api skill 2026-11."""
PRICES = {
    "claude-haiku-5-5": (0.10, 0.50, 0.01, 0.125),
    "claude-opus-5-5": (4.00, 20.00, 0.20, 5.00),
    "claude-sonnet-5-5": (2.00, 10.00, 0.10, 2.50),
}


def cost_usd(model: str, in_tok: int, out_tok: int, cache_read: int = 0, cache_write: int = 0, batch: bool = False) -> float:
    pi, po, pr, pw = PRICES.get(model, (4.0, 20.0, 0.2, 5.0))
    c = (in_tok * pi + out_tok * po + cache_read * pr + cache_write * pw) / 1_000_000
    return round(c * (0.5 if batch else 1.0), 6)
