// Knowledge batch 4 on the server (Dec 24, 2026): landmarks, instruments, sports, more animals and dishes, holidays.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { LANDMARKS, INSTRUMENTS, SPORTS, ANIMALS2, FOODS2 } from "../server/offlineAiPackBatch4";
import { ANIMALS, FOODS } from "../server/offlineAiPackBatch3";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const art = (x: string) => (/^[aeiou]/.test(x) ? "an" : "a");

test("no repeats within batch 4, or with batch 3", () => {
  const all = [...LANDMARKS, ...INSTRUMENTS, ...SPORTS, ...ANIMALS2, ...FOODS2, ...ANIMALS, ...FOODS].map((r) => r[0]);
  assert.equal(new Set(all).size, all.length);
});

test("every landmark, instrument, sport, animal and dish answers", () => {
  installPack(buildPack(""));
  for (const [x, , a] of LANDMARKS) assert.equal(ask(`what is the ${x === "angkor" ? "angkor wat" : x}`), a, x);
  for (const [x, , a] of INSTRUMENTS) assert.equal(ask(`what's ${art(x)} ${x}`), a, x);
  for (const [x, , a] of SPORTS) assert.equal(ask(`how do you play ${x}`), a, x);
  for (const [x, , a] of ANIMALS2) assert.equal(ask(`what is ${art(x)} ${x}?`), a, x);
  for (const [x, , a] of FOODS2) assert.equal(ask(`what's in ${x}`), a, x);
  assert.match(ask("what is mardi gras"), /Fat Tuesday/);
  assert.match(ask("what's rosh hashanah"), /Jewish New Year/);
});

test("words with two meanings don't take over other questions", () => {
  installPack(buildPack(""));
  assert.match(ask("what is the largest organ"), /skin/);
  assert.doesNotMatch(ask("what is python"), /snake/i);
  assert.doesNotMatch(ask("what is a kiwi"), /flightless/);
  assert.match(ask("how do you play chess"), /16 pieces/);
});

test("a landmark's full name beats a person whose name only sounds close (Golden Gate isn't Bill Gates)", () => {
  installPack(buildPack(""));
  assert.match(ask("tell me about the golden gate bridge"), /suspension bridge/);
  assert.match(ask("tell me about christ the redeemer"), /statue of Jesus/);
  assert.match(ask("tell me about the eiffel tower"), /wrought-iron tower/);
  assert.match(ask("tell me about killer whales"), /dolphin family/);
  assert.match(ask("who is bill gates"), /Microsoft/);
  assert.match(ask("tell me about bill gates"), /Microsoft/);
  assert.match(ask("who was agatha christie"), /mystery writer/);
});
