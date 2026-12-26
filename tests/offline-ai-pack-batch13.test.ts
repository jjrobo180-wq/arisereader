// Knowledge batch 13 on the server (Dec 25, 2026): cooking techniques, baking and dairy ingredients, wine, beer,
// spirits and cocktails, creatures of myth and folklore, and classic fairy tales.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH13, batch13Lines } from "../server/offlineAiPackBatch13";
import { BATCH9 } from "../server/offlineAiPackBatch9";
import { BATCH11 } from "../server/offlineAiPackBatch11";
import { BATCH12 } from "../server/offlineAiPackBatch12";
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
const TAKEN = new Set<string>();

test("batch 13 rows are well formed, short enough and not repeated (also across earlier batches)", () => {
  const all = Object.values(BATCH13).flat();
  assert.ok(all.length >= 85, `${all.length} entries`);
  const earlier = new Set([...ANIMALS, ...FOODS, ...JOBS, ...lists(B4).flat(), ...lists(B5).flat(), ...[BATCH6, BATCH7, BATCH8, BATCH9, BATCH11, BATCH12].flatMap((b) => Object.values(b).flat())].flatMap(([n, alts]) => [n, ...alts.split(",")].map((x) => x.trim().toLowerCase()).filter(Boolean)));
  const seen = new Set<string>();
  for (const [name, alts, answer] of all) {
    assert.ok(answer.length >= 120 && answer.length <= 500, `${name}: ${answer.length} characters`);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) {
      assert.ok(!seen.has(n.toLowerCase()), `repeated: ${n}`); seen.add(n.toLowerCase());
      assert.ok(!earlier.has(n.toLowerCase()), `already in an earlier batch: ${n}`);
    }
    assert.doesNotMatch(answer, /\b\d+\s?(mg|mcg|milligrams?)\b/, `no doses: ${name}`);
  }
  for (const l of batch13Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
});

test("every batch 13 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  for (const [name, , a] of Object.values(BATCH13).flat()) {
    if (TAKEN.has(name)) continue;
    assert.equal(ask(`what is ${name}`), a, name);
    assert.equal(ask(`explain ${name}`), a, name);
  }
  assert.match(ask("how do i make a roux"), /flour cooked/);
  assert.match(ask("what is apple cider vinegar"), /fermenting apple juice twice/);
  assert.match(ask("what is a fairy tale"), /Brothers Grimm/);
  assert.match(ask("what is japanese sake"), /polished rice/);
});

test("everyday questions keep their own answers", () => {
  installPack(buildPack(""));
  assert.match(ask("what is a buttermilk substitute"), /lemon juice or white vinegar/);
  assert.match(ask("substitute for buttermilk"), /lemon juice or white vinegar/);
  assert.match(ask("how do i cook rice"), /2 cups of water/);
  for (const q of ["for goodness sake what time is it", "is that old fashioned"]) assert.doesNotMatch(ask(q), /Japanese alcoholic|cocktail/, q);
});
