// Recipe numbers worked out on the phone from the ingredients, with no AI (the owner, Jan 1, 2027).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { amountOf, lineNutrition, recipeNutrition } from "../shared/recipeNutrition";
import { libraryRecipes } from "../shared/recipeLibrary";

test("amounts: fractions, mixed numbers and ranges", () => {
  assert.equal(amountOf("1½ cups flour")!.qty, 1.5);
  assert.equal(amountOf("¼ tsp salt")!.qty, 0.25);
  assert.equal(amountOf("2 to 3 tbsp oil")!.qty, 2.5);
  assert.equal(amountOf("Salt and pepper"), null);
});

test("lines: cups, cans, eggs, and nothing for salt, spices or what's only to serve", () => {
  assert.ok(Math.abs(lineNutrition("1 cup all-purpose flour").kcal - 455) < 5);
  assert.ok(Math.abs(lineNutrition("6 large eggs").kcal - 429) < 5);
  assert.ok(Math.abs(lineNutrition("1 can (28 oz) crushed tomatoes").kcal - 254) < 5, "the can's own weight");
  assert.equal(lineNutrition("1 tsp salt").kcal, 0);
  assert.equal(lineNutrition("2 tsp ground cumin").kcal, 0);
  assert.equal(lineNutrition("Maple syrup, to serve").kcal, 0);
  assert.ok(lineNutrition("3 tbsp melted butter, plus more for the pan").kcal > 300, "plus more doesn't drop it");
  assert.ok(lineNutrition("Crust: 1 cup butter, ½ cup sugar, 2 cups flour").kcal > 2500, "a line that lists several");
  assert.ok(lineNutrition("1 red bell pepper, sliced").kcal > 0, "bell peppers aren't pepper the spice");
});

test("every recipe in the library gets numbers for one serving, in a sensible range", () => {
  const all = libraryRecipes();
  const got = all.map((r) => recipeNutrition(r.ingredients, r.servings));
  assert.ok(got.filter((n) => n.kcal > 0).length >= all.length - 10, "nearly all have numbers");
  assert.ok(got.every((n) => n.kcal < 2000), "none absurd");
  const smash = recipeNutrition(all.find((r) => r.id === "smash-burgers")!.ingredients, 4);
  assert.ok(smash.kcal > 550 && smash.kcal < 900 && smash.p > 25, `smash burgers: ${smash.kcal}`);
});

test("Log to Food Diary fills them in, with no AI, and servings go up and down", () => {
  const s = readFileSync("client/src/components/family-hub/LogToDiary.tsx", "utf8");
  assert.match(s, /recipeNutrition\(recipe\.ingredients, recipe\.servings\)/);
  assert.doesNotMatch(s, /estimateMeal|Work it out with AI/);
  for (const id of ["log-servings-less", "log-servings-more", "log-totals"]) assert.ok(s.includes(id), id);
});
