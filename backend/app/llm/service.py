"""The ONE place model calls happen.

* DEMO_MODE=1  -> replay from cache/llm/<task>/<key>.json, never touches the network (CacheMiss on absence).
* DEMO_MODE=0  -> call Anthropic, record the response into the same cache file, log cost + latency to LLMCall.

Notes on current API (claude-api skill, 2026-11): Opus 5.5 / Sonnet 5.5 reject forced tool_choice and
`thinking: disabled`, and reject temperature/top_p. So structured output uses output_config.format
(json_schema), and tool loops use tool_choice=auto.
"""
from __future__ import annotations
import asyncio, hashlib, json, re, time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Optional, Type
import anthropic
from pydantic import BaseModel
from sqlmodel import Session
from ..config import settings
from ..db import engine
from ..models import LLMCall
from .pricing import cost_usd
from .live import force_live


class CacheMiss(Exception):
    pass


@dataclass
class LLMResult:
    text: str = ""
    data: Optional[dict] = None
    content: list = field(default_factory=list)      # raw content blocks as plain dicts (for tool loops)
    stop_reason: str = ""
    usage: dict = field(default_factory=dict)
    cost_usd: float = 0.0
    latency_ms: int = 0
    replay: bool = False


def _slug(s: str) -> str:
    return re.sub(r"[^A-Za-z0-9_.-]+", "_", s)[:120]


def stable_hash(*parts: Any) -> str:
    return hashlib.sha256(json.dumps(parts, sort_keys=True, default=str).encode()).hexdigest()[:16]


def strict_schema(model: Type[BaseModel]) -> dict:
    """pydantic -> JSON schema acceptable to structured outputs (additionalProperties:false, no numeric bounds)."""
    schema = model.model_json_schema()

    def walk(n: Any):
        if isinstance(n, dict):
            if n.get("type") == "object" or "properties" in n:
                n["additionalProperties"] = False
                n.setdefault("required", list(n.get("properties", {}).keys()))
            for k in ("minimum", "maximum", "minLength", "maxLength", "default", "title", "minItems", "maxItems"):
                n.pop(k, None)
            for v in n.values():
                walk(v)
        elif isinstance(n, list):
            for v in n:
                walk(v)
    walk(schema)
    return schema


class LLMService:
    def __init__(self) -> None:
        self._client: Optional[anthropic.AsyncAnthropic] = None
        self.replays = 0

    @property
    def client(self) -> anthropic.AsyncAnthropic:
        if self._client is None:
            if not settings.anthropic_api_key:
                raise RuntimeError("ANTHROPIC_API_KEY not set (use DEMO_MODE=1 to replay cached outputs)")
            self._client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key, max_retries=3, timeout=180)
        return self._client

    # ---- cache ----
    def _path(self, task: str, key: str) -> Path:
        return settings.cache_dir / _slug(task) / f"{_slug(key)}.json"

    def has_cached(self, task: str, key: str) -> bool:
        return self._path(task, key).exists()

    def load_cached(self, task: str, key: str) -> LLMResult:
        p = self._path(task, key)
        if not p.exists():
            raise CacheMiss(f"{task}/{key}")
        d = json.loads(p.read_text(encoding="utf-8"))
        return LLMResult(**{**d, "replay": True})

    def _store(self, task: str, key: str, r: LLMResult) -> None:
        p = self._path(task, key)
        d = {k: v for k, v in r.__dict__.items() if k != "replay"}
        try:
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")
        except OSError:      # read-only filesystem (serverless deploy): the result is still returned, just not cached
            pass

    def _log(self, task: str, model: str, r: LLMResult) -> None:
        u = r.usage
        try:
            self._log_row(task, model, r, u)
        except Exception:    # logging must never break a model call
            pass

    def _log_row(self, task: str, model: str, r: LLMResult, u: dict) -> None:
        with Session(engine) as s:
            s.add(LLMCall(task=task, model=model, in_tok=u.get("in", 0), out_tok=u.get("out", 0),
                          cache_read_tok=u.get("cache_read", 0), cache_write_tok=u.get("cache_write", 0),
                          cost_usd=r.cost_usd, latency_ms=r.latency_ms))
            s.commit()

    # ---- main entry ----
    async def complete(
        self, *, task: str, key: str, model: str, system: str, messages: list[dict],
        schema: Optional[Type[BaseModel]] = None, tools: Optional[list[dict]] = None,
        max_tokens: int = 4096, effort: Optional[str] = None, cache_system: bool = True,
        use_cache: bool = True, record: bool = True,
    ) -> LLMResult:
        """use_cache=True: replay if a cache file exists (always, in DEMO_MODE; in live mode only when
        settings say so via `use_cache`). In live mode with use_cache=False we always call and re-record."""
        if settings.demo_mode and not force_live.get():
            r = self.load_cached(task, key)          # raises CacheMiss; callers decide on fallback
            self.replays += 1
            return r
        if use_cache and self.has_cached(task, key):
            return self.load_cached(task, key)

        sys_blocks = [{"type": "text", "text": system, **({"cache_control": {"type": "ephemeral"}} if cache_system else {})}]
        kwargs: dict[str, Any] = dict(model=model, max_tokens=max_tokens, system=sys_blocks, messages=messages)
        oc: dict[str, Any] = {}
        if effort:
            oc["effort"] = effort
        if schema is not None:
            oc["format"] = {"type": "json_schema", "schema": strict_schema(schema)}
        if oc:
            kwargs["output_config"] = oc
        if tools:
            kwargs["tools"] = tools
        t0 = time.perf_counter()
        resp = await self.client.messages.create(**kwargs)
        ms = int((time.perf_counter() - t0) * 1000)
        r = self._from_response(resp, model, ms, schema)
        if record:
            self._store(task, key, r)
        self._log(task, model, r)
        return r

    def _from_response(self, resp: Any, model: str, ms: int, schema: Optional[Type[BaseModel]]) -> LLMResult:
        blocks = [b.model_dump(exclude_none=True) for b in resp.content]
        text = "".join(b.get("text", "") for b in blocks if b["type"] == "text")
        data = None
        if schema is not None and text.strip():
            data = schema.model_validate_json(text).model_dump()   # validates; raises on bad JSON
        u = resp.usage
        usage = {"in": u.input_tokens, "out": u.output_tokens,
                 "cache_read": getattr(u, "cache_read_input_tokens", 0) or 0,
                 "cache_write": getattr(u, "cache_creation_input_tokens", 0) or 0}
        return LLMResult(text=text, data=data, content=blocks, stop_reason=resp.stop_reason or "", usage=usage,
                         cost_usd=cost_usd(model, usage["in"], usage["out"], usage["cache_read"], usage["cache_write"]),
                         latency_ms=ms)

    # ---- Batches API path (bulk precompute, 50% cost) ----
    async def run_batch(self, task: str, model: str, system: str, items: list[dict],
                        schema: Optional[Type[BaseModel]], max_tokens: int = 2048, effort: Optional[str] = None,
                        poll_s: float = 15.0) -> dict[str, LLMResult]:
        """items: [{"key": str, "messages": [...]}]. Writes each result to cache. Returns key -> LLMResult."""
        assert not settings.demo_mode
        reqs = []
        for it in items:
            oc: dict[str, Any] = {}
            if effort:
                oc["effort"] = effort
            if schema is not None:
                oc["format"] = {"type": "json_schema", "schema": strict_schema(schema)}
            params: dict[str, Any] = dict(model=model, max_tokens=max_tokens, messages=it["messages"],
                                          system=[{"type": "text", "text": system, "cache_control": {"type": "ephemeral"}}])
            if oc:
                params["output_config"] = oc
            reqs.append({"custom_id": _slug(it["key"])[:64], "params": params})
        batch = await self.client.messages.batches.create(requests=reqs)
        while True:
            b = await self.client.messages.batches.retrieve(batch.id)
            if b.processing_status == "ended":
                break
            await asyncio.sleep(poll_s)
        out: dict[str, LLMResult] = {}
        by_id = {_slug(it["key"])[:64]: it["key"] for it in items}
        async for res in await self.client.messages.batches.results(batch.id):
            if res.result.type != "succeeded":
                continue
            r = self._from_response(res.result.message, model, 0, schema)
            r.cost_usd = round(r.cost_usd * 0.5, 6)       # batch discount
            key = by_id[res.custom_id]
            self._store(task, key, r)
            self._log(task + ":batch", model, r)
            out[key] = r
        return out


llm = LLMService()
