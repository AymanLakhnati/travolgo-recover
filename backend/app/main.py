import importlib, logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .config import settings
from .db import init_db
from .schemas import Health
from .llm.live import live_available

log = logging.getLogger("travolgo")
app = FastAPI(title="TravolGo Recover", version="1.0")
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins.split(","), allow_origin_regex=settings.cors_origin_regex, allow_methods=["*"], allow_headers=["*"])


@app.on_event("startup")
def _startup() -> None:
    init_db()


class HealthOut(Health):
    live_enabled: bool = False


@app.get("/api/health", response_model=HealthOut)
def health() -> HealthOut:
    stub = (settings.cache_dir / "SOURCE").read_text().strip() if (settings.cache_dir / "SOURCE").exists() else "model"
    return HealthOut(ok=True, demo_mode=settings.demo_mode, has_key=bool(settings.anthropic_api_key), cache_source=stub,
                     live_enabled=live_available())


for _name in ["overview", "conversations", "winback", "price", "coach", "live", "dst"]:
    try:
        app.include_router(importlib.import_module(f"app.routers.{_name}").router, prefix="/api")
    except ModuleNotFoundError as e:  # router not written yet
        if e.name != f"app.routers.{_name}":
            raise
        log.warning("router %s not present yet", _name)
