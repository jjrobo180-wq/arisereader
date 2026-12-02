// News about calls (server/teamCall.ts): one listener per app, shared by the ringer (CallRinger) and the call screen
// (TeamCall). It asks our own server, which waits up to 25 seconds for something to happen, then asks again.
import { API_BASE } from "@/lib/queryClient";

export type CallEvent = {
  n: number; at: number; conv: string; callId: string;
  kind: "ring" | "ring-stop" | "join" | "leave" | "state" | "end" | "declined" | "offer" | "answer" | "ice";
  from?: number; name?: string; data?: any; video?: boolean; hub?: string; title?: string;
};
type Listener = (e: CallEvent) => void;

const listeners = new Set<Listener>();
let token: string | null = null;
let running = false;
let since = -1;
let stop: AbortController | null = null;
let readyWaiters: (() => void)[] = [];
/** Resolves once the listener knows where "now" is, so nothing sent after this is missed. */
export function callSignalsReady(): Promise<void> {
  return since >= 0 && running ? Promise.resolve() : new Promise((ok) => readyWaiters.push(ok));
}

async function loop() {
  if (running) return;
  running = true;
  let fails = 0;
  while (listeners.size && token) {
    stop = new AbortController();
    try {
      const r = await fetch(`${API_BASE}/api/team-chat/rtc/poll?since=${since}`, { cache: "no-store", headers: { Authorization: `Bearer ${token}` }, signal: stop.signal });
      if (r.status === 401 || r.status === 403) break;
      if (!r.ok) throw new Error(String(r.status));
      const j = await r.json() as { events: CallEvent[]; n: number };
      since = j.n;
      fails = 0;
      const w = readyWaiters; readyWaiters = []; w.forEach((ok) => ok());
      for (const e of j.events) for (const l of [...listeners]) { try { l(e); } catch { /* one listener's trouble isn't everyone's */ } }
    } catch (e: any) {
      if (e?.name === "AbortError" && !listeners.size) break;
      // Offline or the server restarting: wait a little longer each time (up to 20 seconds).
      fails++;
      await new Promise((ok) => setTimeout(ok, Math.min(20_000, 1000 * 2 ** Math.min(fails, 5))));
    }
  }
  running = false;
}

/** Listens for call news while `fn` is subscribed. Returns how to stop listening. */
export function onCallEvent(authToken: string | null, fn: Listener): () => void {
  if (!authToken) return () => {};
  if (token && token !== authToken) since = -1;
  token = authToken;
  listeners.add(fn);
  void loop();
  return () => {
    listeners.delete(fn);
    if (!listeners.size) { stop?.abort(); since = -1; }
  };
}
