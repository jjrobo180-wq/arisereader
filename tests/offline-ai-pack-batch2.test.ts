// Knowledge batch 2 on the server (Dec 24, 2026): lists for jokes, riddles, fun facts, trivia, games, advice, quotes
// and compliments, plus everyday how-tos the app didn't already answer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { PACK_SETS } from "../server/offlineAiPackSets";
import { howToLines } from "../server/offlineAiPackKnowledge";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_SET_NAMES, PACK_SMALL_CHARS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;

test("every list is well formed, with no repeats", () => {
  for (const [k, v] of Object.entries(PACK_SETS)) {
    assert.ok((PACK_SET_NAMES as readonly string[]).includes(k), k);
    assert.equal(new Set(v).size, v.length, `${k} has repeats`);
  }
  for (const t of PACK_SETS.trivia) { const p = t.split("|"); assert.equal(p.length, 5, t); assert.equal(new Set(p.slice(1)).size, 4, `choices repeat: ${t}`); }
  for (const r of PACK_SETS.riddles) assert.equal(r.split("|").length, 2, r);
  for (const w of PACK_SETS.words) assert.match(w, /^[a-z]{4,12}$/, w);
  assert.ok(PACK_SETS.jokes.length >= 90 && PACK_SETS.trivia.length >= 90 && PACK_SETS.facts.length >= 70);
});

test("the lists go only to builds with database storage", () => {
  const whole = buildPack(""), small = buildPack("", PACK_SMALL_CHARS);
  assert.equal(whole.sets?.trivia?.length, PACK_SETS.trivia.length);
  assert.equal(small.sets, undefined);
  assert.notEqual(whole.version, small.version);
});

test("the how-tos are new to the app, and it answers them once the pack is in", () => {
  const lines = howToLines().split("\n");
  assert.ok(lines.length >= 20);
  installPack(buildPack(""));
  for (const l of lines) {
    const ask = l.split(" => ")[0].split(" ; ")[0];
    assert.equal(offlineAnswer(ask, { pic, now: new Date(), history: [] }).reply, l.split(" => ")[1], ask);
  }
});
