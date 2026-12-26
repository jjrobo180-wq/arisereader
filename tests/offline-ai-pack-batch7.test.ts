// Knowledge batch 7 on the server (Dec 25, 2026): science ideas, rivers, mountains, seas and national parks,
// history, music styles, art and artworks, literature words and school subjects.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH7, batch7Lines } from "../server/offlineAiPackBatch7";
import { BATCH6 } from "../server/offlineAiPackBatch6";
import { ANIMALS, FOODS, JOBS } from "../server/offlineAiPackBatch3";
import * as B4 from "../server/offlineAiPackBatch4";
import * as B5 from "../server/offlineAiPackBatch5";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const lists = (m: Record<string, unknown>) => Object.values(m).filter((v): v is string[][] => Array.isArray(v) && Array.isArray(v[0]));
// A second way to ask, one the built-in modules don't answer first ("when was" and "where is" often have built-in answers).
const SECOND: Record<string, (n: string) => string> = { SCIENCE2: (n) => `explain ${n}`, GEOGRAPHY: (n) => `describe ${n}`, HISTORY2: (n) => `explain ${n}`, CULTURE: (n) => `describe ${n}` };
// The app's own art and math tables answer these first, correctly.
const BUILT_IN = new Set(["the last supper", "calculus"]);

test("batch 7 rows are well formed, short enough and not repeated (also across earlier batches)", () => {
  const all = Object.values(BATCH7).flat();
  assert.ok(all.length >= 150, `${all.length} entries`);
  const earlier = new Set([...ANIMALS, ...FOODS, ...JOBS, ...lists(B4).flat(), ...lists(B5).flat(), ...Object.values(BATCH6).flat()].flatMap(([n, alts]) => [n, ...alts.split(",")].map((x) => x.trim().toLowerCase()).filter(Boolean)));
  const seen = new Set<string>();
  for (const [name, alts, answer] of all) {
    assert.ok(answer.length >= 120 && answer.length <= 500, `${name}: ${answer.length} characters`);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) {
      assert.ok(!seen.has(n.toLowerCase()), `repeated: ${n}`); seen.add(n.toLowerCase());
      assert.ok(!earlier.has(n.toLowerCase()), `already in an earlier batch: ${n}`);
    }
  }
  for (const l of batch7Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
});

test("every batch 7 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  for (const [kind, list] of Object.entries(BATCH7)) for (const [name, , a] of list) {
    assert.equal(ask(`what is ${name}`), a, name);
    if (!BUILT_IN.has(name)) assert.equal(ask(SECOND[kind](name)), a, name);
  }
  assert.match(ask("what is a magnet"), /north and a south pole/);
  assert.match(ask("what was the louisiana purchase"), /1803/);
  assert.match(ask("what is yellowstone"), /first national park/);
  assert.match(ask("what is the difference between mass and weight"), /force of gravity/);
});

test("everyday questions keep their own answers", () => {
  installPack(buildPack(""));
  assert.match(ask("what is acid reflux"), /esophagus/);
  assert.match(ask("who is zeus"), /king of the gods/);
  assert.match(ask("what is the atmosphere made of"), /78% nitrogen/);
  assert.match(ask("how far is the sun"), /150 million km/);
  for (const q of ["what is the matter", "whats the matter with you", "turn up the volume", "what time is mass", "what is circuit training", "what is fusion cuisine"]) {
    assert.doesNotMatch(ask(q), /matter is anything|Volume is how much|mass is the amount|electric circuit|Nuclear fusion/, q);
  }
});
