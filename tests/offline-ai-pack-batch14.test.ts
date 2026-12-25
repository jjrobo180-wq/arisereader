// Knowledge batch 14 on the server (Dec 25, 2026): holidays around the world, religions and beliefs, languages,
// everyday inventions and math words.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH14, batch14Lines } from "../server/offlineAiPackBatch14";
import { BATCH9 } from "../server/offlineAiPackBatch9";
import { BATCH11 } from "../server/offlineAiPackBatch11";
import { BATCH12 } from "../server/offlineAiPackBatch12";
import { BATCH13 } from "../server/offlineAiPackBatch13";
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
const TAKEN = new Set(["braille"]); // "tell me about braille" answers about Louis Braille, the person.

test("batch 14 rows are well formed, short enough and not repeated (also across earlier batches)", () => {
  const all = Object.values(BATCH14).flat();
  assert.ok(all.length >= 75, `${all.length} entries`);
  const earlier = new Set([...ANIMALS, ...FOODS, ...JOBS, ...lists(B4).flat(), ...lists(B5).flat(), ...[BATCH6, BATCH7, BATCH8, BATCH9, BATCH11, BATCH12, BATCH13].flatMap((b) => Object.values(b).flat())].flatMap(([n, alts]) => [n, ...alts.split(",")].map((x) => x.trim().toLowerCase()).filter(Boolean)));
  const seen = new Set<string>();
  for (const [name, alts, answer] of all) {
    assert.ok(answer.length >= 120 && answer.length <= 500, `${name}: ${answer.length} characters`);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) {
      assert.ok(!seen.has(n.toLowerCase()), `repeated: ${n}`); seen.add(n.toLowerCase());
      assert.ok(!earlier.has(n.toLowerCase()), `already in an earlier batch: ${n}`);
    }
    assert.doesNotMatch(answer, /\b\d+\s?(mg|mcg|milligrams?)\b/, `no doses: ${name}`);
  }
  for (const l of batch14Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
});

test("every batch 14 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  // The app's own inventor table answers "describe ..." for inventions first, so those are asked "how does ... work".
  for (const [kind, list] of Object.entries(BATCH14)) for (const [name, , a] of list) {
    if (TAKEN.has(name)) continue;
    assert.equal(ask(`what is ${name}`), a, name);
    assert.equal(ask(kind === "INVENTIONS2" ? `how does ${name} work` : `tell me about ${name}`), a, name);
  }
  assert.match(ask("what is a fraction"), /numerator/);
  assert.match(ask("what do buddhists believe"), /Four Noble Truths/);
  assert.match(ask("what is braille"), /Louis Braille/);
  assert.match(ask("how does a telescope work"), /collects light/);
});

test("everyday questions keep their own answers", () => {
  installPack(buildPack(""));
  assert.match(ask("who invented the telephone"), /Bell, 1876/);
  assert.match(ask("how do you say hello in spanish"), /hola/);
  assert.match(ask("what is 25 percent of 80"), /20/);
  assert.match(ask("what is the square root of 144"), /12/);
  assert.match(ask("what is the area of a circle"), /π × r²/);
  assert.match(ask("what time is it"), /12:00/);
  assert.match(ask("what is easter"), /2027/);
});
