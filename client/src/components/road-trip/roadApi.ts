// The Road trip games' calls to the server (server/roadTrip.ts) and the little sounds they make.
import { API_BASE } from "@/lib/queryClient";
import type { RoadMode, RoadQ } from "@shared/arcade/roadTrip";
import type { Pin, RoadTheme, Story } from "@shared/arcade/roadside";

export type ApiErr = { status: number; message: string; code?: string; /** Roadside History's map pins, sent even when there's no story. */ pins?: Pin[] };
async function post<T>(token: string | null, path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(70_000) });
  } catch {
    throw { status: 0, message: "No connection right now." } as ApiErr;
  }
  const j: any = await res.json().catch(() => ({}));
  if (!res.ok) throw { status: res.status, message: String(j?.message || "That didn't work. Try again."), code: j?.code, ...(Array.isArray(j?.pins) ? { pins: j.pins } : {}) } as ApiErr;
  return j as T;
}
export const freshPack = (token: string | null, mode: RoadMode, difficulty: string, avoid: string[], cats: string[] = []) =>
  post<{ questions: RoadQ[] }>(token, "/api/road-trip/pack", { mode, difficulty, avoid, cats }).then((j) => (Array.isArray(j.questions) ? j.questions : []));
export const nextStory = (token: string | null, body: { lat: number; lon: number; heading: number | null; themes: RoadTheme[]; lastTheme: RoadTheme | null; told: string[]; long: boolean; more?: string; sources?: string[] }) =>
  post<{ story: Story; where: { town: string; county: string; state: string }; pins?: Pin[] }>(token, "/api/road-trip/story", body);

// Short chimes (Web Audio), so a right or wrong answer is heard without looking.
let ctx: AudioContext | null = null;
export function chime(kind: "right" | "wrong" | "start" | "listen") {
  try {
    ctx = ctx ?? new (window.AudioContext || (window as any).webkitAudioContext)();
    const notes = kind === "right" ? [660, 880, 1320] : kind === "wrong" ? [330, 247] : kind === "start" ? [523, 659, 784] : [880];
    notes.forEach((f, i) => {
      const o = ctx!.createOscillator(), g = ctx!.createGain(), t = ctx!.currentTime + i * 0.11;
      o.type = kind === "wrong" ? "triangle" : "sine"; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(kind === "listen" ? 0.06 : 0.16, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      o.connect(g).connect(ctx!.destination); o.start(t); o.stop(t + 0.26);
    });
  } catch { /* no sound here */ }
}

/** Keeps the screen on while a game or tour runs (the phone sits in its car mount). */
export function keepScreenOn(): () => void {
  let lock: any = null, done = false;
  const get = () => { if (done) return; (navigator as any).wakeLock?.request?.("screen").then((l: any) => { if (done) l.release?.(); else lock = l; }).catch(() => {}); };
  const back = () => { if (document.visibilityState === "visible") get(); };
  get(); document.addEventListener("visibilitychange", back);
  return () => { done = true; document.removeEventListener("visibilitychange", back); try { lock?.release?.(); } catch { /* gone */ } };
}

/** What's been played lately on this device, so the next drive starts with questions not heard yet. */
const PLAYED = "arise-road-played";
export function readPlayed(): string[] { try { const v = JSON.parse(localStorage.getItem(PLAYED) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; } }
export function markPlayed(ids: string[]) { try { localStorage.setItem(PLAYED, JSON.stringify([...readPlayed().filter((x) => !ids.includes(x)), ...ids].slice(-500))); } catch { /* fine */ } }
