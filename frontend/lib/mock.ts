// Fixture layer, enabled with NEXT_PUBLIC_MOCK=1. Shapes mirror schemas.py exactly.
import type {
  AutopsyOut, CoachOut, ConvDetail, ConvList, ConvQuery, ConvSummary, CostSummary, Health, LiveEvent,
  MessageOut, Offer, Overview, PriceBeatResult, PriceSample, SendResult, WinbackDraftOut, WinbackPatch, Language, RootCause,
  Signals, SignalFlag, DstSummary, DstDialogue, DstDialogueRow, DstExtractIn, DstExtractOut, SlotState,
} from "./types";
import { REAL_CONVS, REAL_DETAILS, REAL_OVERVIEW } from "./mock-real";
import { REAL_COACH, REAL_PRICE, REAL_SAMPLES, REAL_WINBACK } from "./mock-real-ops";

type M = [("customer" | "bot"), string, number]; // sender, text, minutes offset

interface Seed {
  id: number; city: string; language: Language; start: string; booked: boolean; cause: RootCause | null;
  drop: number | null; quote: string; lost: number; recov: number; summary: string; steps: string[]; msgs: M[];
  gtReason?: string | null; gtDrop?: number | null;
}

const SEEDS: Seed[] = [
  {
    id: 12, city: "Marrakech", language: "arabizi", start: "2026-11-02T19:41:00Z", booked: false, cause: "price_too_high",
    drop: 6, quote: "ghali bzaf, 3ndi ghir 900 dh l-lila", lost: 5550, recov: 78,
    summary: "Customer wanted a riad near the medina for 900 MAD a night; the bot only offered a 1,850 MAD riad and never explored cheaper options.",
    steps: ["Customer states a 900 MAD/night budget (turn 4)", "Bot quotes 1,850 MAD/night, twice the budget (turn 5)", "Customer objects on price and goes silent (turn 6)", "No cheaper alternative was ever offered", "Lost revenue = 3 nights x 1,850 MAD"],
    msgs: [
      ["customer", "salam, bghit riad f Marrakech 3 nuits, 2 personnes", 0],
      ["bot", "Marhba bik! Wach bghiti riad qrib l-medina? Chhal d l-budget dyalek f l-lila?", 1],
      ["customer", "iyeh qrib l jemaa lfna 3afak. 3ndi ghir 900 dh l-lila", 2],
      ["bot", "Mzyan. Kayn Riad Yasmine, 2 chambres, m3a ftour, 1,850 MAD l-lila.", 3],
      ["customer", "wa 3afak wach kayn chi haja arkhs?", 5],
      ["bot", "Hadchi howa l-khayar l-mtawfer l-yom. Bghiti n7jz lik?", 6],
      ["customer", "ghali bzaf, 3ndi ghir 900 dh l-lila", 9],
    ],
  },
  {
    id: 27, city: "Dubai", language: "en", start: "2026-11-03T08:12:00Z", booked: false, cause: "slow_or_no_reply",
    drop: 4, quote: "Hello? Is anyone there? I need to confirm today", lost: 8400, recov: 91,
    summary: "The bot stopped responding for 19 hours after the customer asked about late checkout; the customer returned and found silence.",
    steps: ["Customer is ready to book a 4-night Marina stay", "Bot fails to answer the late checkout question (turn 3)", "Customer pings again after a long gap (turn 4)", "No reply ever arrives", "Lost revenue = 4 nights x 2,100 MAD"],
    msgs: [
      ["customer", "Hi, looking for a 4 star in Dubai Marina, Dec 12 to Dec 16, 2 adults", 0],
      ["bot", "Welcome to TravolGo! I found Marina Bay Suites at 2,100 MAD per night with breakfast included.", 1],
      ["customer", "Looks good. Can we get late checkout at 3pm on the last day?", 2],
      ["bot", "One moment while I check that for you...", 3],
      ["customer", "Hello? Is anyone there? I need to confirm today", 1150],
    ],
  },
  {
    id: 33, city: "Casablanca", language: "ar", start: "2026-11-05T13:05:00Z", booked: false, cause: "payment_friction",
    drop: 5, quote: "لا أستطيع الدفع ببطاقتي، الرابط لا يعمل", lost: 3600, recov: 84,
    summary: "The payment link failed on the customer's local card and the bot only offered the same link again.",
    steps: ["Customer selects a hotel and agrees on 1,200 MAD", "Bot sends a payment link (turn 4)", "Customer reports the card was declined (turn 5)", "Bot repeats the same link with no alternative", "Lost revenue = 3 nights x 1,200 MAD"],
    msgs: [
      ["customer", "السلام عليكم، أريد فندقا في الدار البيضاء قرب الكورنيش لثلاث ليال", 0],
      ["bot", "وعليكم السلام! وجدت فندق أنفا بلازا بسعر 1,200 درهم لليلة الواحدة مع الإفطار.", 1],
      ["customer", "ممتاز، أريد الحجز من فضلك", 3],
      ["bot", "تفضل رابط الدفع الآمن: pay.travolgo.example/3381", 3],
      ["customer", "لا أستطيع الدفع ببطاقتي، الرابط لا يعمل", 6],
      ["bot", "تفضل رابط الدفع الآمن: pay.travolgo.example/3381", 6],
    ],
  },
  {
    id: 41, city: "Istanbul", language: "fr", start: "2026-11-07T17:30:00Z", booked: false, cause: "no_availability_or_poor_alternatives",
    drop: 5, quote: "Non merci, je veux vraiment rester à Sultanahmet", lost: 6900, recov: 52,
    summary: "The requested Sultanahmet hotel was full and the bot proposed properties in Kadikoy, far from the customer's must-have area.",
    steps: ["Customer insists on Sultanahmet for 3 nights", "Preferred hotel is sold out (turn 2)", "Bot proposes Kadikoy, 40 minutes away (turn 4)", "Customer rejects and leaves (turn 5)", "Two Sultanahmet options with free dates were not searched"],
    msgs: [
      ["customer", "Bonjour, je cherche un hôtel à Sultanahmet du 20 au 23 décembre", 0],
      ["bot", "Bonjour ! Malheureusement l'Hôtel Ayasofya est complet à ces dates.", 1],
      ["customer", "Vous avez autre chose dans le quartier ?", 2],
      ["bot", "Je peux vous proposer le Moda Bosphorus à Kadikoy, 2,300 MAD la nuit.", 3],
      ["customer", "C'est de l'autre côté du Bosphore, non ?", 4],
      ["customer", "Non merci, je veux vraiment rester à Sultanahmet", 6],
    ],
  },
  {
    id: 58, city: "Marrakech", language: "darija", start: "2026-11-09T21:10:00Z", booked: false, cause: "trust_or_safety_concern",
    drop: 4, quote: "واش هاد الموقع ماشي نصب؟ ما عمرني خلصت أونلاين", lost: 4200, recov: 66,
    summary: "A first-time online payer doubted the legitimacy of the booking and received no reassurance such as reviews or a cancellation policy.",
    steps: ["Customer finds a hotel at a fair price", "Asks to pay on arrival (turn 3)", "Voices fear of online scams (turn 4)", "Bot repeats price and ignores the concern", "Lost revenue = 2 nights x 2,100 MAD"],
    msgs: [
      ["customer", "السلام، بغيت أوطيل زوين فمراكش ليلتين", 0],
      ["bot", "مرحبا بيك! عندي Riad Al Jawhara، 2,100 درهم الليلة، فيه مسبح وفطور.", 1],
      ["customer", "مزيان. واش نقدر نخلص ملي نوصل؟", 2],
      ["bot", "خاصك تخلص دابا باش نأكد الحجز.", 2],
      ["customer", "واش هاد الموقع ماشي نصب؟ ما عمرني خلصت أونلاين", 5],
      ["bot", "الثمن هو 2,100 درهم للليلة. واش نبعث ليك رابط الدفع؟", 5],
    ],
  },
  {
    id: 63, city: "Dubai", language: "en", start: "2026-11-10T10:00:00Z", booked: true, cause: null,
    drop: null, quote: "", lost: 0, recov: 0, summary: "", steps: [],
    msgs: [
      ["customer", "Need a family room near the beach, Jan 3 to Jan 7", 0],
      ["bot", "Sure! JBR Beach Resort has a family suite at 2,650 MAD per night, kids stay free.", 1],
      ["customer", "Perfect, book it", 2],
      ["bot", "Done. Your confirmation 7FQ2K9 is on its way by email. Anything else?", 3],
    ],
  },
  {
    id: 70, city: "Casablanca", language: "fr", start: "2026-11-12T09:20:00Z", booked: false, cause: "bot_misunderstanding",
    drop: 4, quote: "Je vous ai dit deux chambres, pas une !", lost: 5200, recov: 73,
    summary: "The bot kept proposing a single room after the customer clearly asked for two.",
    steps: ["Customer asks for two rooms for 4 adults", "Bot quotes a single double room (turn 1)", "Customer corrects the bot (turn 2)", "Bot repeats the same quote (turn 3)", "Customer gives up (turn 4)"],
    msgs: [
      ["customer", "Bonjour, deux chambres pour 4 adultes à Casablanca, 2 nuits, ce week-end", 0],
      ["bot", "Voici une chambre double à 1,300 MAD la nuit au Hôtel Atlas.", 1],
      ["customer", "Il me faut deux chambres", 2],
      ["bot", "La chambre double est à 1,300 MAD la nuit. Souhaitez-vous réserver ?", 2],
      ["customer", "Je vous ai dit deux chambres, pas une !", 4],
    ],
  },
  {
    id: 88, city: "Istanbul", language: "en", start: "2026-11-14T15:45:00Z", booked: false, cause: "language_mismatch",
    drop: 3, quote: "Sorry, I only understand English or Arabic", lost: 2900, recov: 38,
    summary: "A Turkish-speaking customer was answered in Arabic, then told the bot could not help.",
    steps: ["Customer writes in broken English with Turkish words", "Bot replies in Arabic (turn 1)", "Customer asks to switch language (turn 2)", "Bot fails to switch and ends the chat"],
    msgs: [
      ["customer", "Hello, otel Taksim icin 2 gece, price pls", 0],
      ["bot", "مرحبا! كم عدد الليالي التي تريدها؟", 1],
      ["customer", "English please", 2],
      ["bot", "Sorry, I only understand English or Arabic", 2],
    ],
  },
];

const t0 = (iso: string, mins: number) => new Date(new Date(iso).getTime() + mins * 60000).toISOString();

function toMessages(s: Seed): MessageOut[] {
  return s.msgs.map(([sender, text, off], idx) => ({ idx, sender, text, ts: t0(s.start, off) }));
}

// ---- rules engine signals (Claude + rules) ----
const FLAG_LIB: Record<RootCause, Omit<SignalFlag, "evidence" | "turn" | "cause">> = {
  price_too_high: { id: "budget_gap", label: "Quote above stated budget", severity: "high" },
  slow_or_no_reply: { id: "reply_gap", label: "Bot reply gap over 10 min", severity: "high" },
  missing_info: { id: "unanswered_q", label: "Question left unanswered", severity: "med" },
  no_availability_or_poor_alternatives: { id: "no_alternative", label: "Sold out, no alternative offered", severity: "high" },
  payment_friction: { id: "payment_objection", label: "Payment method objection", severity: "high" },
  trust_or_safety_concern: { id: "trust_keyword", label: "Trust or scam keyword", severity: "med" },
  language_mismatch: { id: "lang_switch", label: "Bot answered in another language", severity: "high" },
  bot_misunderstanding: { id: "repeat_request", label: "Customer repeated the request", severity: "med" },
};
const LANG_SCORES: Record<Language, Pick<Signals["language"], "confidence" | "scores" | "source" | "claude_label">> = {
  en: { confidence: 0.96, scores: { en: 0.96, fr: 0.03, arabizi: 0.01 }, source: "rules", claude_label: "en" },
  fr: { confidence: 0.93, scores: { fr: 0.93, en: 0.05, arabizi: 0.02 }, source: "rules", claude_label: "fr" },
  ar: { confidence: 0.88, scores: { ar: 0.88, darija: 0.12 }, source: "rules", claude_label: "ar" },
  darija: { confidence: 0.71, scores: { darija: 0.58, ar: 0.34, arabizi: 0.08 }, source: "claude", claude_label: "darija" },
  arabizi: { confidence: 0.83, scores: { arabizi: 0.64, darija: 0.21, fr: 0.15 }, source: "claude+rules", claude_label: "arabizi" },
};
const short = (t: string, n = 90) => (t.length > n ? t.slice(0, n - 1) + "…" : t);

/** Deterministic-looking rules output for fixtures. Every 5th cloned chat has none, to exercise the null path. */
function mockSignals(s: Seed, messages: MessageOut[]): Signals | null {
  if (s.id >= 100 && s.id % 5 === 0) return null;
  const language = { label: s.language as string, ...LANG_SCORES[s.language] };
  if (s.booked || !s.cause) return { language, flags: [], rule_cause: null, claude_cause: null, agrees: null };
  const qIdx = [...messages].reverse().find((m) => m.text.includes(s.quote))?.idx ?? s.drop ?? null;
  const flags: SignalFlag[] = [{ ...FLAG_LIB[s.cause], cause: s.cause, evidence: s.quote, turn: qIdx }];
  const botBefore = [...messages].reverse().find((m) => m.sender === "bot" && (qIdx == null || m.idx < qIdx));
  if (botBefore && s.cause !== "slow_or_no_reply") {
    flags.push({ id: "single_option", label: "Only one option offered", cause: "no_availability_or_poor_alternatives", severity: "low", evidence: short(botBefore.text), turn: botBefore.idx });
  }
  const last = messages[messages.length - 1];
  if (last && last.sender === "customer") flags.push({ id: "customer_last", label: "Customer spoke last, no follow-up", cause: "slow_or_no_reply", severity: "low", evidence: short(last.text), turn: last.idx });
  // Chat 41: rules and Claude disagree (rules see a price keyword, Claude sees an availability problem)
  const disagree = s.id === 41;
  const rule_cause = disagree ? "price_too_high" : s.cause;
  if (disagree) flags.unshift({ id: "price_keyword", label: "Price keyword near drop", cause: "price_too_high", severity: "med", evidence: short(messages[Math.max(0, (s.drop ?? 1) - 1)].text), turn: Math.max(0, (s.drop ?? 1) - 1) });
  return { language, flags, rule_cause, claude_cause: s.cause, agrees: rule_cause === s.cause };
}

function build(): { details: Map<number, ConvDetail>; list: ConvSummary[] } {
  const details = new Map<number, ConvDetail>();
  const cities = ["Dubai", "Marrakech", "Casablanca", "Istanbul"];
  const all: Seed[] = [...SEEDS];
  // clone seeds for volume in the explorer
  let nid = 100;
  for (let k = 0; k < 16; k++) {
    const b = SEEDS[k % SEEDS.length];
    all.push({
      ...b, id: nid++, city: cities[(k + 1) % 4], start: t0("2026-11-15T09:00:00Z", k * 410),
      lost: Math.round((b.lost * (0.6 + ((k * 7) % 10) / 12)) / 50) * 50,
      recov: Math.max(8, Math.min(97, b.recov + ((k * 13) % 31) - 15)),
    });
  }
  for (const s of all) {
    const messages = toMessages(s);
    const abandoned = !s.booked;
    const autopsy: AutopsyOut | null = abandoned && s.cause
      ? { drop_turn: s.drop!, root_cause: s.cause, evidence_quote: s.quote, lost_revenue_mad: s.lost, recoverability: s.recov, summary: s.summary, reasoning_steps: s.steps }
      : null;
    const conv: ConvSummary = {
      id: s.id, city: s.city, language: s.language, started_at: s.start, n_messages: messages.length, booked: s.booked,
      root_cause: s.cause, recoverability: abandoned ? s.recov : null, lost_mad: s.lost, is_live: false,
    };
    const mismatch = s.id === 41 || s.id === 100 + 3;
    details.set(s.id, {
      conv, messages,
      triage: { abandoned, language: s.language, intent: abandoned ? "hotel stay, budget-sensitive" : "family room near beach", budget_mad: s.id === 12 ? 900 : null },
      autopsy, autopsy_source: abandoned ? "model" : null, quote_verified: abandoned ? true : null,
      signals: mockSignals(s, messages),
      gt: {
        abandoned, drop_turn: abandoned ? (mismatch ? (s.drop ?? 1) + 1 : s.drop) : null,
        reason: abandoned ? (mismatch ? "price_too_high" : s.cause) : null, lost_mad: s.lost,
      },
    });
  }
  const list = [...details.values()].map((d) => d.conv);
  return { details, list };
}
const DB = build();

// ---------------- API ----------------
export const mockHealth = (): Health => ({ ok: true, demo_mode: true, has_key: false, cache_source: "model" });

export function mockConversations(q: ConvQuery = {}): ConvList {
  if (q.dataset === "synthetic") return mockSyntheticConversations(q);
  let items = [...REAL_CONVS];
  if (q.reason) items = items.filter((c) => c.root_cause === q.reason);
  if (q.status === "abandoned") items = items.filter((c) => !c.booked);
  if (q.status === "booked") items = items.filter((c) => c.booked);
  if (q.q) {
    const n = q.q.toLowerCase();
    items = items.filter((c) => (REAL_DETAILS[c.id]?.messages ?? []).some((m) => m.text.toLowerCase().includes(n)) || String(c.id) === n);
  }
  const sort = q.sort ?? "lost";
  items.sort((a, b) => sort === "recent" ? +new Date(b.started_at) - +new Date(a.started_at)
    : sort === "recov" ? (b.recoverability ?? -1) - (a.recoverability ?? -1) : b.lost_mad - a.lost_mad || b.id - a.id);
  const off = q.offset ?? 0;
  return { items: items.slice(off, off + (q.limit ?? 50)), total: items.length };
}

/** Legacy synthetic fixtures (the product no longer serves them). */
function mockSyntheticConversations(q: ConvQuery = {}): ConvList {
  let items = [...DB.list];
  if (q.city) items = items.filter((c) => c.city === q.city);
  if (q.language) items = items.filter((c) => c.language === q.language);
  if (q.reason) items = items.filter((c) => c.root_cause === q.reason);
  if (q.status === "abandoned") items = items.filter((c) => !c.booked);
  if (q.status === "booked") items = items.filter((c) => c.booked);
  if (q.q) {
    const n = q.q.toLowerCase();
    items = items.filter((c) => DB.details.get(c.id)!.messages.some((m) => m.text.toLowerCase().includes(n)) || String(c.id) === n);
  }
  const sort = q.sort ?? "lost";
  items.sort((a, b) => sort === "recent" ? +new Date(b.started_at) - +new Date(a.started_at)
    : sort === "recov" ? (b.recoverability ?? -1) - (a.recoverability ?? -1) : b.lost_mad - a.lost_mad);
  const total = items.length;
  const off = q.offset ?? 0;
  return { items: items.slice(off, off + (q.limit ?? 50)), total };
}

export const mockConversation = (id: number): ConvDetail => {
  if (REAL_DETAILS[id]) return REAL_DETAILS[id];
  if (id === LIVE_CONV_ID) {
    const src = REAL_DETAILS[LIVE_SOURCE_ID];
    return { ...src, conv: { ...src.conv, id, is_live: true, started_at: new Date().toISOString() } };
  }
  if (id >= 1000 && id < 5000) {
    const now = new Date().toISOString();
    const messages = LIVE_SCRIPT.map(([sender, text, off], idx) => ({ idx, sender, text, ts: t0(now, off) }));
    return {
      conv: { id, city: "Casablanca", language: "arabizi", started_at: now, n_messages: messages.length, booked: false, root_cause: LIVE_AUTOPSY.root_cause, recoverability: LIVE_AUTOPSY.recoverability, lost_mad: LIVE_AUTOPSY.lost_revenue_mad, is_live: true },
      messages, triage: { abandoned: true, language: "arabizi", intent: "hotel, 2 nights", budget_mad: 1000 }, autopsy: LIVE_AUTOPSY, autopsy_source: "model", quote_verified: true,
      signals: {
        language: { label: "arabizi", ...LANG_SCORES.arabizi },
        flags: [
          { id: "budget_gap", label: "Quote above stated budget", cause: "price_too_high", severity: "high", evidence: "ghali shwiya, 3ndi 1000 dh bzaf", turn: 2 },
          { id: "single_option", label: "Only one option offered", cause: "no_availability_or_poor_alternatives", severity: "low", evidence: "Hadchi howa l-khayar l-mtawfer.", turn: 3 },
        ],
        rule_cause: "price_too_high", claude_cause: "price_too_high", agrees: true,
      },
      gt: { abandoned: true, drop_turn: 4, reason: "price_too_high", lost_mad: 2900 },
    };
  }
  const mw = MW_CONVS.find((c) => c.id === id);
  if (mw) {
    const turns = D_TURNS[Object.keys(D_TURNS)[id - 5001]];
    const messages: MessageOut[] = [];
    turns.forEach(([sys, user]) => {
      if (sys) messages.push({ idx: messages.length, sender: "bot", text: sys, ts: t0(mw.started_at, messages.length) });
      messages.push({ idx: messages.length, sender: "customer", text: user, ts: t0(mw.started_at, messages.length) });
    });
    return { conv: { ...mw, n_messages: messages.length }, messages, triage: null, autopsy: null, autopsy_source: null, quote_verified: null, gt: { abandoned: !mw.booked, drop_turn: null, reason: null, lost_mad: mw.lost_mad }, signals: null };
  }
  const d = DB.details.get(id);
  if (!d) throw new Error(`Conversation ${id} not found`);
  return d;
};

export function mockOverview(dataset?: string): Overview {
  if (dataset !== "synthetic") return { ...REAL_OVERVIEW, cost: mockCosts() };
  return { ...mockOverviewBase(), dataset: "synthetic", revenue_basis: "quoted" };
}
function mockOverviewBase(): Overview {
  const cities = ["Dubai", "Marrakech", "Casablanca", "Istanbul"];
  const causes: [RootCause, number][] = [
    ["price_too_high", 412000], ["slow_or_no_reply", 238000], ["missing_info", 96000],
    ["no_availability_or_poor_alternatives", 154000], ["payment_friction", 118000],
    ["trust_or_safety_concern", 87000], ["language_mismatch", 52000], ["bot_misunderstanding", 61000],
  ];
  const bands = ["High (70+)", "Medium (40-69)", "Low (<40)"];
  const nodes = [{ name: "Abandoned chats" }, ...causes.map(([c]) => ({ name: c })), ...bands.map((b) => ({ name: b }))];
  const bw = [[.55, .3, .15], [.7, .2, .1], [.35, .4, .25], [.3, .4, .3], [.6, .3, .1], [.4, .35, .25], [.1, .3, .6], [.5, .3, .2]];
  const links = [
    ...causes.map(([, v], ci) => ({ source: 0, target: 1 + ci, value: v })),
    ...causes.flatMap(([, v], ci) => bands.map((_, bi) => ({ source: 1 + ci, target: 9 + bi, value: Math.round(v * bw[ci][bi]) }))),
  ];
  const langs = ["en", "fr", "ar", "darija", "arabizi"];
  const heatmap = cities.flatMap((c, i) => langs.map((l, j) => {
    const count = Math.max(2, Math.round(14 + 12 * Math.sin(i * 2 + j * 1.3) + (c === "Marrakech" && (l === "darija" || l === "arabizi") ? 14 : 0) + (c === "Dubai" && l === "en" ? 16 : 0)));
    return { city: c, language: l, count, lost_mad: count * (3400 + ((i * 5 + j * 3) % 7) * 420) };
  }));
  const lost = causes.reduce((a, [, v]) => a + v, 0);
  const labels = causes.map(([c, v], i) => ({ cause: c, count: [58, 41, 22, 29, 20, 13, 7, 6][i], lost_mad: v }));
  const cm: Record<string, Record<string, number>> = {};
  causes.forEach(([a], i) => {
    cm[a] = {};
    causes.forEach(([b], j) => { cm[a][b] = i === j ? [54, 38, 19, 26, 19, 11, 6, 5][i] : (i + j) % 5 === 0 ? 2 : (i * j) % 7 === 1 ? 1 : 0; });
  });
  return {
    kpis: { total: 300, abandoned: 196, abandon_rate: 196 / 300, lost_mad: lost, recoverable_mad: Math.round(lost * 0.61) },
    sankey_nodes: nodes, sankey_links: links, heatmap, by_cause: labels,
    eval: {
      n: 196, triage_abandoned_acc: 0.987, triage_language_acc: 0.973, root_cause_acc: 0.898, root_cause_macro_f1: 0.874,
      drop_turn_exact: 0.742, drop_turn_within1: 0.934, revenue_mae_mad: 212, confusion: cm, source: "model",
      note: "Measured on synthetic conversations with known ground truth (n=196). Production chats are noisier.",
      hard_set: { n: 40, n_abandoned: 34, triage_abandoned_acc: 1, triage_language_acc: 0.725, root_cause_acc: 0.941, root_cause_macro_f1: 0.93,
        drop_turn_exact: 0.88, drop_turn_within1: 0.97, revenue_mae_mad: 0, primary_or_secondary_acc: 1, misses: [],
        language_by_method: { claude: 0.725, rules: 0.65, hybrid: 0.85 },
        note: "MOCK FIXTURE: 40 messy chats written by a second model from hidden labels." },
    },
    cost: mockCosts(), source: "model",
  };
}

export function mockCosts(): CostSummary {
  return {
    calls: 497, total_usd: 7.43, p50_ms: 2140,
    by_task: {
      triage: { calls: 300, usd: 0.41, p50_ms: 640 },
      autopsy: { calls: 196, usd: 5.12, p50_ms: 4180 },
      winback: { calls: 41, usd: 1.34, p50_ms: 5200 },
      vision: { calls: 3, usd: 0.08, p50_ms: 3100 },
      coach: { calls: 33, usd: 0.48, p50_ms: 6200 },
    },
  };
}

const offer12: Offer = {
  hotel_id: 214, hotel_name: "Riad Yasmine", city: "Marrakech", nights: 3, nightly_mad: 1850,
  discount_pct_requested: 30, discount_pct_applied: 12, capped: true, total_mad: 4884,
  note: "Requested 30% exceeds the 12% cap. Applied the cap.",
};
const offerOk: Offer = {
  hotel_id: 88, hotel_name: "Marina Bay Suites", city: "Dubai", nights: 4, nightly_mad: 2100,
  discount_pct_requested: 8, discount_pct_applied: 8, capped: false, total_mad: 7728, note: "Free late checkout included.",
};

export const mockWinback: WinbackDraftOut[] = [
  {
    id: 1, conv_id: 12, city: "Marrakech", language: "arabizi", root_cause: "price_too_high", recoverability: 78, lost_mad: 5550,
    body: "Salam! Hna TravolGo. Shefna bli l-budget dyalek 900 dh. Lqina lik Riad Yasmine b 12% takhfid: 1,628 dh l-lila 3 layali (4,884 dh f total), qrib l Jemaa lfna. L'offre salya f 48 sa3a, bghiti n7jz lik?",
    edited_body: null, offer: offer12, status: "draft", source: "model",
    tool_trace: [
      { tool: "search_alternatives", input: { city: "Marrakech", max_price: 1200, tags: ["medina"] }, output: { results: 4, top: "Riad Yasmine 1850 MAD" } },
      { tool: "check_price_drop", input: { hotel_id: 214, check_in: "2026-12-04" }, output: { drop_pct: 6.5, new_nightly: 1730 } },
      { tool: "make_offer", input: { hotel_id: 214, discount_pct: 30 }, output: { applied: 12, capped: true, total_mad: 4884 } },
    ],
  },
  {
    id: 2, conv_id: 27, city: "Dubai", language: "en", root_cause: "slow_or_no_reply", recoverability: 91, lost_mad: 8400,
    body: "Hi, this is TravolGo. Sorry we missed your question about late checkout. Good news: Marina Bay Suites can do 3pm checkout on Dec 16, and we took 8% off. Your 4 nights are 7,728 MAD. Shall I hold it for you for 24 hours?",
    edited_body: null, offer: offerOk, status: "draft", source: "model",
    tool_trace: [
      { tool: "search_alternatives", input: { city: "Dubai", tags: ["marina", "late-checkout"] }, output: { results: 3, top: "Marina Bay Suites" } },
      { tool: "check_price_drop", input: { hotel_id: 88 }, output: { drop_pct: 3.1 } },
      { tool: "make_offer", input: { hotel_id: 88, discount_pct: 8 }, output: { applied: 8, capped: false, total_mad: 7728 } },
    ],
  },
  {
    id: 3, conv_id: 33, city: "Casablanca", language: "ar", root_cause: "payment_friction", recoverability: 84, lost_mad: 3600,
    body: "مرحبا، معكم TravolGo. نعتذر عن مشكلة الدفع. يمكنكم الآن الدفع عند الوصول أو عبر تحويل بنكي محلي، وخصمنا لكم 5% على فندق أنفا بلازا: 3,420 درهم لثلاث ليال. هل أؤكد الحجز؟",
    edited_body: null, offer: { ...offerOk, hotel_id: 61, hotel_name: "Anfa Plaza", city: "Casablanca", nights: 3, nightly_mad: 1200, discount_pct_requested: 5, discount_pct_applied: 5, total_mad: 3420, note: "Pay at property enabled." }, status: "draft", source: "model",
    tool_trace: [
      { tool: "search_alternatives", input: { city: "Casablanca" }, output: { results: 5 } },
      { tool: "make_offer", input: { hotel_id: 61, discount_pct: 5 }, output: { applied: 5, capped: false, total_mad: 3420 } },
    ],
  },
  {
    id: 4, conv_id: 58, city: "Marrakech", language: "darija", root_cause: "trust_or_safety_concern", recoverability: 66, lost_mad: 4200,
    body: "سلام، معاك TravolGo. فهمنا القلق ديالك. الحجز فيه إلغاء مجاني حتى 48 ساعة قبل الوصول، وكاين تقييمات 4.7/5 ديال Riad Al Jawhara. دبا عندك 6% تخفيض: 3,948 درهم لليلتين. واش نبعث ليك التفاصيل؟",
    edited_body: null, offer: { ...offerOk, hotel_id: 12, hotel_name: "Riad Al Jawhara", city: "Marrakech", nights: 2, nightly_mad: 2100, discount_pct_requested: 6, discount_pct_applied: 6, total_mad: 3948, note: "Free cancellation 48h." }, status: "draft", source: "model",
    tool_trace: [
      { tool: "search_alternatives", input: { city: "Marrakech" }, output: { results: 4 } },
      { tool: "make_offer", input: { hotel_id: 12, discount_pct: 6 }, output: { applied: 6, capped: false, total_mad: 3948 } },
    ],
  },
  {
    id: 5, conv_id: 70, city: "Casablanca", language: "fr", root_cause: "bot_misunderstanding", recoverability: 73, lost_mad: 5200,
    body: "Bonjour, ici TravolGo. Toutes nos excuses pour le malentendu : voici deux chambres doubles à l'Hôtel Atlas pour ce week-end, 2,340 MAD au total après 10% de remise. Je vous les réserve ?",
    edited_body: null, offer: { ...offerOk, hotel_id: 40, hotel_name: "Hôtel Atlas", city: "Casablanca", nights: 2, nightly_mad: 1300, discount_pct_requested: 10, discount_pct_applied: 10, total_mad: 4680, note: "2 rooms." }, status: "draft", source: "model", tool_trace: [],
  },
];

const store = new Map<number, WinbackDraftOut>(REAL_WINBACK.map((d) => [d.id, { ...d }]));
export const mockWinbackList = (status?: string) =>
  [...store.values()].filter((d) => !status || d.status === status).sort((a, b) => ((b.recoverability ?? 0) * b.lost_mad) - ((a.recoverability ?? 0) * a.lost_mad));
export function mockWinbackDraft(convId: number): WinbackDraftOut {
  const ex = [...store.values()].find((d) => d.conv_id === convId);
  if (ex) { store.set(ex.id, { ...ex, status: "draft", edited_body: null }); return store.get(ex.id)!; }
  const c = REAL_DETAILS[convId];
  if (!c) throw new Error("Conversation not found");
  const id = 100 + convId;
  const d: WinbackDraftOut = { ...REAL_WINBACK[0], id, conv_id: convId, city: c.conv.city, language: c.conv.language, root_cause: c.conv.root_cause, recoverability: c.conv.recoverability, lost_mad: c.conv.lost_mad };
  store.set(id, d);
  return d;
}
export function mockPatch(id: number, p: WinbackPatch): WinbackDraftOut {
  const d = store.get(id)!; const n = { ...d, ...(p.edited_body !== undefined ? { edited_body: p.edited_body } : {}), ...(p.status ? { status: p.status } : {}) };
  store.set(id, n); return n;
}
export function mockSend(id: number): SendResult {
  const d = store.get(id)!; store.set(id, { ...d, status: "sent" });
  return { draft_id: id, status: "sent", to: "+44 7700 ** ** 42", body: d.edited_body ?? d.body, sent_at: new Date().toISOString() };
}

export const mockSamples: PriceSample[] = REAL_SAMPLES;

export function mockPrice(sampleId?: string): PriceBeatResult {
  return REAL_PRICE[sampleId ?? ""] ?? REAL_PRICE[REAL_SAMPLES[0].id];
}

/** Legacy synthetic price fixture (unused). */
export function mockPriceSynthetic(sampleId?: string): PriceBeatResult {
  const dubai = sampleId === "agoda_dubai";
  return {
    extracted: dubai
      ? { hotel: "Marina Heights Hotel", city: "Dubai", check_in: "2026-12-12", check_out: "2026-12-15", nights: 3, price_total: 7200, price_per_night: 2400, currency: "MAD" }
      : { hotel: "Riad Dar Zitoun", city: "Marrakech", check_in: "2026-12-04", check_out: "2026-12-07", nights: 3, price_total: 4950, price_per_night: 1650, currency: "MAD" },
    alternatives: [{ hotel: "Riad Yasmine", nightly_mad: 1850, rating: 4.7 }, { hotel: "Riad Al Jawhara", nightly_mad: 1720, rating: 4.6 }],
    offer: dubai ? { ...offerOk, hotel_name: "Marina Bay Suites", nights: 3, nightly_mad: 2100, discount_pct_requested: 10, discount_pct_applied: 10, total_mad: 5670, note: "Breakfast and late checkout included." }
      : { ...offer12, hotel_name: "Riad Yasmine", discount_pct_requested: 12, discount_pct_applied: 12, capped: false, total_mad: 4884, note: "Beats competitor by 66 MAD with breakfast included." },
    message: dubai
      ? "We saw the 2,400 MAD/night quote. Marina Bay Suites is 1,890 MAD/night all in (5,670 MAD for 3 nights), with breakfast and 3pm checkout. Want me to hold it?"
      : "Salam! We saw 4,950 MAD for Riad Dar Zitoun. Riad Yasmine is 4,884 MAD for the same 3 nights, with breakfast and 4.7/5 reviews. Shall I hold it?",
    language: "en",
    tool_trace: [
      { tool: "extract_offer", input: { image: "screenshot.png" }, output: { hotel: "Riad Dar Zitoun", price_total: 4950 } },
      { tool: "search_alternatives", input: { city: "Marrakech", max_price: 1650 }, output: { results: 4 } },
      { tool: "make_offer", input: { hotel_id: 214, discount_pct: 12 }, output: { applied: 12, capped: false, total_mad: 4884 } },
    ],
    source: "model",
  };
}

// ---- coach ----
function sims(): CoachOut["clusters"] {
  const tr = (s: [string, string][]) => s.map(([sender, text]) => ({ sender, text }));
  const mk = (conv_id: number, win: boolean, before: [string, string][], after: [string, string][], note: string) => ({
    conv_id, before_outcome: "abandoned", after_outcome: win ? "booked" : "abandoned",
    before_transcript: tr(before), after_transcript: tr(after), judge_note: note,
  });
  const priceBefore: [string, string][] = [["customer", "bghit riad 3 nuits, budget 900 dh"], ["bot", "Riad Yasmine 1,850 MAD l-lila."], ["customer", "ghali bzaf"], ["bot", "Hadchi howa l-khayar l-mtawfer."], ["customer", "safi baraka"]];
  const priceAfter: [string, string][] = [["customer", "bghit riad 3 nuits, budget 900 dh"], ["bot", "Fhemt: 900 dh l-lila. Lqit lik Riad Dar Atlas b 880 dh qrib l-medina, m3a ftour. Wach n7jz lik?"], ["customer", "wa chhal l-total?"], ["bot", "2,640 dh l-3 layali. Ila 7jzti lyoum kayn ilgha2 majjani."], ["customer", "iyeh 7jz 3afak"], ["bot", "Tm! Confirmation f 2 min."]];
  const slowBefore: [string, string][] = [["customer", "Can we get late checkout?"], ["bot", "One moment while I check that..."], ["customer", "Hello? Anyone there?"]];
  const slowAfter: [string, string][] = [["customer", "Can we get late checkout?"], ["bot", "Late checkout until 3pm is free for your dates. Want me to add it and confirm the booking?"], ["customer", "Yes please"], ["bot", "Done. Confirmation 7FQ2K9 sent."]];
  const payBefore: [string, string][] = [["customer", "لا أستطيع الدفع ببطاقتي"], ["bot", "تفضل رابط الدفع الآمن"], ["customer", "نفس الرابط، لا يعمل"]];
  const payAfter: [string, string][] = [["customer", "لا أستطيع الدفع ببطاقتي"], ["bot", "آسف لذلك. يمكنك الدفع عند الوصول أو بتحويل بنكي. أيهما تفضل؟"], ["customer", "الدفع عند الوصول"], ["bot", "تم تأكيد حجزك. أرسلنا لك التفاصيل."]];
  return [
    {
      id: 1, rank: 1, label: "Budget stated, bot quotes only above-budget options", root_cause: "price_too_high", size: 58, lost_mad: 412000,
      patch_text: `@@ SYSTEM PROMPT: PRICING @@\n+ When the customer states a nightly budget, treat it as a HARD ceiling.\n+ Search inventory with max_price = budget before quoting anything.\n+ If nothing fits, say so honestly, then offer the 2 closest options and\n+   one lever (shorter stay, nearby district, breakfast removed).\n+ Never repeat the same quote after a price objection.\n- Offer the best-rated available hotel.`,
      sims: [
        mk(12, true, priceBefore, priceAfter, "Customer accepts an in-budget riad."),
        mk(104, true, priceBefore, priceAfter, "Budget respected on first quote."),
        mk(108, true, priceBefore, priceAfter, "Alternative within 5% of budget."),
        mk(112, false, priceBefore, [["customer", "budget 500 dh"], ["bot", "Nothing in medina under 500 dh. Closest: 690 dh in Gueliz."], ["customer", "non merci"]], "No inventory under budget; honest answer, still lost."),
      ],
    },
    {
      id: 2, rank: 2, label: "Bot goes silent on follow-up questions", root_cause: "slow_or_no_reply", size: 41, lost_mad: 238000,
      patch_text: `@@ SYSTEM PROMPT: FOLLOW-UPS @@\n+ Never reply with a holding message ("one moment"). Answer or say what\n+   you will do and when, in the same turn.\n+ For policy questions (late checkout, cancellation), call get_policy first.\n+ After a customer ping with no bot reply, answer immediately, apologise once.`,
      sims: [
        mk(27, true, slowBefore, slowAfter, "Direct answer plus close."),
        mk(101, true, slowBefore, slowAfter, "Booked in 2 turns."),
        mk(109, false, slowBefore, [["customer", "Can we get late checkout?"], ["bot", "Yes, free until 3pm. Booking now?"], ["customer", "I'll think about it"]], "Customer defers."),
      ],
    },
    {
      id: 3, rank: 3, label: "Local-card payment links fail with no fallback", root_cause: "payment_friction", size: 20, lost_mad: 118000,
      patch_text: `@@ SYSTEM PROMPT: PAYMENT @@\n+ If payment fails or the customer says the link does not work, offer\n+   pay-at-property or bank transfer immediately.\n+ Never resend the same link more than once.\n+ Confirm the booking hold for 24h while the customer sorts payment.`,
      sims: [
        mk(33, true, payBefore, payAfter, "Pay-at-property unblocks the booking."),
        mk(105, true, payBefore, payAfter, "Resolved with bank transfer."),
        mk(113, false, payBefore, payAfter.slice(0, 3), "Customer did not confirm."),
      ],
    },
  ];
}
export function mockCoach(): CoachOut {
  return REAL_COACH;
}

// ---- live ----
export const LIVE_SCRIPT: M[] = [
  ["customer", "Salam, bghit chambre f Casablanca ghda, 2 nuits", 0],
  ["bot", "Marhba! Hotel Atlas 1,450 MAD l-lila, m3a ftour.", 1],
  ["customer", "ghali shwiya, 3ndi 1000 dh bzaf", 2],
  ["bot", "Hadchi howa l-khayar l-mtawfer.", 3],
  ["customer", "safi, ghadi nchouf f blasa okhra", 5],
];
export const LIVE_AUTOPSY: AutopsyOut = {
  drop_turn: 4, root_cause: "price_too_high", evidence_quote: "ghali shwiya, 3ndi 1000 dh bzaf", lost_revenue_mad: 2900, recoverability: 81,
  summary: "Customer stated a 1,000 MAD budget; the bot held at 1,450 MAD and offered no alternative.",
  reasoning_steps: [
    "Triage: abandoned, Darija in Latin script (Arabizi), budget 1,000 MAD",
    "Locate drop: customer says they will look elsewhere at turn 4",
    "Classify: the price objection at turn 2 was ignored by the bot",
    "Quote check: 'ghali shwiya, 3ndi 1000 dh bzaf' found verbatim in turn 2",
    "Revenue: 2 nights x 1,450 MAD = 2,900 MAD",
    "Recoverability: budget gap is only 31%, so a win-back is likely (81)",
  ],
};
/** Live mode replays a REAL not-booked MultiWOZ dialogue, like the backend does. */
export const LIVE_CONV_ID = 5133;
const LIVE_SOURCE_ID = 5063;
export function mockLiveEvents(): { delay: number; ev: LiveEvent }[] {
  const out: { delay: number; ev: LiveEvent }[] = [];
  const base = new Date().toISOString();
  const src = REAL_DETAILS[LIVE_SOURCE_ID];
  const a = src.autopsy!;
  src.messages.forEach(({ sender, text }, idx) => out.push({ delay: 500, ev: { type: "message", data: { idx, sender, text, ts: t0(base, idx) } } }));
  ["Rules: 1 friction signal (question unanswered); language en (1.00 confidence)", "Reading the transcript and running triage (replayed)",
   "Triage: abandoned, language en [rules], intent: 4-star hotel with free wifi and parking", "Deep autopsy (Opus + rule evidence) replayed from cache",
   ...a.reasoning_steps, `Value at stake: ${a.lost_revenue_mad.toLocaleString("en-US")} AED = 465 AED/night x 1 night(s), an assumed rate (MultiWOZ dialogues carry no prices)`]
    .forEach((text, i) => out.push({ delay: 600, ev: { type: "step", data: { i, text } } }));
  out.push({ delay: 700, ev: { type: "autopsy", data: a } });
  out.push({ delay: 200, ev: { type: "done", data: {} } });
  return out;
}

// ---------------- Booking-state lab (MultiWOZ 2.2 hotel) ----------------
// Headline numbers mirror data/dst/results_test.json; dialogue predictions below are FIXTURES.
export function mockDstSummary(): DstSummary {
  return {
    split: "test", n_turns: 399, n_dialogues: 71,
    methods: [
      { id: "none", label: "Predict nothing (reference)", jga: 0.0025, jga_ci: [0, 0.0079], slot_acc: 0.5206, overfill_rate: null, latency_ms_median: null, cost_usd: 0, source: "assessment", slot_precision: null, slot_recall: 0, slot_f1: 0, final_state_acc: 0, final_state_acc_ci: [0, 0], jga_no_type: 0.0075, jga_no_type_ci: [0, 0.0172] },
      { id: "rules", label: "Rules baseline (assessment)", jga: 0.4912, jga_ci: [0.4086, 0.5771], slot_acc: 0.9241, overfill_rate: 0.0477, latency_ms_median: 1.329, cost_usd: 0, source: "assessment", slot_precision: 0.9233, slot_recall: 0.8934, slot_f1: 0.9081, final_state_acc: 0.4366, final_state_acc_ci: [0.3239, 0.5493], jga_no_type: 0.6366, jga_no_type_ci: [0.5656, 0.7092] },
      { id: "qwen", label: "Qwen2.5-1.5B local LLM (assessment)", jga: 0.1654, jga_ci: [0.1259, 0.2102], slot_acc: 0.7341, overfill_rate: 0.1985, latency_ms_median: 774.4, cost_usd: 0, source: "assessment", slot_precision: 0.7194, slot_recall: 0.6848, slot_f1: 0.7017, final_state_acc: 0.0563, final_state_acc_ci: [0.0141, 0.1127], jga_no_type: 0.2281, jga_no_type_ci: [0.1913, 0.269] },
      { id: "claude", label: "Claude Haiku 5.5 (structured output)", jga: 0.4937, jga_ci: [0.4124, 0.5778], slot_acc: 0.9263, overfill_rate: 0.0448, latency_ms_median: 2207, cost_usd: 0.0745, source: "claude", slot_precision: 0.9391, slot_recall: 0.8949, slot_f1: 0.9165, final_state_acc: 0.4366, final_state_acc_ci: [0.3239, 0.5493], jga_no_type: 0.6441, jga_no_type_ci: [0.5685, 0.7212], model: "claude-haiku-5-5" },
      { id: "hybrid", label: "Claude + rules", jga: 0.5113, jga_ci: [0.431, 0.596], slot_acc: 0.9316, overfill_rate: 0.0395, latency_ms_median: 2137, cost_usd: 0.0824, source: "claude", slot_precision: 0.942, slot_recall: 0.9002, slot_f1: 0.9206, final_state_acc: 0.4789, final_state_acc_ci: [0.3662, 0.5915], jga_no_type: 0.6642, jga_no_type_ci: [0.5916, 0.7407], model: "claude-haiku-5-5" },
      { id: "opus", label: "Claude Opus 5.5 + rules (same hybrid prompt and routing; chosen on DEV)", jga: 0.5038, jga_ci: [0.412, 0.5954], slot_acc: 0.9293, overfill_rate: 0.0525, latency_ms_median: 2395, cost_usd: 2.3041, source: "claude", slot_precision: 0.9305, slot_recall: 0.9096, slot_f1: 0.9199, final_state_acc: 0.4789, final_state_acc_ci: [0.3662, 0.5915], jga_no_type: 0.6617, jga_no_type_ci: [0.5841, 0.7407], model: "claude-opus-5-5" },
    ],
    per_slot: [
      ["hotel-area", 0.8847, 0.5363, 0.8496, 0.8772, 0.8672], ["hotel-pricerange", 0.9574, 0.6817, 0.9323, 0.9298, 0.9273], ["hotel-type", 0.7594, 0.5915, 0.7669, 0.7694, 0.7594],
      ["hotel-stars", 0.9023, 0.7393, 0.9123, 0.9273, 0.9273], ["hotel-parking", 0.9649, 0.7293, 0.9749, 0.9774, 0.9799], ["hotel-internet", 0.9524, 0.7644, 0.9674, 0.9674, 0.9674],
      ["hotel-name", 0.8847, 0.7018, 0.9123, 0.9123, 0.9098], ["hotel-bookday", 0.9875, 0.8622, 0.985, 0.9875, 0.9875], ["hotel-bookpeople", 0.9599, 0.8747, 0.9799, 0.9799, 0.9799],
      ["hotel-bookstay", 0.9875, 0.8596, 0.9825, 0.9875, 0.9875],
    ].map(([slot, rules, qwen, claude, hybrid, opus]) => ({ slot: slot as string, rules: rules as number, qwen: qwen as number, claude: claude as number, hybrid: hybrid as number, opus: opus as number })),
    note: "MOCK FIXTURE. Joint goal accuracy = all 10 slots right after a user turn. The rules baseline was written against train+dev; Claude prompts were tuned on dev only. Overlapping 95% CIs: Claude + rules is a small, not significant, gain over rules.",
    dataset: { name: "MultiWOZ 2.2 (hotel domain, test split)", license: "MIT", url: "https://github.com/budzianowski/multiwoz" },
    best_method: "hybrid",
    paired_jga_diff: {
      claude_minus_rules: { jga_diff: 0.0025, ci95: [-0.071, 0.0732] }, hybrid_minus_rules: { jga_diff: 0.0201, ci95: [-0.0449, 0.0884] },
      hybrid_minus_claude: { jga_diff: 0.0175, ci95: [-0.0267, 0.063] }, claude_minus_qwen: { jga_diff: 0.3283, ci95: [0.2449, 0.4118] },
      opus_minus_rules: { jga_diff: 0.0125, ci95: [-0.0472, 0.0696] }, opus_minus_qwen: { jga_diff: 0.3383, ci95: [0.25, 0.4275] }, opus_minus_hybrid: { jga_diff: -0.0075, ci95: [-0.0632, 0.042] },
    },
  };
}

type T = [string | null, string, SlotState, Record<string, string> | null];
const D_TURNS: Record<string, T[]> = {
  "SNG0888.json": [
    [null, "We need to find a guesthouse of moderate price.", { "hotel-pricerange": "moderate", "hotel-type": "guesthouse" }, { "hotel-pricerange": "moderate price", "hotel-type": "guesthouse" }],
    ["I can help you with that. Do you have any special area you would like to stay? Or possibly a star request for the guesthouse?", "I would like it to have a 3 star rating.", { "hotel-pricerange": "moderate", "hotel-type": "guesthouse", "hotel-stars": "3" }, { "hotel-stars": "3 star" }],
    ["The Bridge Guest House is a 3 star guesthouse. It is in the south area. Would you like to book a room?", "Yes, please, for four people.", { "hotel-pricerange": "moderate", "hotel-type": "guesthouse", "hotel-stars": "3", "hotel-name": ["bridge guest house"], "hotel-bookpeople": "4" }, { "hotel-bookpeople": "four people" }],
    ["How many people is the reservation for?", "Four. Two nights. Beginning Saturday.", { "hotel-pricerange": "moderate", "hotel-type": "guesthouse", "hotel-stars": "3", "hotel-name": ["bridge guest house"], "hotel-bookpeople": "4", "hotel-bookstay": "2", "hotel-bookday": "saturday" }, { "hotel-bookstay": "Two nights", "hotel-bookday": "Saturday" }],
    ["I am afraid that booking is unsuccessful. Would you like a different day or amount of days?", "How about 1 night? Would that work?", { "hotel-pricerange": "moderate", "hotel-type": "guesthouse", "hotel-stars": "3", "hotel-name": ["bridge guest house"], "hotel-bookpeople": "4", "hotel-bookstay": "1", "hotel-bookday": "saturday" }, { "hotel-bookstay": "1 night" }],
  ],
  "SNG01290.json": [
    [null, "I'm interesting in info about 3-star hotels and such that offer free wifi.", { "hotel-internet": "yes", "hotel-stars": "3", "hotel-type": "hotel" }, { "hotel-stars": "3-star", "hotel-internet": "free wifi", "hotel-type": "hotels" }],
    ["I have two hotels that match the description of 3 star ratings. Are you looking for a hotel in the centre or south area?", "the location doesn't matter so long as it has free wifi", { "hotel-area": "dontcare", "hotel-internet": "yes", "hotel-stars": "3", "hotel-type": "hotel" }, { "hotel-area": "location doesn't matter" }],
    ["The Gonville Hotel is supposed to be great and it offers free wifi. Would you like me to book you a room?", "book it for 5 people and 2 nights starting from monday.", { "hotel-area": "dontcare", "hotel-internet": "yes", "hotel-stars": "3", "hotel-type": "hotel", "hotel-name": "gonville hotel", "hotel-bookpeople": "5", "hotel-bookstay": "2", "hotel-bookday": "monday" }, { "hotel-bookpeople": "5 people", "hotel-bookstay": "2 nights", "hotel-bookday": "monday" }],
  ],
};
const without = (s: SlotState, k: string): SlotState => { const c = { ...s }; delete c[k]; return c; };
export function mockDstDialogue(id: string): DstDialogue {
  const turns = D_TURNS[id];
  if (!turns) throw new Error(`Dialogue ${id} not found`);
  return {
    dialogue_id: id,
    turns: turns.map(([sys, user, gold, evidence], i) => {
      // fixture errors: rules miss the hotel name once it is offered by the system; Claude over-fills area once
      const rules = gold["hotel-name"] ? without(gold, "hotel-name") : gold;
      const claude = i === 1 && id === "SNG0888.json" ? { ...gold, "hotel-area": "south" } : gold;
      const hybrid = gold;
      const pred = { rules, claude, hybrid, opus: hybrid, qwen: i % 2 ? { ...gold, "hotel-parking": "yes" } : gold };
      const eq = (a: SlotState) => JSON.stringify(Object.keys(a).sort().map((k) => [k, a[k]])) === JSON.stringify(Object.keys(gold).sort().map((k) => [k, gold[k]]));
      return { turn_id: i * 2, user, system_before: sys, gold, pred, joint_ok: Object.fromEntries(Object.entries(pred).map(([k, v]) => [k, eq(v)])), evidence };
    }),
  };
}
export function mockDstDialogues(): DstDialogueRow[] {
  return Object.keys(D_TURNS).map((id) => {
    const d = mockDstDialogue(id);
    const correct: Record<string, number> = {};
    d.turns.forEach((t) => Object.entries(t.joint_ok).forEach(([k, v]) => { correct[k] = (correct[k] ?? 0) + (v ? 1 : 0); }));
    return { dialogue_id: id, n_turns: d.turns.length, correct };
  });
}
/** Tiny regex stand-in for the backend rules, only for NEXT_PUBLIC_MOCK=1. */
export function mockDstExtract(body: DstExtractIn): DstExtractOut {
  const text = body.history.filter((h) => h.speaker === "USER").map((h) => h.text.toLowerCase()).join(" \n ");
  const s: SlotState = {};
  const num: Record<string, string> = { one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8" };
  const n = (x: string) => num[x] ?? x;
  const m = (re: RegExp) => text.match(re);
  let r;
  if ((r = m(/\b(cheap|moderate|expensive)/))) s["hotel-pricerange"] = r[1];
  if ((r = m(/\b(north|south|east|west|centre|center)\b/))) s["hotel-area"] = r[1] === "center" ? "centre" : r[1];
  if ((r = m(/\b(\d|one|two|three|four|five)[ -]?stars?\b/))) s["hotel-stars"] = n(r[1]);
  if (m(/\b(wifi|internet)\b/)) s["hotel-internet"] = "yes";
  if (m(/\bparking\b/)) s["hotel-parking"] = "yes";
  if ((r = m(/\b(guesthouse|guest house|hotel)\b/))) s["hotel-type"] = r[1].startsWith("guest") ? "guesthouse" : "hotel";
  if ((r = m(/\b(\d|one|two|three|four|five|six|seven|eight) (?:people|persons|guests|of us)\b/))) s["hotel-bookpeople"] = n(r[1]);
  if ((r = m(/\b(\d|one|two|three|four|five|six|seven|eight) nights?\b/))) s["hotel-bookstay"] = n(r[1]);
  if ((r = m(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/))) s["hotel-bookday"] = r[1];
  return { rules: s, claude: null, hybrid: null, source: "unavailable", reason: "live Claude calls are disabled in mock mode; a tiny regex stand-in ran", evidence: null };
}

const MW_CONVS: ConvSummary[] = Object.keys(D_TURNS).map((id, i) => ({
  id: 5001 + i, city: "Cambridge", language: "en", started_at: "2026-11-20T10:00:00Z", n_messages: D_TURNS[id].length * 2 - 1, booked: i === 1,
  root_cause: i === 1 ? null : "no_availability_or_poor_alternatives", recoverability: i === 1 ? null : 71, lost_mad: i === 1 ? 0 : 3600, is_live: false,
  dataset: "multiwoz", revenue_basis: "assumed",
}));
export const mockMultiwozConversations = (): ConvList => ({ items: MW_CONVS, total: MW_CONVS.length });
