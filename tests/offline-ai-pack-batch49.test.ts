// Knowledge batch 49 on the server (Dec 25, 2026): activists, explorers, inventors and founders, cartoonists and sports legends.
// Every entry answers "who was" and "tell me about", and the app's own people, paintings and presidents still win.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH49, batch49Lines } from "../server/offlineAiPackBatch49";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;

test("batch 49 rows are well formed and in the pack", () => {
  const pack = buildPack("");
  assert.ok(BATCH49.CHANGEMAKERS.length >= 30);
  for (const line of batch49Lines().split("\n")) assert.ok(pack.qa.includes(line), line.slice(0, 40));
  for (const [name, , a] of BATCH49.CHANGEMAKERS) {
    assert.ok(name && a.length >= 120 && a.length <= 500, name);
    assert.match(a, /\d{2,4}|century/, `${name} has dates`);
  }
});

test("every batch 49 person answers two ways", () => {
  installPack(buildPack(""));
  for (const [name, , a] of BATCH49.CHANGEMAKERS) {
    assert.equal(ask(`who was ${name}`), a, name);
    assert.equal(ask(`tell me about ${name}`), a, name);
  }
  assert.match(ask("who was the first to break the sound barrier"), /Yeager/);
  assert.match(ask("who was stan lee"), /Marvel/);
  assert.match(ask("who created snoopy"), /Schulz/);
});

test("the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.match(ask("who was lewis carroll"), /Dodgson/);
  assert.match(ask("who founded walmart"), /1962/);
  assert.match(ask("who was paul revere"), /midnight ride/);
});
