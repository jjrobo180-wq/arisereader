// The admin's own competitions (shared/customCompetitions.ts, server/timedCompetition.ts): goals for every student
// or for picked ones, a leaderboard of their own, an end date, and a banner on students' home page.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  bannerShowing, cleanCompetition, competitionProgress, goalFor, metricText, phaseOf, readCompetitions, slugify, validSlug, windowOf,
  CUSTOM_COMPETITIONS_KEY, type CustomCompetition,
} from "../shared/customCompetitions";
import { registerTimedCompetitionRoutes, type TimedCompetitionDeps } from "../server/timedCompetition";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const base = { title: "Winter Reading Race", description: "Read the most over winter break!", prize: "Pizza party", start: { date: "2027-01-04", time: "08:00" }, end: { date: "2027-01-18", time: "08:00" }, timeZone: "America/Denver", metric: "points" };
const make = (extra: any = {}) => { const r = cleanCompetition({ ...base, ...extra }, { now: Date.parse("2027-01-01T00:00:00Z") }); assert.ok(r.ok, (r as any).error); return (r as any).competition as CustomCompetition; };
const at = (d: string) => `${d}T18:00:00Z`;

test("a competition is checked and tidied: name, link, dates, who and goals", () => {
  const c = make({ who: "picked", studentIds: [5, "7", 5, -1, "x"], goal: 100, studentGoals: { 7: 40, 9: 50, 5: 0 } });
  assert.equal(c.slug, "winter-reading-race");
  assert.deepEqual(c.studentIds, [5, 7]);
  assert.deepEqual(c.studentGoals, { "7": 40 }, "goals only for picked students, never 0");
  assert.equal(goalFor(c, 7), 40); assert.equal(goalFor(c, 5), 100);
  assert.equal(c.banner.theme, "gold"); assert.equal(c.banner.emoji, "🏆");
  assert.equal(c.published, true); assert.equal(c.showBanner, true);
  const bad = (extra: any) => { const r = cleanCompetition({ ...base, ...extra }); assert.equal(r.ok, false); return (r as any).error as string; };
  assert.match(bad({ title: "  " }), /name/);
  assert.match(bad({ end: { date: "2027-01-03", time: "08:00" } }), /end has to be after/);
  assert.match(bad({ start: { date: "Jan 4" } }), /start date/);
  assert.match(bad({ who: "picked", studentIds: [] }), /Pick at least one student/);
  assert.match(bad({ slug: "fall-break" }), /different name/);
  assert.match(bad({ end: { date: "2028-03-01", time: "08:00" } }), /a year at most/);
  const taken = cleanCompetition(base, { taken: ["winter-reading-race"] });
  assert.equal(taken.ok, false);
  assert.equal(slugify("Señor's  Big—Race!!"), "senors-big-race");
  assert.ok(validSlug("a") && !validSlug("-a") && !validSlug("mine"));
  // Editing keeps its link and when it was made.
  const edited = cleanCompetition({ ...base, title: "New name", slug: "ignored" }, { existing: c });
  assert.ok(edited.ok && edited.competition.slug === c.slug && edited.competition.createdAt === c.createdAt);
});

test("its window is in the school's time zone; the banner shows until 3 days after it ends", () => {
  const c = make();
  const { startMs, endMs } = windowOf(c);
  assert.equal(new Date(startMs).toISOString(), "2027-01-04T15:00:00.000Z", "8 AM in Denver");
  assert.equal(phaseOf(c, startMs - 1), "soon"); assert.equal(phaseOf(c, startMs), "live"); assert.equal(phaseOf(c, endMs), "over");
  assert.equal(bannerShowing(c, startMs - 86400000 * 30), true);
  assert.equal(bannerShowing(c, endMs + 2 * 86400000), true);
  assert.equal(bannerShowing(c, endMs + 4 * 86400000), false);
  assert.equal(bannerShowing({ ...c, published: false }, startMs), false);
  assert.equal(bannerShowing({ ...c, showBanner: false }, startMs), false);
});

const rows = {
  quizzes: [
    { userId: 1, at: at("2027-01-05"), points: 30, score: 8, total: 10, bookId: 11 },
    { userId: 1, at: at("2027-01-06"), points: 30, score: 9, total: 10, bookId: 11 }, // the same book again
    { userId: 2, at: at("2027-01-05"), points: 50, score: 10, total: 10, bookId: 12 },
    { userId: 2, at: at("2027-01-06"), points: 0, score: 3, total: 10, bookId: 13 }, // failed
    { userId: 3, at: at("2027-01-02"), points: 99, score: 10, total: 10, bookId: 14 }, // before it starts
    { userId: 4, at: at("2027-01-07"), points: 20, score: 7, total: 10, bookId: 15 },
  ],
  eyeGaze: [{ userId: 4, at: at("2027-01-08"), score: 5, total: 5 }],
  awards: [{ userId: 1, points: 5, earnedOn: "2027-01-10", at: at("2027-01-10") }],
};

test("the leaderboard counts points, quizzes passed or books, and ties share a rank", () => {
  const points = competitionProgress(make({ goal: 60 }), rows);
  assert.deepEqual(points.map((p) => [p.userId, p.value, p.rank, p.goalReached]), [[1, 65, 1, true], [2, 50, 2, false], [4, 30, 3, false]]);
  const quizzes = competitionProgress(make({ metric: "quizzes" }), rows);
  assert.deepEqual(quizzes.map((p) => [p.userId, p.value, p.rank, p.tied]), [[1, 2, 1, true], [4, 2, 1, true], [2, 1, 3, false]]);
  const books = competitionProgress(make({ metric: "books", goal: 2 }), rows);
  assert.deepEqual(books.map((p) => [p.userId, p.value, p.goalReached]), [[4, 2, true], [1, 1, false], [2, 1, false]], "the same book twice is one book");
  assert.ok(!points.some((p) => p.userId === 3), "points before the start don't count");
});

test("picked students: only they count, all of them are listed from 0, each with their own goal", () => {
  const c = make({ who: "picked", studentIds: [2, 3], goal: 100, studentGoals: { 2: 40 } });
  const list = competitionProgress(c, rows);
  assert.deepEqual(list.map((p) => [p.userId, p.value, p.goal, p.goalReached]), [[2, 50, 40, true], [3, 0, 100, false]]);
  assert.equal(metricText("quizzes", 1), "1 quiz passed");
  assert.equal(metricText("points", 12.5), "12.5 points");
});

test("readCompetitions drops anything broken and keeps one per link", () => {
  const c = make();
  assert.deepEqual(readCompetitions(JSON.stringify([c, c, { title: "" }, null])).map((x) => x.slug), [c.slug]);
  assert.deepEqual(readCompetitions("not json"), []);
  assert.equal(readCompetitions([c])[0].updatedAt, c.updatedAt);
});

// ─── The server, with a pretend app ───
type Handler = (req: any, res: any, next?: any) => any;
function fakeApp() {
  const routes: { method: string; path: string; handlers: Handler[] }[] = [];
  const add = (method: string) => (path: string, ...handlers: Handler[]) => routes.push({ method, path, handlers });
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), delete: add("DELETE") };
  const call = async (method: string, url: string, user: any, body?: any) => {
    for (const r of routes) {
      if (r.method !== method) continue;
      const names: string[] = []; const re = new RegExp("^" + r.path.replace(/:([a-z]+)/g, (_m, n) => { names.push(n); return "([^/]+)"; }) + "$");
      const m = url.match(re); if (!m) continue;
      const params = Object.fromEntries(names.map((n, i) => [n, decodeURIComponent(m[i + 1])]));
      const out: any = { status: 200, body: undefined };
      const res: any = { status(c: number) { out.status = c; return res; }, json(b: any) { out.body = b; return res; }, set() { return res; } };
      const req: any = { params, body, user };
      for (const h of r.handlers) { let next = false; await h(req, res, () => { next = true; }); if (!next) break; }
      return out;
    }
    throw new Error("no route " + method + " " + url);
  };
  return { app, call };
}

test("admins make, change and delete competitions; students see theirs; the page shows the leaderboard", async () => {
  const store = new Map<string, string>();
  let now = Date.parse("2027-01-01T00:00:00Z");
  const students = [1, 2, 3, 4].map((id) => ({ id, displayName: `Reader ${id}`, role: "student" }));
  const deps: TimedCompetitionDeps = {
    now: () => now,
    loadRows: async () => rows,
    loadStudents: async (ids) => [...students, { id: 99, displayName: "Teacher", role: "teacher" }].filter((s) => ids.includes(s.id)),
    getSetting: async (k) => store.get(k),
    saveSetting: async (k, v) => { store.set(k, v); },
    auth: (req, _res, next) => next(),
  };
  const { app, call } = fakeApp();
  registerTimedCompetitionRoutes(app, deps);
  const adminUser = { id: 100, isAdmin: true }, student = (id: number) => ({ id, role: "student" });

  assert.equal((await call("POST", "/api/admin/competitions", student(1), base)).status, 403, "only admins");
  const made = await call("POST", "/api/admin/competitions", adminUser, { ...base, goal: 60 });
  assert.equal(made.status, 200); assert.equal(made.body.competition.slug, "winter-reading-race"); assert.equal(made.body.competition.phase, "soon");
  assert.ok(JSON.parse(store.get(CUSTOM_COMPETITIONS_KEY)!).length === 1);
  assert.equal((await call("POST", "/api/admin/competitions", adminUser, base)).status, 400, "the same link twice");
  const picked = await call("POST", "/api/admin/competitions", adminUser, { ...base, title: "Book Club Goal", who: "picked", studentIds: [2, 3], metric: "books", goal: 3, studentGoals: { 3: 1 }, banner: { theme: "ocean", emoji: "📚", headline: "Finish 3 books!" } });
  assert.equal(picked.status, 200);

  // Before it starts: students see the banners for theirs, the leaderboard says it's coming.
  const mine1 = await call("GET", "/api/competitions/mine", student(1));
  assert.deepEqual(mine1.body.competitions.map((c: any) => c.slug), ["winter-reading-race"], "student 1 isn't in Book Club Goal");
  assert.equal(mine1.body.competitions[0].phase, "soon");
  const mine3 = await call("GET", "/api/competitions/mine", student(3));
  assert.deepEqual(mine3.body.competitions.map((c: any) => c.slug).sort(), ["book-club-goal", "winter-reading-race"]);
  assert.equal(mine3.body.competitions.find((c: any) => c.slug === "book-club-goal").mine.goal, 1, "their own goal");
  assert.deepEqual((await call("GET", "/api/competitions/mine", { id: 99, role: "teacher" })).body.competitions, [], "students only");

  // While it's on.
  now = Date.parse("2027-01-12T00:00:00Z");
  const board = await call("GET", "/api/competitions/winter-reading-race", null);
  assert.equal(board.status, 200); assert.equal(board.body.phase, "live");
  assert.deepEqual(board.body.entries.map((e: any) => [e.displayName, e.value, e.goalReached]), [["Reader 1", 65, true], ["Reader 2", 50, false], ["Reader 4", 30, false]]);
  assert.ok(!("userId" in board.body.entries[0]), "the public page never shows ids");
  assert.equal(board.body.competition.custom, true); assert.equal(board.body.competition.goalsReached, 1);
  const me = (await call("GET", "/api/competitions/mine", student(2))).body.competitions.find((c: any) => c.slug === "winter-reading-race");
  assert.deepEqual(me.mine, { value: 50, goal: 60, goalReached: false, rank: 2, tied: false, of: 3 });
  const club = await call("GET", "/api/competitions/book-club-goal", null);
  assert.deepEqual(club.body.entries.map((e: any) => [e.displayName, e.value, e.goal, e.goalReached]), [["Reader 2", 1, 3, false], ["Reader 3", 0, 1, false]]);
  assert.equal(club.body.competition.participants, 2);

  // A draft disappears from students and the public page; the admin can still see its board.
  const edit = await call("PUT", "/api/admin/competitions/book-club-goal", adminUser, { ...picked.body.competition, published: false });
  assert.equal(edit.status, 200); assert.equal(edit.body.competition.slug, "book-club-goal");
  assert.equal((await call("GET", "/api/competitions/book-club-goal", null)).status, 404);
  assert.equal((await call("GET", "/api/admin/competitions/book-club-goal/board", adminUser)).status, 200);
  assert.deepEqual((await call("GET", "/api/competitions/mine", student(3))).body.competitions.map((c: any) => c.slug), ["winter-reading-race"]);
  assert.equal((await call("GET", "/api/admin/competitions", adminUser)).body.competitions.length, 2);

  assert.equal((await call("DELETE", "/api/admin/competitions/book-club-goal", student(2))).status, 403);
  assert.equal((await call("DELETE", "/api/admin/competitions/book-club-goal", adminUser)).status, 200);
  assert.equal((await call("GET", "/api/admin/competitions", adminUser)).body.competitions.length, 1);
  assert.equal((await call("GET", "/api/competitions/fall-break", null)).status, 200, "the Fall Break page still works");
});

test("the admin console has a Competitions section; students get banners and a page per competition", () => {
  assert.match(read("server/routes.ts"), /registerTimedCompetitionRoutes\(app, \{\n\s+now: \(\) => Date\.now\(\),\n\s+auth: authMiddleware,\n\s+getSetting:/);
  assert.match(read("client/src/lib/adminSections.ts"), /\{ id: "competitions", label: "Competitions", icon: Trophy \}/);
  const admin = read("client/src/pages/Admin.tsx");
  assert.match(admin, /\{ id: "competitions", label: "Competitions", icon: Trophy \}/);
  assert.match(admin, /\{tab === "competitions" && <Suspense[\s\S]*?<AdminCompetitions token=/);
  assert.match(read("client/src/pages/TeacherReader.tsx"), /\["overview", "people", "schools", "library", "competitions", "releases", "builder", "inbox", "stats", "todo", "settings"\]/, "WorkHub's Reader menu too");
  assert.match(read("client/src/App.tsx"), /<Route path="\/competitions\/:slug">/);
  assert.match(read("client/src/pages/Library.tsx"), /<CompetitionBanners onOpen=/);
});
