// Knowledge batch 12 on the server (Dec 25, 2026): landmarks, candy and snacks, body parts, blood and hormones,
// psychology words and a few tech words.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH12, batch12Lines } from "../server/offlineAiPackBatch12";
import { BATCH9 } from "../server/offlineAiPackBatch9";
import { BATCH11 } from "../server/offlineAiPackBatch11";
import { BATCH8 } from "../server/offlineAiPackBatch8";
import { BATCH7 } from "../server/offlineAiPackBatch7";
import { BATCH6 } from "../server/offlineAiPackBatch6";
import { ANIMALS, FOODS, JOBS } from "../server/offlineAiPackBatch3";
import * as B4 from "../server/offlineAiPackBatch4";
import * as B5 from "../server/offlineAiPackBatch5";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const lists = (m: Record<string, unknown>) => Object.values(m).filter((v): v is string[][] => Array.isArray(v) && Array.isArray(v[0]));
// The app's own modules answer these asks first (calendar, goals, food diary, medicine names); they need an app build.
const TAKEN = new Set(["melanin"]);

test("batch 12 rows are well formed, short enough and not repeated (also across earlier batches)", () => {
  const all = Object.values(BATCH12).flat();
  assert.ok(all.length >= 100, `${all.length} entries`);
  const earlier = new Set([...ANIMALS, ...FOODS, ...JOBS, ...lists(B4).flat(), ...lists(B5).flat(), ...[BATCH6, BATCH7, BATCH8, BATCH9, BATCH11].flatMap((b) => Object.values(b).flat())].flatMap(([n, alts]) => [n, ...alts.split(",")].map((x) => x.trim().toLowerCase()).filter(Boolean)));
  const seen = new Set<string>();
  for (const [name, alts, answer] of all) {
    assert.ok(answer.length >= 120 && answer.length <= 500, `${name}: ${answer.length} characters`);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) {
      assert.ok(!seen.has(n.toLowerCase()), `repeated: ${n}`); seen.add(n.toLowerCase());
      assert.ok(!earlier.has(n.toLowerCase()), `already in an earlier batch: ${n}`);
    }
    assert.doesNotMatch(answer, /\b\d+\s?(mg|mcg|milligrams?)\b/, `no doses: ${name}`);
  }
  for (const l of batch12Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
});

test("every batch 12 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  for (const [name, , a] of Object.values(BATCH12).flat()) {
    if (TAKEN.has(name)) continue;
    assert.equal(ask(`what is ${name}`), a, name);
    assert.equal(ask(`explain ${name}`), a, name);
  }
  assert.match(ask("who lives in the white house"), /home and office of the President/);
  assert.match(ask("what is the tower of london"), /Crown Jewels/);
  assert.match(ask("what is popcorn"), /steam/);
  assert.match(ask("what is a banana split"), /Latrobe/);
});

test("everyday questions keep their own answers", () => {
  installPack(buildPack(""));
  assert.match(ask("what is the eiffel tower"), /Gustave Eiffel/);
  assert.match(ask("what is the statue of liberty"), /Liberty Island/);
  assert.match(ask("is chocolate bad for dogs"), /toxic to dogs/);
  assert.match(ask("what is the brain"), /86 billion neurons/);
});
