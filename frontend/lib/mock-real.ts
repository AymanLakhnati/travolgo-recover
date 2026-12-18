// Fixtures for NEXT_PUBLIC_MOCK=1, generated from the real API (DEMO_MODE) on the MultiWOZ 2.2 hotel data.
// Money is AED (assumed nightly rate). Regenerate rather than hand-edit.
import type { ConvDetail, ConvSummary, Overview } from "./types";

export const REAL_OVERVIEW = {
 "kpis": {
  "total": 132,
  "abandoned": 42,
  "abandon_rate": 0.3182,
  "lost_mad": 21855,
  "recoverable_mad": 8190
 },
 "sankey_nodes": [
  {
   "name": "Not-booked dialogues"
  },
  {
   "name": "missing_info"
  },
  {
   "name": "no_availability_or_poor_alternatives"
  },
  {
   "name": "bot_misunderstanding"
  },
  {
   "name": "trust_or_safety_concern"
  },
  {
   "name": "slow_or_no_reply"
  },
  {
   "name": "High (70+)"
  },
  {
   "name": "Medium (40-69)"
  },
  {
   "name": "Low (<40)"
  }
 ],
 "sankey_links": [
  {
   "source": 0,
   "target": 1,
   "value": 10695
  },
  {
   "source": 0,
   "target": 2,
   "value": 8463
  },
  {
   "source": 0,
   "target": 3,
   "value": 1302
  },
  {
   "source": 0,
   "target": 4,
   "value": 930
  },
  {
   "source": 0,
   "target": 5,
   "value": 465
  },
  {
   "source": 1,
   "target": 6,
   "value": 465
  },
  {
   "source": 1,
   "target": 7,
   "value": 6138
  },
  {
   "source": 1,
   "target": 8,
   "value": 4092
  },
  {
   "source": 2,
   "target": 7,
   "value": 5022
  },
  {
   "source": 2,
   "target": 8,
   "value": 3441
  },
  {
   "source": 3,
   "target": 8,
   "value": 1302
  },
  {
   "source": 4,
   "target": 7,
   "value": 465
  },
  {
   "source": 4,
   "target": 8,
   "value": 465
  },
  {
   "source": 5,
   "target": 8,
   "value": 465
  }
 ],
 "heatmap": [
  {
   "city": "Cambridge",
   "language": "en",
   "lost_mad": 21855,
   "count": 42
  }
 ],
 "by_cause": [
  {
   "cause": "missing_info",
   "count": 24,
   "lost_mad": 10695,
   "avg_recoverability": 39.2
  },
  {
   "cause": "no_availability_or_poor_alternatives",
   "count": 11,
   "lost_mad": 8463,
   "avg_recoverability": 40.2
  },
  {
   "cause": "bot_misunderstanding",
   "count": 4,
   "lost_mad": 1302,
   "avg_recoverability": 22.5
  },
  {
   "cause": "trust_or_safety_concern",
   "count": 2,
   "lost_mad": 930,
   "avg_recoverability": 30.0
  },
  {
   "cause": "slow_or_no_reply",
   "count": 1,
   "lost_mad": 465,
   "avg_recoverability": 12.0
  }
 ],
 "eval": null,
 "cost": {
  "calls": 0,
  "total_usd": 0,
  "p50_ms": 0,
  "by_task": {}
 },
 "source": "model",
 "dataset": "multiwoz",
 "revenue_basis": "assumed",
 "revenue_note": "Assumed, not quoted: MultiWOZ has no prices. Nightly rate by the user's price range cheap/moderate/expensive = 60/100/160 GBP (rough public Cambridge averages; moderate when no range was given) at 4.65 AED per GBP = 279/465/744 AED a night, x nights stated (else 1), one room. All amounts in UAE dirhams (AED).",
 "dataset_note": "132 real hotel-only dialogues from MultiWOZ 2.2 (dev 61 + test 71, MIT licence), Cambridge UK, English, crowd-sourced Wizard-of-Oz chats. Booked = a system turn confirms with a reference code; the system's final reply after the last user turn is not in the source data. Root causes come from Claude Opus with rule evidence; most not-booked chats were information-only requests, which the 8-cause taxonomy has no class for.",
 "outcomes": {
  "booked": 90,
  "info_only": 39,
  "booking_not_completed": 3
 },
 "currency": "AED"
} as unknown as Overview;

export const REAL_CONVS: ConvSummary[] = [
 {
  "id": 5084,
  "city": "Cambridge",
  "language": "en",
  "started_at": "2026-11-26T14:00:00",
  "n_messages": 15,
  "booked": false,
  "root_cause": "no_availability_or_poor_alternatives",
  "recoverability": 45,
  "lost_mad": 2325,
  "is_live": false,
  "dataset": "multiwoz",
  "revenue_basis": "assumed"
 },
 {
  "id": 5130,
  "city": "Cambridge",
  "language": "en",
  "started_at": "2026-12-10T00:00:00",
  "n_messages": 17,
  "booked": false,
  "root_cause": "no_availability_or_poor_alternatives",
  "recoverability": 35,
  "lost_mad": 2232,
  "is_live": false,
  "dataset": "multiwoz",
  "revenue_basis": "assumed"
 },
 {
  "id": 5115,
  "city": "Cambridge",
  "language": "en",
  "started_at": "2026-12-05T15:00:00",
  "n_messages": 7,
  "booked": false,
  "root_cause": "missing_info",
  "recoverability": 85,
  "lost_mad": 465,
  "is_live": false,
  "dataset": "multiwoz",
  "revenue_basis": "assumed"
 },
 {
  "id": 5063,
  "city": "Cambridge",
  "language": "en",
  "started_at": "2026-11-20T11:00:00",
  "n_messages": 11,
  "booked": false,
  "root_cause": "missing_info",
  "recoverability": 55,
  "lost_mad": 465,
  "is_live": false,
  "dataset": "multiwoz",
  "revenue_basis": "assumed"
 },
 {
  "id": 5057,
  "city": "Cambridge",
  "language": "en",
  "started_at": "2026-11-18T17:00:00",
  "n_messages": 13,
  "booked": false,
  "root_cause": "no_availability_or_poor_alternatives",
  "recoverability": 50,
  "lost_mad": 465,
  "is_live": false,
  "dataset": "multiwoz",
  "revenue_basis": "assumed"
 },
 {
  "id": 5018,
  "city": "Cambridge",
  "language": "en",
  "started_at": "2026-11-07T08:00:00",
  "n_messages": 9,
  "booked": false,
  "root_cause": "missing_info",
  "recoverability": 55,
  "lost_mad": 465,
  "is_live": false,
  "dataset": "multiwoz",
  "revenue_basis": "assumed"
 },
 {
  "id": 5042,
  "city": "Cambridge",
  "language": "en",
  "started_at": "2026-11-14T08:00:00",
  "n_messages": 13,
  "booked": false,
  "root_cause": "no_availability_or_poor_alternatives",
  "recoverability": 45,
  "lost_mad": 279,
  "is_live": false,
  "dataset": "multiwoz",
  "revenue_basis": "assumed"
 },
 {
  "id": 5023,
  "city": "Cambridge",
  "language": "en",
  "started_at": "2026-11-08T19:00:00",
  "n_messages": 11,
  "booked": false,
  "root_cause": "missing_info",
  "recoverability": 50,
  "lost_mad": 279,
  "is_live": false,
  "dataset": "multiwoz",
  "revenue_basis": "assumed"
 },
 {
  "id": 5132,
  "city": "Cambridge",
  "language": "en",
  "started_at": "2026-12-10T14:00:00",
  "n_messages": 5,
  "booked": true,
  "root_cause": null,
  "recoverability": null,
  "lost_mad": 0,
  "is_live": false,
  "dataset": "multiwoz",
  "revenue_basis": "assumed"
 },
 {
  "id": 5131,
  "city": "Cambridge",
  "language": "en",
  "started_at": "2026-12-10T07:00:00",
  "n_messages": 13,
  "booked": true,
  "root_cause": null,
  "recoverability": null,
  "lost_mad": 0,
  "is_live": false,
  "dataset": "multiwoz",
  "revenue_basis": "assumed"
 },
 {
  "id": 5129,
  "city": "Cambridge",
  "language": "en",
  "started_at": "2026-12-09T17:00:00",
  "n_messages": 7,
  "booked": true,
  "root_cause": null,
  "recoverability": null,
  "lost_mad": 0,
  "is_live": false,
  "dataset": "multiwoz",
  "revenue_basis": "assumed"
 },
 {
  "id": 5127,
  "city": "Cambridge",
  "language": "en",
  "started_at": "2026-12-09T03:00:00",
  "n_messages": 9,
  "booked": true,
  "root_cause": null,
  "recoverability": null,
  "lost_mad": 0,
  "is_live": false,
  "dataset": "multiwoz",
  "revenue_basis": "assumed"
 }
] as unknown as ConvSummary[];

export const REAL_DETAILS: Record<number, ConvDetail> = {
 "5063": {
  "conv": {
   "id": 5063,
   "city": "Cambridge",
   "language": "en",
   "started_at": "2026-11-20T11:00:00",
   "n_messages": 11,
   "booked": false,
   "root_cause": "missing_info",
   "recoverability": 55,
   "lost_mad": 465,
   "is_live": false,
   "dataset": "multiwoz",
   "revenue_basis": "assumed"
  },
  "messages": [
   {
    "idx": 0,
    "sender": "customer",
    "text": "Yo, I'm looking for a place to stay that's as awesome as me. four stars! It's gotta have free wifi, so I can do my social media, know what I mean?",
    "ts": "2026-11-20T11:00:00"
   },
   {
    "idx": 1,
    "sender": "bot",
    "text": "I have many options for you - what's your price range or the area you're looking in?",
    "ts": "2026-11-20T11:01:00"
   },
   {
    "idx": 2,
    "sender": "customer",
    "text": "I don't really have a price range. Anything is fine. I would like it to have free parking and wifi, though. And of course, 4 stars like I mentioned.",
    "ts": "2026-11-20T11:02:00"
   },
   {
    "idx": 3,
    "sender": "bot",
    "text": "Do you have a preference for a hotel versus a guesthouse?",
    "ts": "2026-11-20T11:03:00"
   },
   {
    "idx": 4,
    "sender": "customer",
    "text": "No, either will work just fine.",
    "ts": "2026-11-20T11:04:00"
   },
   {
    "idx": 5,
    "sender": "bot",
    "text": "How about Archway House? It's located at 52 Gilbert Road.",
    "ts": "2026-11-20T11:05:00"
   },
   {
    "idx": 6,
    "sender": "customer",
    "text": "That's great. Can you give me the area and price range, please?",
    "ts": "2026-11-20T11:06:00"
   },
   {
    "idx": 7,
    "sender": "bot",
    "text": "Certainly! The Archway House is in the north area and has a moderate price range.",
    "ts": "2026-11-20T11:07:00"
   },
   {
    "idx": 8,
    "sender": "customer",
    "text": "What's its address?",
    "ts": "2026-11-20T11:08:00"
   },
   {
    "idx": 9,
    "sender": "bot",
    "text": "It's located at 52 Gilbert Road.",
    "ts": "2026-11-20T11:09:00"
   },
   {
    "idx": 10,
    "sender": "customer",
    "text": "Thank you very much!",
    "ts": "2026-11-20T11:10:00"
   }
  ],
  "triage": {
   "abandoned": true,
   "language": "en",
   "intent": "4-star hotel or guesthouse with free wifi and parking, no city stated",
   "budget_mad": null
  },
  "autopsy": {
   "drop_turn": 10,
   "root_cause": "missing_info",
   "evidence_quote": "I would like it to have free parking and wifi, though. And of course, 4 stars like I mentioned.",
   "lost_revenue_mad": 465,
   "recoverability": 55,
   "summary": "The bot suggested Archway House without confirming the required free wifi, free parking or 4-star rating and gave only a vague 'moderate' price, so no booking followed.",
   "reasoning_steps": [
    "Customer wanted a 4-star stay with free wifi and free parking; budget was open.",
    "Bot proposed Archway House but never confirmed wifi, parking or star rating.",
    "The price question got only a vague 'moderate price range', with no figure, dates or booking step.",
    "Missing info beats bot misunderstanding: the customer stayed polite, but key facts and a price were never supplied.",
    "No price, dates or nights were quoted, so estimated lost revenue is 0 AED.",
    "Moderately recoverable: the customer was friendly, and confirming the amenities and a firm price could restart the booking."
   ]
  },
  "autopsy_source": "model",
  "quote_verified": true,
  "gt": {
   "abandoned": true,
   "drop_turn": 10,
   "reason": null,
   "lost_mad": 465
  },
  "signals": {
   "language": {
    "label": "en",
    "confidence": 0.969,
    "scores": {
     "en": 0.985,
     "fr": 0.015,
     "ar": 0.0,
     "darija": 0.0,
     "arabizi": 0.0
    },
    "source": "rules",
    "claude_label": "en"
   },
   "flags": [
    {
     "id": "question_unanswered",
     "label": "Question about wifi not addressed in the next bot reply",
     "cause": "missing_info",
     "severity": "low",
     "evidence": "Yo, I'm looking for a place to stay that's as awesome as me. four stars! It's gotta have free wifi, so I can do my social media, know what…",
     "turn": 0
    }
   ],
   "rule_cause": null,
   "claude_cause": "missing_info",
   "agrees": null
  },
  "dataset": "multiwoz",
  "revenue_basis": "assumed",
  "revenue_note": "Assumed, not quoted: MultiWOZ has no prices. Nightly rate by the user's price range cheap/moderate/expensive = 60/100/160 GBP (rough public Cambridge averages; moderate when no range was given) at 4.65 AED per GBP = 279/465/744 AED a night, x nights stated (else 1), one room. All amounts in UAE dirhams (AED)."
 },
 "5084": {
  "conv": {
   "id": 5084,
   "city": "Cambridge",
   "language": "en",
   "started_at": "2026-11-26T14:00:00",
   "n_messages": 15,
   "booked": false,
   "root_cause": "no_availability_or_poor_alternatives",
   "recoverability": 45,
   "lost_mad": 2325,
   "is_live": false,
   "dataset": "multiwoz",
   "revenue_basis": "assumed"
  },
  "messages": [
   {
    "idx": 0,
    "sender": "customer",
    "text": "I'm looking for an expensive hotel to stay in.",
    "ts": "2026-11-26T14:00:00"
   },
   {
    "idx": 1,
    "sender": "bot",
    "text": "I found 5 places, university arms hotel has good ratings",
    "ts": "2026-11-26T14:01:00"
   },
   {
    "idx": 2,
    "sender": "customer",
    "text": "Is that a hotel or guesthouse? I prefer an expensive guesthouse if possible.",
    "ts": "2026-11-26T14:02:00"
   },
   {
    "idx": 3,
    "sender": "bot",
    "text": "I couldn't find any expensive guest houses. Perhaps a different price range or another style of hotel?",
    "ts": "2026-11-26T14:03:00"
   },
   {
    "idx": 4,
    "sender": "customer",
    "text": "Can you try searching for moderate priced hotels?",
    "ts": "2026-11-26T14:04:00"
   },
   {
    "idx": 5,
    "sender": "bot",
    "text": "I have both moderate guesthouses and hotels across the city. Do you have an area preference?",
    "ts": "2026-11-26T14:05:00"
   },
   {
    "idx": 6,
    "sender": "customer",
    "text": "I prefer the east and would like free wifi",
    "ts": "2026-11-26T14:06:00"
   },
   {
    "idx": 7,
    "sender": "bot",
    "text": "I have 3 guesthouse matching your description. One has no parking. I can book you at the carolina bed and breakfast if you would like.",
    "ts": "2026-11-26T14:07:00"
   },
   {
    "idx": 8,
    "sender": "customer",
    "text": "That could be really nice, thank you.",
    "ts": "2026-11-26T14:08:00"
   },
   {
    "idx": 9,
    "sender": "bot",
    "text": "OK, to book a room I need to know your arrival day, the number of nights you're staying, and how many people are in your party.",
    "ts": "2026-11-26T14:09:00"
   },
   {
    "idx": 10,
    "sender": "customer",
    "text": "Please, book the hotel for 5 days for 4 people starting on Friday.",
    "ts": "2026-11-26T14:10:00"
   },
   {
    "idx": 11,
    "sender": "bot",
    "text": "Sure, can I just make sure you want a moderate guesthouse, East part of town, free internet, for 5 days starting on Friday?",
    "ts": "2026-11-26T14:11:00"
   },
   {
    "idx": 12,
    "sender": "customer",
    "text": "On second thought, I don't want to book it today. Can you just confirm that it is in the East part of town? That is all I will need.",
    "ts": "2026-11-26T14:12:00"
   },
   {
    "idx": 13,
    "sender": "bot",
    "text": "Yes. I have 3 guesthouses on the east part of town. A&B has no parking. Carolina B&B and Warkworth do provide free parking.",
    "ts": "2026-11-26T14:13:00"
   },
   {
    "idx": 14,
    "sender": "customer",
    "text": "That is all the information I need. Thanks so much. I'll book it myself later. Bye.",
    "ts": "2026-11-26T14:14:00"
   }
  ],
  "triage": {
   "abandoned": true,
   "language": "en",
   "intent": "moderate guesthouse in east city, free wifi, 5 nights, party of 4 from Friday",
   "budget_mad": null
  },
  "autopsy": {
   "drop_turn": 14,
   "root_cause": "no_availability_or_poor_alternatives",
   "evidence_quote": "I couldn't find any expensive guest houses.",
   "lost_revenue_mad": 2325,
   "recoverability": 45,
   "summary": "The customer's preferred expensive guesthouse was unavailable, and after settling for a moderate option they declined to book through the bot, saying they would book later themselves.",
   "reasoning_steps": [
    "Customer wanted an expensive guesthouse, then accepted moderate guesthouses in the east with free wifi.",
    "Bot could not find any expensive guesthouse, so the original preference went unmet.",
    "Bot offered Carolina B&B and confirmed the details; customer then backed out, saying they would book themselves.",
    "The price flag is wrong: the customer wanted an expensive place. No payment, trust or info blocker appears.",
    "No nightly price was ever quoted and no budget was given, so the estimated lost revenue is 0 AED.",
    "Lukewarm recovery: interest in Carolina B&B is real, but the customer plans to book directly themselves."
   ]
  },
  "autopsy_source": "model",
  "quote_verified": true,
  "gt": {
   "abandoned": true,
   "drop_turn": 14,
   "reason": null,
   "lost_mad": 2325
  },
  "signals": {
   "language": {
    "label": "en",
    "confidence": 0.936,
    "scores": {
     "en": 0.968,
     "fr": 0.032,
     "ar": 0.0,
     "darija": 0.0,
     "arabizi": 0.0
    },
    "source": "rules",
    "claude_label": "en"
   },
   "flags": [
    {
     "id": "price_objection",
     "label": "Customer objects to the price",
     "cause": "price_too_high",
     "severity": "med",
     "evidence": "I'm looking for an expensive hotel to stay in.",
     "turn": 0
    }
   ],
   "rule_cause": null,
   "claude_cause": "no_availability_or_poor_alternatives",
   "agrees": null
  },
  "dataset": "multiwoz",
  "revenue_basis": "assumed",
  "revenue_note": "Assumed, not quoted: MultiWOZ has no prices. Nightly rate by the user's price range cheap/moderate/expensive = 60/100/160 GBP (rough public Cambridge averages; moderate when no range was given) at 4.65 AED per GBP = 279/465/744 AED a night, x nights stated (else 1), one room. All amounts in UAE dirhams (AED)."
 },
 "5115": {
  "conv": {
   "id": 5115,
   "city": "Cambridge",
   "language": "en",
   "started_at": "2026-12-05T15:00:00",
   "n_messages": 7,
   "booked": false,
   "root_cause": "missing_info",
   "recoverability": 85,
   "lost_mad": 465,
   "is_live": false,
   "dataset": "multiwoz",
   "revenue_basis": "assumed"
  },
  "messages": [
   {
    "idx": 0,
    "sender": "customer",
    "text": "Yes I am looking for a hotel to stay at with free parking please",
    "ts": "2026-12-05T15:00:00"
   },
   {
    "idx": 1,
    "sender": "bot",
    "text": "I have a variety of options located all over town. Would you have a preference on the area or maybe a certain price range you prefer?",
    "ts": "2026-12-05T15:01:00"
   },
   {
    "idx": 2,
    "sender": "customer",
    "text": "No, I really only care that it is 4 stars and an actual hotel.",
    "ts": "2026-12-05T15:02:00"
   },
   {
    "idx": 3,
    "sender": "bot",
    "text": "Would you care to try the Huntingdon Marriott?",
    "ts": "2026-12-05T15:03:00"
   },
   {
    "idx": 4,
    "sender": "customer",
    "text": "Perhaps. What's their postcode?",
    "ts": "2026-12-05T15:04:00"
   },
   {
    "idx": 5,
    "sender": "bot",
    "text": "The postcode fot eh Huntingdon Marriott Hotel is pe296fl. Would you like for any other information?",
    "ts": "2026-12-05T15:05:00"
   },
   {
    "idx": 6,
    "sender": "customer",
    "text": "As long as the Huntingdon Marriott has 4 stars, I'm good to go, thanks.",
    "ts": "2026-12-05T15:06:00"
   }
  ],
  "triage": {
   "abandoned": true,
   "language": "en",
   "intent": "4-star actual hotel with free parking, no city or dates given",
   "budget_mad": null
  },
  "autopsy": {
   "drop_turn": 6,
   "root_cause": "missing_info",
   "evidence_quote": "As long as the Huntingdon Marriott has 4 stars, I'm good to go",
   "lost_revenue_mad": 465,
   "recoverability": 85,
   "summary": "The customer was ready to book on one condition, a confirmed 4-star rating, but the bot never confirmed it and no booking followed.",
   "reasoning_steps": [
    "Customer wanted a genuine 4-star hotel with free parking; area and price did not matter.",
    "Bot suggested Huntingdon Marriott but never confirmed its star rating or free parking.",
    "Customer made booking conditional on 4 stars; the bot sent no reply and the chat ended.",
    "Missing info beats slow reply: the stated requirement went unconfirmed from turn 3 onward.",
    "No price, dates or nights were quoted, so estimated lost revenue is 0 AED.",
    "Highly recoverable: one confirmation of 4 stars and parking should close the booking."
   ]
  },
  "autopsy_source": "model",
  "quote_verified": true,
  "gt": {
   "abandoned": true,
   "drop_turn": 6,
   "reason": null,
   "lost_mad": 465
  },
  "signals": {
   "language": {
    "label": "en",
    "confidence": 0.908,
    "scores": {
     "en": 0.954,
     "fr": 0.046,
     "ar": 0.0,
     "darija": 0.0,
     "arabizi": 0.0
    },
    "source": "rules",
    "claude_label": "en"
   },
   "flags": [],
   "rule_cause": null,
   "claude_cause": "missing_info",
   "agrees": null
  },
  "dataset": "multiwoz",
  "revenue_basis": "assumed",
  "revenue_note": "Assumed, not quoted: MultiWOZ has no prices. Nightly rate by the user's price range cheap/moderate/expensive = 60/100/160 GBP (rough public Cambridge averages; moderate when no range was given) at 4.65 AED per GBP = 279/465/744 AED a night, x nights stated (else 1), one room. All amounts in UAE dirhams (AED)."
 },
 "5023": {
  "conv": {
   "id": 5023,
   "city": "Cambridge",
   "language": "en",
   "started_at": "2026-11-08T19:00:00",
   "n_messages": 11,
   "booked": false,
   "root_cause": "missing_info",
   "recoverability": 50,
   "lost_mad": 279,
   "is_live": false,
   "dataset": "multiwoz",
   "revenue_basis": "assumed"
  },
  "messages": [
   {
    "idx": 0,
    "sender": "customer",
    "text": "I am looking for a place to stay. The hotel should be in the expensive price range and should be in the type of guesthouse",
    "ts": "2026-11-08T19:00:00"
   },
   {
    "idx": 1,
    "sender": "bot",
    "text": "I don't have a guesthouse type of hotel, but I could suggest the Huntingdon Marriott Hotel",
    "ts": "2026-11-08T19:01:00"
   },
   {
    "idx": 2,
    "sender": "customer",
    "text": "its ok if it has free parking",
    "ts": "2026-11-08T19:02:00"
   },
   {
    "idx": 3,
    "sender": "bot",
    "text": "It does have free parking. Would you like me to book it for you?",
    "ts": "2026-11-08T19:03:00"
   },
   {
    "idx": 4,
    "sender": "customer",
    "text": "Are there any guesthouses in the cheap price range?",
    "ts": "2026-11-08T19:04:00"
   },
   {
    "idx": 5,
    "sender": "bot",
    "text": "There are nine cheap guesthouses, all in different areas. Any preference?",
    "ts": "2026-11-08T19:05:00"
   },
   {
    "idx": 6,
    "sender": "customer",
    "text": "can you please tell me about the star of the hotel",
    "ts": "2026-11-08T19:06:00"
   },
   {
    "idx": 7,
    "sender": "bot",
    "text": "Allenbell has a star rating of 4.",
    "ts": "2026-11-08T19:07:00"
   },
   {
    "idx": 8,
    "sender": "customer",
    "text": "What is the price of Allenbell?",
    "ts": "2026-11-08T19:08:00"
   },
   {
    "idx": 9,
    "sender": "bot",
    "text": "The Allenbell is in the cheap price range. Do you want me to book it?",
    "ts": "2026-11-08T19:09:00"
   },
   {
    "idx": 10,
    "sender": "customer",
    "text": "No, that's all I need for today. Good bye.",
    "ts": "2026-11-08T19:10:00"
   }
  ],
  "triage": {
   "abandoned": true,
   "language": "en",
   "intent": "guesthouse hotel info, parking and star rating, no booking",
   "budget_mad": null
  },
  "autopsy": {
   "drop_turn": 10,
   "root_cause": "missing_info",
   "evidence_quote": "What is the price of Allenbell?",
   "lost_revenue_mad": 279,
   "recoverability": 50,
   "summary": "The customer asked for Allenbell's actual price, but the bot only said 'cheap price range' and pushed to book, so the customer left without the fact.",
   "reasoning_steps": [
    "Customer first wanted an expensive guesthouse, then switched to cheap guesthouses.",
    "The bot offered Allenbell; the customer asked for its star rating, then its exact price.",
    "The bot gave only a vague 'cheap price range' instead of a nightly price, then pushed to book.",
    "This is missing_info, not price_too_high: the customer never objected to a price because none was quoted.",
    "No price, dates or nights were ever given, so lost revenue is estimated at 0 AED.",
    "Recoverability is moderate: the exit was polite and interest was real, so a follow-up quoting the exact price could restart it."
   ]
  },
  "autopsy_source": "model",
  "quote_verified": true,
  "gt": {
   "abandoned": true,
   "drop_turn": 10,
   "reason": null,
   "lost_mad": 279
  },
  "signals": {
   "language": {
    "label": "en",
    "confidence": 0.935,
    "scores": {
     "en": 0.967,
     "fr": 0.033,
     "ar": 0.0,
     "darija": 0.0,
     "arabizi": 0.0
    },
    "source": "rules",
    "claude_label": "en"
   },
   "flags": [
    {
     "id": "price_objection",
     "label": "Customer objects to the price",
     "cause": "price_too_high",
     "severity": "med",
     "evidence": "am looking for a place to stay. The hotel should be in the expensive price range and should be in the type of guesthouse",
     "turn": 0
    }
   ],
   "rule_cause": null,
   "claude_cause": "missing_info",
   "agrees": null
  },
  "dataset": "multiwoz",
  "revenue_basis": "assumed",
  "revenue_note": "Assumed, not quoted: MultiWOZ has no prices. Nightly rate by the user's price range cheap/moderate/expensive = 60/100/160 GBP (rough public Cambridge averages; moderate when no range was given) at 4.65 AED per GBP = 279/465/744 AED a night, x nights stated (else 1), one room. All amounts in UAE dirhams (AED)."
 },
 "5042": {
  "conv": {
   "id": 5042,
   "city": "Cambridge",
   "language": "en",
   "started_at": "2026-11-14T08:00:00",
   "n_messages": 13,
   "booked": false,
   "root_cause": "no_availability_or_poor_alternatives",
   "recoverability": 45,
   "lost_mad": 279,
   "is_live": false,
   "dataset": "multiwoz",
   "revenue_basis": "assumed"
  },
  "messages": [
   {
    "idx": 0,
    "sender": "customer",
    "text": "Could you help me find a cheap hotel in the center of town?",
    "ts": "2026-11-14T08:00:00"
   },
   {
    "idx": 1,
    "sender": "bot",
    "text": "I have two options to offer you, the 4 star Alexander Bed and Breakfast and the unrated El Shaddai. Would you like me to book you a room at one?",
    "ts": "2026-11-14T08:01:00"
   },
   {
    "idx": 2,
    "sender": "customer",
    "text": "Great can you find one with free parking and a 0 star rating",
    "ts": "2026-11-14T08:02:00"
   },
   {
    "idx": 3,
    "sender": "bot",
    "text": "The El Shaddai meets your needs. Would you like to book a room?",
    "ts": "2026-11-14T08:03:00"
   },
   {
    "idx": 4,
    "sender": "customer",
    "text": "At the moment, can I just get the postcode and it is a hotel?",
    "ts": "2026-11-14T08:04:00"
   },
   {
    "idx": 5,
    "sender": "bot",
    "text": "Sure, the postcode is cb11eg. Is there anything else I can help you with?",
    "ts": "2026-11-14T08:05:00"
   },
   {
    "idx": 6,
    "sender": "customer",
    "text": "I just want to confirm that it is actually a hotel, as opposed to a guesthouse?",
    "ts": "2026-11-14T08:06:00"
   },
   {
    "idx": 7,
    "sender": "bot",
    "text": "El Shaddai is a guesthouse, not a hotel.",
    "ts": "2026-11-14T08:07:00"
   },
   {
    "idx": 8,
    "sender": "customer",
    "text": "Are there any hotels that are cheap in the centre of town that include free parking with 0 stars?",
    "ts": "2026-11-14T08:08:00"
   },
   {
    "idx": 9,
    "sender": "bot",
    "text": "Nope, just el shaddai, a guesthouse. Sorry!",
    "ts": "2026-11-14T08:09:00"
   },
   {
    "idx": 10,
    "sender": "customer",
    "text": "Actually that is fine. Thank you for your help.",
    "ts": "2026-11-14T08:10:00"
   },
   {
    "idx": 11,
    "sender": "bot",
    "text": "You're welcome. Is there anything else I can do for you?",
    "ts": "2026-11-14T08:11:00"
   },
   {
    "idx": 12,
    "sender": "customer",
    "text": "No, I am all set. Good bye.",
    "ts": "2026-11-14T08:12:00"
   }
  ],
  "triage": {
   "abandoned": true,
   "language": "en",
   "intent": "cheap central hotel with free parking, 0 stars",
   "budget_mad": null
  },
  "autopsy": {
   "drop_turn": 12,
   "root_cause": "no_availability_or_poor_alternatives",
   "evidence_quote": "Nope, just el shaddai, a guesthouse. Sorry!",
   "lost_revenue_mad": 279,
   "recoverability": 45,
   "summary": "The customer wanted a cheap, unrated central hotel with free parking, but the bot offered only a guesthouse and no alternative, so the customer left without booking.",
   "reasoning_steps": [
    "Customer wanted a cheap central hotel, unrated, with free parking.",
    "At turn 6 they checked whether El Shaddai was a real hotel; it turned out to be a guesthouse.",
    "The bot said no matching hotel existed and offered no other option or flexibility.",
    "The payment rule is wrong: no payment step happened. Parking was implicitly answered, so availability is the proximate cause.",
    "No price, budget or stay length was given, so the estimated lost revenue is 0 AED.",
    "Recoverability is moderate: the customer was polite, but a hotel alternative was never offered and they never booked."
   ]
  },
  "autopsy_source": "model",
  "quote_verified": true,
  "gt": {
   "abandoned": true,
   "drop_turn": 12,
   "reason": null,
   "lost_mad": 279
  },
  "signals": {
   "language": {
    "label": "en",
    "confidence": 0.89,
    "scores": {
     "en": 0.945,
     "fr": 0.055,
     "ar": 0.0,
     "darija": 0.0,
     "arabizi": 0.0
    },
    "source": "rules",
    "claude_label": "en"
   },
   "flags": [
    {
     "id": "payment_failure",
     "label": "Payment failed (card / 3DS / link)",
     "cause": "payment_friction",
     "severity": "high",
     "evidence": "At the moment, can I just get the postcode and it is a hotel?",
     "turn": 4
    },
    {
     "id": "question_unanswered",
     "label": "Question about parking not addressed in the next bot reply",
     "cause": "missing_info",
     "severity": "low",
     "evidence": "Are there any hotels that are cheap in the centre of town that include free parking with 0 stars?",
     "turn": 8
    }
   ],
   "rule_cause": "payment_friction",
   "claude_cause": "no_availability_or_poor_alternatives",
   "agrees": false
  },
  "dataset": "multiwoz",
  "revenue_basis": "assumed",
  "revenue_note": "Assumed, not quoted: MultiWOZ has no prices. Nightly rate by the user's price range cheap/moderate/expensive = 60/100/160 GBP (rough public Cambridge averages; moderate when no range was given) at 4.65 AED per GBP = 279/465/744 AED a night, x nights stated (else 1), one room. All amounts in UAE dirhams (AED)."
 },
 "5130": {
  "conv": {
   "id": 5130,
   "city": "Cambridge",
   "language": "en",
   "started_at": "2026-12-10T00:00:00",
   "n_messages": 17,
   "booked": false,
   "root_cause": "no_availability_or_poor_alternatives",
   "recoverability": 35,
   "lost_mad": 2232,
   "is_live": false,
   "dataset": "multiwoz",
   "revenue_basis": "assumed"
  },
  "messages": [
   {
    "idx": 0,
    "sender": "customer",
    "text": "I am looking for a 3 star hotel on the south side of town please.",
    "ts": "2026-12-10T00:00:00"
   },
   {
    "idx": 1,
    "sender": "bot",
    "text": "The Lensfield Hotel is available if you would like to book there just let me know.",
    "ts": "2026-12-10T00:01:00"
   },
   {
    "idx": 2,
    "sender": "customer",
    "text": "Is it in the cheap price range?",
    "ts": "2026-12-10T00:02:00"
   },
   {
    "idx": 3,
    "sender": "bot",
    "text": "I can get you into the bridge Guest House. It is rated with three stars and has both internet and parking amenitites.",
    "ts": "2026-12-10T00:03:00"
   },
   {
    "idx": 4,
    "sender": "customer",
    "text": "Is that in the cheap price range?",
    "ts": "2026-12-10T00:04:00"
   },
   {
    "idx": 5,
    "sender": "bot",
    "text": "Unfortunately no. Would you be willing to expand your price range?",
    "ts": "2026-12-10T00:05:00"
   },
   {
    "idx": 6,
    "sender": "customer",
    "text": "Sure, how about one in the expensive range?",
    "ts": "2026-12-10T00:06:00"
   },
   {
    "idx": 7,
    "sender": "bot",
    "text": "Certainly I have the Lensfield Hotel and it is considered expensive. Shall I book that for you?",
    "ts": "2026-12-10T00:07:00"
   },
   {
    "idx": 8,
    "sender": "customer",
    "text": "Can you tell me what type of accommodation this is?",
    "ts": "2026-12-10T00:08:00"
   },
   {
    "idx": 9,
    "sender": "bot",
    "text": "The type of hotel is a regular hotel that is rated 3 stars and has both free parking and internet connectivity amenities. Could I help you with booking?",
    "ts": "2026-12-10T00:09:00"
   },
   {
    "idx": 10,
    "sender": "customer",
    "text": "Yes please. I need to book a room for three days starting on tuesday.",
    "ts": "2026-12-10T00:10:00"
   },
   {
    "idx": 11,
    "sender": "bot",
    "text": "How many people am I making the reservation for?",
    "ts": "2026-12-10T00:11:00"
   },
   {
    "idx": 12,
    "sender": "customer",
    "text": "Make a reservation for one.",
    "ts": "2026-12-10T00:12:00"
   },
   {
    "idx": 13,
    "sender": "bot",
    "text": "Just to verify, you wanted a room at the Lensfield Hotel for Tuesday with one guest and a 3 night stay? Is that correct?",
    "ts": "2026-12-10T00:13:00"
   },
   {
    "idx": 14,
    "sender": "customer",
    "text": "Actually nevermind, I don't need to make a reservation right now. Thanks anyway.",
    "ts": "2026-12-10T00:14:00"
   },
   {
    "idx": 15,
    "sender": "bot",
    "text": "Alright, is there anything else I can do for you today?",
    "ts": "2026-12-10T00:15:00"
   },
   {
    "idx": 16,
    "sender": "customer",
    "text": "No, that's all I need. Thank you!",
    "ts": "2026-12-10T00:16:00"
   }
  ],
  "triage": {
   "abandoned": true,
   "language": "en",
   "intent": "3 star hotel south side of town, 3 nights, one guest",
   "budget_mad": null
  },
  "autopsy": {
   "drop_turn": 16,
   "root_cause": "no_availability_or_poor_alternatives",
   "evidence_quote": "Unfortunately no. Would you be willing to expand your price range?",
   "lost_revenue_mad": 2232,
   "recoverability": 35,
   "summary": "No cheap 3-star south-side hotel was available, so the customer stretched to an expensive option and then quietly abandoned the booking at confirmation.",
   "reasoning_steps": [
    "Customer wanted a 3-star hotel on the south side, and twice asked whether it was cheap.",
    "Bot dodged the first price question, then admitted no cheap option existed and asked them to expand their budget.",
    "Customer accepted the expensive Lensfield Hotel but backed out at the final confirmation without giving a new objection.",
    "The budget need was never met; this beats price_too_high because the customer never rejected a quoted price.",
    "No nightly price was ever quoted for the 3-night stay, so lost revenue cannot be computed and is set to 0.",
    "Polite but non-committal exit ('don't need right now'); a cheap-range alternative might revive interest, so low-moderate recoverability."
   ]
  },
  "autopsy_source": "model",
  "quote_verified": true,
  "gt": {
   "abandoned": true,
   "drop_turn": 16,
   "reason": null,
   "lost_mad": 2232
  },
  "signals": {
   "language": {
    "label": "en",
    "confidence": 0.891,
    "scores": {
     "en": 0.946,
     "fr": 0.054,
     "ar": 0.0,
     "darija": 0.0,
     "arabizi": 0.0
    },
    "source": "rules",
    "claude_label": "en"
   },
   "flags": [
    {
     "id": "price_objection",
     "label": "Customer objects to the price",
     "cause": "price_too_high",
     "severity": "med",
     "evidence": "Sure, how about one in the expensive range?",
     "turn": 6
    }
   ],
   "rule_cause": "price_too_high",
   "claude_cause": "no_availability_or_poor_alternatives",
   "agrees": false
  },
  "dataset": "multiwoz",
  "revenue_basis": "assumed",
  "revenue_note": "Assumed, not quoted: MultiWOZ has no prices. Nightly rate by the user's price range cheap/moderate/expensive = 60/100/160 GBP (rough public Cambridge averages; moderate when no range was given) at 4.65 AED per GBP = 279/465/744 AED a night, x nights stated (else 1), one room. All amounts in UAE dirhams (AED)."
 },
 "5057": {
  "conv": {
   "id": 5057,
   "city": "Cambridge",
   "language": "en",
   "started_at": "2026-11-18T17:00:00",
   "n_messages": 13,
   "booked": false,
   "root_cause": "no_availability_or_poor_alternatives",
   "recoverability": 50,
   "lost_mad": 465,
   "is_live": false,
   "dataset": "multiwoz",
   "revenue_basis": "assumed"
  },
  "messages": [
   {
    "idx": 0,
    "sender": "customer",
    "text": "I'm looking for a place to stay. I want to make sure it is 4 stars and includes free parking. Can you help with this?",
    "ts": "2026-11-18T17:00:00"
   },
   {
    "idx": 1,
    "sender": "bot",
    "text": "Of course! There are 19 places that fit that description. Is there an area or price range that you prefer?",
    "ts": "2026-11-18T17:01:00"
   },
   {
    "idx": 2,
    "sender": "customer",
    "text": "I would prefer something moderately priced in the centre of town",
    "ts": "2026-11-18T17:02:00"
   },
   {
    "idx": 3,
    "sender": "bot",
    "text": "Unfortunately, I don't see anything that fits your needs. Would you like me to try another area?",
    "ts": "2026-11-18T17:03:00"
   },
   {
    "idx": 4,
    "sender": "customer",
    "text": "Hmm, yes I suppose I could try one on the north side of town. Are there any?",
    "ts": "2026-11-18T17:04:00"
   },
   {
    "idx": 5,
    "sender": "bot",
    "text": "Yes, there is a total of 6 places to stay in the North side of town. Would you like me to book you into one?",
    "ts": "2026-11-18T17:05:00"
   },
   {
    "idx": 6,
    "sender": "customer",
    "text": "Yes please, whichever you prefer.",
    "ts": "2026-11-18T17:06:00"
   },
   {
    "idx": 7,
    "sender": "bot",
    "text": "OK. I can do that for you. I need number of people, length of stay, and day of arrival.",
    "ts": "2026-11-18T17:07:00"
   },
   {
    "idx": 8,
    "sender": "customer",
    "text": "Actually, I don't think I'm ready to make a reservation just yet. Does the location on the north side of town have 4 stars, free parking, and moderate prices?",
    "ts": "2026-11-18T17:08:00"
   },
   {
    "idx": 9,
    "sender": "bot",
    "text": "Yes, there are 6 places that will meet your needs. I suggest the Kirkwood House. Would you like any more information about it?",
    "ts": "2026-11-18T17:09:00"
   },
   {
    "idx": 10,
    "sender": "customer",
    "text": "Just the postcode please.",
    "ts": "2026-11-18T17:10:00"
   },
   {
    "idx": 11,
    "sender": "bot",
    "text": "The postcode for Kirkwood House is cb41da. Is there anything else I can help you with?",
    "ts": "2026-11-18T17:11:00"
   },
   {
    "idx": 12,
    "sender": "customer",
    "text": "No, that's all I need, thank you!",
    "ts": "2026-11-18T17:12:00"
   }
  ],
  "triage": {
   "abandoned": true,
   "language": "en",
   "intent": "4-star north-side hotel with free parking, moderate price, not booked",
   "budget_mad": null
  },
  "autopsy": {
   "drop_turn": 12,
   "root_cause": "no_availability_or_poor_alternatives",
   "evidence_quote": "Unfortunately, I don't see anything that fits your needs.",
   "lost_revenue_mad": 465,
   "recoverability": 50,
   "summary": "Nothing matched the customer's preferred city-centre area, and after reluctantly accepting a north-side alternative they decided not to book, leaving with only a postcode.",
   "reasoning_steps": [
    "Customer wanted a moderately priced 4-star hotel with free parking in the town centre.",
    "The bot found no centre options, so the customer reluctantly agreed to try the north side.",
    "When asked for booking details, the customer said they were not ready and only asked for a postcode.",
    "Unmet location preference beats missing info, because the bot confirmed parking, stars and price.",
    "No price, dates or party size were captured, so no revenue can be estimated.",
    "Polite exit with Kirkwood House shortlisted; a follow-up with dates and a price could convert."
   ]
  },
  "autopsy_source": "model",
  "quote_verified": true,
  "gt": {
   "abandoned": true,
   "drop_turn": 12,
   "reason": null,
   "lost_mad": 465
  },
  "signals": {
   "language": {
    "label": "en",
    "confidence": 0.944,
    "scores": {
     "en": 0.972,
     "fr": 0.028,
     "ar": 0.0,
     "darija": 0.0,
     "arabizi": 0.0
    },
    "source": "rules",
    "claude_label": "en"
   },
   "flags": [
    {
     "id": "question_unanswered",
     "label": "Question about parking not addressed in the next bot reply",
     "cause": "missing_info",
     "severity": "low",
     "evidence": "I'm looking for a place to stay. I want to make sure it is 4 stars and includes free parking. Can you help with this?",
     "turn": 0
    }
   ],
   "rule_cause": null,
   "claude_cause": "no_availability_or_poor_alternatives",
   "agrees": null
  },
  "dataset": "multiwoz",
  "revenue_basis": "assumed",
  "revenue_note": "Assumed, not quoted: MultiWOZ has no prices. Nightly rate by the user's price range cheap/moderate/expensive = 60/100/160 GBP (rough public Cambridge averages; moderate when no range was given) at 4.65 AED per GBP = 279/465/744 AED a night, x nights stated (else 1), one room. All amounts in UAE dirhams (AED)."
 },
 "5018": {
  "conv": {
   "id": 5018,
   "city": "Cambridge",
   "language": "en",
   "started_at": "2026-11-07T08:00:00",
   "n_messages": 9,
   "booked": false,
   "root_cause": "missing_info",
   "recoverability": 55,
   "lost_mad": 465,
   "is_live": false,
   "dataset": "multiwoz",
   "revenue_basis": "assumed"
  },
  "messages": [
   {
    "idx": 0,
    "sender": "customer",
    "text": "I am looking for a place to stay. The hotel should be in the north and should be in the type of guesthouse",
    "ts": "2026-11-07T08:00:00"
   },
   {
    "idx": 1,
    "sender": "bot",
    "text": "There are many results for a guesthouse in the north, what price range are you looking for?",
    "ts": "2026-11-07T08:01:00"
   },
   {
    "idx": 2,
    "sender": "customer",
    "text": "I don't care about the price but it needs to be a four star hotel.",
    "ts": "2026-11-07T08:02:00"
   },
   {
    "idx": 3,
    "sender": "bot",
    "text": "I have 8 options. Guesthouse for all of them. Do you have a price range preference?",
    "ts": "2026-11-07T08:03:00"
   },
   {
    "idx": 4,
    "sender": "customer",
    "text": "I need a place with 4 stars.",
    "ts": "2026-11-07T08:04:00"
   },
   {
    "idx": 5,
    "sender": "bot",
    "text": "Okay, how about the Acorn Guest House?",
    "ts": "2026-11-07T08:05:00"
   },
   {
    "idx": 6,
    "sender": "customer",
    "text": "Do they have internet and what's the price range?",
    "ts": "2026-11-07T08:06:00"
   },
   {
    "idx": 7,
    "sender": "bot",
    "text": "Yes, they have free wifi and it's moderately priced.",
    "ts": "2026-11-07T08:07:00"
   },
   {
    "idx": 8,
    "sender": "customer",
    "text": "Ok that is all I needed for now. Thanks!",
    "ts": "2026-11-07T08:08:00"
   }
  ],
  "triage": {
   "abandoned": true,
   "language": "en",
   "intent": "four-star guesthouse in the north, no price preference",
   "budget_mad": null
  },
  "autopsy": {
   "drop_turn": 8,
   "root_cause": "missing_info",
   "evidence_quote": "Do they have internet and what's the price range?",
   "lost_revenue_mad": 465,
   "recoverability": 55,
   "summary": "The customer asked for the price of the Acorn Guest House but got only a vague 'moderately priced', no figure and no booking offer, so they left without booking.",
   "reasoning_steps": [
    "Customer wanted a four-star guesthouse in the north and said price did not matter.",
    "The bot asked about price range twice despite being told, so the customer had to repeat the four-star need.",
    "Bot suggested Acorn Guest House but answered the price question with only 'moderately priced', no figure.",
    "Missing_info beats bot_misunderstanding: the earlier loop was resolved, but the last price question stayed vague.",
    "The bot never quoted a nightly rate, dates or length of stay, so revenue at stake is estimated at 0 AED.",
    "Moderately recoverable: polite 'for now' exit; a follow-up with the exact rate and a booking offer could close."
   ]
  },
  "autopsy_source": "model",
  "quote_verified": true,
  "gt": {
   "abandoned": true,
   "drop_turn": 8,
   "reason": null,
   "lost_mad": 465
  },
  "signals": {
   "language": {
    "label": "en",
    "confidence": 0.887,
    "scores": {
     "en": 0.944,
     "fr": 0.056,
     "ar": 0.0,
     "darija": 0.0,
     "arabizi": 0.0
    },
    "source": "rules",
    "claude_label": "en"
   },
   "flags": [],
   "rule_cause": null,
   "claude_cause": "missing_info",
   "agrees": null
  },
  "dataset": "multiwoz",
  "revenue_basis": "assumed",
  "revenue_note": "Assumed, not quoted: MultiWOZ has no prices. Nightly rate by the user's price range cheap/moderate/expensive = 60/100/160 GBP (rough public Cambridge averages; moderate when no range was given) at 4.65 AED per GBP = 279/465/744 AED a night, x nights stated (else 1), one room. All amounts in UAE dirhams (AED)."
 },
 "5132": {
  "conv": {
   "id": 5132,
   "city": "Cambridge",
   "language": "en",
   "started_at": "2026-12-10T14:00:00",
   "n_messages": 5,
   "booked": true,
   "root_cause": null,
   "recoverability": null,
   "lost_mad": 0,
   "is_live": false,
   "dataset": "multiwoz",
   "revenue_basis": "assumed"
  },
  "messages": [
   {
    "idx": 0,
    "sender": "customer",
    "text": "Can you look up a hotel called Cityroomz?",
    "ts": "2026-12-10T14:00:00"
   },
   {
    "idx": 1,
    "sender": "bot",
    "text": "Certainly. I have the listing here. What do you need to know?",
    "ts": "2026-12-10T14:01:00"
   },
   {
    "idx": 2,
    "sender": "customer",
    "text": "I need to make a reservation for 4 nights starting from Tuesday, for 6 people.",
    "ts": "2026-12-10T14:02:00"
   },
   {
    "idx": 3,
    "sender": "bot",
    "text": "Your reservation is set, reference number is UXVWQEL9 . Is there anything else I can help you with today?",
    "ts": "2026-12-10T14:03:00"
   },
   {
    "idx": 4,
    "sender": "customer",
    "text": "No, that's it. Bye now!",
    "ts": "2026-12-10T14:04:00"
   }
  ],
  "triage": {
   "abandoned": false,
   "language": "en",
   "intent": "Cityroomz hotel, 4 nights from Tuesday, 6 people",
   "budget_mad": null
  },
  "autopsy": null,
  "autopsy_source": null,
  "quote_verified": null,
  "gt": {
   "abandoned": false,
   "drop_turn": null,
   "reason": null,
   "lost_mad": 0
  },
  "signals": {
   "language": {
    "label": "en",
    "confidence": 0.831,
    "scores": {
     "en": 0.915,
     "fr": 0.085,
     "ar": 0.0,
     "darija": 0.0,
     "arabizi": 0.0
    },
    "source": "rules",
    "claude_label": "en"
   },
   "flags": [],
   "rule_cause": null,
   "claude_cause": null,
   "agrees": null
  },
  "dataset": "multiwoz",
  "revenue_basis": "assumed",
  "revenue_note": "Assumed, not quoted: MultiWOZ has no prices. Nightly rate by the user's price range cheap/moderate/expensive = 60/100/160 GBP (rough public Cambridge averages; moderate when no range was given) at 4.65 AED per GBP = 279/465/744 AED a night, x nights stated (else 1), one room. All amounts in UAE dirhams (AED)."
 },
 "5131": {
  "conv": {
   "id": 5131,
   "city": "Cambridge",
   "language": "en",
   "started_at": "2026-12-10T07:00:00",
   "n_messages": 13,
   "booked": true,
   "root_cause": null,
   "recoverability": null,
   "lost_mad": 0,
   "is_live": false,
   "dataset": "multiwoz",
   "revenue_basis": "assumed"
  },
  "messages": [
   {
    "idx": 0,
    "sender": "customer",
    "text": "Can you find me a guesthouse with free parking?",
    "ts": "2026-12-10T07:00:00"
   },
   {
    "idx": 1,
    "sender": "bot",
    "text": "I certainly can look for that for you. It looks like I have several. Do you prefer a certain price range?",
    "ts": "2026-12-10T07:01:00"
   },
   {
    "idx": 2,
    "sender": "customer",
    "text": "No, but I'm looking for something with at least two stars.",
    "ts": "2026-12-10T07:02:00"
   },
   {
    "idx": 3,
    "sender": "bot",
    "text": "Sorry, we don't have anything that matches the options that you've selected. Would you like to search for a different option?",
    "ts": "2026-12-10T07:03:00"
   },
   {
    "idx": 4,
    "sender": "customer",
    "text": "Do you have a hotel that is four stars then?",
    "ts": "2026-12-10T07:04:00"
   },
   {
    "idx": 5,
    "sender": "bot",
    "text": "We have several! Do you wish to stay in a certain part of town?",
    "ts": "2026-12-10T07:05:00"
   },
   {
    "idx": 6,
    "sender": "customer",
    "text": "The location doesn't matter, but I would prefer a guesthouse if possible.",
    "ts": "2026-12-10T07:06:00"
   },
   {
    "idx": 7,
    "sender": "bot",
    "text": "I would recommend the Acorn Guest House then. It has 4 stars, free wifi, free parking and is moderately priced. Would you like to book a room?",
    "ts": "2026-12-10T07:07:00"
   },
   {
    "idx": 8,
    "sender": "customer",
    "text": "Yes please. There are 8 of us and we'll be arriving on Saturday.",
    "ts": "2026-12-10T07:08:00"
   },
   {
    "idx": 9,
    "sender": "bot",
    "text": "Can you please give me how many days you will be staying?",
    "ts": "2026-12-10T07:09:00"
   },
   {
    "idx": 10,
    "sender": "customer",
    "text": "I'll be staying for 5 nights.",
    "ts": "2026-12-10T07:10:00"
   },
   {
    "idx": 11,
    "sender": "bot",
    "text": "I have you book for that time, the reference code is UA3N0Q3R .",
    "ts": "2026-12-10T07:11:00"
   },
   {
    "idx": 12,
    "sender": "customer",
    "text": "I'm happy and relieved. That's everything. Thank you so much for your help.",
    "ts": "2026-12-10T07:12:00"
   }
  ],
  "triage": {
   "abandoned": false,
   "language": "en",
   "intent": "guesthouse with free parking, 4 stars, 5 nights, group of 8",
   "budget_mad": null
  },
  "autopsy": null,
  "autopsy_source": null,
  "quote_verified": null,
  "gt": {
   "abandoned": false,
   "drop_turn": null,
   "reason": null,
   "lost_mad": 0
  },
  "signals": {
   "language": {
    "label": "en",
    "confidence": 0.917,
    "scores": {
     "en": 0.959,
     "fr": 0.041,
     "ar": 0.0,
     "darija": 0.0,
     "arabizi": 0.0
    },
    "source": "rules",
    "claude_label": "en"
   },
   "flags": [
    {
     "id": "question_unanswered",
     "label": "Question about parking not addressed in the next bot reply",
     "cause": "missing_info",
     "severity": "low",
     "evidence": "Can you find me a guesthouse with free parking?",
     "turn": 0
    }
   ],
   "rule_cause": null,
   "claude_cause": null,
   "agrees": null
  },
  "dataset": "multiwoz",
  "revenue_basis": "assumed",
  "revenue_note": "Assumed, not quoted: MultiWOZ has no prices. Nightly rate by the user's price range cheap/moderate/expensive = 60/100/160 GBP (rough public Cambridge averages; moderate when no range was given) at 4.65 AED per GBP = 279/465/744 AED a night, x nights stated (else 1), one room. All amounts in UAE dirhams (AED)."
 },
 "5129": {
  "conv": {
   "id": 5129,
   "city": "Cambridge",
   "language": "en",
   "started_at": "2026-12-09T17:00:00",
   "n_messages": 7,
   "booked": true,
   "root_cause": null,
   "recoverability": null,
   "lost_mad": 0,
   "is_live": false,
   "dataset": "multiwoz",
   "revenue_basis": "assumed"
  },
  "messages": [
   {
    "idx": 0,
    "sender": "customer",
    "text": "Hello, I am trying to find a place to stay that has free wifi and 3 stars. Do you have anything like that?",
    "ts": "2026-12-09T17:00:00"
   },
   {
    "idx": 1,
    "sender": "bot",
    "text": "I have 5 results that match your criteria, do you have a certain area of town you'd like to stay in or a price range you're looking for?",
    "ts": "2026-12-09T17:01:00"
   },
   {
    "idx": 2,
    "sender": "customer",
    "text": "Are any of them a hotel? I don't want a guesthouse.",
    "ts": "2026-12-09T17:02:00"
   },
   {
    "idx": 3,
    "sender": "bot",
    "text": "Yes there are two hotels. One in the centre and one in the south. Any preference?",
    "ts": "2026-12-09T17:03:00"
   },
   {
    "idx": 4,
    "sender": "customer",
    "text": "No preference, I need it for 2 nights starting from Monday for 3 people, and I need a reference number please.",
    "ts": "2026-12-09T17:04:00"
   },
   {
    "idx": 5,
    "sender": "bot",
    "text": "OK, you are booked into the Gonville Hotel, located in the center of town on Gonville Place. The reference number is G6FAO56J .",
    "ts": "2026-12-09T17:05:00"
   },
   {
    "idx": 6,
    "sender": "customer",
    "text": "That is great, I'm so excited. Thanks for you help. Bye.",
    "ts": "2026-12-09T17:06:00"
   }
  ],
  "triage": {
   "abandoned": false,
   "language": "en",
   "intent": "3-star hotel with free wifi, 2 nights, 3 people, starting Monday",
   "budget_mad": null
  },
  "autopsy": null,
  "autopsy_source": null,
  "quote_verified": null,
  "gt": {
   "abandoned": false,
   "drop_turn": null,
   "reason": null,
   "lost_mad": 0
  },
  "signals": {
   "language": {
    "label": "en",
    "confidence": 0.91,
    "scores": {
     "en": 0.955,
     "fr": 0.045,
     "ar": 0.0,
     "darija": 0.0,
     "arabizi": 0.0
    },
    "source": "rules",
    "claude_label": "en"
   },
   "flags": [
    {
     "id": "question_unanswered",
     "label": "Question about wifi not addressed in the next bot reply",
     "cause": "missing_info",
     "severity": "low",
     "evidence": "Hello, I am trying to find a place to stay that has free wifi and 3 stars. Do you have anything like that?",
     "turn": 0
    }
   ],
   "rule_cause": null,
   "claude_cause": null,
   "agrees": null
  },
  "dataset": "multiwoz",
  "revenue_basis": "assumed",
  "revenue_note": "Assumed, not quoted: MultiWOZ has no prices. Nightly rate by the user's price range cheap/moderate/expensive = 60/100/160 GBP (rough public Cambridge averages; moderate when no range was given) at 4.65 AED per GBP = 279/465/744 AED a night, x nights stated (else 1), one room. All amounts in UAE dirhams (AED)."
 },
 "5127": {
  "conv": {
   "id": 5127,
   "city": "Cambridge",
   "language": "en",
   "started_at": "2026-12-09T03:00:00",
   "n_messages": 9,
   "booked": true,
   "root_cause": null,
   "recoverability": null,
   "lost_mad": 0,
   "is_live": false,
   "dataset": "multiwoz",
   "revenue_basis": "assumed"
  },
  "messages": [
   {
    "idx": 0,
    "sender": "customer",
    "text": "Could you help me find a guesthouse on the west side?",
    "ts": "2026-12-09T03:00:00"
   },
   {
    "idx": 1,
    "sender": "bot",
    "text": "There are two guesthouses on the west side, one cheap and one moderately priced.",
    "ts": "2026-12-09T03:01:00"
   },
   {
    "idx": 2,
    "sender": "customer",
    "text": "Does either of those offer free parking?",
    "ts": "2026-12-09T03:02:00"
   },
   {
    "idx": 3,
    "sender": "bot",
    "text": "Actually, they both offer free wifi and free parking. Finches B & B is cheaper, and the Hobsons House is more moderately priced. Which do you prefer?",
    "ts": "2026-12-09T03:03:00"
   },
   {
    "idx": 4,
    "sender": "customer",
    "text": "Let's go with Finches. Can you book me a room for 2 people on Saturday? We'd like to stat for 4 nights.",
    "ts": "2026-12-09T03:04:00"
   },
   {
    "idx": 5,
    "sender": "bot",
    "text": "I've booked your stay. Do you need anything else?",
    "ts": "2026-12-09T03:05:00"
   },
   {
    "idx": 6,
    "sender": "customer",
    "text": "Just the reference number thanks",
    "ts": "2026-12-09T03:06:00"
   },
   {
    "idx": 7,
    "sender": "bot",
    "text": "Sure thing, your reference number is E7R5KNP0 . Would you like me to help you find anything else today?",
    "ts": "2026-12-09T03:07:00"
   },
   {
    "idx": 8,
    "sender": "customer",
    "text": "That is all! Thank you!",
    "ts": "2026-12-09T03:08:00"
   }
  ],
  "triage": {
   "abandoned": false,
   "language": "en",
   "intent": "guesthouse on west side, 4 nights, 2 people, Saturday check-in",
   "budget_mad": null
  },
  "autopsy": null,
  "autopsy_source": null,
  "quote_verified": null,
  "gt": {
   "abandoned": false,
   "drop_turn": null,
   "reason": null,
   "lost_mad": 0
  },
  "signals": {
   "language": {
    "label": "en",
    "confidence": 0.896,
    "scores": {
     "en": 0.936,
     "fr": 0.051,
     "ar": 0.0,
     "darija": 0.0,
     "arabizi": 0.013
    },
    "source": "rules",
    "claude_label": "en"
   },
   "flags": [],
   "rule_cause": null,
   "claude_cause": null,
   "agrees": null
  },
  "dataset": "multiwoz",
  "revenue_basis": "assumed",
  "revenue_note": "Assumed, not quoted: MultiWOZ has no prices. Nightly rate by the user's price range cheap/moderate/expensive = 60/100/160 GBP (rough public Cambridge averages; moderate when no range was given) at 4.65 AED per GBP = 279/465/744 AED a night, x nights stated (else 1), one room. All amounts in UAE dirhams (AED)."
 }
} as unknown as Record<number, ConvDetail>;
