// Knowledge batch 45 on the server (Dec 25, 2026): simple home recipes and everyday phone and computer how-tos.
// Every line answers at least two ways, and the app's own recipes, calories, lists and reminders still win.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { RECIPE_LINES, TECH_LINES, batch45Lines } from "../server/offlineAiPackBatch45";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;
const said = (key: string) => `how to ${key.split(" ").map((g) => g.split("|")[0]).join(" ")}`;

test("batch 45 lines are well formed, in the pack, and the right length", () => {
  const pack = buildPack("");
  const all = [...RECIPE_LINES(), ...TECH_LINES()];
  assert.ok(all.length >= 50);
  for (const line of batch45Lines().split("\n")) assert.ok(pack.qa.includes(line), line.slice(0, 40));
  for (const { keys, answer } of all) {
    assert.ok(keys.length >= 2 && keys.every((k) => k.trim().split(" ").length >= 2), keys.join(" ; "));
    assert.ok(answer.length >= 120 && answer.length <= 500, answer.slice(0, 40));
  }
  // Recipes give metric and US amounts.
  for (const { answer } of RECIPE_LINES()) if (/\d+ g\b/.test(answer)) assert.match(answer, /cup|oz|lb|tbsp|tsp/, answer.slice(0, 40));
});

test("every batch 45 line answers at least two ways", () => {
  installPack(buildPack(""));
  for (const { keys, answer } of [...RECIPE_LINES(), ...TECH_LINES()]) assert.ok(keys.map(said).filter((q) => ask(q) === answer).length >= 2, keys[0]);
  assert.match(ask("how do i make chocolate chip cookies"), /190 °C \(375 °F\)/);
  assert.match(ask("how to report spam texts"), /7726/);
  assert.match(ask("how to spot a scam"), /gift card/);
});

test("the app's own answers, lists and reminders keep working", () => {
  installPack(buildPack(""));
  for (const q of ["add cookies to my shopping list", "remind me to bake a cake"]) assert.equal(at(q).kind, "action", q);
  assert.match(ask("how do i make pancakes"), /baking powder/);
  assert.match(ask("how many calories in a cookie"), /calories/);
  assert.match(ask("how to cook rice"), /water/);
  assert.match(ask("how to take a screenshot on iphone"), /side/);
});
