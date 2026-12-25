// Knowledge batch 48 on the server (Dec 25, 2026): artists, architects, composers, musicians and rulers from history.
// Every entry answers "who was" and "tell me about", and the app's own people, paintings and presidents still win.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH48, batch48Lines } from "../server/offlineAiPackBatch48";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;

test("batch 48 rows are well formed and in the pack", () => {
  const pack = buildPack("");
  assert.ok([...BATCH48.ARTISTS2, ...BATCH48.COMPOSERS2, ...BATCH48.RULERS].length >= 50);
  for (const line of batch48Lines().split("\n")) assert.ok(pack.qa.includes(line), line.slice(0, 40));
  for (const [name, , a] of [...BATCH48.ARTISTS2, ...BATCH48.COMPOSERS2, ...BATCH48.RULERS]) {
    assert.ok(name && a.length >= 120 && a.length <= 500, name);
    assert.match(a, /\d{2,4}|century/, `${name} has dates`);
  }
});

test("every batch 48 person answers two ways", () => {
  installPack(buildPack(""));
  for (const [name, , a] of [...BATCH48.ARTISTS2, ...BATCH48.COMPOSERS2, ...BATCH48.RULERS]) {
    assert.equal(ask(`who was ${name}`), a, name);
    assert.equal(ask(`tell me about ${name}`), a, name);
  }
  assert.match(ask("who painted the kiss"), /Klimt/);
  assert.match(ask("who was hannibal lecter"), /fictional/);
  assert.match(ask("who was hannibal"), /Carthage/);
});

test("the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.match(ask("who painted the great wave"), /Hokusai/);
  assert.match(ask("who was richard nixon"), /37th/);
  assert.match(ask("who was louis armstrong"), /Satchmo/);
});
