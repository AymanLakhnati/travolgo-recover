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


settings = Settings()
