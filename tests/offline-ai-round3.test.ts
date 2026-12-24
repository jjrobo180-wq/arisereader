// Arise Offline AI, round 3 (Dec 24, 2026): understands more wording, holds longer conversations, more to-do commands,
// thinks questions through (comparisons, how long ago, ages, distances, time zones), and 19 languages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { offlineAnswer, knowledgeCount } from "../shared/offlineAi";
import { normalize, amountIn } from "../shared/offlineAi/logic";

const now = new Date("2026-12-24T15:00:00Z");
const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now, history: [] }).reply;
function convo(qs: string[]) {
  const history: any[] = [];
  return qs.map((q) => { const r = offlineAnswer(q, { pic, now, history }); history.push({ q, a: r.reply, kind: r.actions.length ? "action" : r.kind, at: now.getTime() }); return r.reply; });
}

test("understands texting shorthand and extra words", () => {
  assert.equal(normalize("wut is the capitol of france"), "what is the capitol of france");
  assert.equal(normalize("can u tell me how tall everest is pls"), "how tall everest is");
  assert.equal(normalize("alright"), "alright");
  assert.equal(normalize("3/4 as a decimal"), "3/4 as a decimal");
  assert.match(ask("wut is the capitol of france"), /Paris/);
  assert.match(ask("yo whats the capital of peru"), /Lima/);
  assert.match(ask("3/4 as a decimal"), /0\.75/);
});

test("thinks it through: comparisons, how long ago, ages", () => {
  assert.match(ask("which is bigger, france or spain"), /^France is bigger/);
  assert.match(ask("is everest taller than k2"), /^Yes: Everest is taller/);
  assert.match(ask("texas or california, which has more people"), /^California has more people/);
  assert.match(ask("which is heavier, gold or silver"), /^Gold is heavier/);
  assert.match(ask("is mars farther than jupiter"), /^No: Jupiter is farther/);
  assert.match(ask("which came first, the telephone or the light bulb"), /^The telephone came first, by 3 years/);
  assert.match(ask("who was born first, einstein or curie"), /^Marie Curie was born first, 12 years before Albert Einstein/);
  assert.match(ask("how long ago did the titanic sink"), /About 114 years ago \(1912\)/);
  assert.match(ask("how old is taylor swift"), /born in 1989, so 36 or 37/);
  assert.match(ask("when did lincoln die"), /died in 1865/);
  assert.match(ask("how old was einstein when he died"), /at about 76/);
  assert.match(ask("is paul mccartney still alive"), /alive, born in 1942/);
  assert.match(ask("who was president in 1950"), /Truman/);
  assert.match(ask("what party was lincoln"), /Republican/);
  assert.equal(amountIn("covers about 643,801 km² (about 248,573 square miles)")?.v, 643801);
});

test("cities: distances, time and time zones", () => {
  assert.match(ask("how far is paris from tokyo"), /about 6,0\d0 miles/);
  assert.match(ask("what time zone is chicago in"), /UTC−6, and UTC−5 during daylight saving/);
  assert.match(ask("what time is it in tokyo"), /^It's 12:00 AM on Friday in Tokyo/); // 15:00 UTC is midnight in Tokyo
  assert.match(ask("time difference between london and new york"), /London is 5 hours ahead of New York/);
});

test("holds a longer conversation", () => {
  const r = convo(["tell me about japan", "how many people live there", "what's its currency", "say that again", "in simple words", "is that true"]);
  assert.match(r[0], /Tokyo/);
  assert.match(r[1], /123 million/);
  assert.match(r[2], /yen/);
  assert.match(r[3], /yen/);
  assert.match(r[4], /yen/);
  assert.match(r[5], /^Yep|^Yes/);
  assert.match(ask("tell me about the sun"), /star at the center of our solar system/);
  assert.equal(offlineAnswer("tell me about the sun", { pic, now }).actions.length, 0, "not a to-do due Sunday");
});

test("19 languages, both ways", () => {
  assert.match(ask("how do you say water in japanese"), /水 \(mizu\)/);
  assert.match(ask("how do you say thank you in chinese"), /谢谢/);
  assert.match(ask("what is cat in korean"), /고양이/);
  assert.match(ask("how do you say i love you in russian"), /я тебя люблю/);
  assert.match(ask("how do you say good morning in arabic"), /صباح الخير/);
  assert.match(ask("how do you say friend in hindi"), /दोस्त/);
  assert.match(ask("how do you say thank you in dutch"), /dank je/);
  assert.match(ask("what is water in swahili"), /maji/);
  assert.match(ask("how do you say i love you in greek"), /σ' αγαπώ/);
  assert.match(ask("what does asante mean"), /Swahili for "thank you"/);
  assert.match(ask("what does arigato mean"), /Japanese for "thank you"/);
  assert.match(ask("what does спасибо mean"), /Russian/);
});

test("more to-do commands", () => {
  const p = { refs: {}, more: {}, text: "To-dos (2 open):\n- [t1] Buy milk · due 2026-12-24\n- [t2] Finish the report · due 2026-12-25 14:00" } as any;
  const act = (q: string) => offlineAnswer(q, { pic: p, now }).actions;
  assert.deepEqual(act("add a note to finish the report: use the new numbers"), [{ type: "update_task", ref: "t2", notes: "Use the new numbers" }]);
  assert.deepEqual(act("remove the due date from buy milk"), [{ type: "update_task", ref: "t1", due: "", time: "" }]);
  assert.deepEqual(act("flag the report"), [{ type: "update_task", ref: "t2", priority: "high" }]);
  assert.deepEqual(act("the report is due monday"), [{ type: "update_task", ref: "t2", due: "2026-12-28" }]);
});

test("about 1.5 times the knowledge, plus what it can work out", () => {
  const k = knowledgeCount();
  assert.ok(k.total >= 59000, `only ${k.total}`);
  assert.ok((k.workedOut ?? 0) >= 15000);
});
