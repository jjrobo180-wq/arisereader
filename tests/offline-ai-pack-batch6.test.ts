// Knowledge batch 6 on the server (Dec 25, 2026): birds, sea life, insects, more mammals and reptiles, fruits,
// vegetables, nuts, grains, pantry staples, herbs and spices, cheeses, breads and desserts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH6, batch6Lines } from "../server/offlineAiPackBatch6";
import { ANIMALS, FOODS, JOBS } from "../server/offlineAiPackBatch3";
import * as B4 from "../server/offlineAiPackBatch4";
import * as B5 from "../server/offlineAiPackBatch5";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const art = (x: string) => (/s$/.test(x) ? "" : /^[aeiou]/.test(x) ? "an " : "a ");
const ANIMAL_SETS = new Set(["BIRDS", "SEA", "BUGS", "CRITTERS"]);
// One-word names a famous person or title takes in "tell me about"-style asks (they still answer "what is a ...").
const TAKEN = new Set(["mockingbird", "beetle"]);
const lists = (m: Record<string, unknown>) => Object.values(m).filter((v): v is string[][] => Array.isArray(v) && Array.isArray(v[0]));

test("batch 6 rows are well formed, short enough and not repeated (also across earlier batches)", () => {
  const all = Object.values(BATCH6).flat();
  assert.ok(all.length >= 250, `${all.length} entries`);
  const earlier = new Set([...ANIMALS, ...FOODS, ...JOBS, ...lists(B4).flat(), ...lists(B5).flat()].flatMap(([n, alts]) => [n, ...alts.split(",")].map((x) => x.trim().toLowerCase()).filter(Boolean)));
  const seen = new Set<string>();
  for (const [name, alts, answer] of all) {
    assert.ok(answer.length >= 120 && answer.length <= 500, `${name}: ${answer.length} characters`);
    assert.ok(!answer.includes("|") && !answer.includes("=>"), name);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) {
      assert.ok(!seen.has(n.toLowerCase()), `repeated: ${n}`); seen.add(n.toLowerCase());
      assert.ok(!earlier.has(n.toLowerCase()), `already in an earlier batch: ${n}`);
    }
  }
  for (const l of batch6Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
});

test("every batch 6 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  for (const [kind, list] of Object.entries(BATCH6)) for (const [name, , a] of list) {
    if (ANIMAL_SETS.has(kind)) {
      assert.equal(ask(`what is ${art(name)}${name}`), a, name);
      if (!TAKEN.has(name)) assert.equal(ask(`facts about ${name}s`), a, name);
    } else {
      assert.equal(ask(`what is ${name}`), a, name);
      assert.equal(ask(`what does ${name} taste like`), a, name);
    }
  }
  // Other names for the same thing.
  assert.match(ask("what is a woodchuck"), /groundhog/); assert.match(ask("what is aubergine"), /Eggplant/);
  assert.match(ask("what are garbanzo beans"), /Chickpeas/); assert.match(ask("what is a caribou"), /Reindeer/);
});

test("words with two meanings stay out of other questions", () => {
  installPack(buildPack(""));
  assert.match(ask("what time is it"), /12:00/);
  assert.match(ask("what is the date today"), /December 24/);
  assert.match(ask("what is squash"), /racket sport/);
  assert.match(ask("who was florence nightingale"), /nurse/);
  assert.match(ask("what is the great barrier reef"), /largest coral reef/);
  assert.match(ask("what is a buttermilk substitute"), /lemon juice/);
  assert.match(ask("how do I cook rice"), /2 cups of water/);
  assert.match(ask("how do you say apple in spanish"), /manzana/);
  assert.doesNotMatch(ask("what is a date"), /palm/);
  assert.doesNotMatch(ask("what is apple"), /Honeycrisp/);
  assert.doesNotMatch(ask("what is a mint condition"), /menthol/);
});
