// Knowledge batch 29 on the server (Dec 25, 2026): life science, chemistry and physics, earth science
// and weather, energy and the environment.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH29, batch29Lines } from "../server/offlineAiPackBatch29";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;

test("batch 29 lines are well formed, answers are a good length, names aren't repeated", () => {
  for (const l of batch29Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
  const seen = new Set<string>();
  for (const [name, alts, a] of [...BATCH29.LIFE_SCI, ...BATCH29.CHEM_PHYS, ...BATCH29.EARTH_ENV]) {
    assert.ok(a.length >= 120 && a.length <= 500, name);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) { assert.ok(!seen.has(n), n); seen.add(n); }
  }
});

test("every batch 29 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  // The app's food diary takes "protein" and its medicine names take "voltage" (Voltaren) first; "explain" still works.
  const TAKEN = new Set(["protein synthesis", "voltage"]);
  for (const [name, , a] of [...BATCH29.LIFE_SCI, ...BATCH29.CHEM_PHYS, ...BATCH29.EARTH_ENV]) {
    if (!TAKEN.has(name)) assert.equal(ask(`what is a ${name}`), a, name);
    assert.equal(ask(`explain ${name}`), a, name);
  }
  assert.match(ask("what is a dessert"), /sweet course/);
  assert.match(ask("what is a desert"), /very little rain/);
  assert.match(ask("what is delta airlines"), /Atlanta/);
  assert.match(ask("what is resistance training"), /muscle/);
  assert.match(ask("who is the conductor of an orchestra"), /orchestra/);
});

test("commands and the app's own answers keep working", () => {
  installPack(buildPack(""));
  for (const q of ["remind me to recycle on tuesday", "add coal to my shopping list"]) assert.equal(at(q).kind, "action", q);
  assert.match(ask("what is el nino"), /Pacific/);
  assert.match(ask("what is photosynthesis"), /sunlight/);
  assert.match(ask("what is gravity"), /masses/);
});
