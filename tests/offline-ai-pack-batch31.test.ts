// Knowledge batch 31 on the server (Dec 25, 2026): everyday life how-tos and conversation Ari had no reply for.
// Every line answers at least two ways, and the app's own replies (moods, habits, goals, games, chat) still win.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { HOWTO3_LINES, CHAT3_LINES, batch31Lines } from "../server/offlineAiPackBatch31";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;
// A key asked the way people say it: "how to ..." for a how-to, as it is for conversation.
const said = (key: string, chat: boolean) => { const q = key.split(" ").map((g) => g.split("|")[0]).join(" "); return chat ? q : `how to ${q}`; };

test("batch 31 lines are well formed, in the pack, and the right length", () => {
  const pack = buildPack("");
  const all = [...HOWTO3_LINES(), ...CHAT3_LINES()];
  assert.ok(all.length >= 45);
  for (const line of batch31Lines().split("\n")) assert.ok(pack.qa.includes(line), line.slice(0, 40));
  for (const { keys, answer } of all) {
    assert.ok(keys.length >= 1 && keys.every((k) => k.trim().split(" ").length >= 2 || /^[a-z]{7,}$/.test(k.trim())), keys.join(" ; "));
    assert.ok(answer.length >= 90 && answer.length <= 500, answer.slice(0, 40));
    assert.doesNotMatch(answer, /\b\d+ ?mg\b/, "no doses");
  }
});

test("every batch 31 line answers at least two ways", () => {
  installPack(buildPack(""));
  for (const { keys, answer } of HOWTO3_LINES()) {
    const asks = [...keys.map((k) => said(k, false)), `how do i ${said(keys[0], true)}`];
    assert.ok(asks.filter((q) => ask(q) === answer).length >= 2, keys[0]);
  }
  for (const { keys, answer } of CHAT3_LINES()) {
    const asks = [...keys.map((k) => said(k, true)), `${said(keys[0], true)}?`, `hey ${said(keys[0], true)}`];
    assert.ok(asks.filter((q) => ask(q) === answer).length >= 2, keys[0]);
  }
  assert.match(ask("how do i stop overthinking"), /worry down/);
  assert.match(ask("how can i be more confident"), /small promises/);
  assert.match(ask("what should i name my dog"), /Luna/);
  assert.match(ask("it's my birthday"), /Happy birthday/);
  assert.match(ask("how do i get rid of stretch marks"), /dermatologist/);
});

test("the app's own replies keep working", () => {
  installPack(buildPack(""));
  assert.match(ask("i want to die"), /not have to go through it alone|don't have to go through it alone/);
  for (const q of ["i'm sad", "i'm stressed", "remind me to journal tonight", "add tea to my shopping list"]) assert.equal(at(q).kind, "action", q);
  assert.equal(at("im bored").kind, "chat");
  // A whole story now (shared/offlineAi/create.ts), not the one-line one.
  assert.match(ask("tell me a story"), /The end\.$/);
  assert.match(ask("lets play hangman"), /Hangman/);
  for (const q of ["what is a good deal", "do you hate mondays", "how do you get there"]) assert.doesNotMatch(ask(q), /grief|letting you down|I'm here/, q);
});
