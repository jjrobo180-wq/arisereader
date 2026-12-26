// Knowledge batch 17 on the server (Dec 25, 2026): soups, salads, pasta shapes, sauces and dressings, sandwiches,
// breakfast dishes and a few more baked goods and desserts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH17, batch17Lines } from "../server/offlineAiPackBatch17";
import { BATCH9 } from "../server/offlineAiPackBatch9";
import { BATCH11 } from "../server/offlineAiPackBatch11";
import { BATCH12 } from "../server/offlineAiPackBatch12";
import { BATCH13 } from "../server/offlineAiPackBatch13";
import { BATCH14 } from "../server/offlineAiPackBatch14";
import { BATCH15 } from "../server/offlineAiPackBatch15";
import { BATCH16 } from "../server/offlineAiPackBatch16";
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

test("batch 17 rows are well formed, short enough and not repeated (also across earlier batches)", () => {
  const all = Object.values(BATCH17).flat();
  assert.ok(all.length >= 50, `${all.length} entries`);
  const earlier = new Set([...ANIMALS, ...FOODS, ...JOBS, ...lists(B4).flat(), ...lists(B5).flat(), ...[BATCH6, BATCH7, BATCH8, BATCH9, BATCH11, BATCH12, BATCH13, BATCH14, BATCH15, BATCH16].flatMap((b) => Object.values(b).flat())].flatMap(([n, alts]) => [n, ...alts.split(",")].map((x) => x.trim().toLowerCase()).filter(Boolean)));
  const seen = new Set<string>();
  for (const [name, alts, answer] of all) {
    assert.ok(answer.length >= 120 && answer.length <= 500, `${name}: ${answer.length} characters`);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) {
      assert.ok(!seen.has(n.toLowerCase()), `repeated: ${n}`); seen.add(n.toLowerCase());
      assert.ok(!earlier.has(n.toLowerCase()), `already in an earlier batch: ${n}`);
    }
    assert.doesNotMatch(answer, /\b\d+\s?(mg|mcg|milligrams?)\b/, `no doses: ${name}`);
  }
  for (const l of batch17Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
});

test("every batch 17 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  for (const [kind, list] of Object.entries(BATCH17)) for (const [name, , a] of list) {
    if (TAKEN.has(name)) continue;
    const art = "";
    assert.equal(ask(`what is ${art}${name}`), a, name);
    assert.equal(ask(kind === "CRAWLERS" ? `what are the facts about ${name}` : `explain ${name}`), a, name);
  }
  assert.match(ask("what is a caesar salad"), /Caesar Cardini/);
  assert.match(ask("what is a trifle"), /sponge cake/);
  assert.match(ask("what is bow tie pasta"), /butterflies/);
  assert.match(ask("what is ranch dressing"), /buttermilk/);
});

test("everyday questions keep their own answers", () => {
  installPack(buildPack(""));
  assert.match(ask("what is an english muffin"), /griddle/);
  assert.match(ask("how many calories in spaghetti"), /calories/);
  assert.match(ask("what is carbonara"), /Pecorino/);
  assert.match(ask("how do i cook pasta"), /salted water/);
  assert.equal(offlineAnswer("add spaghetti to my shopping list", { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).kind, "action");
});
