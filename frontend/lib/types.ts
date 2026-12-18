// Hand-written mirror of backend/app/schemas.py (the API contract).
export type RootCause =
  | "price_too_high" | "slow_or_no_reply" | "missing_info"
  | "no_availability_or_poor_alternatives" | "payment_friction"
  | "trust_or_safety_concern" | "language_mismatch" | "bot_misunderstanding";
export type Language = "en" | "fr" | "ar" | "darija" | "arabizi";
export const ROOT_CAUSES: RootCause[] = [
  "price_too_high", "slow_or_no_reply", "missing_info", "no_availability_or_poor_alternatives",
  "payment_friction", "trust_or_safety_concern", "language_mismatch", "bot_misunderstanding",
];
export const LANGUAGES: Language[] = ["en", "fr", "ar", "darija", "arabizi"];
export const CITIES = ["Dubai", "Marrakech", "Casablanca", "Istanbul"];

export interface TriageOut { abandoned: boolean; language: Language; intent: string; budget_mad: number | null }
export interface AutopsyOut {
  drop_turn: number; root_cause: RootCause; evidence_quote: string; lost_revenue_mad: number;
  recoverability: number; summary: string; reasoning_steps: string[];
}
export interface ExtractedOffer {
  hotel: string; city?: string | null; check_in?: string | null; check_out?: string | null;
  nights?: number | null; price_total?: number | null; price_per_night?: number | null; currency: string;
}
export interface ConvSummary {
  id: number; city: string; language: Language; started_at: string; n_messages: number; booked: boolean;
  root_cause: string | null; recoverability: number | null; lost_mad: number; is_live: boolean;
  dataset?: string; revenue_basis?: "quoted" | "assumed" | null; revenue_note?: string | null; dataset_note?: string | null;
}
export interface MessageOut { idx: number; sender: "customer" | "bot"; text: string; ts: string }
export interface GroundTruth { abandoned: boolean; drop_turn: number | null; reason: string | null; lost_mad: number }
export type SignalSeverity = "low" | "med" | "high";
export interface SignalFlag { id: string; label: string; cause: string; severity: SignalSeverity; evidence: string; turn: number | null }
export interface LanguageSignal {
  label: string; confidence: number; scores: Record<string, number>;
  source: "rules" | "claude" | "claude+rules"; claude_label: string | null;
}
/** Deterministic rules engine output, reconciled with Claude's autopsy. Optional: older backends omit it. */
export interface Signals {
  language: LanguageSignal; flags: SignalFlag[];
  rule_cause: string | null; claude_cause: string | null; agrees: boolean | null;
}
export interface ConvDetail {
  conv: ConvSummary; messages: MessageOut[]; triage: TriageOut | null; autopsy: AutopsyOut | null;
  autopsy_source: string | null; quote_verified: boolean | null; gt: GroundTruth;
  signals?: Signals | null;
  revenue_note?: string | null;
}
export interface ConvList { items: ConvSummary[]; total: number }
export interface ToolStep { tool: string; input: Record<string, unknown>; output: Record<string, unknown> }
export interface Offer {
  hotel_id: number; hotel_name: string; city: string; nights: number; nightly_mad: number;
  discount_pct_requested: number; discount_pct_applied: number; capped: boolean; total_mad: number; note: string;
  /** Currency-aware fields (AED for the Cambridge / MultiWOZ inventory). */
  currency?: string; list_nightly?: number | null; nightly?: number | null; total?: number | null; rooms?: number;
  rate_basis?: string | null;
}
export interface WinbackDraftOut {
  id: number; conv_id: number; city: string; language: Language; root_cause: string | null;
  recoverability: number | null; lost_mad: number; body: string; edited_body: string | null;
  offer: Offer | null; tool_trace: ToolStep[]; status: "draft" | "approved" | "sent"; source: string;
  lost_aed?: number; category?: string | null; dialogue_id?: string | null; summary?: string | null; dataset?: string;
}
export interface WinbackPatch { edited_body?: string | null; status?: "draft" | "approved" }
export interface SendResult { draft_id: number; status: "sent"; to: string; body: string; sent_at: string }
export interface PriceBeatResult {
  extracted: ExtractedOffer; alternatives: Record<string, unknown>[]; offer: Offer | null;
  message: string; language: string; tool_trace: ToolStep[]; source: string;
}
export interface Sim {
  conv_id: number; before_outcome: string; after_outcome: string;
  before_transcript: Record<string, unknown>[]; after_transcript: Record<string, unknown>[]; judge_note: string;
}
export interface ClusterOut {
  id: number; rank: number; label: string; root_cause: string; size: number; lost_mad: number;
  patch_text: string; sims: Sim[];
  lost_aed?: number; member_conv_ids?: number[]; rationale?: string;
}
export interface CoachOut {
  clusters: ClusterOut[]; before_booked: number; after_booked: number; n_sims: number; source: string;
  dataset?: string; n_failed?: number; method?: string; note?: string;
}
export interface Kpis { total: number; abandoned: number; abandon_rate: number; lost_mad: number; recoverable_mad: number }
export interface SankeyNode { name: string }
export interface SankeyLink { source: number; target: number; value: number }
export interface HeatCell { city: string; language: string; lost_mad: number; count: number }
export interface EvalReport {
  n: number; triage_abandoned_acc: number; triage_language_acc: number; root_cause_acc: number;
  root_cause_macro_f1: number; drop_turn_exact: number; drop_turn_within1: number; revenue_mae_mad: number;
  confusion: Record<string, Record<string, number>>; source: string; note: string;
  hard_set?: HardSet | null;
}
export interface HardSet {
  n: number; n_abandoned: number; triage_abandoned_acc: number; triage_language_acc: number; root_cause_acc: number;
  root_cause_macro_f1: number; drop_turn_exact: number; drop_turn_within1: number; revenue_mae_mad: number;
  primary_or_secondary_acc: number; misses: Record<string, unknown>[]; note: string; writer_model?: string;
  /** Language accuracy on the hard set by method (0-1). Optional. */
  language_by_method?: { claude?: number | null; rules?: number | null; hybrid?: number | null } | null;
}
export interface CostSummary { calls: number; total_usd: number; p50_ms: number; by_task: Record<string, Record<string, number>> }
export interface Overview {
  kpis: Kpis; sankey_nodes: SankeyNode[]; sankey_links: SankeyLink[]; heatmap: HeatCell[];
  by_cause: Record<string, unknown>[]; eval: EvalReport | null; cost: CostSummary; source: string;
  dataset?: string; revenue_basis?: "quoted" | "assumed" | null; revenue_note?: string | null; dataset_note?: string | null;
  /** Money fields are AED. MultiWOZ: how the real dialogues ended. */
  currency?: string; outcomes?: { booked: number; info_only: number; booking_not_completed: number } | null;
}
export interface Health { ok: boolean; demo_mode: boolean; has_key: boolean; cache_source: string; live_enabled?: boolean }
export interface LiveStart { conv_id: number }
export interface PriceSample { id: string; label: string; url: string }

export type LiveEvent =
  | { type: "message"; data: { idx: number; sender: "customer" | "bot"; text: string; ts: string } }
  | { type: "step"; data: { i: number; text: string } }
  | { type: "autopsy"; data: AutopsyOut }
  | { type: "done"; data: Record<string, never> }
  | { type: "error"; data: { message: string } };

export interface ConvQuery {
  city?: string; language?: string; reason?: string; status?: string; q?: string; sort?: string; limit?: number; offset?: number; dataset?: string;
}

// ---- Booking-state lab (MultiWOZ 2.2 hotel DST) ----
export type DatasetId = "synthetic" | "multiwoz";
export type DstMethodId = "none" | "rules" | "qwen" | "claude" | "hybrid" | "opus";
export type SlotValue = string | string[] | null;
export type SlotState = Record<string, SlotValue>;
export interface DstMethod {
  id: DstMethodId | string; label: string; jga: number; jga_ci: [number, number]; slot_acc: number;
  overfill_rate: number | null; latency_ms_median: number | null; cost_usd: number | null; source: "assessment" | "claude" | string;
  // complementary metrics (optional: older results files lack them)
  slot_precision?: number | null; slot_recall?: number | null; slot_f1?: number | null;
  final_state_acc?: number | null; final_state_acc_ci?: [number, number] | null;
  jga_no_type?: number | null; jga_no_type_ci?: [number, number] | null; model?: string;
}
export interface DstPerSlot { slot: string; rules: number; claude: number; hybrid: number; qwen?: number; opus?: number }
export interface DstSummary {
  split: string; n_turns: number; n_dialogues: number; methods: DstMethod[]; per_slot: DstPerSlot[]; note: string;
  dataset: { name: string; license: string; url: string };
  paired_jga_diff?: Record<string, { jga_diff: number; ci95: [number, number] }> | null;
  best_method?: string | null;
}
export interface DstDialogueRow { dialogue_id: string; n_turns: number; correct: Record<string, number> }
export interface DstTurn {
  turn_id: number; user: string; system_before: string | null; gold: SlotState;
  pred: Record<string, SlotState>; joint_ok: Record<string, boolean>; evidence: Record<string, string> | null;
}
export interface DstDialogue { dialogue_id: string; turns: DstTurn[] }
export interface DstExtractIn { history: { speaker: "USER" | "SYSTEM"; text: string }[] }
export interface DstExtractOut { rules: SlotState; claude: SlotState | null; hybrid: SlotState | null; source: "live" | "unavailable" | string; evidence?: Record<string, string> | null; reason?: string | null }
