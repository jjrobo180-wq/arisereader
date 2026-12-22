// Competitions the admin makes in the admin console (Dec 22, 2026, the owner: "make it to where i can add
// competitions with goals for certain students or all, create a leaderboard that represents that competition,
// end date, banners etc"). Each one has a start and an end, counts one thing (points, quizzes passed or books
// finished) between them, is for every student or for students the admin picks, can set a goal for everyone and
// goals for single students, and shows a banner on its students' home page with its own leaderboard page at
// /#/competitions/<slug>.
//
// Points count the way shared/timedCompetitions.ts counts them (a passed book quiz earns that book's points, a passed
// eye-gaze quiz 10, a teacher's award counts), so these lists match the monthly leaderboard.
import { awardCounts, EYE_GAZE_PASS_POINTS, zonedMs, whenText, type AwardRow, type EyeGazeRow, type QuizRow, type TimedCompetition } from "./timedCompetitions";
import { SCHOOL_TIME_ZONE } from "./schoolMonth";

/** Where they are kept (app_settings), as one list. */
export const CUSTOM_COMPETITIONS_KEY = "custom_competitions";
export const MAX_COMPETITIONS = 60;
export const MAX_PICKED_STUDENTS = 2000;

export type CompetitionMetric = "points" | "quizzes" | "books";
export const METRICS: { id: CompetitionMetric; label: string; unit: [string, string]; note: string }[] = [
  { id: "points", label: "Points", unit: ["point", "points"], note: "Book quiz points, eye-gaze quizzes and teachers' awards, like the monthly leaderboard." },
  { id: "quizzes", label: "Quizzes passed", unit: ["quiz passed", "quizzes passed"], note: "Every quiz passed with 70% or more." },
  { id: "books", label: "Books finished", unit: ["book", "books"], note: "Different books whose quiz was passed." },
];
export const metricInfo = (m: CompetitionMetric) => METRICS.find((x) => x.id === m) ?? METRICS[0];
/** "1 point", "12 quizzes passed". */
export function metricText(m: CompetitionMetric, n: number): string {
  const [one, many] = metricInfo(m).unit;
  const v = Number.isInteger(n) ? String(n) : n.toFixed(1);
  return `${v} ${n === 1 ? one : many}`;
}

/** The banner's colours. */
export const BANNER_THEMES = {
  gold: { label: "Gold", from: "#f59e0b", to: "#b45309", text: "#ffffff" },
  ocean: { label: "Ocean", from: "#0ea5e9", to: "#1d4ed8", text: "#ffffff" },
  forest: { label: "Forest", from: "#22c55e", to: "#15803d", text: "#ffffff" },
  sunset: { label: "Sunset", from: "#f97316", to: "#db2777", text: "#ffffff" },
  berry: { label: "Berry", from: "#a855f7", to: "#6d28d9", text: "#ffffff" },
  night: { label: "Night", from: "#334155", to: "#0f172a", text: "#fde68a" },
} as const;
export type BannerTheme = keyof typeof BANNER_THEMES;
export const BANNER_EMOJIS = ["🏆", "📚", "⭐", "🚀", "🔥", "🎯", "🥇", "🎉", "❄️", "🎃", "🌸", "☀️"] as const;

export type CustomCompetition = {
  /** Its page is /#/competitions/<slug>. */
  slug: string;
  title: string;
  /** What it's about, a line or two. */
  description: string;
  /** What the winner (or everyone who reaches the goal) gets; may be empty. */
  prize: string;
  start: { date: string; time: string };
  end: { date: string; time: string };
  timeZone: string;
  metric: CompetitionMetric;
  /** "all": every student. "picked": only `studentIds`. */
  who: "all" | "picked";
  studentIds: number[];
  /** Everyone's goal in the metric's units; 0 for none. */
  goal: number;
  /** A student's own goal (by user id), in place of everyone's. */
  studentGoals: Record<string, number>;
  banner: { theme: BannerTheme; emoji: string; headline: string };
  /** Shown on its students' home page while it's coming up or on, and for 3 days after it ends. */
  showBanner: boolean;
  /** A draft is only seen by the admin. */
  published: boolean;
  createdAt: string;
  updatedAt: string;
};

/** Names the leaderboard pages and the API already use. */
export const RESERVED_SLUGS = ["fall-break", "mine", "new", "admin", "all"];
export function slugify(title: string): string {
  return String(title || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48).replace(/-+$/g, "");
}
export const validSlug = (s: string) => /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/.test(s) && !RESERVED_SLUGS.includes(s);

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const text = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const count = (v: unknown, max = 100000) => { const n = Math.round(Number(v) * 10) / 10; return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0; };

export type CleanResult = { ok: true; competition: CustomCompetition } | { ok: false; error: string };

/**
 * A competition as the admin sent it, checked and tidied. `existing` is the one being changed (its slug and
 * created date stay), and `taken` the slugs already used by others.
 */
export function cleanCompetition(input: any, opts: { existing?: CustomCompetition | null; taken?: string[]; now?: number } = {}): CleanResult {
  const i = input && typeof input === "object" ? input : {};
  const title = text(i.title, 80);
  if (!title) return { ok: false, error: "Give the competition a name." };
  const slug = opts.existing?.slug ?? (text(i.slug, 48) ? slugify(i.slug) : slugify(title));
  if (!validSlug(slug)) return { ok: false, error: "Pick a different name for its link: letters, numbers and dashes." };
  if (!opts.existing && (opts.taken ?? []).includes(slug)) return { ok: false, error: `There's already a competition at /competitions/${slug}. Change its name or link.` };
  const start = { date: String(i.start?.date ?? ""), time: String(i.start?.time || "00:00") };
  const end = { date: String(i.end?.date ?? ""), time: String(i.end?.time || "23:59") };
  if (!DATE.test(start.date) || !TIME.test(start.time)) return { ok: false, error: "Pick a start date and time." };
  if (!DATE.test(end.date) || !TIME.test(end.time)) return { ok: false, error: "Pick an end date and time." };
  const timeZone = text(i.timeZone, 64) || SCHOOL_TIME_ZONE;
  try { new Intl.DateTimeFormat("en-US", { timeZone }); } catch { return { ok: false, error: "That time zone isn't recognized." }; }
  const startMs = zonedMs(start.date, start.time, timeZone), endMs = zonedMs(end.date, end.time, timeZone);
  if (!(endMs > startMs)) return { ok: false, error: "The end has to be after the start." };
  if (endMs - startMs > 366 * 86400000) return { ok: false, error: "A competition can run for a year at most." };
  const metric: CompetitionMetric = METRICS.some((m) => m.id === i.metric) ? i.metric : "points";
  const who = i.who === "picked" ? "picked" : "all";
  const studentIds = who === "picked"
    ? [...new Set((Array.isArray(i.studentIds) ? i.studentIds : []).map(Number).filter((n: number) => Number.isSafeInteger(n) && n > 0))].slice(0, MAX_PICKED_STUDENTS) as number[]
    : [];
  if (who === "picked" && !studentIds.length) return { ok: false, error: "Pick at least one student, or make it for every student." };
  const goal = count(i.goal);
  const studentGoals: Record<string, number> = {};
  for (const [k, v] of Object.entries(i.studentGoals && typeof i.studentGoals === "object" ? i.studentGoals : {})) {
    const id = Number(k), g = count(v);
    if (Number.isSafeInteger(id) && id > 0 && g > 0 && (who === "all" || studentIds.includes(id))) studentGoals[String(id)] = g;
  }
  const theme: BannerTheme = (i.banner?.theme in BANNER_THEMES) ? i.banner.theme : "gold";
  const emoji = text(i.banner?.emoji, 8) || "🏆";
  const now = new Date(opts.now ?? Date.now()).toISOString();
  return { ok: true, competition: {
    slug, title, description: text(i.description, 400), prize: text(i.prize, 120), start, end, timeZone, metric, who, studentIds, goal, studentGoals,
    banner: { theme, emoji, headline: text(i.banner?.headline, 100) },
    showBanner: i.showBanner !== false, published: i.published !== false,
    createdAt: opts.existing?.createdAt ?? now, updatedAt: now,
  } };
}

/** The saved list, read safely (anything that no longer checks out is left out). */
export function readCompetitions(raw: unknown): CustomCompetition[] {
  let list: unknown = raw;
  if (typeof raw === "string") { try { list = JSON.parse(raw); } catch { return []; } }
  if (!Array.isArray(list)) return [];
  const out: CustomCompetition[] = [];
  for (const c of list) {
    const r = cleanCompetition(c, { existing: c && typeof c === "object" && validSlug(String((c as any).slug)) ? (c as CustomCompetition) : null, now: Date.parse((c as any)?.updatedAt) || 0 });
    if (r.ok && !out.some((x) => x.slug === r.competition.slug)) out.push({ ...r.competition, updatedAt: String((c as any).updatedAt || r.competition.updatedAt) });
  }
  return out.slice(0, MAX_COMPETITIONS);
}

/** As the leaderboard engine sees it (shared/timedCompetitions.ts). */
export const asTimed = (c: CustomCompetition): TimedCompetition => ({ slug: c.slug, title: c.title, prize: c.prize, start: c.start, end: c.end, timeZone: c.timeZone });
export const windowOf = (c: CustomCompetition) => ({ startMs: zonedMs(c.start.date, c.start.time, c.timeZone), endMs: zonedMs(c.end.date, c.end.time, c.timeZone) });
export type Phase = "soon" | "live" | "over";
export function phaseOf(c: CustomCompetition, nowMs: number): Phase {
  const { startMs, endMs } = windowOf(c);
  return nowMs < startMs ? "soon" : nowMs < endMs ? "live" : "over";
}
/** Its banner shows while it's coming up or on, and for 3 days after it ends (so students see who won). */
export const BANNER_AFTER_MS = 3 * 86400000;
export function bannerShowing(c: CustomCompetition, nowMs: number): boolean {
  return c.published && c.showBanner && nowMs < windowOf(c).endMs + BANNER_AFTER_MS;
}
export const isIn = (c: CustomCompetition, userId: number) => c.who === "all" || c.studentIds.includes(userId);
export const goalFor = (c: CustomCompetition, userId: number) => c.studentGoals[String(userId)] ?? c.goal;
export const whenTexts = (c: CustomCompetition) => ({ startText: whenText(c.start), endText: whenText(c.end) });

export type Progress = { userId: number; value: number; points: number; quizzesPassed: number; books: number; lastScoredAt: number; goal: number; goalReached: boolean; rank: number; tied: boolean };

const ms = (v: unknown) => (typeof v === "string" ? Date.parse(v) : typeof v === "number" ? v : NaN);
const passed = (r: { score: unknown; total: unknown }) => Number(r.total) > 0 && Number(r.score) >= Math.ceil(Number(r.total) * 0.7);

/**
 * Everyone's progress in the competition, best first. Students with the same value share a rank, and whoever got
 * there first is listed first. For "all", students with nothing yet are left off; for picked students, every one
 * of them is on the list (so they can see their goal), from 0 up.
 */
export function competitionProgress(c: CustomCompetition, rows: { quizzes: QuizRow[]; eyeGaze: EyeGazeRow[]; awards: AwardRow[] }): Progress[] {
  const { startMs, endMs } = windowOf(c);
  const inside = (at: unknown) => { const t = ms(at); return Number.isFinite(t) && t >= startMs && t < endMs; };
  const by = new Map<number, { points: number; quizzesPassed: number; bookIds: Set<number>; eyeBooks: number; lastScoredAt: number }>();
  const of = (id: number) => { let s = by.get(id); if (!s) by.set(id, s = { points: 0, quizzesPassed: 0, bookIds: new Set(), eyeBooks: 0, lastScoredAt: 0 }); return s; };
  const allowed = (id: number) => isIn(c, id);
  const scored = (s: { lastScoredAt: number }, at: unknown) => { s.lastScoredAt = Math.max(s.lastScoredAt, ms(at) || 0); };
  for (const q of rows.quizzes) {
    const book = Number(q.bookId ?? 1);
    if (!inside(q.at) || !(book > 0) || !allowed(q.userId)) continue;
    const s = of(q.userId), pts = Math.max(0, Number(q.points) || 0);
    if (pts) { s.points = Math.round((s.points + pts) * 10) / 10; if (c.metric === "points") scored(s, q.at); }
    if (passed(q)) {
      s.quizzesPassed++; if (c.metric === "quizzes") scored(s, q.at);
      if (q.bookId !== undefined && !s.bookIds.has(book)) { s.bookIds.add(book); if (c.metric === "books") scored(s, q.at); }
    }
  }
  for (const e of rows.eyeGaze) {
    if (!inside(e.at) || !(Number(e.total) > 0) || !allowed(e.userId) || !passed(e)) continue;
    const s = of(e.userId);
    s.points = Math.round((s.points + EYE_GAZE_PASS_POINTS) * 10) / 10; s.quizzesPassed++; s.eyeBooks++;
    scored(s, e.at);
  }
  const timed = asTimed(c);
  for (const a of rows.awards) {
    if (!allowed(a.userId) || !awardCounts(a, timed)) continue;
    const s = of(a.userId), pts = Number(a.points) || 0;
    s.points = Math.round((s.points + pts) * 10) / 10;
    if (pts > 0 && c.metric === "points") scored(s, a.at);
  }
  if (c.who === "picked") for (const id of c.studentIds) of(id);
  const value = (s: { points: number; quizzesPassed: number; bookIds: Set<number>; eyeBooks: number }) =>
    c.metric === "points" ? Math.max(0, s.points) : c.metric === "quizzes" ? s.quizzesPassed : s.bookIds.size + s.eyeBooks;
  const list = [...by.entries()].map(([userId, s]) => {
    const goal = goalFor(c, userId), v = value(s);
    return { userId, value: v, points: Math.max(0, s.points), quizzesPassed: s.quizzesPassed, books: s.bookIds.size + s.eyeBooks, lastScoredAt: s.lastScoredAt, goal, goalReached: goal > 0 && v >= goal };
  }).filter((p) => c.who === "picked" || p.value > 0)
    .sort((a, b) => b.value - a.value || (a.value > 0 ? a.lastScoredAt - b.lastScoredAt : 0) || a.userId - b.userId);
  return rankList(list);
}

/** Ranks for a sorted list: the same value shares a rank. */
export function rankList<T extends { value: number }>(list: T[]): (T & { rank: number; tied: boolean })[] {
  return list.map((p) => ({ ...p, rank: list.findIndex((x) => x.value === p.value) + 1, tied: list.filter((x) => x.value === p.value).length > 1 }));
}
