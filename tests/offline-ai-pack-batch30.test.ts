// Knowledge batch 30 on the server (Dec 25, 2026): famous books and plays, art and architecture styles,
// and regions of countries.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH30, batch30Lines } from "../server/offlineAiPackBatch30";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;

test("batch 30 lines are well formed, answers are a good length, names aren't repeated", () => {
  for (const l of batch30Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
  const seen = new Set<string>();
  for (const [name, alts, a] of [...BATCH30.BOOKS, ...BATCH30.ART_PLACES]) {
    assert.ok(a.length >= 120 && a.length <= 500, name);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) { assert.ok(!seen.has(n), n); seen.add(n); }
  }
});

test("every batch 30 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  // The app's own book table answers "explain" for a few titles with who wrote them; "what is it about" still works.
  const BOOK_TABLE = new Set(["odyssey", "iliad", "hamlet", "macbeth", "the hobbit", "the outsiders", "the giver"]);
  for (const [name, , a] of [...BATCH30.BOOKS, ...BATCH30.ART_PLACES]) {
    assert.equal(ask(`what is ${name}`), a, name);
    assert.equal(ask(BOOK_TABLE.has(name) ? `what is ${name} about` : `explain ${name}`), a, name);
  }
  assert.match(ask("summarize moby dick"), /Ahab/);
  assert.match(ask("who wrote the great gatsby"), /Fitzgerald/);
  assert.match(ask("what is a honda odyssey"), /minivan/);
  assert.match(ask("tell me about england"), /United Kingdom/);
});

test("commands and the app's own answers keep working", () => {
  installPack(buildPack(""));
  for (const q of ["remind me to read the giver tonight", "add little women to my shopping list"]) assert.equal(at(q).kind, "action", q);
  assert.match(ask("who wrote 1984"), /Orwell/);
  assert.match(ask("what is the capital of quebec"), /Quebec City/);
  assert.match(ask("who was shakespeare"), /playwright/);
});
