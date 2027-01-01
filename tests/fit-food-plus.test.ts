// Cooked food tracking: saved meals are kept and cleaned; the food tab leads with the AI photo.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanFit } from "../shared/fit";

test("saved meals are kept, cleaned and capped", () => {
  const d = cleanFit({ savedMeals: [{ id: "m1", name: "Big breakfast", items: [{ name: "Eggs", kcal: 300, p: 20, c: 2, f: 20, servings: 1, junk: 1 }] }, { id: "m2", name: "Empty", items: [] }, { name: "no id", items: [{ name: "x", kcal: 1 }] }] });
  assert.equal(d.savedMeals?.length, 1); assert.equal(d.savedMeals?.[0].items[0].kcal, 300); assert.equal((d.savedMeals?.[0].items[0] as any).junk, undefined);
  assert.equal(cleanFit({}).savedMeals, undefined);
});

test("the food tab: Search, then Barcode (also in the search bar), AI photo, copy yesterday, save a meal, weekly report", () => {
  const s = readFileSync("client/src/pages/fit/FitFood.tsx", "utf8");
  for (const id of ["fit-snap-meal", "fit-scan-quick", "fit-copy-", "fit-save-", "fit-open-report", "fit-ai-add-each"]) assert.ok(s.includes(id), id);
  // The owner, Jan 1, 2027: "When adding food I should also see the barcode option".
  assert.match(s, /items=\{\[\{ id: "search", label: "Search" \}, \{ id: "scan", label: "Barcode" \}, \.\.\.\(aiOff \? \[\] : \[\{ id: "ai" as const, label: "AI photo" \}\]\)/, "Search and Barcode come first");
  assert.ok(s.includes('data-testid="fit-food-barcode"'), "a barcode button in the search bar");
  assert.match(s, /export function weekStats/);
});

test("Food Diary is simple (Dec 2, 2026): the day's totals, Snap / Scan / More, then the meals; everything else is under More", () => {
  const s = readFileSync("client/src/pages/fit/FitFood.tsx", "utf8");
  const tab = s.slice(s.indexOf("export function FoodTab"));
  assert.ok(tab.indexOf('data-testid="fit-food-summary"') < tab.indexOf('data-testid="fit-food-actions"'));
  assert.ok(tab.indexOf('data-testid="fit-food-actions"') < tab.indexOf("{MEALS.map((m) =>"));
  for (const id of ["fit-open-plan", "fit-food-grade", "fit-food-prep", "fit-food-grocery", "fit-food-recipes", "fit-food-eat-out", "fit-food-fasting", "fit-open-report", "fit-food-water"])
    assert.ok(tab.indexOf(`data-testid="${id}"`) > tab.indexOf('testId="fit-food-more-sheet"'), `${id} is under More`);
  assert.ok(!tab.includes("<GradeCard") && !tab.includes("<FastingCard"), "no big cards on the main page");
});
