// Accountability joined up with the trackers (shared/accountabilityTrack.ts, server/accountability.ts): to-dos that
// tick themselves off from Food, Workouts, Water, Habits, Weigh-ins and Sleep, goals worked out from what's logged,
// and the partner told when a goal slips or is reached. Run end to end through the real routes with a fake database.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanTask } from "../shared/accountability";
import { cleanGoal, goalState, linkState, snapFrom, snapsFor, weekOf, type AcctGoal } from "../shared/accountabilityTrack";
import { checkOffTracked, registerAccountabilityRoutes, sendGoalAlerts, type TrackerData } from "../server/accountability";
import { createMemoryKv } from "../server/fitKv";

const TZ = "America/Denver";
const fit = (over: any = {}): any => ({
  v: 1, profile: { units: "lb", waterGoalMl: 2000, kcalGoal: 2000, activity: 1.4 }, routines: [], recentFoods: [],
  foods: [], workouts: [], water: {}, weights: [], ...over,
});
const food = (date: string, meal: string, kcal: number) => ({ id: `${date}${meal}`, date, meal, name: meal, kcal, p: 20, c: 30, f: 10, servings: 1 });

test("a day's snapshot is read from Health & Fitness and Habits", () => {
  const day = "2026-12-14";
  const s = snapFrom({
    fit: fit({ foods: [food(day, "breakfast", 400), food(day, "lunch", 600), food(day, "lunch", 100), food("2026-12-13", "dinner", 900)],
      workouts: [{ id: "w", date: "2026-12-14T15:00:00Z", name: "Legs", secs: 1800, exercises: [] }, { id: "m", date: "2026-12-14T16:00:00Z", name: "Sit", programId: "session-meditation", secs: 600, exercises: [] }],
      water: { [day]: 2100 }, weights: [{ date: "2026-12-10", kg: 80 }, { date: day, kg: 79.5 }],
      sleep: { goalH: 8, nights: [{ date: day, bed: Date.parse("2026-12-14T05:00:00Z"), wake: Date.parse("2026-12-14T12:30:00Z") }] } }),
    habits: [{ name: "Read", days: [day] }, { name: "Stretch", days: ["2026-12-13"] }],
  }, day, TZ);
  assert.equal(s.meals, 2); assert.equal(s.kcal, 1100); assert.equal(s.kcalGoal, 2000);
  assert.equal(s.workouts, 1); assert.equal(s.moveMin, 30); // meditation isn't a workout
  assert.equal(s.waterMl, 2100); assert.equal(s.weighedIn, true); assert.equal(s.kg, 79.5);
  assert.deepEqual(s.habits, ["read"]); assert.equal(s.sleepH, 7.5);
});

test("linked to-dos are met by what's logged", () => {
  const day = "2026-12-14";
  const s = snapFrom({ fit: fit({ foods: [food(day, "breakfast", 400), food(day, "lunch", 500)], water: { [day]: 1000 } }), habits: [{ name: "Read", days: [day] }] }, day, TZ);
  assert.equal(linkState({ link: "food", goal: 2 }, s).met, true);
  assert.equal(linkState({ link: "food", goal: 3 }, s).met, false);
  assert.match(linkState({ link: "food", goal: 3 }, s).text, /2 of 3 meals/);
  assert.equal(linkState({ link: "water" }, s).met, false);
  assert.equal(linkState({ link: "habit", ref: "read" }, s).met, true); // any case
  assert.equal(linkState({ link: "habit", ref: "Run" }, s).met, false);
  assert.equal(linkState({ link: "workout", goal: 0 }, s).met, false); // needs a workout
});

test("a linked to-do keeps its goal and habit; a habit link needs a habit", () => {
  const a = cleanTask({ title: "Eat", assignee: 2, link: "food", linkGoal: 9 }, [1, 2])!;
  assert.equal(a.link, "food"); assert.equal(a.linkGoal, 4); assert.equal(a.proof, "none");
  assert.equal(cleanTask({ title: "Habit", assignee: 2, link: "habit" }, [1, 2]), null);
  assert.equal(cleanTask({ title: "Habit", assignee: 2, link: "habit", linkRef: "Read" }, [1, 2])!.linkRef, "Read");
  assert.equal(cleanTask({ title: "Sleep", assignee: 2, link: "sleep", linkGoal: 7.3 }, [1, 2])!.linkGoal, 7.5);
});

test("goals: weekly counts, on track or behind, and a weight to reach", () => {
  const now = "2026-12-17T12:00:00Z"; // a Thursday
  const g = cleanGoal({ who: 2, metric: "workouts", target: 4 }, [1, 2], 1, "s1", now)!;
  assert.equal(g.title, "4 workouts a week");
  const week = weekOf("2026-12-17");
  assert.equal(week[0], "2026-12-14"); assert.equal(week[6], "2026-12-20");
  const data = { fit: fit({ workouts: [{ id: "a", date: "2026-12-14T18:00:00Z", name: "A", secs: 1800, exercises: [] }] }), habits: [] };
  const st = goalState(g, snapsFor(data, "2026-12-17", TZ), "2026-12-17");
  assert.equal(st.now, 1); assert.equal(st.reached, false); assert.equal(st.onTrack, false);
  assert.equal(st.days.filter((d) => d.counted).length, 1);
  // Four in by Thursday: made it.
  const busy = { fit: fit({ workouts: ["14", "15", "16", "17"].map((d) => ({ id: d, date: `2026-12-${d}T18:00:00Z`, name: "A", secs: 1800, exercises: [] })) }), habits: [] };
  assert.equal(goalState(g, snapsFor(busy, "2026-12-17", TZ), "2026-12-17").reached, true);
  // A weight goal in pounds is kept in kg and measured from the start.
  const w = cleanGoal({ who: 2, metric: "weight", target: 170, unit: "lb" }, [1, 2], 1, "s1", now, 81.6)!;
  assert.equal(Math.round(w.target * 10) / 10, 77.1);
  const ws = goalState(w, snapsFor({ fit: fit({ weights: [{ date: "2026-12-16", kg: 79.4 }] }), habits: [] }, "2026-12-17", TZ), "2026-12-17", "lb");
  assert.ok(ws.pct > 0.4 && ws.pct < 0.6, String(ws.pct));
  assert.match(ws.text, /175 lb now · 5 lb to go/);
  assert.equal(cleanGoal({ who: 2, metric: "habitDays", target: 5 }, [1, 2], 1, "s1", now), null); // which habit?
  assert.equal(cleanGoal({ who: 9, metric: "workouts", target: 4 }, [1, 2], 1, "s1", now), null); // not in the space
});

/** The same fake database as the notification tests. */
function fakeDb() {
  const tables: Record<string, any[]> = {};
  const keyOf: Record<string, string[]> = { acct_members: ["space_id", "user_id"], acct_nudges: ["task_id", "day"], acct_alerts: ["task_id", "day", "kind"] };
  const from = (name: string) => {
    tables[name] ??= [];
    const filters: ((r: any) => boolean)[] = [];
    let op: "select" | "update" | "delete" = "select", patch: any = null, single = false, head = false;
    const rows = () => tables[name].filter((r) => filters.every((f) => f(r)));
    const chain: any = {
      select: (_c?: string, o?: any) => { if (o?.head) head = true; return chain; },
      eq: (k: string, v: any) => { filters.push((r) => r[k] === v); return chain; },
      neq: (k: string, v: any) => { filters.push((r) => r[k] !== v); return chain; },
      in: (k: string, v: any[]) => { filters.push((r) => v.includes(r[k])); return chain; },
      gte: (k: string, v: any) => { filters.push((r) => String(r[k]) >= String(v)); return chain; },
      order: () => chain, limit: () => chain,
      maybeSingle: () => { single = true; return chain; },
      update: (p: any) => { op = "update"; patch = p; return chain; },
      delete: () => { op = "delete"; return chain; },
      insert: async (r: any) => { tables[name].push(...(Array.isArray(r) ? r : [r]).map((x) => ({ notify: name === "acct_members" ? {} : undefined, ...(name === "acct_tasks" ? { archived: false } : {}), created_at: new Date().toISOString(), ...x }))); return { error: null }; },
      upsert: async (r: any) => { const k = keyOf[name] || ["id"]; tables[name] = tables[name].filter((x) => !k.every((c) => x[c] === r[c])).concat(r); return { error: null }; },
      then: (resolve: any) => {
        const hit = rows();
        if (op === "update") hit.forEach((r) => Object.assign(r, patch));
        if (op === "delete") tables[name] = tables[name].filter((r) => !hit.includes(r));
        resolve(head ? { count: hit.length, error: null } : { data: single ? hit[0] ?? null : hit, error: null });
      },
    };
    return chain;
  };
  return { tables, db: { from, storage: { from: () => ({}), createBucket: async () => ({}) } } };
}

async function setup(nowMs: number, trackers: Record<number, TrackerData>) {
  const { db, tables } = fakeDb();
  const kv = createMemoryKv();
  const pushes: { to: number; title: string; body: string }[] = [];
  const deps = {
    db: () => db as any, kv, now: () => nowMs,
    push: async (to: number, m: any) => { pushes.push({ to, ...m }); return 1; },
    nameOf: async (id: number) => (id === 1 ? "Jake" : "Sam"),
    trackers: async (id: number) => trackers[id] ?? { fit: null, habits: [] },
  };
  // A stand-in for Express: the routes register their handlers, and calls go straight to them.
  const routes: { method: string; re: RegExp; keys: string[]; fn: Function }[] = [];
  const add = (method: string) => (paths: string | string[], ...fns: Function[]) => {
    for (const path of Array.isArray(paths) ? paths : [paths]) {
      const keys: string[] = [];
      const re = new RegExp(`^${path.replace(/:([a-z]+)/gi, (_m, k) => { keys.push(k); return "([^/?]+)"; })}$`);
      routes.push({ method, re, keys, fn: fns[fns.length - 1] });
    }
  };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), patch: add("PATCH"), delete: add("DELETE"), use: () => {} };
  registerAccountabilityRoutes(app, ((_req: any, _res: any, next: any) => next()) as any, deps);
  const call = async (user: number, method: string, path: string, body?: unknown) => {
    const url = new URL(`http://x/api/accountability${path}`);
    const pathname = url.pathname.replace(/\/$/, "");
    const r = routes.find((x) => x.method === method && x.re.test(pathname));
    if (!r) throw new Error(`no route ${method} ${pathname}`);
    const m = r.re.exec(pathname)!;
    const req: any = { user: { id: user }, body: body ?? {}, query: Object.fromEntries(url.searchParams), params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])), headers: {} };
    return await new Promise<{ status: number; body: any }>((resolve) => {
      let status = 200;
      const res: any = { set: () => res, status: (n: number) => { status = n; return res; }, json: (b: any) => { resolve({ status, body: b }); return res; } };
      Promise.resolve(r.fn(req, res)).catch((e: any) => resolve({ status: 500, body: { message: String(e?.message) } }));
    });
  };
  const space = (await call(1, "POST", "/spaces", { name: "Us", myName: "Jake", tz: TZ })).body;
  await call(2, "POST", "/join", { code: space.code, myName: "Sam", tz: TZ });
  pushes.length = 0;
  return { call, deps, pushes, tables, spaceId: space.id as string, close: () => {} };
}

test("a food to-do ticks itself off when Sam logs his meals, and Jake hears about it", async () => {
  const nowMs = Date.parse("2026-12-14T20:00:00Z"); // 1pm in Denver
  const day = "2026-12-14";
  const sam: TrackerData = { fit: fit({ foods: [food(day, "breakfast", 400)] }), habits: [] };
  const t = await setup(nowMs, { 2: sam });
  try {
    const made = await t.call(1, "POST", "/tasks", { spaceId: t.spaceId, task: { title: "Log your meals", assignee: 2, link: "food", linkGoal: 2, repeat: { every: "daily" }, due: "20:00" } });
    assert.equal(made.status, 200);
    // Jake sees Sam's numbers with the to-do.
    const seen = (await t.call(1, "GET", `?tz=${TZ}`)).body;
    assert.equal(seen.track["2"].at(-1).meals, 1);
    assert.equal(await checkOffTracked(t.deps, 2, sam), 0); // one meal isn't two
    sam.fit.foods.push(food(day, "lunch", 600));
    t.pushes.length = 0;
    assert.equal(await checkOffTracked(t.deps, 2, sam), 1);
    assert.equal(await checkOffTracked(t.deps, 2, sam), 0); // only once a day
    assert.equal(t.tables.acct_checkins.length, 1);
    assert.match(t.tables.acct_checkins[0].data.note, /Logged in Food: 2 of 2 meals/);
    assert.deepEqual(t.pushes.map((p) => [p.to, p.title]), [[1, "✓ Sam did it: Log your meals"]]);
  } finally { t.close(); }
});

test("goals: set for a partner, followed, and the partner hears when it slips or is reached", async () => {
  const thursday = Date.parse("2026-12-18T01:00:00Z"); // Thursday Dec 17, 6pm in Denver
  const sam: TrackerData = { fit: fit({ workouts: [{ id: "a", date: "2026-12-14T18:00:00Z", name: "Run", secs: 1800, exercises: [] }] }), habits: [] };
  const t = await setup(thursday, { 2: sam });
  try {
    const r = await t.call(1, "POST", "/goals", { spaceId: t.spaceId, goal: { who: 2, metric: "workouts", target: 4, reward: "Pizza night" } });
    assert.equal(r.status, 200);
    assert.deepEqual(t.pushes.map((p) => [p.to, p.title]), [[2, "Jake set you a goal"]]);
    const got = (await t.call(2, "GET", `?tz=${TZ}`)).body;
    assert.equal(got.goals.length, 1); assert.equal(got.goals[0].reward, "Pizza night");
    t.pushes.length = 0;
    // Behind on Thursday evening: Jake is told, Sam gets a nudge. Once a week.
    await sendGoalAlerts(t.deps);
    assert.deepEqual(t.pushes.map((p) => [p.to, p.title]).sort(), [[1, "Sam is behind on a goal"], [2, "Goal check: 4 workouts a week"]]);
    await sendGoalAlerts(t.deps);
    assert.equal(t.pushes.length, 2);
    // Three more workouts: reached, and the reward is mentioned.
    sam.fit!.workouts.push(...["15", "16", "17"].map((d) => ({ id: d, date: `2026-12-${d}T18:00:00Z`, name: "Lift", secs: 1800, exercises: [] })));
    t.pushes.length = 0;
    await sendGoalAlerts(t.deps);
    assert.deepEqual(t.pushes.map((p) => p.title).sort(), ["🎯 Goal reached: 4 workouts a week", "🎯 Sam reached a goal"]);
    assert.match(t.pushes.find((p) => p.to === 1)!.body, /Pizza night/);
    // Only the two people on it can remove it.
    const gid = got.goals[0].id;
    assert.equal((await t.call(2, "DELETE", `/goals/${gid}?space=${t.spaceId}`)).status, 200);
    assert.equal((await t.call(1, "GET", `?tz=${TZ}`)).body.goals.length, 0);
  } finally { t.close(); }
});

test("saves in Health & Fitness and LifeHub reach Accountability", () => {
  const routes = readFileSync(new URL("../server/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /onSaved: \(userId, data\) => acctTracked\(userId, \{ fit: data, habits: \[\] \}, \["food", "workout", "water", "weight", "sleep"\]\)/);
  assert.match(routes, /onTodoWorkspaceSaved\(\(userId, ws\)/);
  assert.match(routes, /trackers: trackersOf/);
  assert.match(readFileSync(new URL("../server/fit.ts", import.meta.url), "utf8"), /opts\.onSaved\(me, data\)/);
  assert.match(readFileSync(new URL("../server/ariseTodo.ts", import.meta.url), "utf8"), /tellSaved\(userId, workspace\)/);
});

// Keep the type used.
export type _G = AcctGoal;
