# TravolGo Recover

Conversation intelligence and win-back for abandoned WhatsApp booking chats. Built as a one-night prototype for TravolGo's hotel-booking assistant.

**Live demo:** https://travolgo-recover.vercel.app (API: https://travolgo-recover-api.vercel.app/api/health). The public deployment runs in DEMO_MODE: it replays recorded Claude outputs, so it costs nothing to browse.

![Overview](docs/screenshots/overview.png)

## What it does
| | |
|---|---|
| **Autopsy** | Claude Haiku 5.5 triages every chat; Claude Opus 5.5 returns a structured autopsy for abandoned ones: drop turn, root cause (fixed 8-class taxonomy), verbatim evidence quote, value at stake in AED, recoverability 0-100. Quotes are verified in code. Cached system prompt; a Message Batches path is implemented (`precompute --batch`). |
| **Win-back agent** | Opus + tools `search_alternatives`, `check_price_drop`, `make_offer`. **The discount cap is enforced in code** (`backend/app/tools/offers.py`), not by the model. Drafts in the customer's language and script (EN/FR/MSA/Darija/Arabizi). Approve / edit / send in a WhatsApp-style preview. |
| **Beat this price** | Upload a competitor screenshot; Claude vision extracts hotel, dates and price; the agent counters from our inventory, and says so honestly when the cap doesn't allow a match. |
| **Bot coach** | Clusters failure reasons (TF-IDF + KMeans), proposes a system-prompt patch for the top 3 clusters and re-simulates 10 failed chats before/after. |
| **Live mode** | "Simulate new chat" streams a chat over SSE, then a live autopsy reasoning step by step. |
| **MCP server** | Use Recover from Claude or another MCP client: find lost bookings, price offers and save drafts for approval. It cannot approve or send. See [docs/MCP.md](docs/MCP.md). |
| **DEMO_MODE=1** | Replays cached model outputs. Zero API calls, no key needed. |

## Claude + rules (hybrid engine)
Deterministic rules run first (`backend/app/rules/`): language ID per message (script, Darija/Arabizi/French/English lexicons, digit-letters like 3/7/9), and multilingual detectors for price shock vs stated budget, slow replies and chasers, payment failures, trust doubts, unanswered questions, language requests and mismatch, customer corrections and sold-out dates. When the rules are confident they decide the language; otherwise Claude Haiku decides with the rule evidence in its prompt. Claude Opus keeps the root-cause decision, and the conversation page shows rule flags, the language decision and whether rules and Claude agree.

| Language accuracy | Claude only | Rules only | Claude + rules |
|---|---|---|---|
| Hard set (n=40) | 72.5% | 90.0% | 90.0% |
| Synthetic (n=300) | 94.0% | 100% | 100% |

Rules alone get root cause right on 76.5% of hard-set chats vs 100% for Opus, so Opus keeps that call. Caveat: the rules were written while looking at both sets, so these are not held-out numbers; 4 hard-set misses look like label noise (listed in `data/eval.json`). Reproduce: `python -m scripts.hybrid_eval`.

## Real data: MultiWOZ 2.2 hotel dialogues
The synthetic chats validate the pipeline; this part runs it on **real human dialogues**: the 132 hotel-only dialogues of
[MultiWOZ 2.2](https://github.com/budzianowski/multiwoz) (MIT licence, `data/dst/LICENSE.multiwoz`; dev 61 + test 71,
Cambridge UK), the same evaluation sets as the author's TravolGo take-home assessment (`data/dst/*_hotel.jsonl`, copied).

**Booking-state lab** (`backend/app/dst/`, API `/api/dst/*`): after every user turn, predict the 10 hotel slots (area,
price, type, stars, parking, internet, name, day, guests, nights). The assessment's rules baseline is copied unchanged
(file headers say so) and reproduces its saved predictions exactly (tested). Claude Haiku 5.5 reads the dialogue and
returns the slots as structured output; the hybrid gives Claude the rules' state plus the text span behind each value,
and the rules keep weekday/guests/nights/stars when they found one. Prompts and the hybrid design were chosen on DEV
(`data/dst/dev_tuning.json`); TEST was run once.

| TEST, 399 turns / 71 dialogues | JGA (95% CI) | slot acc | over-fill of gold-empty slots | median latency | API cost |
|---|---|---|---|---|---|
| predict nothing | 0.3% | 52.1% | - | - | $0 |
| rules baseline (assessment) | 49.1% (40.9-57.7) | 92.4% | 4.8% (99/2077) | 1.3 ms | $0 |
| Qwen2.5-1.5B local (assessment run 1) | 16.5% (12.6-21.0) | 73.4% | 19.9% (401/2020) | 0.77 s | $0 |
| Claude Haiku 5.5 | 49.4% (41.2-57.8) | 92.6% | 4.5% (93/2077) | 2.2 s | $0.07 |
| **Claude + rules** | **51.1% (43.1-59.6)** | **93.2%** | **3.9% (82/2077)** | 2.1 s | $0.08 |

Honest reading: the hybrid is best on every column except latency and has the fewest unsupported fills, but its +2.0
point JGA gain over the rules is inside the noise (paired dialogue bootstrap: -4.5 to +8.8 points). On DEV the rules
(written against train+dev) scored 60.4% and no Claude variant beat them (best hybrid 57.2%), so DEV flattered the
rules. Many remaining errors are annotation conventions (e.g. "a cheap hotel" sometimes labelled type=hotel). CIs use
the assessment's code (4,000 dialogue resamples, seed 12345). Reproduce from cache: `python -m scripts.dst_eval build`;
DEV scores: `python -m scripts.dst_eval score --split dev --variant v3 --hybrid-variant v3b`.

**Round 2: stronger models, few-shot, complementary metrics.** All choices on DEV, TEST run once for the winner.
DEV (313 turns; "val" = the 40 DEV dialogues outside a 21-dialogue few-shot pool, every 3rd DEV id):

| DEV | JGA | slot F1 | final-state acc | cost |
|---|---|---|---|---|
| rules (full DEV / val) | 60.4% / 61.7% | 92.5% / 91.3% | 59.0% / 60.0% | $0 |
| Haiku + rules (previous pick; full / val) | 57.2% / 59.8% | 91.1% / 90.2% | 55.7% / 57.5% | $0.07 |
| Sonnet 5.5 + rules (full / val) | 56.9% / 58.9% | 91.3% / 90.2% | 54.1% / 55.0% | $0.99 |
| **Opus 5.5 + rules** (full / val) | **61.0%** / 61.2% | 92.2% / 91.0% | 59.0% / 57.5% | $1.80 |
| Haiku + rules + 21 annotated few-shot dialogues (val) | 59.8% | 90.8% | 52.5% | $0.07 |
| Opus + rules + few-shot (val) | 57.9% | 90.9% | 52.5% | $1.73 |

TEST (399 turns / 71 dialogues), Opus row new:

| TEST | strict JGA (95% CI) | slot acc | slot F1 (P / R) | final-state acc (CI) | JGA w/o type (diagnostic) | over-fill | cost |
|---|---|---|---|---|---|---|---|
| rules | 49.1% (40.9-57.7) | 92.4% | 90.8% (92.3 / 89.3) | 43.7% (32.4-54.9) | 63.7% | 4.8% | $0 |
| Qwen 1.5B | 16.5% (12.6-21.0) | 73.4% | 70.2% (71.9 / 68.5) | 5.6% (1.4-11.3) | 22.8% | 19.9% | $0 |
| Haiku | 49.4% (41.2-57.8) | 92.6% | 91.7% (93.9 / 89.5) | 43.7% (32.4-54.9) | 64.4% | 4.5% | $0.07 |
| **Haiku + rules** | **51.1% (43.1-59.6)** | **93.2%** | **92.1% (94.2 / 90.0)** | 47.9% (36.6-59.2) | **66.4%** | **3.9%** | $0.08 |
| Opus + rules | 50.4% (41.2-59.5) | 92.9% | 92.0% (93.1 / 91.0) | 47.9% (36.6-59.2) | 66.2% | 5.3% | $2.30 |

Honest reading: Opus won on DEV (+3.8 pts over the Haiku hybrid) but not on TEST (-0.8 pts, paired CI -6.3 to +4.2;
vs rules +1.3, CI -4.7 to +7.0), at 28x the cost; few-shot examples hurt. The remaining errors are mostly annotation
conventions (type=hotel for a generic "a hotel", dontcare, when an offered hotel's name enters the state), which a
stronger reader does not fix. Slot F1 = turn-level micro precision/recall over non-empty values; final-state accuracy =
all 10 slots right after each dialogue's last user turn; JGA without type is a diagnostic only, because the type slot is
labelled inconsistently. Strict JGA remains the headline. Round-2 spend: about US$6.9. Reproduce:
`python -m scripts.dst_eval devrow --split dev [--subset val] --model opus --variant v3b --hybrid --routed` and `build`.

**Real chats in Recover** (`python -m scripts.import_multiwoz`, idempotent; `?dataset=multiwoz` on `/api/conversations`
and `/api/overview`, default stays `synthetic`): the 132 dialogues are stored with `dataset="multiwoz"` (ids 5001-5132).
Booked = a system turn confirms with a reference code or an explicit confirmation (`backend/app/dst/outcome.py`): 90
booked, 3 booking started but not completed, 39 information-only. Each dialogue is rebuilt from its last turn's history,
so the system's final reply is missing (one autopsy blamed a "missing reply" for that reason). Haiku triage agrees
with this label on 131/132. Opus hybrid autopsies of the 42 not-booked chats: missing_info 24,
no_availability_or_poor_alternatives 11, bot_misunderstanding 4, trust_or_safety_concern 2, slow_or_no_reply 1; all
42 quotes verified. A recurring finding: the agent answers "moderately priced" when asked for a price, never a figure.
The 8-cause taxonomy has no "just wanted information" class, so read the split in `data/multiwoz_import.json`.
**Revenue is an assumption** (`revenue_basis: "assumed"`): MultiWOZ has no prices, so nightly rate by price range
cheap/moderate/expensive = 60/100/160 GBP at 4.65 AED/GBP = 279/465/744 AED a night, x nights (`backend/app/currency.py`). Spend for all of this: about US$1.4.

## Deploy
Two Vercel projects: the repo root (`api/index.py`, FastAPI as a Python function, DB copied to /tmp on cold start) and `frontend/` (Next.js, `NEXT_PUBLIC_API_URL` pointing at the API). `DEMO_MODE` defaults to 1 there. Optional: set `LIVE_ENABLED=1` and `ANTHROPIC_API_KEY` on the API project to let visitors run real Claude calls on uploaded screenshots and win-back regenerations, limited to 5 per IP per hour and 60 per day per instance (`backend/app/llm/live.py`).

## Run it
```
run.bat          # Windows: creates venv, installs, starts API :8000 + UI :3000
```
or `make setup`, then `make api` and `make ui`. Copy `.env.example` to `.env`; default is `DEMO_MODE=1`. Set `DEMO_MODE=0` plus `ANTHROPIC_API_KEY` for live model calls.

Backend tests, with the virtualenv active (no API key and no model call needed):
```
python -m pip install -r backend/requirements.txt
cd backend && python -m pytest tests -q
```
GitHub Actions runs them on every push and pull request, plus the frontend type check and build (`.github/workflows/ci.yml`).

Shortcuts: `make test` (210 pytest: discount cap, schemas, revenue math, DEMO_MODE replay, data), `make e2e` (6 Playwright smoke tests on fixtures), `make e2e-real` (6 on the real API; run the API with DEMO_MODE=1).

## Results
**All money is in UAE dirhams (AED).** The product serves only the real MultiWOZ 2.2 data (132 dialogues, 90 booked, 42 not): **21,855 AED** at stake (assumed rates), **8,190 AED** recoverability-weighted. By root cause: missing info 10,695 AED (24 dialogues), no availability / poor alternatives 8,463 AED (11), bot misunderstanding 1,302 AED (4), trust or safety 930 AED (2), slow or no reply 465 AED (1). `scripts/convert_to_aed.py` moved the stored figures from the old 12.5 MAD/GBP basis (idempotent).

### Earlier synthetic set (no longer served; figures in MAD from the original generator, 1 AED = 2.7 MAD)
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
