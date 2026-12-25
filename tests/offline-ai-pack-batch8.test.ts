// Knowledge batch 8 on the server (Dec 25, 2026): tools and home appliances, car parts, drinks, fabrics, clothing,
// hobbies, games and outdoor sports.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH8, batch8Lines } from "../server/offlineAiPackBatch8";
import { BATCH7 } from "../server/offlineAiPackBatch7";
import { BATCH6 } from "../server/offlineAiPackBatch6";
import { ANIMALS, FOODS, JOBS } from "../server/offlineAiPackBatch3";
import * as B4 from "../server/offlineAiPackBatch4";
import * as B5 from "../server/offlineAiPackBatch5";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const art = (x: string) => (/s$/.test(x) ? "" : /^[aeiou]/.test(x) ? "an " : "a ");
const lists = (m: Record<string, unknown>) => Object.values(m).filter((v): v is string[][] => Array.isArray(v) && Array.isArray(v[0]));
const NO_ARTICLE = new Set(["DRINKS", "FABRICS", "HOBBIES"]);

test("batch 8 rows are well formed, short enough and not repeated (also across earlier batches)", () => {
  const all = Object.values(BATCH8).flat();
  assert.ok(all.length >= 110, `${all.length} entries`);
  const earlier = new Set([...ANIMALS, ...FOODS, ...JOBS, ...lists(B4).flat(), ...lists(B5).flat(), ...Object.values(BATCH6).flat(), ...Object.values(BATCH7).flat()].flatMap(([n, alts]) => [n, ...alts.split(",")].map((x) => x.trim().toLowerCase()).filter(Boolean)));
  const seen = new Set<string>();
  for (const [name, alts, answer] of all) {
    assert.ok(answer.length >= 120 && answer.length <= 500, `${name}: ${answer.length} characters`);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) {
      assert.ok(!seen.has(n.toLowerCase()), `repeated: ${n}`); seen.add(n.toLowerCase());
      assert.ok(!earlier.has(n.toLowerCase()), `already in an earlier batch: ${n}`);
    }
  }
  for (const l of batch8Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
});

test("every batch 8 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  for (const [kind, list] of Object.entries(BATCH8)) for (const [name, , a] of list) {
    assert.equal(ask(`what is ${NO_ARTICLE.has(kind) ? "" : art(name)}${name}`), a, name);
    assert.equal(ask(`what are the facts about ${name}`), a, name);
  }
  assert.match(ask("what is a hammer used for"), /drive nails/);
  assert.match(ask("what is a water moccasin"), /cottonmouth/);
  assert.match(ask("what is a rubik's cube"), /Ernő Rubik/);
  assert.match(ask("how do I meditate"), /focusing attention/);
});

test("everyday questions keep their own answers", () => {
  installPack(buildPack(""));
  assert.match(ask("what temperature should my fridge be"), /40°F/);
  assert.match(ask("what is the silk road"), /trade routes/);
  assert.match(ask("what is red velvet cake"), /cocoa cake/);
  assert.match(ask("play a game"), /Trivia/);
  assert.match(ask("who invented the dishwasher"), /Josephine Cochrane/);
  assert.doesNotMatch(ask("what is a level"), /bubble/);
});
