// Knowledge batch 5 on the server (Dec 24, 2026): dog and cat breeds, dinosaurs, myths, organs, plants, gems, tech
// and money terms.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { DOGS, CATS, DINOS, MYTHS, ORGANS, PLANTS, GEMS } from "../server/offlineAiPackBatch5";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const art = (x: string) => (/^[aeiou]/.test(x) ? "an" : "a");
// Breeds the app already described before this batch keep their own answer.
const KNOWN = new Set(["boxer dog", "bernese mountain dog", "maltese dog"]);

test("batch 5 answers, asked naturally", () => {
  installPack(buildPack(""));
  for (const [x, , a] of DOGS) if (!KNOWN.has(x)) assert.equal(ask(`what is ${art(x)} ${x}`), a, x);
  for (const [x, , a] of CATS) assert.equal(ask(`what is ${art(x)} ${x}`), a, x);
  for (const [x, , a] of DINOS) assert.equal(ask(`what is ${art(x)} ${x}`), a, x);
  for (const [x, , a] of MYTHS) assert.equal(ask(`who is ${x}`), a, x);
  for (const [x, , a] of ORGANS) assert.equal(ask(`what does the ${x} do`), a, x);
  for (const [x, , a] of PLANTS) if (x !== "venus flytrap") assert.equal(ask(`what is ${art(x)} ${x}`), a, x);
  for (const [x, , a] of GEMS) assert.equal(ask(`what is ${art(x)} ${x}`), a, x);
  assert.match(ask("what is wifi"), /router/); assert.match(ask("what does the federal reserve do"), /central bank/);
});

test("words with two meanings stay out of other questions", () => {
  installPack(buildPack(""));
  assert.match(ask("what was apollo 11"), /Armstrong/);
  assert.match(ask("what is the largest organ"), /skin/);
  assert.doesNotMatch(ask("what is a lab"), /retriever/);
  assert.doesNotMatch(ask("what is python"), /snake/i);
});
