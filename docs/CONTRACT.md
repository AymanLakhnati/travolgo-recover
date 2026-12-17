# Build contract (read before touching anything)

Repo root: `C:\dev\travolgo-recover`. Python: `.venv\Scripts\python` (already has deps). Run backend commands from `backend/`
(`..\.venv\Scripts\python -m pytest`, `..\.venv\Scripts\python -m scripts.gen_data`). Secrets: `.env` at root (DO NOT print, log, commit or copy it).
Read `PLAN.md` + `backend/app/{config,models,schemas,main}.py` + `backend/app/llm/service.py` first. **They are frozen**: don't edit them.
If you need a change to a frozen file, message the lead (describe it in your final report) and work around it meanwhile.

## Hard rules
- ALL model calls go through `app.llm.service.llm.complete(...)` (or `.run_batch`). No direct `anthropic` use elsewhere.
- Models: `settings.haiku_model` (triage), `settings.opus_model` (everything else). Opus 5.5 rejects forced tool_choice, thinking:disabled, temperature/top_p. Use `schema=` (structured outputs) or tool_choice auto.
  Pass `effort="low"|"medium"|"high"` for Opus (default is medium). Haiku: no effort needed.
- Cache keys (`task`, `key`) are the replay contract: DEMO_MODE=1 only loads `cache/llm/<task>/<key>.json`. Keys MUST be deterministic from stable ids
  (e.g. task="autopsy", key=str(conv_id)). Never put timestamps/random in keys. In DEMO_MODE a CacheMiss must degrade gracefully (nearest cached result or a clear 404/empty), never a 500.
- Live conversations (is_live=True) use ids >= 1000 and key=`live_<scenario_id>` so DEMO_MODE can replay them.
- Cost safety: precompute runs spend real money. Total budget for the whole project ≈ US$25. Use `use_cache=True` (default) so reruns are free; test on 3-5 items before any bulk run; Opus calls ~US$0.015 each.
- Python 3.13 on Windows, paths via pathlib, UTF-8 everywhere (Arabic!). Set `PYTHONUTF8=1` if printing Arabic.
- Commit nothing; the lead commits. Don't create git repos. Don't touch files you don't own. Don't run long-lived servers without stopping them (stop only processes you started).
- Source honesty: if anything is stubbed, set `source="stub"` and say so in your report. No fake "model" outputs.

## File ownership
| Agent | Owns |
|---|---|
| A data | `backend/scripts/gen_data.py`, `backend/scripts/seed.py`, `backend/app/tools/inventory.py`, `data/*`, `backend/tests/test_data.py`, writes `data/READY` when `data/travolgo.db` is final |
| B autopsy | `backend/app/services/{triage,autopsy,live,revenue,overview}.py`, `backend/scripts/{precompute,eval}.py`, `backend/app/routers/{overview,conversations,live}.py`, `backend/tests/{test_revenue,test_schemas,test_demo_mode,test_autopsy}.py` |
| C winback | `backend/app/tools/offers.py`, `backend/app/services/{winback,vision,coach}.py`, `backend/scripts/precompute_c.py`, `backend/app/routers/{winback,price,coach}.py`, `backend/tests/test_discount_cap.py`, `test_winback.py`, `cache/samples/*` |
| D frontend | everything under `frontend/` |

## Dependencies between agents
- A produces `data/travolgo.db` (tables Hotel, Conversation, Message + 12 live scenarios in `data/live_scenarios.json`) FIRST (target: within 25 min) and writes `data/READY`.
  B and C: write your code immediately; poll for `data/READY` before running anything that needs data. Until then use tiny in-memory fixtures in tests.
- `app/tools/inventory.py` (A) exposes: `search_hotels(city, max_price=None, tags=None, limit=5) -> list[dict]`, `get_hotel(hotel_id) -> dict|None`, `price_feed(hotel_id, check_in, check_out) -> dict`  (deterministic simulated price, includes `drop_pct` 0-15 seeded by hotel_id+dates). C's tools wrap these.
- B owns `autopsy`/`triage` rows. C reads Autopsy rows (needs `data/precompute_b.done` marker written by B's precompute) for win-back leads and coach clustering.
- Live scenario JSON (A): `[{"id": "live_01", "city", "language", "hotel_id", "nights", "quoted_nightly_mad", "gt_reason", "gt_drop_turn", "messages": [{"sender","text"}]}]`.
- Root-cause taxonomy: `app.schemas.ROOT_CAUSES`. Language values: `app.schemas.LANGUAGES`.

## API (paths exactly as in PLAN.md §7; response models in app/schemas.py)
`GET /api/health` (done) · `GET /api/overview` → `Overview` · `GET /api/conversations` → `ConvList` · `GET /api/conversations/{id}` → `ConvDetail` ·
`GET /api/winback?status=` → `list[WinbackDraftOut]` · `POST /api/winback/{conv_id}/draft` → `WinbackDraftOut` · `PATCH /api/winback/{draft_id}` (`WinbackPatch`) → `WinbackDraftOut` ·
`POST /api/winback/{draft_id}/send` → `SendResult` · `POST /api/price/beat` (multipart: `image` file or `sample_id` form field) → `PriceBeatResult` · `GET /api/price/samples` → `[{id,label,url}]` (images served from `/api/price/samples/{id}.png`) ·
`GET /api/coach` → `CoachOut` · `POST /api/live/start` → `LiveStart` · `GET /api/live/{conv_id}/stream` (SSE; events: `message` {idx,sender,text,ts}, `step` {i,text}, `autopsy` AutopsyOut, `done` {}) · `GET /api/costs` → `CostSummary`.
Conversation list query params: `city, language, reason, status(abandoned|booked|all), q, sort(lost|recent|recov), limit(default 50), offset`.
Frontend base URL: `NEXT_PUBLIC_API_URL` default `http://localhost:8000`.

## Definition of done per agent
Your tests pass; you ran your code for real; your final report lists: files written, commands to run, what you verified, anything cut/stubbed, API cost spent.
