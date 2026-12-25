// Knowledge batch 68 on the server (Dec 25, 2026): how and when to grow vegetables, herbs, fruits and flowers, how to
// care for houseplants (with notes on which are toxic to pets), and household fixes. Before it, "when to plant
// tomatoes" got the fruit and "how to grow basil" and "when to plant garlic" weren't known. Every entry answers two
// ways, and the plants' own entries ("what is basil") stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH68, batch68Lines } from "../server/offlineAiPackBatch68";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);
const say = (k: string, n = 0) => k.split(" ").map((g) => { const c = g.split("|"); return c[Math.min(n, c.length - 1)]; }).join(" ");

test("batch 68 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch68Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  for (const [n, , a] of [...BATCH68.GARDEN, ...BATCH68.HOUSEPLANTS]) assert.ok(a.length >= 120 && a.length <= 500, n);
  for (const [k, a] of BATCH68.HOUSEHOLD) assert.ok(a.length >= 120 && a.length <= 500, k[0]);
});

test("every plant and household fix answers two ways", () => {
  installPack(buildPack(""));
  for (const [n, , a] of BATCH68.GARDEN) twoWays([`how to grow ${n}`, `when to plant ${n}`, `${n} growing tips`], a, n);
  // Anything with "christmas" in it gets the app's holiday answer, so the Christmas cactus is asked by its other name.
  for (const [n0, alts, a] of BATCH68.HOUSEPLANTS) { const n = n0 === "christmas cactus" ? alts.split(",")[0] : n0; twoWays([`how to care for a ${n}`, `how often to water a ${n}`, `is a ${n} toxic to cats`], a, n); }
  // "wash pillows" and "clean pillow" alone are read as chores; full questions reach the pack.
  const OTHER: Record<string, string[]> = { "wash pillow|pillows": ["how to wash a pillow", "how do you wash pillows", "can you wash pillows in the washing machine"] };
  for (const [asks, a] of BATCH68.HOUSEHOLD) twoWays(OTHER[asks[0]] ?? [`how to ${say(asks[0])}`, say(asks[0], 1), say(asks[1] ?? asks[0])], a, asks[0]);
});

test("the plants' own entries stay", () => {
  installPack(buildPack(""));
  assert.match(ask("what is basil"), /pesto/);
  assert.match(ask("what is garlic"), /cloves/);
  assert.match(ask("what is a tomato"), /fruit/);
});
