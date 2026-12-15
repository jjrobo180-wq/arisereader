// Live games: the Final Showdown (top two bet their points on a timed top-answers board), the class
// screen's timer, answer tiles that don't look picked, and joining after the game started.
// The database functions are tested on a real Postgres by tests/sql/live-final-showdown.sql.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  FINAL_QUESTIONS, FINAL_SECONDS, cleanWager, finalQuestionById, matchGuess, maxWager, normalizeGuess, pickFinalQuestion, wagerOutcomes,
} from "../shared/liveFinal";
import { finalView, registerLiveFinalRoutes, sessionFinalQuestion } from "../server/liveFinal";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const pets = finalQuestionById("pet")!;

test("the board questions: school-safe, 5 to 6 ranked answers, no answer a guess could name twice", () => {
  assert.ok(FINAL_QUESTIONS.length >= 20);
  assert.equal(new Set(FINAL_QUESTIONS.map(q => q.id)).size, FINAL_QUESTIONS.length, "unique ids");
  for (const q of FINAL_QUESTIONS) {
    assert.ok(q.answers.length >= 5 && q.answers.length <= 6, q.id);
    assert.ok(q.prompt.endsWith(".") && q.prompt.length <= 80, q.id);
    const points = q.answers.map(a => a.points);
    assert.deepEqual([...points].sort((a, b) => b - a), points, `${q.id}: most common first`);
    assert.ok(points.reduce((a, b) => a + b, 0) <= 100 && points.every(p => p > 0), q.id);
    // Each answer (and its other spellings) names only itself.
    q.answers.forEach((answer, index) => {
      for (const form of [answer.text, ...(answer.also || [])]) assert.equal(matchGuess(q, form), index, `${q.id}: "${form}"`);
    });
  }
  // Nothing on a board claims to be a survey of real people.
  assert.doesNotMatch(read("shared/liveFinal.ts") + read("client/src/components/live-quiz/FinalShowdown.tsx"), /we surveyed|survey said|people surveyed|\d+ people said/i);
});

test("guesses: case, plurals, articles, one typo and extra words are forgiven; a miss is a miss", () => {
  assert.equal(normalizeGuess("  The DOGS! "), "dog");
  assert.equal(matchGuess(pets, "dog"), 0);
  assert.equal(matchGuess(pets, "Dogs"), 0);
  assert.equal(matchGuess(pets, "a puppy"), 0);
  assert.equal(matchGuess(pets, "hamstr"), 3, "one typo in a longer word");
  assert.equal(matchGuess(pets, "a big dog"), 0, "the answer as a whole word");
  assert.equal(matchGuess(pets, "goldfish"), 2);
  assert.equal(matchGuess(pets, "lizard"), -1);
  assert.equal(matchGuess(pets, "ct"), -1, "no typo forgiveness in short words");
  assert.equal(matchGuess(pets, "dogma"), -1, "part of a word isn't the answer");
  assert.equal(matchGuess(pets, ""), -1);
  assert.equal(matchGuess(pets, "x".repeat(61)), -1);
  const planets = finalQuestionById("planet")!;
  assert.equal(matchGuess(planets, "Jupitor"), 1);
  assert.equal(matchGuess(planets, "Pluto"), -1);
});

test("bets: none, some or all of your points; the bigger board wins its bet, the smaller loses it, a tie keeps both", () => {
  assert.equal(maxWager(2850), 2850);
  assert.equal(maxWager(-5), 0);
  assert.equal(cleanWager(0, 2850), 0);
  assert.equal(cleanWager("1200", 2850), 1200);
  assert.equal(cleanWager(2850, 2850), 2850);
  for (const bad of [2851, -1, 1.5, "abc", null, undefined, NaN]) assert.equal(cleanWager(bad, 2850), null, String(bad));
  assert.equal(cleanWager(1, 0), null, "no points, no bet");
  assert.deepEqual(wagerOutcomes([{ userId: 1, wager: 1200, boardPoints: 42 }, { userId: 2, wager: 1000, boardPoints: 76 }]),
    [{ userId: 1, change: -1200 }, { userId: 2, change: 1000 }]);
  assert.deepEqual(wagerOutcomes([{ userId: 1, wager: 500, boardPoints: 40 }, { userId: 2, wager: 300, boardPoints: 40 }]),
    [{ userId: 1, change: 0 }, { userId: 2, change: 0 }]);
  // The database does the same sums (live_advance_action's final reveal).
  assert.match(read("migrations/live_final_showdown.sql"), /c1 := coalesce\(f1\.wager, 0\) \* sign\(f1\.board_points - f2\.board_points\)/);
});

test("a game's board question: the teacher's pick, else one chosen by the game, never the same twice in a row on 'another'", () => {
  assert.equal(sessionFinalQuestion({ id: "x", final_question_id: "pizza" }).id, "pizza");
  assert.equal(sessionFinalQuestion({ id: "abc" }).id, sessionFinalQuestion({ id: "abc" }).id, "stable for a game");
  for (let i = 0; i < 50; i++) assert.notEqual(pickFinalQuestion(String(i), "pet").id, "pet");
});

const players = [{ user_id: 2, display_name: "Althea", score: 2850 }, { user_id: 3, display_name: "Kamila", score: 2600 }, { user_id: 4, display_name: "Raz", score: 100 }];
const rows = [
  { user_id: 2, seat: 1, wager: 1200, guesses: ["dog", "lizard"], found: [0], board_points: 40, change: null },
  { user_id: 3, seat: 2, wager: null, guesses: ["cat"], found: [1], board_points: 30, change: null },
];
const session = (status: string) => ({ id: "s", status, final_question: pets });

test("who sees what: bets and found answers stay private until the board is revealed", () => {
  // Betting: no prompt yet; nobody sees another's bet; a finalist sees their own.
  let v = finalView(session("final_wager"), rows, players, 4)!;
  assert.equal(v.prompt, null);
  assert.equal(v.meFinalist, false);
  assert.ok(v.finalists.every(f => !("wager" in f)), "the class screen and other students see no bets");
  assert.deepEqual(v.finalists.map(f => f.wagered), [true, false]);
  v = finalView(session("final_wager"), rows, players, 2)!;
  assert.equal(v.finalists[0].wager, 1200);
  assert.ok(!("wager" in v.finalists[1]));
  // The board open: a finalist sees only their own answers and misses; the class sees points, not answers.
  v = finalView(session("final_question"), rows, players, 2)!;
  assert.equal(v.prompt, pets.prompt);
  assert.deepEqual(v.board, [{ text: "Dog", points: 40 }, null, null, null, null, null]);
  assert.deepEqual(v.finalists[0].misses, ["lizard"]);
  assert.ok(!("found" in v.finalists[1]) && !("guesses" in v.finalists[1]));
  v = finalView(session("final_question"), rows, players, 1)!;
  assert.ok(v.board.every(b => b === null), "the teacher's (projected) screen shows no answers while they play");
  assert.deepEqual(v.finalists.map(f => [f.foundCount, f.boardPoints]), [[1, 40], [1, 30]]);
  // Revealed: the whole board, every bet and what it did.
  v = finalView(session("final_results"), rows.map(r => ({ ...r, change: r.user_id === 2 ? 1200 : 0 })), players, 4)!;
  assert.ok(v.board.every(Boolean));
  assert.deepEqual(v.finalists.map(f => [f.wager, f.change]), [[1200, 1200], [0, 0]]);
  assert.equal(finalView(session("final_wager"), [], players, 1), null);
});

// A tiny stand-in for the Supabase client: records calls, answers from a table of canned rows.
function fakeDb(state: { session: any; me?: any; rpc?: (fn: string, args: any) => any }) {
  const calls: any[] = [];
  const query = (table: string) => {
    const q: any = { table, filters: [] as any[], update: undefined as any };
    const chain = {
      select: () => chain, eq: (k: string, v: unknown) => { q.filters.push([k, v]); return chain; }, order: () => chain,
      update: (u: any) => { q.update = u; calls.push({ update: table, u }); return chain; },
      maybeSingle: async () => ({ data: table === "live_sessions" ? state.session : table === "live_players" ? state.me ?? null : null, error: null }),
      then: (ok: any) => Promise.resolve({ data: null, error: null }).then(ok),
    };
    return chain;
  };
  return { calls, client: { from: query, rpc: async (fn: string, args: any) => { calls.push({ rpc: fn, args }); return state.rpc ? state.rpc(fn, args) : { data: { ok: true }, error: null }; } } };
}
function mount(db: ReturnType<typeof fakeDb>) {
  const routes = new Map<string, Function>();
  const app: any = { post: (path: string, _auth: unknown, h: Function) => routes.set(path, h), get: () => {} };
  registerLiveFinalRoutes(app, null, () => db.client, { teacher: u => u.role === "teacher", student: u => u.role === "student" });
  return async (path: string, user: any, body: any) => {
    let status = 200, json: any;
    const res: any = { status: (s: number) => { status = s; return res; }, json: (j: any) => { json = j; return res; } };
    await routes.get(path)!({ params: { id: "s" }, user, body }, res);
    return { status, json };
  };
}
const teacherUser = { id: 1, role: "teacher" }, ana = { id: 2, role: "student" };

test("routes: the teacher's switch, a finalist's bet and guess", async () => {
  // The switch works until the Showdown starts, only for the game's own teacher.
  let db = fakeDb({ session: { id: "s", teacher_id: 1, status: "results", final_enabled: true, final_question_id: null } });
  let call = mount(db);
  let r = await call("/api/live-sessions/:id/final", teacherUser, { enabled: false });
  assert.equal(r.status, 200); assert.equal(r.json.enabled, false);
  assert.deepEqual(db.calls.find(c => c.update)?.u, { final_enabled: false });
  r = await call("/api/live-sessions/:id/final", teacherUser, { shuffle: true });
  assert.notEqual(db.calls.filter(c => c.update)[1].u.final_question_id, sessionFinalQuestion({ id: "s" }).id);
  assert.equal((await call("/api/live-sessions/:id/final", { id: 9, role: "teacher" }, { enabled: true })).status, 404);
  assert.equal((await call("/api/live-sessions/:id/final", ana, { enabled: true })).status, 403);
  db = fakeDb({ session: { id: "s", teacher_id: 1, status: "final_wager", final_enabled: true } });
  assert.equal((await mount(db)("/api/live-sessions/:id/final", teacherUser, { enabled: false })).status, 400, "too late once it started");
  db = fakeDb({ session: { id: "s", teacher_id: 1, status: "lobby" } }); // a database without the migration
  assert.equal((await mount(db)("/api/live-sessions/:id/final", teacherUser, { enabled: false })).status, 503);

  // A bet: checked against the player's points before the database checks it again.
  db = fakeDb({ session: null, me: { score: 2850 } });
  call = mount(db);
  assert.equal((await call("/api/live-sessions/:id/wager", ana, { wager: 2851 })).status, 400);
  assert.equal((await call("/api/live-sessions/:id/wager", ana, { wager: 1.5 })).status, 400);
  r = await call("/api/live-sessions/:id/wager", ana, { wager: 2850 });
  assert.equal(r.status, 200);
  assert.deepEqual(db.calls.find(c => c.rpc), { rpc: "live_final_wager", args: { p_session: "s", p_user: 2, p_wager: 2850 } });
  assert.equal((await call("/api/live-sessions/:id/wager", teacherUser, { wager: 1 })).status, 403);
  db = fakeDb({ session: null, me: { score: 10 }, rpc: () => ({ data: null, error: { message: "Bets are closed" } }) });
  r = await mount(db)("/api/live-sessions/:id/wager", ana, { wager: 5 });
  assert.deepEqual([r.status, r.json.message], [400, "Bets are closed"]);

  // A guess: matched on the server, then kept by the database with the answer it named.
  db = fakeDb({ session: { status: "final_question", final_question: pets } });
  call = mount(db);
  await call("/api/live-sessions/:id/guess", ana, { guess: "Hamsters" });
  await call("/api/live-sessions/:id/guess", ana, { guess: "lizard" });
  assert.deepEqual(db.calls.filter(c => c.rpc).map(c => [c.args.p_guess, c.args.p_index]), [["Hamsters", 3], ["lizard", -1]]);
  assert.equal((await call("/api/live-sessions/:id/guess", ana, { guess: "  " })).status, 400);
  db = fakeDb({ session: { status: "final_results", final_question: pets } });
  assert.deepEqual((await mount(db)("/api/live-sessions/:id/guess", ana, { guess: "dog" })).json, { message: "Time is up" });
});

test("the server: late joins, the step a click was meant for, and the Showdown's question passed to the database", () => {
  const server = read("server/liveQuizzes.ts");
  assert.match(server, /res\.json\(\{ id: session\.id, late: session\.status !== "lobby" \}\)/, "joining after the start is allowed and said");
  assert.match(server, /p_question: question, p_status: status, p_final,/);
  assert.match(server, /if \(missingFunction\(issue\)\) \{/, "a database without the migration still runs games");
  assert.match(server, /registerLiveFinalRoutes\(app, auth, db, \{ teacher, student \}\);/);
  const sql = read("migrations/live_final_showdown.sql");
  for (const status of ["final_wager", "final_question", "final_results"]) assert.match(sql, new RegExp(`'${status}'`));
  assert.match(sql, /p_status is not null and s\.status <> p_status/, "a double click can't move two steps");
  assert.match(sql, /interval '45 seconds'/);
  assert.equal(FINAL_SECONDS, 45);
  assert.match(sql, /order by score desc, joined_at asc, user_id asc limit 2/, "the top two; a tie goes to who joined first");
  assert.match(sql, /alter table public\.live_finalists enable row level security;/);
  assert.match(sql, /grant execute on function public\.live_advance_action\(uuid,integer,text,integer,text,jsonb\),\n  public\.live_final_wager\(uuid,integer,integer\), public\.live_final_guess\(uuid,integer,text,integer\)\n  to service_role;/);
  assert.match(sql, /#variable_conflict use_column/);
});

test("the screens: a big timer for the class, tiles that only light up when picked or right, late joins, the Showdown", () => {
  const page = read("client/src/pages/LiveQuiz.tsx"), final = read("client/src/components/live-quiz/FinalShowdown.tsx");
  assert.doesNotMatch(page, /answerStyles|from-amber-400 to-orange-600/, "no answer tile is orange");
  assert.match(page, /const letterStyles = \["bg-rose-500", "bg-sky-500", "bg-violet-500", "bg-teal-500"\];/);
  assert.match(page, /<Countdown seconds=\{timeLeft\} total=\{totalSeconds\} big=\{isTeacher\}/, "the teacher's timer is the big one");
  assert.match(final, /data-testid="live-countdown" role="timer"/);
  assert.match(page, /Late\? Join with/);
  assert.match(page, /Students can still join with the code after you start\./);
  assert.match(page, /sessionStorage\.setItem\(`live-late-\$\{session\.id\}`, "1"\)/);
  assert.match(page, /data-testid="live-late-banner"/);
  assert.match(page, /data-testid="live-join-note"/);
  assert.match(page, /JSON\.stringify\(\{ action, question, status: room\?\.status \}\)/);
  assert.match(page, /JSON\.stringify\(\{ action: "reveal", question, status \}\)/, "the clock reveals the board too");
  assert.match(page, /room\.finalEnabled && room\.players\.length >= 2 \? "Start the Final Showdown" : "Finish Game"/);
  for (const id of ["final-wager", "final-wager-form", "final-wager-lock", "final-open-board", "final-board", "final-guess-form", "final-reveal", "final-results", "final-winner", "final-finish", "final-toggle", "final-switch", "final-shuffle"])
    assert.ok(final.includes(`data-testid="${id}"`), id);
  assert.match(final, /role="switch" aria-checked=\{settings\.enabled\}/);
  assert.match(final, /"None", 0\], \["Half", Math\.floor\(max \/ 2\)\], \["All", max\]/, "none, some or all");
});
