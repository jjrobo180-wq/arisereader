// Knowledge batch 51 on the server (Dec 25, 2026): national and best-known dishes of countries. Every country answers
// at least two ways, and the app's own dish, capital and language answers still win.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { DISH_ROWS, batch51Lines } from "../server/offlineAiPackBatch51";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;

test("batch 51 rows are well formed and in the pack", () => {
  const pack = buildPack("");
  assert.ok(DISH_ROWS().length >= 55);
  for (const line of batch51Lines().split("\n")) assert.ok(pack.qa.includes(line), line.slice(0, 40));
  for (const [name, , a] of DISH_ROWS()) assert.ok(name && a.length >= 120 && a.length <= 500, name);
});

test("every country answers at least two ways", () => {
  installPack(buildPack(""));
  for (const [name, alts, a] of DISH_ROWS()) {
    const n = name.replace(/ country$/, ""); const list = alts.split(","); const adj = list[list.length - 1];
    assert.ok([`what is the national dish of ${n}`, `what food is ${n} known for`, `what is traditional ${adj} food`].filter((q) => ask(q) === a).length >= 2, n);
  }
  assert.match(ask("what is mexican food"), /Mole poblano/);
  assert.match(ask("what is the national dish of peru"), /Ceviche/);
  assert.doesNotMatch(ask("what is fast food"), /national dish/);
});

test("the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.match(ask("what is a taco"), /tortilla/);
  assert.match(ask("what is pad thai"), /noodle/);
  assert.match(ask("what is the capital of turkey"), /Ankara/);
  assert.match(ask("what language do they speak in brazil"), /Portuguese/);
});
