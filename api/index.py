"""Vercel serverless entry for the FastAPI backend (backend/app).

The bundled SQLite DB is read-only on Vercel, so it is copied to /tmp on cold start; the replay cache
(cache/llm) is read in place. DEMO_MODE defaults to 1 here, so the public deployment makes no model calls
unless LIVE_ENABLED=1 and ANTHROPIC_API_KEY are set in the project's environment.
"""
import os, shutil, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
os.environ.setdefault("DEMO_MODE", "1")
os.environ.setdefault("PYTHONUTF8", "1")

_src = ROOT / "data" / "travolgo.db"
_dst = Path(tempfile.gettempdir()) / "travolgo.db"
if _src.exists() and not _dst.exists():
    shutil.copyfile(_src, _dst)
os.environ.setdefault("DB_PATH", str(_dst))

from app.main import app  # noqa: E402,F401
