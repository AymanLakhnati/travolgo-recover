# TravolGo Recover

Conversation intelligence and win-back for abandoned WhatsApp booking chats. Built as a one-night prototype for TravolGo's hotel-booking assistant.

![Overview](docs/screenshots/overview.png)

## What it does
| | |
|---|---|
| **Autopsy** | Claude Haiku 5.5 triages every chat; Claude Opus 5.5 returns a structured autopsy for abandoned ones: drop turn, root cause (fixed 8-class taxonomy), verbatim evidence quote, lost revenue in MAD, recoverability 0-100. Quotes are verified in code. Cached system prompt; a Message Batches path is implemented (`precompute --batch`). |
| **Win-back agent** | Opus + tools `search_alternatives`, `check_price_drop`, `make_offer`. **The discount cap is enforced in code** (`backend/app/tools/offers.py`), not by the model. Drafts in the customer's language and script (EN/FR/MSA/Darija/Arabizi). Approve / edit / send in a WhatsApp-style preview. |
| **Beat this price** | Upload a competitor screenshot; Claude vision extracts hotel, dates and price; the agent counters from our inventory, and says so honestly when the cap doesn't allow a match. |
| **Bot coach** | Clusters failure reasons (TF-IDF + KMeans), proposes a system-prompt patch for the top 3 clusters and re-simulates 10 failed chats before/after. |
| **Live mode** | "Simulate new chat" streams a chat over SSE, then a live autopsy reasoning step by step. |
| **DEMO_MODE=1** | Replays cached model outputs. Zero API calls, no key needed. |

## Run it
```
run.bat          # Windows: creates venv, installs, starts API :8000 + UI :3000
```
or `make setup`, then `make api` and `make ui`. Copy `.env.example` to `.env`; default is `DEMO_MODE=1`. Set `DEMO_MODE=0` plus `ANTHROPIC_API_KEY` for live model calls.

Tests: `make test` (115 pytest: discount cap, schemas, revenue math, DEMO_MODE replay, data), `make e2e` (6 Playwright smoke tests on fixtures), `make e2e-real` (6 on the real API; run the API with DEMO_MODE=1).

## Results (synthetic data; read the caveats)
- 300 chats, 195 abandoned, **1,057,485 MAD** lost, 625,352 MAD recoverability-weighted. See [docs/WHY_TRAVOLGO.md](docs/WHY_TRAVOLGO.md) and the [2-minute script](docs/DEMO_SCRIPT.md).
- Autopsy vs ground truth (n=300): abandoned detection 100%, language 94%, root cause 195/195, drop turn exact 100%, 0/195 non-verbatim quotes. **This is 100% because the synthetic chats are generated from the labels. It validates the pipeline, not real-world accuracy.**
- **Hard set (n=40, written by claude-sonnet-5-5 from hidden labels):** code-switching FR/Darija/Arabizi, typos, vague endings, 23 chats with a competing second reason, 6 that end in a booking. The pipeline saw only the text. Result: abandoned detection 100%, root cause 34/34, drop turn exact 34/34, **language 72.5%** (Arabizi vs Darija and English-with-Arabizi chats are genuinely ambiguous). So the hard set did **not** separate the model on root cause: LLM-written chats telegraph their reason, and both sides share the same taxonomy. It is not evidence of 100% on real customers. Reproduce: `python -m scripts.hard_set`.
- Bot coach: before/after **5/10 → 6/10** booked in simulation, within noise. The simulated customer is lenient; a strict persona gave 0/10 → 0/10 (`COACH_PERSONA=strict`, kept as a sensitivity check). Patches are hypotheses for a live A/B test. The shown run is the best of 3 patch iterations (5→5, 5→6, 5→5).
- Total API spend for everything, including experiments: about US$7.5.

| Conversation + autopsy | Win-back inbox |
|---|---|
| ![](docs/screenshots/conversation.png) | ![](docs/screenshots/winback.png) |
| **Beat this price** | **Live autopsy** |
| ![](docs/screenshots/price.png) | ![](docs/screenshots/live.png) |

## Architecture
FastAPI + SQLModel/SQLite, one LLM service layer (`backend/app/llm/service.py`) used by every call: structured outputs, prompt caching, cost and latency log, and the replay cache (`cache/llm/<task>/<key>.json`). Next.js 15 + Tailwind + Framer Motion + Recharts frontend. Plan and contract: [PLAN.md](PLAN.md), [docs/CONTRACT.md](docs/CONTRACT.md).

Notes on current models: Opus 5.5 rejects forced `tool_choice`, `thinking: disabled` and sampling parameters, so structured output uses `output_config.format` and agent loops use `tool_choice: auto`.

## What was cut / known gaps
- Embeddings: TF-IDF + KMeans (silhouette 0.10, loose clusters), not sentence-transformers/HDBSCAN.
- Win-back and coach used the sync path; the Batches path was only exercised on 3 chats (about 6 min latency).
- The 60-word draft limit is prompt-only (a few drafts run 63-64 words).
- In the coach simulation the 12% discount authority is prompt-level; the code cap applies in the win-back and price tools.
- No Arabic-text competitor screenshot; no Cmd-K palette; no mobile layout below ~768px.
- Arabic/Darija/Arabizi chat text is template-written and should be skimmed by a native speaker.
- `make seed` regenerates chats and wipes model outputs in the DB; re-run `make precompute` (free from cache) to restore.
