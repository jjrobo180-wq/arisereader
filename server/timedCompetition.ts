// The leaderboard of a short competition (shared/timedCompetitions.ts): who earned the most points
// between its start and its end. Anyone can open it, signed in or not, the same as the monthly
// competition page, so it only ever shows a display name, points and quizzes passed.
import type { Express, RequestHandler } from "express";
import { isSampleAccount } from "../shared/sampleAccounts";
import {
  competitionPhase, competitionStandings, competitionWindow, timedCompetition, whenText,
  type AwardRow, type EyeGazeRow, type QuizRow, type TimedCompetition,
} from "../shared/timedCompetitions";
import {
  CUSTOM_COMPETITIONS_KEY, MAX_COMPETITIONS, asTimed, bannerShowing, cleanCompetition, competitionProgress, goalFor, isIn,
  phaseOf, readCompetitions, whenTexts, windowOf, type CustomCompetition,
} from "../shared/customCompetitions";

export type CompetitionStudent = { id: number; username?: string | null; displayName?: string | null; role?: string | null; isAdmin?: boolean; archived?: boolean; isEyeGazeUser?: boolean };

export type TimedCompetitionDeps = {
  /** Everything that could count: quizzes and awards from around the competition's dates. What is outside its hours is dropped here. */
  loadRows(competition: TimedCompetition): Promise<{ quizzes: QuizRow[]; eyeGaze: EyeGazeRow[]; awards: AwardRow[] }>;
  loadStudents(ids: number[]): Promise<CompetitionStudent[]>;
  now(): number;
  /** The admin's own competitions (shared/customCompetitions.ts) live in app_settings. Without these, only the built-in ones. */
  getSetting?(key: string): Promise<string | null | undefined>;
  saveSetting?(key: string, value: string): Promise<unknown>;
  /** Signs the request in (req.user). */
  auth?: RequestHandler;
};

/** How long one answer is reused, so a class refreshing the page together asks the database once. */
export const BOARD_FRESH_MS = 30_000;

export type BoardEntry = {
  rank: number; tied: boolean; displayName: string; points: number; quizzesPassed: number; isEyeGazeUser: boolean;
  /** The admin's competitions: what it counts, the student's goal (0: none) and whether they reached it. */
  value?: number; books?: number; goal?: number; goalReached?: boolean;
};
export type CompetitionBoard = {
  competition: {
    slug: string; title: string; prize: string; startsAt: string; endsAt: string; startText: string; endText: string;
    custom?: boolean; description?: string; metric?: CustomCompetition["metric"]; goal?: number; banner?: CustomCompetition["banner"];
    who?: CustomCompetition["who"]; participants?: number; goalsReached?: number;
  };
  phase: "soon" | "live" | "over";
  entries: BoardEntry[];
  updatedAt: string;
};

/** Only real, current students: no staff, no parents, no archived or sample accounts. */
const realStudent = (u: CompetitionStudent | undefined): u is CompetitionStudent => !!u && !u.isAdmin && !u.archived && (!u.role || u.role === "student") && !isSampleAccount(u);

export async function loadCustomCompetitions(deps: TimedCompetitionDeps): Promise<CustomCompetition[]> {
  if (!deps.getSetting) return [];
  return readCompetitions(await deps.getSetting(CUSTOM_COMPETITIONS_KEY));
}

/** One of the admin's competitions, as its leaderboard. `draft` shows an unpublished one (the admin's preview). */
type InnerBoard = CompetitionBoard & { entries: (BoardEntry & { userId?: number })[] };
export async function customBoard(deps: TimedCompetitionDeps, c: CustomCompetition): Promise<InnerBoard> {
  const now = deps.now();
  const phase = phaseOf(c, now);
  const { startMs, endMs } = windowOf(c);
  let entries: (BoardEntry & { userId?: number })[] = [];
  let participants = c.who === "picked" ? c.studentIds.length : 0;
  if (phase !== "soon" || c.who === "picked") {
    const rows = phase === "soon" ? { quizzes: [], eyeGaze: [], awards: [] } : await deps.loadRows(asTimed(c));
    const all = competitionProgress(c, rows);
    const students = new Map((await deps.loadStudents(all.map((s) => s.userId))).map((u) => [u.id, u]));
    const real = all.filter((s) => realStudent(students.get(s.userId)));
    if (c.who === "picked") participants = real.length;
    entries = real.map((s) => {
      const rank = real.findIndex((x) => x.value === s.value) + 1;
      const u = students.get(s.userId)!;
      return { userId: s.userId, rank, tied: real.filter((x) => x.value === s.value).length > 1, displayName: String(u.displayName || "A reader"), points: s.points, quizzesPassed: s.quizzesPassed, books: s.books, isEyeGazeUser: !!u.isEyeGazeUser, value: s.value, goal: s.goal, goalReached: s.goalReached };
    });
  }
  return {
    competition: {
      slug: c.slug, title: c.title, prize: c.prize, startsAt: new Date(startMs).toISOString(), endsAt: new Date(endMs).toISOString(), ...whenTexts(c),
      custom: true, description: c.description, metric: c.metric, goal: c.goal, banner: c.banner, who: c.who, participants,
      goalsReached: entries.filter((e) => e.goalReached).length,
    },
    phase, entries, updatedAt: new Date(now).toISOString(),
  };
}

/** The competition's leaderboard right now, or null when there is no competition by that name. */
export async function competitionBoard(deps: TimedCompetitionDeps, slug: unknown): Promise<CompetitionBoard | null> {
  const c = timedCompetition(slug);
  if (!c) {
    const mine = (await loadCustomCompetitions(deps)).find((x) => x.slug === slug && x.published);
    return mine ? publicBoard(await boardFor(deps, mine)) : null;
  }
  const now = deps.now();
  const phase = competitionPhase(c, now);
  const { startMs, endMs } = competitionWindow(c);
  let entries: BoardEntry[] = [];
  if (phase !== "soon") {
    const all = competitionStandings(c, await deps.loadRows(c));
    const students = new Map((await deps.loadStudents(all.map((s) => s.userId))).map((u) => [u.id, u]));
    const real = all.filter((s) => realStudent(students.get(s.userId)));
    entries = real.map((s) => {
      const rank = real.findIndex((x) => x.points === s.points) + 1;
      return { rank, tied: real.filter((x) => x.points === s.points).length > 1, displayName: String(students.get(s.userId)!.displayName || "A reader"), points: s.points, quizzesPassed: s.quizzesPassed, isEyeGazeUser: !!students.get(s.userId)!.isEyeGazeUser };
    });
  }
  return {
    competition: { slug: c.slug, title: c.title, prize: c.prize, startsAt: new Date(startMs).toISOString(), endsAt: new Date(endMs).toISOString(), startText: whenText(c.start), endText: whenText(c.end) },
    phase, entries, updatedAt: new Date(now).toISOString(),
  };
}


/** A student's competitions for their home page: the ones they're in with a banner showing, and how they're doing. */
export type MyCompetition = {
  slug: string; title: string; description: string; prize: string; metric: CustomCompetition["metric"]; banner: CustomCompetition["banner"];
  phase: "soon" | "live" | "over"; startsAt: string; endsAt: string; startText: string; endText: string;
  mine: { value: number; goal: number; goalReached: boolean; rank: number | null; tied: boolean; of: number };
};
export async function myCompetitions(deps: TimedCompetitionDeps, user: { id: number; role?: string | null; isAdmin?: boolean } | null | undefined): Promise<MyCompetition[]> {
  if (!user || user.isAdmin || (user.role && user.role !== "student")) return [];
  const now = deps.now();
  const out: MyCompetition[] = [];
  for (const c of await loadCustomCompetitions(deps)) {
    if (!bannerShowing(c, now) || !isIn(c, user.id)) continue;
    const board = await boardFor(deps, c);
    const me = board.entries.findIndex((e) => e.userId === user.id);
    const entry = me >= 0 ? board.entries[me] : null;
    const goal = goalFor(c, user.id);
    out.push({
      slug: c.slug, title: c.title, description: c.description, prize: c.prize, metric: c.metric, banner: c.banner, phase: board.phase,
      startsAt: board.competition.startsAt, endsAt: board.competition.endsAt, startText: board.competition.startText, endText: board.competition.endText,
      mine: { value: entry?.value ?? 0, goal, goalReached: !!entry?.goalReached, rank: entry && (entry.value ?? 0) > 0 ? entry.rank : null, tied: !!entry?.tied, of: board.entries.length },
    });
  }
  return out.sort((a, b) => (a.phase === "live" ? 0 : a.phase === "soon" ? 1 : 2) - (b.phase === "live" ? 0 : b.phase === "soon" ? 1 : 2) || a.endsAt.localeCompare(b.endsAt));
}

const boards = new Map<string, { at: number; key: string; board: InnerBoard }>();
/** A custom competition's board, reused for BOARD_FRESH_MS (until the admin changes it). */
async function boardFor(deps: TimedCompetitionDeps, c: CustomCompetition): Promise<InnerBoard> {
  const key = c.slug + "|" + c.updatedAt;
  const had = boards.get(c.slug);
  if (had && had.key === key && deps.now() - had.at < BOARD_FRESH_MS) return had.board;
  const board = await customBoard(deps, c);
  boards.set(c.slug, { at: deps.now(), key, board });
  return board;
}
const publicBoard = (b: InnerBoard): CompetitionBoard => ({ ...b, entries: b.entries.map(({ userId: _id, ...e }) => e) });

export function registerTimedCompetitionRoutes(app: Express, deps: TimedCompetitionDeps): void {
  const kept = new Map<string, { at: number; board: CompetitionBoard }>();
  // The admin's competitions and students' own need sign-in and the settings store; without them, only the public pages.
  if (deps.auth && deps.getSetting) registerCustomCompetitionRoutes(app, deps, deps.auth, () => kept.clear());
  app.get("/api/competitions/:slug", async (req: any, res) => {
    try {
      const slug = String(req.params.slug || "");
      const had = kept.get(slug);
      // Once it is over the list can still change (a teacher fixing points), so it is never kept for good.
      if (had && deps.now() - had.at < BOARD_FRESH_MS) return res.set("Cache-Control", "no-store").json(had.board);
      const board = await competitionBoard(deps, slug);
      if (!board) return res.status(404).json({ message: "There is no competition by that name." });
      kept.set(slug, { at: deps.now(), board });
      res.set("Cache-Control", "no-store").json(board);
    } catch (error: any) {
      console.error("[timed-competition] failed:", error?.message);
      res.status(500).json({ message: "The leaderboard could not be loaded. Please try again." });
    }
  });
}

/** The admin console's competitions, and a student's own for their home page (shared/customCompetitions.ts). */
function registerCustomCompetitionRoutes(app: Express, deps: TimedCompetitionDeps, auth: RequestHandler, clearKept: () => void): void {
  const admin = (req: any, res: any) => { if (!req.user?.isAdmin) { res.status(403).json({ message: "Admin access required." }); return false; } return true; };
  const saveAll = async (list: CustomCompetition[]) => {
    if (!deps.saveSetting) throw new Error("Competitions can't be saved here.");
    await deps.saveSetting(CUSTOM_COMPETITIONS_KEY, JSON.stringify(list));
    clearKept(); boards.clear();
  };

  // ─── The admin's own competitions ───
  app.get("/api/admin/competitions", auth, async (req: any, res) => {
    if (!admin(req, res)) return;
    try {
      const list = await loadCustomCompetitions(deps);
      const now = deps.now();
      res.set("Cache-Control", "no-store").json({ competitions: list.map((c) => ({ ...c, phase: phaseOf(c, now), ...whenTexts(c) })) });
    } catch (error: any) { console.error("[competitions] list failed:", error?.message); res.status(500).json({ message: "Competitions could not be loaded." }); }
  });
  app.get("/api/admin/competitions/:slug/board", auth, async (req: any, res) => {
    if (!admin(req, res)) return;
    try {
      const c = (await loadCustomCompetitions(deps)).find((x) => x.slug === req.params.slug);
      if (!c) return res.status(404).json({ message: "There is no competition by that name." });
      res.set("Cache-Control", "no-store").json(publicBoard(await boardFor(deps, c)));
    } catch (error: any) { console.error("[competitions] board failed:", error?.message); res.status(500).json({ message: "The leaderboard could not be loaded." }); }
  });
  const save = async (req: any, res: any, slug: string | null) => {
    if (!admin(req, res)) return;
    try {
      const list = await loadCustomCompetitions(deps);
      const existing = slug ? list.find((x) => x.slug === slug) ?? null : null;
      if (slug && !existing) return res.status(404).json({ message: "There is no competition by that name." });
      if (!existing && list.length >= MAX_COMPETITIONS) return res.status(400).json({ message: `There can be ${MAX_COMPETITIONS} competitions at most. Delete an old one first.` });
      const r = cleanCompetition(req.body, { existing, taken: list.map((x) => x.slug), now: deps.now() });
      if (!r.ok) return res.status(400).json({ message: r.error });
      const next = existing ? list.map((x) => (x.slug === existing.slug ? r.competition : x)) : [r.competition, ...list];
      await saveAll(next);
      res.json({ competition: { ...r.competition, phase: phaseOf(r.competition, deps.now()), ...whenTexts(r.competition) } });
    } catch (error: any) { console.error("[competitions] save failed:", error?.message); res.status(500).json({ message: "The competition could not be saved. Please try again." }); }
  };
  app.post("/api/admin/competitions", auth, (req, res) => save(req, res, null));
  app.put("/api/admin/competitions/:slug", auth, (req: any, res) => save(req, res, String(req.params.slug || "")));
  app.delete("/api/admin/competitions/:slug", auth, async (req: any, res) => {
    if (!admin(req, res)) return;
    try {
      const list = await loadCustomCompetitions(deps);
      if (!list.some((x) => x.slug === req.params.slug)) return res.status(404).json({ message: "There is no competition by that name." });
      await saveAll(list.filter((x) => x.slug !== req.params.slug));
      res.json({ ok: true });
    } catch (error: any) { console.error("[competitions] delete failed:", error?.message); res.status(500).json({ message: "The competition could not be deleted. Please try again." }); }
  });

  // ─── A student's competitions, for their home page ───
  app.get("/api/competitions/mine", auth, async (req: any, res) => {
    try { res.set("Cache-Control", "no-store").json({ competitions: await myCompetitions(deps, req.user) }); }
    catch (error: any) { console.error("[competitions] mine failed:", error?.message); res.json({ competitions: [] }); }
  });

}
