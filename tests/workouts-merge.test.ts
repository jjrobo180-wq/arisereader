// Workouts holds Fitness Stats, Steps, the workout buddy, Form Check and Gym Machines; Personal Trainer and Healthy
// Recipes are gone (Healthy is a Recipe Box section); Cooked PT is Personal Trainer Hub (Dec 31, 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLUGINS } from "../shared/pluginStore";
import { FIT_PLUGIN_BY_ID, mergeFitTrackers } from "../shared/fitGroups";
import { healthyAsLibrary, healthyRecipes, macrosOf } from "../shared/healthyRecipes";

test("the merged and removed trackers are out of the store; Workouts has their parts", () => {
  const ids = new Set(PLUGINS.map((p) => p.id));
  for (const id of ["life-fit-stats", "life-fit-steps", "life-fit-friends", "life-fit-form", "life-fit-coach", "life-fit-recipes", "life-fit-meal-prep"]) assert.ok(!ids.has(id), id);
  assert.ok(!PLUGINS.some((p) => p.name === "Meal Prep & Grocery List"));
  assert.deepEqual(FIT_PLUGIN_BY_ID.get("life-fit-workouts")!.parts, ["train", "templates", "maxes", "form", "scan", "progress", "steps", "friends"]);
  assert.equal(PLUGINS.find((p) => p.id === "life-cookedpt")?.name, "Personal Trainer Hub");
});

test("anyone who had them gets Workouts, once", () => {
  assert.deepEqual(mergeFitTrackers(["life-fit-water", "life-fit-stats", "life-fit-coach"]), ["life-fit-water", "life-fit-workouts"]);
  assert.deepEqual(mergeFitTrackers(["life-fit-workouts", "life-fit-steps"]), ["life-fit-workouts"]);
  assert.deepEqual(mergeFitTrackers(["life-fit-recipes"]), []);
  assert.deepEqual(mergeFitTrackers(["life-fit-meal-prep"]), []);
  assert.deepEqual(mergeFitTrackers(["life-fit-water", "life-fit-meal-prep"]), ["life-fit-water"]);
  assert.equal(mergeFitTrackers(["life-fit-water"]), null);
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /const fitMerge = mergeFitTrackers\(family\.fitInstalled\);/);
});

test("Workouts' list keeps programs, your own workouts and the library apart", () => {
  const s = readFileSync("client/src/pages/fit/FitWeek.tsx", "utf8");
  for (const t of ['title: "Workout programs"', 'title: "Your workouts"', 'title: "Exercise library & gym"', '["templates", "My workouts"', 'data-testid="fit-week-programs"', '["form", "Form check"', '["scan", "Gym machines"', '["steps", "Steps"', '["buddy", "Workout buddy"']) assert.ok(s.includes(t), t);
});

test("the Recipe Box has a Healthy section with macros", () => {
  assert.ok(healthyRecipes().length >= 10);
  const r = healthyRecipes()[0], lib = healthyAsLibrary(r);
  assert.equal(lib.title, r.name);
  assert.match(macrosOf(r), /^\d+ cal · \d+ g protein/);
  assert.match(readFileSync("client/src/components/family-hub/RecipesApp.tsx", "utf8"), /\{ id: "healthy", label: "Healthy", testId: "recipes-tab-healthy" \}/);
});
