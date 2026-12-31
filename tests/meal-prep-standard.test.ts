// Meal Prep & Grocery List up to standard (Dec 31, 2026): recipes with their ingredients, Prep day, a weekly
// reminder, and a tidier grocery list.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanFit, emptyFit } from "../shared/fit";
import { groceryFromPlan, nextPrepReminder, planRecipe, prepBatches } from "../shared/mealPrepPlus";

test("a planned recipe brings its ingredients to the grocery list, once for each day it's planned", () => {
  let d = planRecipe(emptyFit(), "2026-12-28", { id: "r1", title: "Chicken stir-fry", kcal: 450, p: 40, c: 45, f: 12, ingredients: ["1 lb chicken breast", "2 cups rice"], date: "2026-12-29", meal: "dinner", servings: 1 });
  d = planRecipe(d, "2026-12-28", { id: "r2", title: "Chicken stir-fry", kcal: 450, p: 40, c: 45, f: 12, ingredients: ["1 lb chicken breast", "2 cups rice"], date: "2026-12-30", meal: "dinner", servings: 1 });
  d = { ...d, prep: { ...d.prep!, foods: [...d.prep!.foods, { id: "x", date: "2026-12-29", meal: "breakfast", name: "Banana", kcal: 100, p: 1, c: 27, f: 0, servings: 2 }] } };
  const items = groceryFromPlan(d.prep!);
  assert.ok(items.some((i) => i.name === "1 lb chicken breast" && i.qty === "× 2"));
  assert.ok(items.some((i) => i.name === "Banana"));
  assert.ok(!items.some((i) => i.name === "Chicken stir-fry"));
  const kept = cleanFit(JSON.parse(JSON.stringify(d)));
  assert.deepEqual(kept.prep?.ingredients?.r1, ["1 lb chicken breast", "2 cups rice"]);
  assert.deepEqual(prepBatches(d.prep!.foods).map((b) => [b.name, b.servings, b.days.length]), [["Banana", 2, 1], ["Chicken stir-fry", 2, 2]]);
});

test("the prep-day reminder's next time", () => {
  const now = new Date(2026, 11, 31, 12, 0); // a Thursday
  const n = nextPrepReminder({ on: true, day: 0, time: "16:00" }, now)!;
  assert.deepEqual([n.getDay(), n.getHours(), n.getDate()], [0, 16, 3]);
  assert.equal(nextPrepReminder({ on: false, day: 0, time: "16:00" }, now), null);
});

test("wired: recipes, Prep day, the reminder, grocery tidying, and planning from the Recipe Box", () => {
  const s = readFileSync("client/src/pages/fit/FitMealPrep.tsx", "utf8");
  for (const t of ['data-testid={`fit-prep-recipe-${m.id}`}', 'testId="fit-prep-day"', 'testId="fit-prep-reminder"', 'data-testid="fit-grocery-remove"', 'data-testid="fit-grocery-clear"', "groceryFromPlan(data.prep"]) assert.ok(s.includes(t), t);
  assert.match(readFileSync("client/src/components/family-hub/LogToDiary.tsx", "utf8"), /\["plan", "Plan this week"\]/);
});
