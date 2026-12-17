# 2-minute demo script

Setup: `run.bat`, open http://localhost:3000 (DEMO MODE badge visible, works offline).

**0:00 Overview (20s).** "300 WhatsApp booking chats, 65% abandoned: 1.06M MAD left on the table in two months, 625k of it recoverable by score. This Sankey shows where it leaks: price is the biggest, but half the lost money is bot-fixable: missing info, language, slow replies. 66% is outside English." Point at the eval card: "autopsy accuracy 100% on synthetic data, clean by construction, I'd validate on 50 hand-labelled real chats first."

**0:20 Conversation (30s).** Conversations → chat #143 (Darija, Marrakech). "Haiku triages, Opus does the autopsy. The red marker is the drop turn: the customer said it's too expensive and the bot offered nothing cheaper. The quote is verbatim and verified in code. 21,390 MAD lost, recoverability 60." Click **Draft win-back**.

**0:50 Win-back (30s).** "The agent searched alternatives, checked price drops, and made an offer. The 12% discount cap lives in code: ask the model for 90% and the tool clamps it (there's a test). The reply is in the customer's own language and script." Edit a word, Approve, Send; the WhatsApp preview ticks.

**1:20 Beat this price (15s).** Pick sample 3 (Istanbul, competitor 20% cheaper). "Vision reads the screenshot. We can't honestly beat 20% under the cap, so it says so and offers a better-fit alternative."

**1:35 Live (20s).** Click **Simulate new chat**. "A chat streams in, then the autopsy reasons step by step and lands on a root cause."

**1:55 Close (5s).** Bot coach: "failure clusters become system-prompt patches. The sim lift is within noise, so I'd A/B it live. With your real chats this is a day of work."

Fallbacks: everything replays from `cache/llm`, so no network is needed. If a page misbehaves, refresh; it is stateless.
