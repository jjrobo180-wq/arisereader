// Knowledge batch 67 on the server (Dec 25, 2026): how long foods keep (counter, fridge, freezer; US food-safety
// guidance) and how long to cook common foods. Before it, "how long does ground beef last in the fridge" got the
// entry about refrigerators and "can you freeze bread" wasn't known. Keys say "cook", since the app reads "cooked"
// and "cooking" as "cook". Every entry answers two ways.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH67, batch67Lines } from "../server/offlineAiPackBatch67";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);
const say = (k: string, n = 0) => k.split(" ").map((g) => { const c = g.split("|"); return c[Math.min(n, c.length - 1)]; }).join(" ");

test("batch 67 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch67Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  for (const [n, , a] of BATCH67.STORAGE) assert.ok(a.length >= 120 && a.length <= 500, n);
  for (const [k, a] of BATCH67.COOK_TIMES) assert.ok(a.length >= 120 && a.length <= 500, k[0]);
  assert.ok(!batch67Lines().split("\n").some((l) => /\bcook(ed|ing)\b/.test(l.split(" => ")[0])), "keys say cook");
});

test("every food's storage and cooking time answers two ways", () => {
  installPack(buildPack(""));
  for (const [n, alts, a] of BATCH67.STORAGE) twoWays([`how long does ${n} last`, `${n} shelf life`, `can you freeze ${alts.split(",")[0]}`, `how long does ${alts.split(",")[0]} keep in the fridge`], a, n);
  for (const [asks, a] of BATCH67.COOK_TIMES) twoWays([say(asks[0]), say(asks[0], 1), say(asks[1] ?? asks[0]), `how long to ${say(asks[0])}`], a, asks[0]);
});

test("the app's own food answers stay", () => {
  installPack(buildPack(""));
  assert.match(ask("how long can food sit out"), /2 hours/);
  assert.match(ask("safe internal temperature for chicken"), /165/);
  assert.match(ask("how long to boil potatoes"), /minutes/);
  assert.match(ask("how many tablespoons in a cup"), /16/);
});
