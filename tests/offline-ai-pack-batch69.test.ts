// Knowledge batch 69 on the server (Dec 25, 2026): foods that are safe or dangerous for dogs and cats (dangerous ones
// carry the ASPCA poison-control line), pet care and small pets, and everyday how-tos for cars, manners and travel.
// "Can dogs eat …" is taken by the app's animal diets, so these answer "is … safe for dogs", "can dogs have …" and
// the like. Every entry answers two ways, and the pack's earlier pet-safety answers (chocolate, grapes, lilies) stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH69, batch69Lines } from "../server/offlineAiPackBatch69";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);
const say = (k: string, n = 0) => k.split(" ").map((g) => { const c = g.split("|"); return c[Math.min(n, c.length - 1)]; }).join(" ");

test("batch 69 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch69Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  for (const [n, , a] of [...BATCH69.DOG_FOODS, ...BATCH69.CAT_FOODS]) assert.ok(a.length >= 120 && a.length <= 650 && !a.includes("!"), n);
  for (const [k, a] of [...BATCH69.PET_CARE, ...BATCH69.HOW_TOS]) assert.ok(a.length >= 120 && a.length <= 500, k[0]);
  // Every food marked dangerous tells people who to call.
  for (const n of ["xylitol", "onions", "macadamia nuts", "alcohol", "caffeine", "raw dough"]) assert.match(BATCH69.DOG_FOODS.find((r) => r[0] === n)![2], /Poison Control/);
});

test("every pet food, pet care question and how-to answers two ways", () => {
  installPack(buildPack(""));
  for (const [n, alts, a] of BATCH69.DOG_FOODS) twoWays([`is ${n} safe for dogs`, `can dogs have ${n}`, `are ${alts.split(",")[0]} bad for dogs`], a, n);
  for (const [n, alts, a] of BATCH69.CAT_FOODS) twoWays([`is ${n} safe for cats`, `can cats have ${n}`, `are ${alts.split(",")[0]} bad for cats`], a, n);
  // "dog eat grass" alone is read as a food to look up; questions about it reach the pack.
  const OTHER: Record<string, string[]> = { "dog eat grass": ["why does my dog eat grass", "why do dogs eat grass", "is it ok that my dog eats grass"] };
  for (const [asks, a] of [...BATCH69.PET_CARE, ...BATCH69.HOW_TOS]) twoWays(OTHER[asks[0]] ?? [say(asks[0]), say(asks[0], 1), say(asks[1] ?? asks[0]), `how to ${say(asks[0]).replace(/^how /, "")}`], a, asks[0]);
});

test("earlier pet-safety answers and everyday meanings stay", () => {
  installPack(buildPack(""));
  assert.match(ask("is chocolate toxic to dogs"), /toxic/);
  assert.match(ask("are grapes bad for dogs"), /kidney/);
  assert.match(ask("are lilies toxic to cats"), /lil/i);
  assert.match(ask("what are parallel lines"), /side by side/);
  assert.match(ask("what is garlic"), /cloves/);
  assert.match(ask("how much should i tip"), /15/);
});
