// Knowledge batch 47 on the server (Dec 25, 2026): scientists, mathematicians, thinkers and writers from history.
// Every entry answers "who was" and "tell me about", and the app's own people, inventors and book answers still win.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH47, batch47Lines } from "../server/offlineAiPackBatch47";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;

test("batch 47 rows are well formed and in the pack", () => {
  const pack = buildPack("");
  assert.ok(BATCH47.THINKERS.length >= 35);
  for (const line of batch47Lines().split("\n")) assert.ok(pack.qa.includes(line), line.slice(0, 40));
  for (const [name, , a] of BATCH47.THINKERS) {
    assert.ok(name && a.length >= 120 && a.length <= 500, name);
    assert.match(a, /\d{2,4}|century/, `${name} has dates`);
  }
});

test("every batch 47 person answers two ways", () => {
  installPack(buildPack(""));
  for (const [name, , a] of BATCH47.THINKERS) {
    assert.equal(ask(`who was ${name}`), a, name);
    assert.equal(ask(`tell me about ${name}`), a, name);
  }
  assert.match(ask("who was hooke"), /cells/);
  assert.match(ask("who is emerson"), /Self-Reliance/);
});

test("the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.match(ask("who invented calculus"), /Newton and Gottfried Leibniz/);
  assert.match(ask("who wrote walden"), /Thoreau/);
  assert.match(ask("who was isaac newton"), /gravity/);
  assert.match(ask("who is whitney houston"), /singer/);
});
