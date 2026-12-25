// Batch 10 on the server (Dec 25, 2026): more jokes, riddles, fun facts, trivia, would-you-rathers, game words, tips,
// quotes and compliments, joined to the first lists with repeats left out.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { PACK_SETS } from "../server/offlineAiPackSets";
import { MORE_SETS } from "../server/offlineAiPackSets2";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const key = (name: string, x: string) => (name === "riddles" || name === "trivia" ? x.split("|")[0] : x).toLowerCase().replace(/[^a-z0-9]+/g, "");

test("the lists grew, with no item twice and every line in its list's format", () => {
  assert.ok(PACK_SETS.jokes.length >= 170 && PACK_SETS.riddles.length >= 70 && PACK_SETS.facts.length >= 130 && PACK_SETS.trivia.length >= 150);
  assert.ok(PACK_SETS.wyr.length >= 70 && PACK_SETS.words.length >= 300 && PACK_SETS.advice.length >= 110 && PACK_SETS.quotes.length >= 55 && PACK_SETS.compliments.length >= 35);
  for (const [name, list] of Object.entries(PACK_SETS)) {
    const keys = list.map((x) => key(name, x));
    assert.equal(new Set(keys).size, keys.length, `${name} has a repeat`);
    for (const x of list) assert.ok(x.length > 0 && x.length <= 600, `${name}: ${x}`);
  }
  for (const t of PACK_SETS.trivia) { const p = t.split("|"); assert.equal(p.length, 5, t); assert.equal(new Set(p.slice(1)).size, 4, `choices repeat: ${t}`); }
  for (const r of PACK_SETS.riddles) assert.equal(r.split("|").length, 2, r);
  for (const w of PACK_SETS.words) assert.match(w, /^[a-z]{4,12}$/, w);
  for (const q of PACK_SETS.quotes) assert.match(q, /^".+" — .+/, q);
  for (const w of MORE_SETS.wyr) assert.match(w, /^Would you rather .+ or .+\?$/, w);
});

test("the new items reach phones and Ari uses them", () => {
  const whole = buildPack("");
  assert.equal(whole.sets?.jokes?.length, PACK_SETS.jokes.length);
  assert.ok(whole.sets?.trivia?.includes(MORE_SETS.trivia[0]));
  installPack(whole);
  const seen = new Set<string>();
  for (let i = 0; i < 60; i++) seen.add(ask("tell me a joke").replace(/ Want another.*$/, ""));
  assert.ok([...seen].some((j) => MORE_SETS.jokes.some((m) => j.includes(m))), "a new joke came up in 60 tries");
});
