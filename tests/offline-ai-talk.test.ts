// Arise Offline AI talks like a person and knows 3× more (the owner, Dec 23, 2026: "it should be able to sound
// normal and answer things and hold conversations also add more to its knowledge triple"; "I just said okay, not
// to add something").
import { test } from "node:test";
import assert from "node:assert/strict";
import { offlineAnswer, knowledgeCount } from "../shared/offlineAi";
import { agreedAppAction } from "../shared/lifeAssistant";
import { OFFLINE_HELP } from "../shared/offlineAi/brain";

const pic = { text: "", refs: {}, more: {} } as any;
const app = { apps: [{ id: "calendar", label: "Calendar" }, { id: "money", label: "Budget" }], gallery: [], themes: [], theme: "x", night: false } as any;
const now = new Date("2026-12-23T23:30:00");
type T = { q: string; a: string; kind: string; at: number };
function convo(lines: string[]) {
  const h: T[] = [], out: { reply: string; actions: unknown[]; extra: unknown }[] = [];
  for (const q of lines) {
    const r = offlineAnswer(q, { pic, app, now, history: h, name: "Jay" });
    out.push({ reply: r.reply, actions: r.actions, extra: agreedAppAction(q, h[h.length - 1]?.a ?? "", app, r.actions) });
    h.push({ q, a: r.reply, kind: r.actions.length ? "action" : r.kind, at: now.getTime() });
  }
  return out;
}

test("the owner's conversation: rizz, really?, what, okay", () => {
  const [rizz, really, what, okay] = convo(["What does rizz mean?", "Really?", "What", "Okay"]);
  assert.match(rizz.reply, /charm/);
  assert.match(really.reply, /^Yes, really\. .*charm/);
  assert.match(what.reply, /^I said: .*charm/);
  assert.equal(okay.reply.length < 60, true, okay.reply);
  assert.deepEqual([okay.actions, okay.extra], [[], null]);
});

test('"okay" after the help list never opens anything; a real offer still works', () => {
  const [, okay] = convo(["help", "Okay"]);
  assert.deepEqual([okay.actions, okay.extra], [[], null]);
  assert.equal(agreedAppAction("okay", OFFLINE_HELP, app, []), null);
  assert.deepEqual(agreedAppAction("sure", "Want me to open your Budget?", app, []), { type: "open_app", id: "money" });
  for (const q of ["ok", "okay", "k", "cool", "nice", "got it", "alright", "sounds good", "yes", "no", "lol", "wow", "thanks", "what", "huh", "really?"]) {
    const r = offlineAnswer(q, { pic, app, now, history: [] });
    assert.deepEqual(r.actions, [], q); assert.equal(r.confident, true, q); assert.doesNotMatch(r.reply, /Here's what I can do/, q);
  }
});

test("it holds a conversation and remembers what was just said", () => {
  const r = convo(["hi", "how are you", "good, you?", "what's the capital of france", "what about spain?", "and italy", "thanks", "tell me a joke", "yes", "bye"]);
  assert.match(r[0].reply, /^Good evening, Jay!/);
  assert.match(r[1].reply, /\?$/);
  assert.match(r[2].reply, /Glad|Love|Nice/);
  assert.match(r[4].reply, /Madrid/);
  assert.match(r[5].reply, /Rome/);
  assert.match(r[6].reply, /welcome|Anytime|Happy|problem|course/i);
  assert.match(r[7].reply, /\?/);
  assert.notEqual(r[8].reply, r[7].reply);
  assert.match(r[9].reply, /Bye|See you|Talk soon/);
  const p = convo(["who was abraham lincoln", "who was his vice president", "who was marie curie", "when did she die"]);
  assert.match(p[1].reply, /Hannibal Hamlin and Andrew Johnson/);
  assert.match(p[3].reply, /died in 1934/);
  const s = convo(["who won super bowl 2008", "what about 2016?"]);
  assert.match(s[0].reply, /New York Giants/); assert.match(s[1].reply, /Denver Broncos/);
});

test("it's kind when someone is struggling, and short when it doesn't know", () => {
  assert.match(offlineAnswer("i want to die", { pic, now }).reply, /988/);
  const r = offlineAnswer("what is the meaning of xylophonic grubbles", { pic, now });
  assert.equal(r.confident, false); assert.ok(r.reply.length < 140, r.reply); assert.match(r.reply, /Online/);
});

test("triple the knowledge: champions, cities, phrases, elements, countries, people, words, foods", () => {
  const says = (q: string, re: RegExp) => { const r = offlineAnswer(q, { pic, now }); assert.match(r.reply, re, `${q} → ${r.reply}`); };
  says("who won the 1986 world series", /New York Mets/);
  says("who won the 1998 nba finals", /Chicago Bulls/);
  says("who won the stanley cup in 2011", /Boston Bruins/);
  says("who won the 1966 world cup", /England/);
  says("where were the 1996 olympics", /Atlanta/);
  says("what's the population of chicago", /2,746,000/);
  says("state bird of texas", /mockingbird/);
  says("how do you say thank you in japanese", /arigatō/);
  says("chemical formula for baking soda", /NaHCO₃/);
  says("where is the taj mahal", /Agra/);
  says("where do the packers play", /Green Bay/);
  says("atomic mass of gold", /196\.97/);
  says("what group is sodium in", /group 1/);
  says("what is japan's internet domain", /\.jp/);
  says("what is the largest city in australia", /Sydney/);
  says("who was lincoln's vice president", /Hannibal Hamlin/);
  says("who was jane goodall", /chimpanzees/);
  says("another word for happy", /joyful/);
  says("what does stoic mean", /hardship/);
  says("how many calories in a slice of cheesecake", /400 calories/);
  says("how long do sloths live", /20 to 30 years/);
  says("who invented the air conditioner", /Willis Carrier/);
  says("who wrote the hunger games", /Suzanne Collins/);
  says("when was the berlin wall built", /August 13, 1961/);
  says("how do i get rid of hiccups", /holding your breath/);
  says("nato alphabet for q", /Quebec/);
  says("what zodiac sign is july 30", /Leo/);
  const c = knowledgeCount();
  assert.ok(c.total >= 3 * 4306, `only ${c.total}`);
});
