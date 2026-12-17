# Why TravolGo needs this

All numbers below are computed from the **synthetic** dataset in this repo (300 generated WhatsApp chats, 4 cities, 5 language registers, last ~60 days). They show what the tool surfaces, not TravolGo's real figures. Plug in real chats and the same pipeline gives real ones.

## What the data says
| | |
|---|---|
| Chats / abandoned | 300 / 195 (65%) |
| Revenue left on the table | **1,057,485 MAD** in ~60 days (avg 5,423 MAD per abandoned chat) |
| Recoverability-weighted | **625,352 MAD** (51 chats scored High 70+, worth 275,575 MAD) |
| #1 leak | Price too high: 54 chats, 307,965 MAD (29% of the loss) |
| Plausibly bot-fixable | missing info + language mismatch + bot misunderstanding + slow reply + payment friction = 529,065 MAD, 50% of the loss; none of these is a pricing problem |
| Non-English | 66% of lost MAD is in French, Arabic, Darija or Arabizi chats, the languages a generic English-first bot handles worst |
| Win-back drafts | the top 25 leads carry 380,850 MAD lost (257,509 MAD recoverability-weighted) |

## What it costs to know
The whole build (triage of 300 chats, 195 Opus autopsies, 25 agentic win-back drafts, price-beat and coach simulations, plus experiments) cost about **US$7.5** in API calls. One Opus autopsy is about US$0.011; one win-back draft with tool use about US$0.04. Against an average abandoned booking of ~5,400 MAD (~US$540), one recovered booking pays for thousands of drafts.

## Why this beats a dashboard
1. **Autopsy, not analytics:** every lost chat gets a drop turn, a verbatim evidence quote, a root cause and a recoverability score, so "why did we lose them" has an answer per chat.
2. **Win-back with guardrails:** the agent drafts in the customer's own language and script (Darija in Arabic script vs Arabizi), and the discount cap is enforced in code. The model cannot offer 90% off; the tool clamps it (tested).
3. **A loop back into the bot:** failure clusters become concrete system-prompt patches that can be A/B tested.

## Honest limits (say these out loud)
- Autopsy accuracy is 100% on this data (root cause 195/195, drop turn exact). That is because the chats are synthetic and generated from the ground-truth reason. It shows the pipeline is wired correctly, **not** that real-world accuracy is 100%. First real step: run the autopsy on 300 real chats and hand-label 50.
- On a harder set of 40 messy, code-switched chats written by a second model (Sonnet 5.5) from hidden labels, root cause was still 34/34 and language triage 72.5%. Two models agreeing on LLM-written chats is weak evidence; the real test is 50 hand-labelled real chats.
- The bot-coach simulation does **not** prove lift. Simulated before/after was 5/10 vs 6/10 booked, within noise, with a lenient simulated customer; a deliberately strict customer persona gave 0/10 vs 0/10. Treat patches as hypotheses for a live A/B test.
- Language triage was 94%: 15 Arabizi chats were labelled Darija. Real mixed-script chats will blur this more.
