// Knowledge batch 3 on the server (Dec 24, 2026): animals, foods and dishes, jobs, and some science, history and
// sports questions, matched by their key words so "what's a capybara" and "what is a capybara" both work.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { ANIMALS, FOODS, JOBS, batch3Lines } from "../server/offlineAiPackBatch3";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const art = (x: string) => (/^[aeiou]/.test(x) ? "an" : "a");

test("well formed, with no repeated names", () => {
  for (const list of [ANIMALS, FOODS, JOBS]) { assert.equal(new Set(list.map((r) => r[0])).size, list.length); for (const r of list) assert.ok(r[2].length > 60, r[0]); }
  assert.ok(ANIMALS.length >= 80 && FOODS.length >= 80 && JOBS.length >= 60);
  assert.ok(batch3Lines().split("\n").every((l) => / => .{40,}/.test(l)));
});

test("every animal, food and job answers, asked more than one way", () => {
  installPack(buildPack(""));
  for (const [n, , a] of ANIMALS) { assert.equal(ask(`what's ${art(n)} ${n}`), a, n); assert.equal(ask(`what is ${art(n)} ${n}?`), a, n); }
  for (const [n, , a] of FOODS) { assert.equal(ask(`what is ${n}`), a, n); assert.equal(ask(`what's in ${n}`), a, n); }
  // "How do I become an astronaut" gets the fuller NASA requirements (qa3.ts), which say more about becoming one.
  for (const [n, , a] of JOBS) { assert.equal(ask(`what does ${art(n)} ${n} do`), a, n); const b = ask(`how do I become ${art(n)} ${n}`); assert.ok(b === a || (n === "astronaut" && /To become a NASA astronaut/.test(b)), n); }
  assert.match(ask("what's an orca"), /largest member of the dolphin family/);
  assert.match(ask("what's a killer whale"), /largest member of the dolphin family/);
});

test("science, history and sports answers, and ordinary questions aren't taken over", () => {
  installPack(buildPack(""));
  assert.match(ask("what's a vaccine"), /trains your immune system/);
  assert.match(ask("what was the boston tea party"), /December 16, 1773/);
  assert.match(ask("what is a birdie in golf"), /one under par/);
  assert.match(ask("how many points is a touchdown"), /6/);
  assert.doesNotMatch(ask("what time is it"), /dolphin|immune|dish/);
  assert.doesNotMatch(ask("remind me to call the plumber tomorrow"), /installs and repairs pipes/);
});
