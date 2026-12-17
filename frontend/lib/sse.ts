import { API_URL, MOCK } from "./api";
import { mockLiveEvents } from "./mock";
import type { AutopsyOut, LiveEvent } from "./types";

/** Opens the live stream. Returns a close() function. In mock mode events are simulated with timers. */
export function openLiveStream(convId: number, onEvent: (e: LiveEvent) => void): () => void {
  if (MOCK) {
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let t = 300;
    for (const { delay, ev } of mockLiveEvents()) {
      t += delay;
      timers.push(setTimeout(() => { if (!cancelled) onEvent(ev); }, t));
    }
    return () => { cancelled = true; timers.forEach(clearTimeout); };
  }
  const es = new EventSource(`${API_URL}/api/live/${convId}/stream`);
  let finished = false;
  const parse = (e: MessageEvent) => { try { return JSON.parse(e.data); } catch { return {}; } };
  es.addEventListener("message", (e) => onEvent({ type: "message", data: parse(e as MessageEvent) }));
  es.addEventListener("step", (e) => onEvent({ type: "step", data: parse(e as MessageEvent) }));
  es.addEventListener("autopsy", (e) => onEvent({ type: "autopsy", data: parse(e as MessageEvent) as AutopsyOut }));
  es.addEventListener("done", () => { finished = true; onEvent({ type: "done", data: {} }); es.close(); });
  es.onerror = () => {
    if (finished) return;
    finished = true; es.close();
    onEvent({ type: "error", data: { message: "Live stream disconnected" } });
  };
  return () => { finished = true; es.close(); };
}
