// Eye gaze mode for Arise Reader (Dec 26, 2026; the owner: "instead of building multiple apps especially for eye gazers
// I want the option for arise reader the app and website to also support eye gazers, nothing changes except for the
// ability for users to use their eye gazer device to access the content, so bigger buttons, each question on separate
// pages"). The same Library, reads and quizzes; with the mode on, everything is bigger, a button presses when the
// pointer (the eye tracker) rests on it, pages move with big Up and Down buttons, a story turns page by page, a quiz
// shows one question on each page, and typing uses big letter keys. These are the pure parts; the screen is
// client/src/components/eye-gaze/EyeGazeLayer.tsx.
import type { NewsBlock } from "./ariseNews";

export const GAZE_SPEEDS = [
  { id: "quick", label: "Quick", ms: 800 },
  { id: "normal", label: "Normal", ms: 1200 },
  { id: "slow", label: "Slow", ms: 2000 },
] as const;
export type GazeSpeed = (typeof GAZE_SPEEDS)[number]["id"];

export type EyeGazeSettings = { on: boolean; speed: GazeSpeed };
export const EYE_GAZE_OFF: EyeGazeSettings = { on: false, speed: "normal" };

/** Settings read back from storage; anything odd falls back to off and Normal. */
export function cleanGazeSettings(raw: unknown, onByDefault = false): EyeGazeSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const speed = GAZE_SPEEDS.some((s) => s.id === r.speed) ? (r.speed as GazeSpeed) : "normal";
  return { on: typeof r.on === "boolean" ? r.on : onByDefault, speed };
}

export const dwellMs = (s: EyeGazeSettings) => (GAZE_SPEEDS.find((x) => x.id === s.speed) ?? GAZE_SPEEDS[1]).ms;
/** "Keep going" after a pause needs a longer look, so it isn't pressed by accident. */
export const resumeMs = (s: EyeGazeSettings) => Math.round(dwellMs(s) * 1.5);

/** A piece of a story page: a paragraph (or part of one), a heading, a fact box, a quote or a list. */
export type GazePiece =
  | { kind: "p"; text: string; block: number }
  | { kind: "h"; text: string; block: number }
  | { kind: "fact"; title: string; text: string; block: number }
  | { kind: "quote"; text: string; by?: string; block: number }
  | { kind: "list"; title: string; items: string[]; block: number };

const words = (t: string) => String(t || "").split(/\s+/).filter(Boolean).length;
/** Sentences, kept whole ("Dr. Smith" and "100.5" aren't split). */
export function sentences(text: string): string[] {
  return String(text || "").split(/(?<=[.!?]["”’)]?)\s+(?=["“‘(]?[A-Z0-9])/).map((s) => s.trim()).filter(Boolean)
    .reduce<string[]>((out, s) => {
      const last = out[out.length - 1];
      if (last && /\b(Dr|Mr|Mrs|Ms|St|Mt|vs|No)\.$/.test(last)) out[out.length - 1] = last + " " + s; else out.push(s);
      return out;
    }, []);
}

/**
 * A story cut into pages of about `budget` words, so a page fits the screen with no scrolling. A long paragraph is
 * split between sentences, a heading is never left alone at the bottom of a page, and pieces of one paragraph on the
 * same page are joined back together.
 */
export function pageStory(body: readonly NewsBlock[], budget: number): GazePiece[][] {
  const max = Math.max(20, Math.round(budget));
  type Unit = GazePiece & { w: number };
  const units: Unit[] = [];
  body.forEach((b, block) => {
    if (b.kind === "p") for (const s of sentences(b.text)) units.push({ kind: "p", text: s, block, w: words(s) });
    else if (b.kind === "h") units.push({ kind: "h", text: b.text, block, w: 9 });
    else if (b.kind === "fact") units.push({ kind: "fact", title: b.title, text: b.text, block, w: words(b.text) + 10 });
    else if (b.kind === "quote") units.push({ kind: "quote", text: b.text, by: b.by, block, w: words(b.text) + 8 });
    else if (b.kind === "list") units.push({ kind: "list", title: b.title, items: b.items, block, w: words(b.items.join(" ")) + 6 * b.items.length + 8 });
  });
  const pages: Unit[][] = [];
  let cur: Unit[] = [];
  let used = 0;
  units.forEach((u, i) => {
    const next = units[i + 1];
    const need = u.kind === "h" && next ? u.w + Math.min(next.w, 20) : u.w;
    if (cur.some((x) => x.kind !== "h") && used + need > max) {
      // A heading goes over with what it heads.
      const carry: Unit[] = [];
      while (cur.length > 1 && cur[cur.length - 1].kind === "h") carry.unshift(cur.pop()!);
      pages.push(cur);
      cur = carry;
      used = carry.reduce((n, x) => n + x.w, 0);
    }
    cur.push(u);
    used += u.w;
  });
  if (cur.length) pages.push(cur);
  return pages.map((pg) => {
    const out: GazePiece[] = [];
    for (const { w: _w, ...u } of pg) {
      const last = out[out.length - 1];
      if (u.kind === "p" && last?.kind === "p" && last.block === u.block) last.text += " " + u.text;
      else out.push({ ...u } as GazePiece);
    }
    return out;
  });
}

/** Words on a story page for a screen of this height (a shorter screen gets fewer). */
export function wordsForScreen(height: number, width: number): number {
  const h = Number(height) || 800, w = Number(width) || 400;
  // Room left for the story under the page's top bar and above Back/Next (and, on a phone, Up/Pause/Down).
  const lines = Math.max(6, w < 600 ? (h - 430) / 38 : (h - 360) / 40);
  // Story text is at most 780px wide (eyeGazeMode.css), about 12 words a line; on a phone about 5.
  const perLine = w < 600 ? 5.5 : Math.min(12, Math.max(7, (Math.min(w, 900) - 200) / 58));
  return Math.max(30, Math.min(130, Math.round(lines * perLine)));
}

/** The big letter keys: A to Z, a full stop and a question mark, then Delete and Space. */
export const GAZE_KEYS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", ".", "?", "⌫", " "] as const;

/** Text after one key. Letters start a sentence with a capital, Space never doubles, ⌫ takes one letter off. */
export function typeKey(text: string, key: string, max = 1500): string {
  const t = String(text ?? "");
  if (key === "⌫") return t.slice(0, -1);
  if (key === " ") return !t || t.endsWith(" ") ? t : (t + " ").slice(0, max);
  const startsSentence = !t.trim() || /[.!?]\s*$/.test(t);
  const ch = /^[A-Z]$/.test(key) ? (startsSentence ? key : key.toLowerCase()) : key;
  if ((ch === "." || ch === "?") && t.endsWith(" ")) return (t.slice(0, -1) + ch + " ").slice(0, max);
  return (t + ch + (ch === "." || ch === "?" ? " " : "")).slice(0, max);
}

/** Step to show in a one-question-at-a-time quiz: the questions, then (when it's offered) the written answers, then hand in. */
export type GazeQuizStep = { kind: "question"; index: number } | { kind: "written"; index: number } | { kind: "hand-in" };
export function gazeQuizSteps(questionCount: number, writtenCount: number): GazeQuizStep[] {
  return [
    ...Array.from({ length: questionCount }, (_, index) => ({ kind: "question", index }) as const),
    ...Array.from({ length: writtenCount }, (_, index) => ({ kind: "written", index }) as const),
    { kind: "hand-in" } as const,
  ];
}
