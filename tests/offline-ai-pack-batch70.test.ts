// Knowledge batch 70 on the server (Dec 25, 2026): what 49 countries are known for, and their climate and best time
// to visit. Before it, "what is Kenya known for" and "best time to visit Japan" weren't known and "the weather like in
// Thailand" got a definition of weather. Both answers for every country are reached two ways, and the app's own
// country facts (capitals, "tell me about …") stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH70, batch70Lines } from "../server/offlineAiPackBatch70";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);

test("batch 70 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch70Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  for (const [n, , known, climate] of BATCH70.COUNTRIES) for (const a of [known, climate]) assert.ok(a.length >= 120 && a.length <= 500, n);
});

test("every country's known-for and climate answers two ways", () => {
  installPack(buildPack(""));
  for (const [n0, alts, known, climate] of BATCH70.COUNTRIES) {
    const n = n0.replace(/ country$/, ""), the = /united|netherlands|philippines/.test(n) ? `the ${n}` : n, alt = alts.split(",")[0];
    twoWays([`what is ${the} known for`, `what is ${the} famous for`, `${alt} known for`], known, n);
    twoWays([`best time to visit ${the}`, `what is the weather like in ${the}`, `when to go to ${alt}`], climate, n);
  }
});

test("the app's own country facts stay", () => {
  installPack(buildPack(""));
  assert.match(ask("what is the capital of peru"), /Lima/);
  assert.match(ask("tell me about vietnam"), /Hanoi/);
  assert.match(ask("what is the national dish of italy"), /pizza/);
  assert.match(ask("what plug does japan use"), /Type A/);
});
