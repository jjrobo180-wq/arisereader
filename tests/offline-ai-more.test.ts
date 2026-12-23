// Arise Offline AI, more of it (the owner, Dec 23, 2026: "tons more knowledge, able to recognize misspelling and
// different ways to say things, more productivity commands, history … from 130 facts to thousands … accurate,
// up to date … the most popular searched or AI-asked things with the correct answers").
import { test } from "node:test";
import assert from "node:assert/strict";
import { offlineAnswer, knowledgeCount, fixTyping, allFacts } from "../shared/offlineAi";

const now = new Date("2026-12-23T10:00:00");
const empty = { text: "", refs: {}, more: {} } as any;
const ask = (q: string, pic = empty, app?: any) => offlineAnswer(q, { pic, app, now });
const says = (q: string, ...want: RegExp[]) => { const r = ask(q); assert.equal(r.confident, true, `${q} → ${r.reply}`); for (const w of want) assert.match(r.reply, w, q); };

test("misspellings and shortcuts are understood", () => {
  assert.equal(fixTyping("remidn me to call mom tomorow at 3"), "remind me to call mom tomorrow at 3");
  assert.equal(fixTyping("dentist appt on fri at 2"), "dentist appointment on friday at 2");
  assert.equal(fixTyping("whats on my calender tmrw"), "what's on my calendar tomorrow");
  // Names and short words are left alone.
  assert.equal(fixTyping("Call Sara about the code"), "Call Sara about the code");
  assert.equal(fixTyping("what is the speed of light", () => false), "what is the speed of light");
  const t = ask("remidn me to call the dentist tomorow at 3").actions[0] as any;
  assert.deepEqual([t.type, t.title, t.due, t.time], ["add_task", "Call the dentist", "2026-12-24", "15:00"]);
  says("what is the capitol of austrailia", /Canberra/);
  says("who was einstien", /relativity/);
  says("how do you spell neccessary", /necessary/, /N-E-C-E-S-S-A-R-Y/);
  says("what is photosinthesis", /plants/);
});

test("new things it can do in the app", () => {
  const pic = { text: "Food today:\n- [food1] lunch: Cheese pizza 285 kcal", refs: { food1: { kind: "food", id: "f1" }, "$1": { kind: "item", id: "groc", key: "budget" }, "$2": { kind: "item", id: "dine", key: "budget" }, "$3": { kind: "item", id: "other", key: "budget" } },
    more: { money: 'Budget categories (key "budget"):\n[$1] {"name":"Groceries","limit":500}\n[$2] {"name":"Dining out","limit":200}\n[$3] {"name":"Other","limit":100}\n\nBills (key "bills"):\n' } } as any;
  const spent = ask("spent $12.50 on lunch", pic).actions[0] as any;
  assert.deepEqual(spent, { type: "data_add", key: "expenses", item: { categoryId: "dine", amount: 12.5, date: "2026-12-23", note: "Lunch" } });
  assert.equal((ask("I paid 80 dollars at costco yesterday", pic).actions[0] as any).item.categoryId, "groc");
  assert.equal((ask("I paid 80 dollars at costco yesterday", pic).actions[0] as any).item.date, "2026-12-22");
  // Without a Budget it explains instead of guessing.
  assert.match(ask("spent $5 on coffee").reply, /Budget/);
  assert.equal(ask("add $20 to my savings goal", pic).actions.some((a: any) => a.key === "expenses"), false);
  assert.deepEqual(ask("remove the pizza from my food log", pic).actions, [{ type: "remove_food", ref: "food1" }]);
  assert.deepEqual(ask("I'm feeling stressed").actions, [{ type: "log_day", text: "I'm feeling stressed", mood: 2, date: "2026-12-23" }]);
  const list = ask("add to my to-do list: call mom, pay rent tomorrow and book flights").actions as any[];
  assert.deepEqual(list.map((a) => [a.title, a.due ?? ""]), [["Call mom", ""], ["Pay rent", "2026-12-24"], ["Book flights", ""]]);
  const app = { apps: [{ id: "pro-potty", label: "Potty Training" }], gallery: [], themes: [], theme: "x", night: false };
  assert.deepEqual(ask("she peed on the potty", empty, app).actions, [{ type: "app", app: "pro-potty", do: "log", args: { kind: "pee" } }]);
  assert.deepEqual(ask("start the potty timer for 20 minutes", empty, app).actions, [{ type: "app", app: "pro-potty", do: "start_timer", args: { minutes: 20 } }]);
  // Not a potty log: a car accident, or Potty Training not added.
  assert.equal(ask("I had an accident with my car", empty, app).actions.some((a: any) => a.app === "pro-potty"), false);
  assert.equal(ask("she peed on the potty").actions.length, 0);
});

test("knowledge: history, people, books, inventions, animals, words, math", () => {
  says("who was the 16th president", /Abraham Lincoln/);
  says("what number president was obama", /44th/);
  says("who invented the telephone", /Alexander Graham Bell/, /1876/);
  says("who wrote to kill a mockingbird", /Harper Lee/);
  says("who painted the mona lisa", /Leonardo da Vinci/, /Louvre/);
  says("when did the titanic sink", /April 15, 1912/);
  says("what year did we land on the moon", /July 20, 1969/);
  says("what is a group of crows called", /murder/);
  says("what's a baby kangaroo called", /joey/);
  says("what does nasa stand for", /National Aeronautics and Space Administration/);
  says("what does rizz mean", /charm/);
  says("how many calories in a banana", /105 calories/);
  says("2026 in roman numerals", /MMXXVI/);
  says("is 91 prime", /7 × 13/);
  says("3/4 as a decimal", /0\.75/);
  says("what language is spoken in brazil", /Portuguese/);
  says("what's the country code for the uk", /\+44/);
  says("when did hawaii become a state", /1959/, /50th/);
  says("how many ounces in a cup", /8 fluid ounces/);
  says("how do i screenshot on iphone", /side button and volume up/);
  says("who was the first woman in space", /Tereshkova/);
});

test("up to date: checked on the web in December 2026", () => {
  says("who is the president", /Donald Trump/, /47th/);
  says("who is the vice president", /JD Vance/);
  says("who is the prime minister of the uk", /Andy Burnham/);
  says("who is the prime minister of canada", /Mark Carney/);
  says("who won the super bowl", /Seattle Seahawks/, /29–13/);
  says("who won the world series", /Milwaukee Brewers/);
  says("who won the nba finals", /New York Knicks/);
  says("who won the stanley cup", /Carolina Hurricanes/);
  says("who won the world cup", /Spain/, /Argentina/);
  says("when is the next super bowl", /February 14, 2027/, /SoFi/);
  says("who is the fed chair", /Kevin Warsh/);
  says("who is apple's ceo", /John Ternus/);
  says("what's the newest iphone", /iPhone 18 Pro/);
  says("what's the deal with 6 7", /Doot Doot/);
  says("how do i spot a fake labubu", /9 teeth/);
  says("what's the minimum wage", /\$7\.25/);
});

test("thousands of answers, every one with something to say", () => {
  const c = knowledgeCount();
  assert.ok(c.total >= 4000, `only ${c.total}`);
  assert.ok(c.facts >= 1000, `only ${c.facts} facts`);
  for (const f of allFacts()) { assert.ok(f.a.trim().length > 3, f.k); assert.ok((f.g ?? [[f.k]]).every((g) => g.every((w) => w.length > 0)), f.k); }
  // Things it can't know offline say so instead of guessing.
  assert.match(ask("what's the weather today").reply, /can't check the weather offline/);
});
