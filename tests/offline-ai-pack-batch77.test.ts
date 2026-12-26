// Knowledge batch 77 on the server (Dec 25, 2026): philosophies, art movements and building styles, literary terms,
// psychology and economics terms, and tech terms. Before it, all were unknown; "relativism" got Einstein's relativity
// and "parable" got parallel lines. Every entry answers two ways, and those other answers stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH77, batch77Lines } from "../server/offlineAiPackBatch77";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);

test("batch 77 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch77Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  for (const [n, , a] of Object.values(BATCH77).flat()) assert.ok(a.length >= 120 && a.length <= 500, n);
});

test("every term answers two ways", () => {
  installPack(buildPack(""));
  for (const [n, alts, a] of Object.values(BATCH77).flat()) twoWays([`what is ${n}`, `what does ${alts.split(",")[0]} mean`, `explain ${n}`], a, n);
});

test("the other answers stay", () => {
  installPack(buildPack(""));
  assert.match(ask("what is relativity"), /Einstein/);
  assert.match(ask("what are parallel lines"), /side by side/);
  assert.match(ask("who was nelson mandela"), /apartheid/);
});
