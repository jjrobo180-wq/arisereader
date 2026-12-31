// Food Diary up to standard (Dec 31, 2026): edit entries, daily meals, and recipes sent from the Recipe Box.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanFit, emptyFit } from "../shared/fit";
import { addDailyMeal, dailyEntryId, dailyMealsDue, editEntry, entryFromRecipe, recipeNumbers, removeEntry, withDailyMeals } from "../shared/foodDiary";
import { healthyAsLibrary, healthyRecipes } from "../shared/healthyRecipes";

const oats = { name: "Oats", kcal: 300, p: 10, c: 50, f: 6, servings: 1 };

test("a daily meal logs itself on its days, once, and a deleted one stays gone that day", () => {
  let d = addDailyMeal(emptyFit(), { id: "m1", name: "Oats", meal: "breakfast", days: [4], items: [oats] }); // Thursday
  assert.equal(dailyMealsDue(d, "2026-12-31").length, 1); // a Thursday
  assert.equal(dailyMealsDue(d, "2027-01-01").length, 0); // a Friday
  d = withDailyMeals(d, "2026-12-31")!;
  assert.equal(d.foods[0].id, dailyEntryId("m1", "2026-12-31", 0));
  assert.equal(withDailyMeals(d, "2026-12-31"), null);
  d = removeEntry(d, d.foods[0].id);
  assert.equal(dailyMealsDue(d, "2026-12-31").length, 0);
  const saved = cleanFit(JSON.parse(JSON.stringify(d)));
  assert.equal(saved.dailyMeals?.[0].days[0], 4);
  assert.deepEqual(saved.dailySkipped, [dailyEntryId("m1", "2026-12-31", 0)]);
});

test("an entry can be edited: servings, numbers and meal", () => {
  const d = { ...emptyFit(), foods: [{ id: "a", date: "2026-12-31", meal: "lunch" as const, ...oats }] };
  const e = editEntry(d, "a", { servings: 2, kcal: 320, meal: "dinner", name: "Steel-cut oats" }).foods[0];
  assert.deepEqual([e.servings, e.kcal, e.meal, e.name], [2, 320, "dinner", "Steel-cut oats"]);
});

test("a recipe becomes a diary entry with its numbers for one serving", () => {
  const lib = healthyAsLibrary(healthyRecipes()[0]);
  const n = recipeNumbers(lib.tags);
  assert.equal(n.kcal, healthyRecipes()[0].kcal);
  assert.equal(n.f, healthyRecipes()[0].f);
  const e = entryFromRecipe({ title: lib.title, kcal: n.kcal!, p: n.p!, c: n.c!, f: n.f! }, { id: "x", date: "2026-12-31", meal: "dinner", servings: 1.5 });
  assert.deepEqual([e.name, e.servings, e.serving], [lib.title, 1.5, "1 serving"]);
});

test("wired: the diary edits and logs daily meals; both recipe pages send to Food Diary", () => {
  const food = readFileSync("client/src/pages/fit/FitFood.tsx", "utf8");
  for (const t of ['data-testid="fit-food-entry-edit"', 'data-testid="fit-open-daily"', "withDailyMeals(d, date)", "removeEntry(d, f.id)"]) assert.ok(food.includes(t), t);
  const app = readFileSync("client/src/components/family-hub/RecipesApp.tsx", "utf8");
  assert.match(app, /testId="recipe-log"/);
  assert.match(app, /<LogToDiary recipe=\{logging\}/);
  assert.match(readFileSync("client/src/components/family-hub/RecipeLibrary.tsx", "utf8"), /testId="lib-log"/);
});
