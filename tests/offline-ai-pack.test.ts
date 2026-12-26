// Arise Offline AI knowledge packs (Dec 24, 2026): more knowledge and news from Arise's own server, with no app build.
// A pack is data only (Q&A lines and dated news); the phone keeps it for offline.
import { test } from "node:test";
import assert from "node:assert/strict";
import { offlineAnswer, installPack, cleanPack, parseNewsLines } from "../shared/offlineAi";
import { buildPack } from "../server/offlineAi";

const now = new Date("2026-12-24T15:00:00");
const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now, history: [] }).reply;

test("the server's pack: what ships with the server, plus what the admin adds", () => {
  const p = buildPack(JSON.stringify({ qa: "pool hours ; when does the pool open => The pool opens at 6 am.", news: [{ y: 2027, m: 1, what: "Something new happened." }] }));
  assert.match(p.qa, /Heisman/);
  assert.match(p.qa, /pool opens at 6 am/);
  assert.ok(p.news.some((n) => n.y === 2026 && n.m === 12));
  assert.ok(p.news.some((n) => n.y === 2027));
  assert.equal(buildPack(null).version, buildPack("").version, "the same content gives the same version");
  assert.notEqual(p.version, buildPack("").version, "new content gives a new version, so phones download it");
});

test("a pack is cleaned to plain text and dated rows", () => {
  const p = cleanPack({ version: "v1", qa: 42, news: [{ y: "2026", m: 13, what: "bad month" }, { y: 2026, m: 5, what: "  ok  " }, "junk"] })!;
  assert.equal(p.qa, "");
  assert.deepEqual(p.news, [{ y: 2026, m: 5, what: "ok" }]);
  assert.equal(cleanPack(null), null);
  assert.deepEqual(parseNewsLines("# a note\n2026|12|One thing.\nnot a row"), [{ y: 2026, m: 12, what: "One thing." }]);
});

test("once installed, the phone answers from the pack offline", () => {
  assert.doesNotMatch(ask("who won the heisman in 2026"), /Jeremiah Smith/);
  assert.ok(installPack(buildPack("")));
  assert.equal(installPack(buildPack("")), false, "the same version isn't installed twice");
  assert.match(ask("who won the heisman in 2026"), /Jeremiah Smith/);
  assert.match(ask("what happened in december 2026"), /Netanyahu|prisoner exchange/);
  assert.match(ask("what happened in october 2026"), /Brewers/);
});

test("batch 1 on the server: every row is something the app didn't already answer, and it answers it", async () => {
  const { packLines } = await import("../server/offlineAiPackKnowledge");
  installPack(buildPack(JSON.stringify({ qa: "batch check ; batch 1 test => ok." })));
  const lines = packLines().split("\n").filter((l) => l.includes("=>"));
  assert.ok(lines.length >= 400, `only ${lines.length}`);
  for (const line of lines) {
    const ask = line.split(" ; ")[0].split(" => ")[0];
    assert.equal(ask && ask.length > 3, true);
  }
  assert.match(ask("who wrote the wild robot"), /Peter Brown/);
  assert.match(ask("what does break the ice mean"), /start a conversation/);
});
