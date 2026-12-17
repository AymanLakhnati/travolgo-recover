"""Central settings. Everything env-driven; DEMO_MODE=1 means zero network calls."""
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=str(ROOT / ".env"), extra="ignore")

    anthropic_api_key: str = ""
    demo_mode: bool = False
    haiku_model: str = "claude-haiku-5-5"
    opus_model: str = "claude-opus-5-5"
    db_path: Path = ROOT / "data" / "travolgo.db"
    cache_dir: Path = ROOT / "cache" / "llm"
    samples_dir: Path = ROOT / "cache" / "samples"
    max_discount_pct: float = 12.0      # HARD cap, enforced in tools/offers.py
    min_margin_pct: float = 8.0         # never go below this margin on a hotel
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    cors_origin_regex: str = r"https?://(localhost|127\.0\.0\.1)(:\d+)?|https://[a-z0-9-]+\.vercel\.app"
    # Public deployment: DEMO_MODE=1 replays cached outputs. LIVE_ENABLED=1 (plus a key) lets visitors trigger a few
    # real Claude calls (screenshot price-beat, win-back regenerate), rate-limited server-side.
    live_enabled: bool = False
    live_per_ip_hour: int = 5
    live_daily_cap: int = 60


settings = Settings()
