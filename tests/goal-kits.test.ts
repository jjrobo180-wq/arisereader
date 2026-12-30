// The ten goal plugins (shared/goalKits.ts, components/goal-kits/; the owner, Dec 29, 2026: "10 different minimalistic
// premium no emoji type plugins with normal black and white font/background with tons of features").
// Run with: npx tsx --test tests/goal-kits.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  GOAL_KINDS, GOAL_KIND_INFO, blankItem, changeOver, cleanGoalKit, currentValue, daysBetween, habitGrid, nextQuarter, noEmoji, objectiveScore, krScore, paceOf,
  pickOne, progressOf, projectedDate, quarterRange, rateOver, readingYear, streaks, toCsv, trend, wheelSummary, fmtValue, moveStep, addDays, type GoalItem,
} from "../shared/goalKits";
import { PLUGINS, pluginShelf, pluginTier } from "../shared/pluginStore";
import { pluginShotUrls } from "../shared/pluginShotFiles";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const T = "2026-12-29";
const e = (date: string, value: number) => ({ id: `e${date}${value}`, date, value, note: "" });
const item = (kind: Parameters<typeof blankItem>[0], over: Partial<GoalItem>) => blankItem(kind, "g1", "2026-01-01", { title: "Goal", ...over });
const EMOJI = /[\p{Extended_Pictographic}]/u;

test("ten kinds, each with its own name, words and areas, and no emoji anywhere", () => {
  assert.equal(GOAL_KINDS.length, 10);
  assert.equal(new Set(GOAL_KINDS.map((k) => GOAL_KIND_INFO[k].name)).size, 10);
  for (const k of GOAL_KINDS) {
    const i = GOAL_KIND_INFO[k];
    assert.ok(i.features.length === 4 && i.features.every((f) => f.length <= 48), k);
    assert.ok(i.areas.length >= 6, k);
    assert.doesNotMatch(JSON.stringify(i), EMOJI, k);
  }
  for (const f of ["client/src/components/goal-kits/GoalKitApp.tsx", "client/src/components/goal-kits/parts.tsx", "client/src/components/goal-kits/goalKits.css", "shared/goalKits.ts", "client/src/components/family-hub/Goals.tsx", "client/src/components/teacher-hub/HubGoalBoard.tsx"])
    assert.doesNotMatch(read(f), EMOJI, f);
  assert.equal(noEmoji("Run a 5K 🏃‍♀️ now 🎉"), "Run a 5K now ");
});

test("black, white and greys only", () => {
  const css = read("client/src/components/goal-kits/goalKits.css");
  for (const hex of css.match(/#[0-9a-f]{6}\b/gi) ?? []) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    assert.ok(Math.max(r, g, b) - Math.min(r, g, b) <= 12, `${hex} is a grey`);
  }
  assert.match(css, /:is\(\.todo-night, \.hub-night, html\[data-hub-night="1"\]\) \.gk-root/);
  // LifeHub's Goals and WorkHub's Goals board lost their colors and emoji too.
  for (const f of ["client/src/components/family-hub/Goals.tsx", "client/src/components/teacher-hub/HubGoalBoard.tsx"]) assert.doesNotMatch(read(f), /violet|emerald|6e5ae0|\.emoji|info\.color|c\.color/, f);
});

test("saved data is cleaned: bad rows dropped, emoji taken out, entries in date order", () => {
  const clean = cleanGoalKit("savings");
  const d = clean({ items: [{ id: "a", title: "Trip 🌴", entries: [e("2026-05-02", 50), e("2026-03-01", 20), { id: "x", date: "nope", value: 3 }], area: "Nowhere", status: "weird" }, { id: "b", title: "" }, { title: "no id" }], words: { "2026": "Focus 💪", bad: "x" }, bookGoals: { "2026": 24 } });
  assert.equal(d.items.length, 1);
  assert.equal(d.items[0].title, "Trip");
  assert.deepEqual(d.items[0].entries.map((x) => x.date), ["2026-03-01", "2026-05-02"]);
  assert.equal(d.items[0].area, "Emergency");
  assert.equal(d.items[0].status, "active");
  assert.deepEqual(d.words, { "2026": "Focus" });
  assert.deepEqual(clean(null), { items: [], reviews: [], words: {}, bookGoals: {}, ratings: [] });
});

test("progress, pace and projections", () => {
  // Savings: the start plus deposits, against the goal.
  const fund = item("savings", { target: 1000, startValue: 200, entries: [e("2026-10-01", 100), e("2026-11-01", 100), e("2026-12-01", 100)], start: "2026-07-01", due: "2027-07-01" });
  assert.equal(currentValue("savings", fund), 500);
  assert.equal(progressOf("savings", fund), 0.5);
  const pace = paceOf("savings", fund, T);
  assert.equal(pace.status, "on-track");
  assert.ok(pace.perMonth! > 75 && pace.perMonth! < 90);
  assert.ok(projectedDate("savings", fund, T)! > T);
  // Fitness: going down from 200 to 180, the last reading counts.
  const w = item("fitness", { startValue: 200, target: 180, down: true, entries: [e("2026-12-01", 198), e("2026-12-15", 194), e("2026-12-29", 190)] });
  assert.equal(progressOf("fitness", w), 0.5);
  assert.equal(changeOver(w.entries, T, 30), -8);
  assert.ok(trend(w.entries)!.slope < 0);
  assert.equal(projectedDate("fitness", w, T), addDays(T, 35));
  // Steps and habits.
  const m = item("milestones", { track: "steps", steps: ["a", "b", "c", "d"].map((t, i) => ({ id: t, title: t, done: i < 1, due: "", doneAt: "" })) });
  assert.equal(progressOf("milestones", m), 0.25);
  assert.deepEqual(moveStep(m.steps, "c", -1).map((s) => s.id), ["a", "c", "b", "d"]);
  assert.equal(progressOf("milestones", { ...m, status: "done" }), 1);
  assert.equal(fmtValue(74, "%"), "74%");
  assert.equal(fmtValue(1234.5, "$"), "$1,235");
});

test("habit streaks, daily and a few times a week, and the 12-week grid", () => {
  const days = (list: string[]) => list.map((d) => e(d, 1));
  const daily = item("habits", { track: "habit", target: 10, entries: days(["2026-12-20", "2026-12-21", "2026-12-26", "2026-12-27", "2026-12-28"]) });
  assert.deepEqual(streaks(daily, T), { current: 3, best: 3, unit: "day" }); // today still open
  assert.equal(progressOf("habits", daily), 0.5);
  assert.ok(Math.abs(rateOver(daily, T, 10) - 0.5) < 1e-9);
  const weekly = item("habits", { track: "habit", perWeek: 2, target: 30, entries: days(["2026-12-14", "2026-12-16", "2026-12-21", "2026-12-23", "2026-12-28", "2026-12-29"]) });
  assert.deepEqual(streaks(weekly, T), { current: 3, best: 3, unit: "week" });
  const grid = habitGrid(daily, T);
  assert.equal(grid.length, 12);
  assert.ok(grid.every((w) => w.length === 7));
  assert.equal(daysBetween(grid[0][0].date, grid[11][0].date), 77);
  assert.ok(grid.flat().find((c) => c.date === "2026-12-28")!.done);
});

test("reading year, OKR scores, the bucket list's pick and the Life Wheel", () => {
  const read1 = item("reading", { shelf: "read", status: "done", doneAt: "2026-06-01", pages: 300, rating: 4 });
  const read2 = { ...read1, id: "g2", doneAt: "2026-11-01", rating: 5 };
  const now = item("reading", { id: "g3", shelf: "reading", pages: 200, entries: [e("2026-12-20", 50)] });
  const y = readingYear([read1, read2, now], "2026", 12, T);
  assert.equal(y.read, 2);
  assert.equal(y.pages, 50);
  assert.ok(y.ahead < -9);
  assert.equal(y.avgRating, 4.5);
  assert.equal(progressOf("reading", now), 0.25);

  const obj = item("okrs", { id: "o", period: "2026-Q4" });
  const kr1 = item("okrs", { id: "k1", parentId: "o", startValue: 0, target: 10, entries: [e("2026-12-01", 7)] });
  const kr2 = item("okrs", { id: "k2", parentId: "o", startValue: 50, target: 100, entries: [e("2026-12-01", 75)] });
  assert.equal(krScore(kr1), 0.7);
  assert.equal(objectiveScore([obj, kr1, kr2], "o"), 0.6);
  assert.deepEqual(quarterRange("2026-Q4"), ["2026-10-01", "2026-12-31"]);
  assert.equal(nextQuarter("2026-Q4"), "2027-Q1");
  assert.equal(nextQuarter("2027-Q1", -1), "2026-Q4");

  const dreams = ["a", "b", "c"].map((id, i) => item("bucket", { id, when: i === 2 ? "year" : "someday" }));
  assert.equal(pickOne(dreams, T)?.id, pickOne(dreams, T)?.id); // the same one all day
  assert.equal(pickOne(dreams.map((d) => ({ ...d, status: "done" as const })), T), null);

  const d = cleanGoalKit("wheel")({ ratings: [{ id: "r1", date: "2026-11-01", scores: { Health: 4, Money: 6, Work: 7, Family: 8, Friends: 5, Growth: 6, Fun: 4, Faith: 7 } }, { id: "r2", date: "2026-12-01", scores: { Health: 6, Money: 6, Work: 7, Family: 8, Friends: 3, Growth: 6, Fun: 5, Faith: 7 } }] });
  const s = wheelSummary(d);
  assert.deepEqual(s.lowest, ["Friends"]);
  assert.equal(s.change.Health, 2);
  assert.equal(s.average, 6);
  assert.match(toCsv("savings", cleanGoalKit("savings")({ items: [{ id: "a", title: "Trip, Japan", target: 100 }] }), T), /^Title,Area,.*\n"Trip, Japan",Emergency,active,0%/);
});

test("in the Plugin Store in every hub: premium, on the Goals shelf, opening full screen, with real screenshots", () => {
  for (const hub of ["life", "work"] as const) for (const k of GOAL_KINDS) {
    const p = PLUGINS.find((x) => x.id === `${hub}-goals-${k}`);
    assert.ok(p, `${hub}-goals-${k}`);
    assert.equal(p!.name, GOAL_KIND_INFO[k].name);
    assert.equal(pluginTier(p!), "premium");
    assert.equal(pluginShelf(p!), "Goals");
    assert.equal(p!.target.kind === "officeApp" && p!.target.href, `#/pro?app=goals-${k}`);
    const shots = pluginShotUrls(p!.id);
    assert.equal(shots.length, 3);
    for (const s of shots) assert.ok(existsSync(new URL(`../client/public${s}`, import.meta.url)), s);
  }
  const pro = read("client/src/pages/ProApps.tsx");
  assert.match(pro, /if \(id\.startsWith\("goals-"\) && isGoalKind\(id\.slice\(6\)\)\)/);
  assert.match(pro, /<GoalKitApp kind=\{kind\} onClose=\{onClose\} \/>/);
  const app = read("client/src/components/goal-kits/GoalKitApp.tsx");
  assert.match(app, /useAppData<GoalKitData>\(`goals-\$\{kind\}`, clean\)/); // saved to the account, one copy per kind
  assert.match(app, /lockPageScroll\(\{ fixed: true \}\)/);
});
