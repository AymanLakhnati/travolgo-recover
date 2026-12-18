import type {
  ConvDetail, ConvList, ConvQuery, CoachOut, CostSummary, Health, LiveStart, Overview, PriceBeatResult,
  PriceSample, SendResult, WinbackDraftOut, WinbackPatch, DstSummary, DstDialogueRow, DstDialogue, DstExtractIn, DstExtractOut,
} from "./types";
import * as mock from "./mock";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");
export const MOCK = process.env.NEXT_PUBLIC_MOCK === "1";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

const wait = (ms = 220) => new Promise((r) => setTimeout(r, ms));

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, cache: "no-store" });
  } catch {
    throw new ApiError(0, "Backend offline");
  }
  if (!res.ok) {
    let detail = res.statusText;
    try { const j = await res.json(); detail = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail ?? j); } catch { /* ignore */ }
    throw new ApiError(res.status, detail || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}
const json = (method: string, body?: unknown): RequestInit => ({
  method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body),
});

const qs = (q: ConvQuery) => {
  const p = new URLSearchParams();
  Object.entries(q).forEach(([k, v]) => { if (v !== undefined && v !== "" && v !== "all") p.set(k, String(v)); });
  const s = p.toString();
  return s ? `?${s}` : "";
};

/** Image URLs from the backend may be relative (/api/...). */
export const assetUrl = (u: string) => (u.startsWith("/api") ? `${API_URL}${u}` : u);

export const api = {
  health: (): Promise<Health> => (MOCK ? wait(80).then(mock.mockHealth) : http("/api/health")),
  overview: (dataset?: string): Promise<Overview> =>
    MOCK ? wait().then(() => mock.mockOverview(dataset)) : http(`/api/overview${dataset && dataset !== "multiwoz" ? `?dataset=${dataset}` : ""}`),
  costs: (): Promise<CostSummary> => (MOCK ? wait().then(mock.mockCosts) : http("/api/costs")),
  conversations: (q: ConvQuery = {}): Promise<ConvList> =>
    MOCK ? wait(150).then(() => mock.mockConversations(q)) : http(`/api/conversations${qs(q)}`),
  conversation: (id: number): Promise<ConvDetail> =>
    MOCK ? wait(150).then(() => mock.mockConversation(id)) : http(`/api/conversations/${id}`),
  winback: (status?: string): Promise<WinbackDraftOut[]> =>
    MOCK ? wait().then(() => mock.mockWinbackList(status)) : http(`/api/winback${status ? `?status=${status}` : ""}`),
  winbackDraft: (convId: number): Promise<WinbackDraftOut> =>
    MOCK ? wait(1400).then(() => mock.mockWinbackDraft(convId)) : http(`/api/winback/${convId}/draft`, json("POST")),
  winbackPatch: (id: number, p: WinbackPatch): Promise<WinbackDraftOut> =>
    MOCK ? wait(120).then(() => mock.mockPatch(id, p)) : http(`/api/winback/${id}`, json("PATCH", p)),
  winbackSend: (id: number): Promise<SendResult> =>
    MOCK ? wait(700).then(() => mock.mockSend(id)) : http(`/api/winback/${id}/send`, json("POST")),
  priceSamples: async (): Promise<PriceSample[]> =>
    MOCK ? wait(80).then(() => mock.mockSamples) : (await http<PriceSample[]>("/api/price/samples")),
  priceBeat: async (arg: { file?: File; sampleId?: string }): Promise<PriceBeatResult> => {
    if (MOCK) { await wait(4200); return mock.mockPrice(arg.sampleId); }
    const fd = new FormData();
    if (arg.file) fd.append("image", arg.file);
    if (arg.sampleId) fd.append("sample_id", arg.sampleId);
    return http("/api/price/beat", { method: "POST", body: fd });
  },
  coach: (): Promise<CoachOut> => (MOCK ? wait().then(mock.mockCoach) : http("/api/coach")),
  dstSummary: (): Promise<DstSummary> => (MOCK ? wait().then(mock.mockDstSummary) : http("/api/dst/summary")),
  dstDialogues: (): Promise<DstDialogueRow[]> => (MOCK ? wait(150).then(mock.mockDstDialogues) : http("/api/dst/dialogues")),
  dstDialogue: (id: string): Promise<DstDialogue> =>
    MOCK ? wait(150).then(() => mock.mockDstDialogue(id)) : http(`/api/dst/dialogues/${encodeURIComponent(id)}`),
  dstExtract: (body: DstExtractIn): Promise<DstExtractOut> =>
    MOCK ? wait(450).then(() => mock.mockDstExtract(body)) : http("/api/dst/extract", json("POST", body)),
  liveStart: (): Promise<LiveStart> => (MOCK ? wait(200).then(() => ({ conv_id: mock.LIVE_CONV_ID })) : http("/api/live/start", json("POST"))),
};
