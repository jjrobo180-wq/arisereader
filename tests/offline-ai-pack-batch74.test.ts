// Knowledge batch 74 on the server (Dec 25, 2026): foreign words and phrases used in English, the 12 Western zodiac
// signs (as astrology describes them), and the Chinese zodiac animal and element for every year from 1924 to 2031.
// Before it, "carpe diem" and about 60 more phrases weren't known, "what is a Gemini like" got Google's Gemini and
// "the Chinese zodiac for 1990" got the night-sky zodiac. Everything answers two ways; "the signs of cancer" (the
// disease), "what is Gemini" and the app's own birthday sign answers stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH74, animalFor, batch74Lines, signInfo, yearAnswer, animalInfo } from "../server/offlineAiPackBatch74";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);

test("batch 74 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch74Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  for (const [p, , a] of BATCH74.PHRASES) assert.ok(a.length >= 120 && a.length <= 500, p);
  // The cycle: 2024 was the Wood Dragon, 1990 the Metal Horse, 2000 the Metal Dragon, 1984 the Wood Rat.
  assert.deepEqual(animalFor(2024).slice(0, 2), ["dragon", "wood"]);
  assert.deepEqual(animalFor(1990).slice(0, 2), ["horse", "metal"]);
  assert.deepEqual(animalFor(2000).slice(0, 2), ["dragon", "metal"]);
  assert.deepEqual(animalFor(1984).slice(0, 2), ["rat", "wood"]);
  assert.deepEqual(animalFor(2026).slice(0, 2), ["horse", "fire"]);
});

test("every phrase, sign, animal and year answers two ways", () => {
  installPack(buildPack(""));
  for (const [p, alts, a] of BATCH74.PHRASES) twoWays([`what does ${p} mean`, `what is the meaning of ${alts.split(",")[0]}`, `define ${p}`], a, p);
  for (const r of BATCH74.SIGNS) twoWays(r[0] === "cancer" ? ["cancer zodiac sign", "cancer personality", "what is the cancer star sign"] : [`what is a ${r[0]} like`, `${r[0]} traits`, `${r[0]} zodiac sign`], signInfo(r), r[0]);
  for (const [animal, traits] of BATCH74.ANIMALS) twoWays([`year of the ${animal}`, `chinese zodiac ${animal}`, `what are year of the ${animal} traits`], animalInfo(animal, traits), animal);
  for (let y = 1924; y <= 2031; y++) twoWays([`what is the chinese zodiac for ${y}`, `what animal is ${y} in chinese`, `${y} chinese zodiac`], yearAnswer(y), String(y));
});

test("the disease, Google's Gemini and the app's birthday signs keep their answers", () => {
  installPack(buildPack(""));
  assert.match(ask("what are the signs of cancer"), /lumps|signs/i);
  assert.match(ask("what is gemini"), /Google/);
  assert.match(ask("what sign is march 15"), /Pisces/);
  assert.match(ask("what does deja vu mean"), /already seen/);
});
