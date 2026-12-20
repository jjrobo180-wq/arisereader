// Todo Super App's new food and fitness widgets (Dec 13, 2026): Food, Workouts, Water, Food Stats and Fitness Stats,
// from one data slot (client/src/lib/fitWidgets.ts fitWidgetData, native/widget-extension/DuoFit.swift).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyFit } from "../shared/fit";
import { fitWidgetData } from "../client/src/lib/fitWidgets";

// Thursday, Dec 10, 2026, noon (local).
const NOW = new Date(2026, 11, 10, 12).getTime();
const day = (n: number) => { const d = new Date(NOW + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const iso = (n: number) => new Date(NOW + n * 864e5).toISOString();

test("the week runs Monday to Sunday; food each day, days to come are -1, averages over days logged", () => {
  const fit = emptyFit();
  fit.foods = [
    { id: "a", date: day(0), meal: "breakfast", name: "Oatmeal", kcal: 300, p: 10, c: 50, f: 5, servings: 1 },
    { id: "b", date: day(0), meal: "lunch", name: "Chicken bowl", kcal: 600, p: 45, c: 60, f: 15, servings: 1 },
    { id: "c", date: day(-1), meal: "dinner", name: "Pasta", kcal: 900, p: 30, c: 100, f: 20, servings: 1 },
  ];
  const d = fitWidgetData(fit, 80, NOW);
  assert.equal(d.foodWeek.today, 3, "Thursday");
  assert.equal(d.foodWeek.days.length, 7);
  assert.deepEqual(d.foodWeek.days.slice(4), [-1, -1, -1], "Friday to Sunday still to come");
  assert.deepEqual(d.foodWeek.days.slice(2, 4), [900, 900]);
  assert.equal(d.foodWeek.average, 900);
  assert.equal(d.food.eaten, 900);
  assert.equal(d.food.left, d.food.goal - 900);
  assert.deepEqual(d.food.protein[0], 55);
  assert.deepEqual(d.food.meals.map((m) => m.kcal), [300, 600, 0, 0]);
  assert.equal(d.food.last, "Chicken bowl");
  assert.equal(d.food.logged, 2);
});

test("workouts this week (with GPS runs), minutes a day, last and next, weight and its change", () => {
  const fit = emptyFit();
  fit.workouts = [{ id: "w1", date: iso(-2), name: "Upper body", secs: 2700, exercises: [] }, { id: "w2", date: iso(-9), name: "Legs", secs: 1800, exercises: [] }];
  fit.runs = [{ id: "r1", date: iso(0), kind: "run", secs: 1500, meters: 5000, path: [] }] as any;
  fit.weights = [{ date: day(-20), kg: 85 }, { date: day(-1), kg: 83 }];
  fit.profile = { ...fit.profile, units: "lb" };
  const d = fitWidgetData(fit, 83, NOW);
  assert.equal(d.move.week, 2, "Tuesday's workout and today's run; last week's doesn't count");
  assert.deepEqual(d.move.days.slice(0, 4), [0, 45, 0, 25]);
  assert.equal(d.move.minutes, 70);
  assert.deepEqual(d.move.last, { name: "Upper body", mins: 45, when: "2 days ago" });
  assert.equal(d.move.total, 3);
  assert.equal(d.weight?.unit, "lb");
  assert.equal(d.weight?.points.length, 2);
  assert.ok((d.weight?.change ?? 0) < 0, "down over 30 days");
  assert.equal(d.water.unit, "oz");
});

test("the app sends it to the widgets, and the iPhone build has the new widgets in place of the old Health & Fitness ones", () => {
  assert.match(readFileSync("client/src/components/daily/useDailyCheckins.ts", "utf8"), /publishFitWidgets\(fitWidgetData\(fit,/);
  assert.match(readFileSync("client/src/lib/duoBoard.ts", "utf8"), /publishRaw\(\{ id: "duo\.fit", title: "Health & Fitness", value: `\$\{fit\.food\.left\}`, fit \}\)/);
  const swift = readFileSync("native/widget-extension/DuoFit.swift", "utf8");
  for (const k of ["Arise.duo.fit.food", "Arise.duo.fit.workouts", "Arise.duo.fit.water", "Arise.duo.fit.foodstats", "Arise.duo.fit.fitnessstats"]) assert.ok(swift.includes(`"${k}"`), k);
  assert.match(swift, /let slot = all\["duo\.fit"\] as\? \[String: Any\], let raw = slot\["fit"\]/);
  const rb = readFileSync(".github/scripts/add_widget.rb", "utf8");
  assert.match(rb, /native\/widget-extension\/DuoFit\.swift/);
  assert.match(rb, /DuoFitWidgets\(\)\.body/);
});
