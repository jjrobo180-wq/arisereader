// Knowledge batch 9 on the server (Dec 25, 2026): world and US cities, trees, flowers and other plants, stars and
// space objects, and the last dishes and jobs the app didn't know.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH9, batch9Lines } from "../server/offlineAiPackBatch9";
import { BATCH7 } from "../server/offlineAiPackBatch7";
import { BATCH8 } from "../server/offlineAiPackBatch8";
import { BATCH6 } from "../server/offlineAiPackBatch6";
import { ANIMALS, FOODS, JOBS } from "../server/offlineAiPackBatch3";
import * as B4 from "../server/offlineAiPackBatch4";
import * as B5 from "../server/offlineAiPackBatch5";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const art = (x: string) => (/s$/.test(x) ? "" : /^[aeiou]/.test(x) ? "an " : "a ");
const lists = (m: Record<string, unknown>) => Object.values(m).filter((v): v is string[][] => Array.isArray(v) && Array.isArray(v[0]));
const NO_ARTICLE = new Set(["CITIES", "SPACE2", "DISHES3"]);
// One-word names a famous person takes in "facts about"-style asks (they still answer "what is ...").
const TAKEN = new Set(["paris", "austin", "moss", "singapore"]);

test("batch 9 rows are well formed, short enough and not repeated (also across earlier batches)", () => {
  const all = Object.values(BATCH9).flat();
  assert.ok(all.length >= 100, `${all.length} entries`);
  const earlier = new Set([...ANIMALS, ...FOODS, ...JOBS, ...lists(B4).flat(), ...lists(B5).flat(), ...Object.values(BATCH6).flat(), ...Object.values(BATCH7).flat(), ...Object.values(BATCH8).flat()].flatMap(([n, alts]) => [n, ...alts.split(",")].map((x) => x.trim().toLowerCase()).filter(Boolean)));
  const seen = new Set<string>();
  for (const [name, alts, answer] of all) {
    assert.ok(answer.length >= 120 && answer.length <= 500, `${name}: ${answer.length} characters`);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) {
      assert.ok(!seen.has(n.toLowerCase()), `repeated: ${n}`); seen.add(n.toLowerCase());
      assert.ok(!earlier.has(n.toLowerCase()), `already in an earlier batch: ${n}`);
    }
  }
  for (const l of batch9Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
});

test("every batch 9 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  for (const [kind, list] of Object.entries(BATCH9)) for (const [name, , a] of list) {
    assert.equal(ask(`what is ${NO_ARTICLE.has(kind) ? "" : art(name)}${name}`), a, name);
    if (!TAKEN.has(name)) assert.equal(ask(`what are the facts about ${name}`), a, name);
  }
  assert.match(ask("what is it like in seattle"), /Space Needle/);
  assert.match(ask("what does a baker do"), /bread, pastries/);
  assert.match(ask("what is a lima bean"), /butter beans/);
  assert.match(ask("what are the northern lights"), /aurora/i);
});

test("everyday questions keep their own answers", () => {
  installPack(buildPack(""));
  assert.match(ask("what time is it in tokyo"), /Tokyo \(UTC\+9\)/);
  assert.match(ask("how far is london from paris"), /210 miles/);
  assert.match(ask("what is the capital of japan"), /Tokyo/);
  assert.match(ask("what is the population of chicago"), /2020 census/);
  assert.match(ask("what time zone is denver"), /UTC/);
  assert.match(ask("who was florence nightingale"), /nurse/);
  assert.match(ask("what is the berlin wall"), /November 9, 1989/);
  assert.match(ask("what is poison ivy"), /urushiol/);
});
