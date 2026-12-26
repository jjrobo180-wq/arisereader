// Knowledge batch 79 on the server (Dec 25, 2026): fun facts about every US state and 22 more countries, so a
// conversation can go on after "what is Ohio known for". Every entry answers two ways, and the states' and
// countries' other answers (known for, capitals, "facts about …") stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH79, batch79Lines } from "../server/offlineAiPackBatch79";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);

test("batch 79 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch79Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  assert.equal(BATCH79.STATE_FACTS.length, 50);
  for (const r of [...BATCH79.STATE_FACTS, ...BATCH79.MORE_COUNTRIES]) assert.ok(r.at(-1)!.length >= 120 && r.at(-1)!.length <= 500 && /^Fun facts about/.test(r.at(-1)!), r[0]);
});

test("every state and country answers two ways", () => {
  installPack(buildPack(""));
  for (const [s, a] of BATCH79.STATE_FACTS) twoWays([`fun facts about ${s}`, `tell me something interesting about ${s}`, `${s} fun facts`], a, s);
  for (const [n0, alts, a] of BATCH79.MORE_COUNTRIES) { const n = n0.replace(/ country$/, ""), the = /united|philippines/.test(n) ? `the ${n}` : n; twoWays([`fun facts about ${the}`, `tell me something interesting about ${the}`, `${alts.split(",")[0]} fun facts`], a, n); }
});

test("other state and country answers stay", () => {
  installPack(buildPack(""));
  assert.match(ask("what is ohio known for"), /aviation/);
  assert.match(ask("what is the capital of ohio"), /Columbus/);
  assert.match(ask("facts about egypt"), /Cairo/);
  assert.match(ask("fun facts about japan"), /14,000 islands/);
});
