// Every card on LifeHub's, FamilyHub's and WorkHub's Home can be held and dragged to a new place (the owner, Dec 13,
// 2026: "Make all these movable widgets"). The recap, Health & Fitness and the family bulletin board were fixed above
// Home's parts, and the quick counts were one part of four tiles; now each is a part of its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LIFE_STATS, cleanLifeLayout } from "../shared/lifeLayout";
import { WORK_STATS, cleanLayout, homeShown, splitStats } from "../shared/hubLayout";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("a new LifeHub Home starts in the order it always showed: bulletins, recap, Health & Fitness, greeting, counts", () => {
  const home = homeShown(cleanLifeLayout(undefined));
  assert.deepEqual(home.slice(0, 8), ["bulletins", "recap", "fitness", "greeting", ...LIFE_STATS]);
});

test("a saved LifeHub layout keeps its order: the old quick counts become four cards in their place", () => {
  const saved = { menuSide: "tabs", menuClose: "button", home: ["agenda", "greeting", "stats", "chores"], homeHidden: ["widgets"], homeSize: { stats: "small", agenda: "medium" } };
  const l = cleanLifeLayout(saved);
  // The cards that used to sit above every part start at the top, as they did.
  assert.deepEqual(l.home.slice(0, 3), ["bulletins", "recap", "fitness"]);
  const at = l.home.indexOf("stat-tasks");
  assert.deepEqual(l.home.slice(at, at + 4), [...LIFE_STATS]);
  assert.ok(l.home.indexOf("greeting") < at && at < l.home.indexOf("chores"), "where the quick counts were");
  assert.ok(l.home.indexOf("agenda") < l.home.indexOf("greeting"), "the rest as it was saved");
  assert.ok(!l.home.includes("stats" as any));
  assert.equal(l.homeSize.agenda, "medium");
  assert.equal((l.homeSize as any).stats, undefined);
  // Hidden quick counts stay hidden, all four.
  const hid = cleanLifeLayout({ ...saved, homeHidden: ["widgets", "stats"] });
  for (const id of LIFE_STATS) assert.ok(hid.homeHidden.includes(id), id);
});

test("WorkHub's quick counts become four cards too, in their place", () => {
  const w = cleanLayout({ menuSide: "tabs", menuClose: "button", home: ["day", "todo", "stats", "agenda"], homeHidden: ["picture", "widgets"], homeSize: {} });
  const at = w.home.indexOf("stat-tasks");
  assert.deepEqual(w.home.slice(at, at + 4), [...WORK_STATS]);
  assert.ok(w.home.indexOf("todo") < at && at < w.home.indexOf("agenda"));
  assert.equal(splitStats("nope", WORK_STATS), "nope");
  const same = { home: ["day"], homeHidden: [] };
  assert.equal(splitStats(same, WORK_STATS), same, "a layout without the old part is left alone");
});

test("Home draws the recap, Health & Fitness, bulletins and each count as a part, not fixed above it", () => {
  const home = read("client/src/components/family-hub/FamilyHome.tsx");
  for (const id of ["bulletins", "recap", "fitness", "\"stat-tasks\"", "\"stat-chores\"", "\"stat-events\"", "\"stat-bills\""]) assert.match(home, new RegExp(`\\n    ${id}: `), id);
  assert.match(home, /counts=\{LIFE_STATS\}/);
  assert.doesNotMatch(home, /\{openFitness && !tileMode && <Suspense/);
  const todo = read("client/src/pages/AriseTodo.tsx");
  assert.match(todo, /recap=\{<Recaps [^>]*flush \/>\}/);
  assert.match(todo, /layout\.theme === "feed" && <Recaps/);
  const work = read("client/src/pages/TeacherHub.tsx");
  assert.match(work, /counts=\{WORK_STATS\}/);
  assert.match(work, /"stat-tasks": tile\(/);
  const edit = read("client/src/components/teacher-hub/HubHomeEdit.tsx");
  assert.match(edit, /counts\.includes\(id\) \? "medium"/);
});

test("LifeHub's Edit Home leaves out the FamilyHub-only bulletin board, and saving keeps its spot", async () => {
  const { hidePart, keepPart, cleanLifeLayout } = await import("../shared/lifeLayout");
  const layout = cleanLifeLayout({ home: ["recap", "bulletins", "fitness", "greeting"], homeHidden: [] }, []);
  const shown = hidePart(layout, "bulletins");
  assert.ok(!shown.home.includes("bulletins") && !shown.homeHidden.includes("bulletins"));
  const moved = { ...shown, home: [shown.home[1], shown.home[0], ...shown.home.slice(2)] };
  const saved = keepPart(layout, moved, "bulletins");
  assert.deepEqual(saved.home.slice(0, 4), ["fitness", "bulletins", "recap", "greeting"]);
  const src = (await import("node:fs")).readFileSync("client/src/components/family-hub/FamilyHome.tsx", "utf8");
  assert.match(src, /layout=\{setupFamily \? layout : hidePart\(layout, "bulletins"\)\}/);
});

test("WorkHub's day look doesn't wrap each count tile in a second card", () => {
  const css = readFileSync("client/src/components/teacher-hub/hubLifeLook.css", "utf8");
  for (const line of css.split("\n").filter((l) => l.includes(':not([data-home-part="stats"])'))) assert.match(line, /:not\(\[data-home-part\^="stat-"\]\)/);
});
