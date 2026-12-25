// Knowledge batch 41 on the server (Dec 25, 2026): money and economics words, programming and computer words, music theory,
// and art and photography terms.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH41, batch41Lines } from "../server/offlineAiPackBatch41";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;

test("batch 41 lines are well formed, answers are a good length, names aren't repeated", () => {
  for (const l of batch41Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
  const seen = new Set<string>();
  for (const [name, alts, a] of [...BATCH41.MONEY3, ...BATCH41.CODE3, ...BATCH41.MUSIC_THEORY, ...BATCH41.ART_PHOTO]) {
    assert.ok(a.length >= 120 && a.length <= 500, name);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) { assert.ok(!seen.has(n), n); seen.add(n); }
  }
});

test("every batch 41 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  // The app's inventions table answers "explain photography" and "tell me about photography" with who invented the camera.
  const OTHER: Record<string, [string, string]> = { photography: ["what is photography", "how does photography work"] };
  for (const [name, , a] of [...BATCH41.MONEY3, ...BATCH41.CODE3, ...BATCH41.MUSIC_THEORY, ...BATCH41.ART_PHOTO]) {
    const [one, two] = OTHER[name] ?? [`what is ${name}`, `explain ${name}`];
    assert.equal(ask(one), a, name);
    assert.equal(ask(two), a, name);
  }
  assert.match(ask("what is a pitch deck"), /investors/);
  assert.match(ask("what is a flat in music"), /half step/);
  assert.match(ask("throwing shade meaning"), /subtle insult/);
  assert.match(ask("what is the dow"), /30 large/);
});

test("commands and the app's own answers keep working", () => {
  installPack(buildPack(""));
  for (const q of ["remind me to practice piano", "add oil paint to my shopping list"]) assert.equal(at(q).kind, "action", q);
  assert.match(ask("what is a flat tire"), /lug nuts/);
  assert.match(ask("what is a sharp knife"), /doesn't slip/);
  assert.match(ask("describe 401k"), /retirement/);
  assert.match(ask("what is ceramics"), /clay/);
});
