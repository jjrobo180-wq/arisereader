// Offline Ari, closer to a real AI (Dec 25, 2026): the wrong answers found in probes fixed, follow-ups about "it" and
// "they", two questions in one, the closest known fact when nothing matches exactly, poems and stories, more message
// templates, everyday sums said in words, and knowledge batches 93 to 96.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH93, batch93Lines } from "../server/offlineAiPackBatch93";
import { BATCH94, batch94Lines } from "../server/offlineAiPackBatch94";
import { BATCH95, batch95Lines } from "../server/offlineAiPackBatch95";
import { BATCH96, batch96Lines } from "../server/offlineAiPackBatch96";
import { offlineAnswer, installPack, relatedFacts } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const now = new Date("2026-12-24T12:00:00");
const at = (q: string, history: any[] = []) => offlineAnswer(q, { pic, now, history });
const ask = (q: string) => at(q).reply;
/** A conversation: each answer, with the turns before it as history. */
const talk = (qs: string[]) => { const h: any[] = []; return qs.map((q) => { const r = at(q, h); h.push({ q, a: r.reply, kind: r.kind, at: 0 }); return r.reply; }); };

test("the wrong answers found earlier are fixed", () => {
  installPack(buildPack(""));
  assert.match(ask("how long to cook chicken"), /minutes/);
  assert.doesNotMatch(ask("how long to cook chicken"), /Size of the chicken/);
  assert.match(ask("can dogs eat grapes"), /grapes and raisins/);
  assert.match(ask("can dogs eat chocolate"), /toxic|dangerous/);
  assert.match(ask("what do dogs eat"), /Dogs eat/);
  assert.match(ask("how big is a lion"), /Size of the lion/);
  assert.doesNotMatch(ask("what does free mean"), /calendar/);
  assert.doesNotMatch(ask("free things to do"), /calendar/);
  assert.match(ask("what is christmas"), /birth of Jesus/);
  assert.match(ask("when is christmas"), /December 25, 2026/);
  assert.match(ask("days until christmas"), /day/);
  assert.match(ask("what is voltage"), /volts/);
  assert.doesNotMatch(ask("what is voltage"), /Diclofenac/);
  assert.match(ask("what is a moraine"), /glacier/);
  assert.match(ask("where is ireland"), /Ireland is a country in Europe/);
  assert.match(ask("what is a 401k"), /retirement/);
  assert.match(ask("who was martin luther king jr"), /civil rights/);
  assert.match(ask("who was martin luther"), /German monk/);
});

test("typos are still fixed, by a letter or two, and real words aren't 'fixed' into others", () => {
  installPack(buildPack(""));
  assert.match(ask("how do i get my cat to stop scratching furniture"), /scratching post/);
  assert.match(ask("what is photosinthesis"), /Photosynthesis/);
  assert.match(ask("who was abraham lincon"), /Lincoln/);
  assert.match(ask("what is migrane"), /Migraine/);
  assert.match(ask("whats the population of japn"), /Japan/);
  assert.match(ask("capitol of frnace"), /Paris/);
  assert.match(ask("what is ibuprophen"), /Ibuprofen/);
});

test("general questions aren't read as their own lists, and questions aren't logged", () => {
  installPack(buildPack(""));
  assert.match(ask("how much protein do i need"), /per kilogram/);
  assert.match(ask("what are some good habits"), /glass of water/);
  assert.match(ask("how do i set goals"), /SMART/);
  assert.match(ask("how do i make a to do list"), /top 3/);
  assert.equal(at("what is yoga").kind, "answer");
  assert.match(ask("benefits of yoga"), /ancient India/);
  assert.match(ask("when do babies start walking"), /9 and 12 months/);
  assert.doesNotMatch(ask("how much should a newborn eat"), /calories/);
  // Their own things still work.
  assert.match(ask("what's on my calendar"), /calendar/i);
  assert.equal(at("yoga").kind, "action");
});

test("feelings get a word back as well as the check-in", () => {
  installPack(buildPack(""));
  const sad = at("i'm sad");
  assert.equal(sad.actions[0]?.type, "log_day");
  assert.match(sad.reply, /sorry you're feeling down/);
  assert.match(ask("i'm stressed"), /slow breaths/);
  assert.match(ask("i feel great"), /Love to hear that/);
});

test("follow-ups about it, they, he and which one", () => {
  installPack(buildPack(""));
  const eiffel = talk(["tell me about the eiffel tower", "how tall is it"]);
  assert.match(eiffel[1], /330 m/);
  const dolphin = talk(["what is a dolphin", "what do they eat", "where do they live"]);
  assert.match(dolphin[1], /fish/);
  assert.match(dolphin[2], /oceans/);
  assert.match(talk(["how tall is mount everest", "what about k2", "which is taller"])[2], /Mount Everest is taller/);
  assert.match(talk(["who is lebron james", "how old is he"])[1], /41 or 42/);
  assert.match(talk(["what's 15% of 80", "and 20%?"])[1], /20% of 80 is 16/);
  assert.match(talk(["what is photosynthesis", "why is it important"])[1], /Photosynthesis/);
  // "it" in an everyday question isn't the last thing talked about.
  assert.match(talk(["tell me about the eiffel tower", "what time is it"])[1], /12:00/);
});

test("two questions in one get both answers, and names with 'and' stay one thing", () => {
  installPack(buildPack(""));
  const both = ask("what is the capital of france and germany");
  assert.match(both, /Paris/);
  assert.match(both, /Berlin/);
  const tall = ask("how tall is everest and k2");
  assert.match(tall, /Everest/);
  assert.match(tall, /K2/);
  const inv = ask("who invented the telephone and the light bulb");
  assert.match(inv, /Bell/);
  assert.match(inv, /Edison/);
  assert.equal((ask("what is a last will and testament").match(/last will and testament/g) ?? []).length, 1);
  assert.doesNotMatch(ask("what is the difference between weather and climate"), /\n\n.*\n\n/);
});

test("the closest known fact, said as that, and never off the point", () => {
  installPack(buildPack(""));
  const r = at("how are mountains formed");
  assert.equal(r.confident, false);
  assert.equal(r.kind, "help");
  assert.match(r.reply, /^I don't have an exact answer to that offline\. Here's the closest thing I know:\n\nMost mountains form/);
  assert.doesNotMatch(ask("whats in the cabinet"), /Secretaries/);
  for (const q of ["is it ok to skip a stone", "date night", "best exercises for beginners"]) assert.doesNotMatch(ask(q), /Poker|Starry Night/, q);
  assert.deepEqual(relatedFacts("cabinet", 1, true), []);
});

test("what a holiday is, and when it is next", () => {
  installPack(buildPack(""));
  const easter = ask("what is easter");
  assert.match(easter, /resurrection/);
  assert.match(easter, /Easter is Sunday, March 28, 2027/);
  assert.match(ask("when is valentine's day"), /February 14, 2027/);
  assert.match(ask("what is valentine's day"), /Saint Valentine/);
  assert.match(ask("what is thanksgiving"), /1621/);
});

test("poems and stories, about what they asked for", () => {
  installPack(buildPack(""));
  assert.match(ask("write a poem about my mom"), /^\*\*A poem for Mom\*\*/);
  assert.match(ask("write a short poem about the Eiffel Tower"), /^\*\*A poem about the Eiffel Tower\*\*\n\nSome days I think of the Eiffel Tower/);
  assert.match(ask("write a haiku about rain"), /Rain taps the window/);
  assert.match(ask("tell me a story about a brave turtle"), /^\*\*The Brave Little Turtle\*\*/);
  assert.match(ask("write a story about a dragon"), /Ember/);
  assert.match(ask("tell me a story about a pizza"), /because of pizza\. The end\.$/);
  for (const q of ["write a poem", "tell me a story", "tell me a bedtime story", "write me a funny poem"]) assert.equal(at(q).kind, "write", q);
});

test("more messages to write", () => {
  installPack(buildPack(""));
  assert.match(ask("write an email to my boss asking for a day off"), /^\*\*Time-off request\*\*/);
  assert.match(ask("write an email asking for a raise"), /^\*\*Asking for a raise\*\*/);
  assert.match(ask("write a thank you email after my interview"), /^\*\*Thank-you after an interview\*\*/);
  assert.match(ask("write a letter to my landlord about a leak"), /^\*\*Repair request\*\*/);
  assert.match(ask("write an invitation to my birthday party on saturday"), /come to my birthday party on Saturday/);
  assert.match(ask("write a christmas card message to grandma"), /^\*\*Holiday message\*\*\n\nDear Grandma/);
  assert.match(ask("write a thank you note to my neighbor"), /^\*\*Thank-you note\*\*/);
});

test("batches 93 to 96 are in the pack and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of `${batch93Lines()}\n${batch94Lines()}\n${batch95Lines()}\n${batch96Lines()}`.split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars, line.slice(0, 60)); }
});

test("every everyday entry answers at least two ways", () => {
  installPack(buildPack(""));
  for (const [, a, qs] of [...BATCH93.EVERYDAY, ...BATCH94.EVERYDAY2, ...BATCH94.COOK_WITH, ...BATCH95.EVERYDAY3, ...BATCH96.EVERYDAY4, ...BATCH96.FOUNDERS]) {
    const ok = qs.filter((q) => ask(q).startsWith(a));
    assert.ok(ok.length >= 2, `${a.slice(0, 40)}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 40)}`).join(" | ")}`);
  }
});

test("every state's size and place, and every country's neighbors", () => {
  installPack(buildPack(""));
  for (const [n] of BATCH93.STATES) {
    const s = n.replace(/ state$/, ""), k = n.toLowerCase();
    assert.ok([`how big is ${k}`, `what is the area of ${k}`, `how many square miles is ${k}`].filter((q) => ask(q).startsWith(`${s} covers`)).length >= 2, `size ${k}`);
    assert.ok([`where is ${k}`, `where is ${k} located`, `what region is ${k} in`].filter((q) => ask(q).startsWith(`${s} is a US state`)).length >= 2, `where ${k}`);
  }
  assert.match(ask("how big is texas"), /268,596 square miles .* the 2nd-largest/);
  assert.match(ask("how big is rhode island"), /the smallest/);
  for (const [n] of BATCH93.BORDERS) {
    const k = n.toLowerCase();
    assert.ok([`what countries border ${k}`, `what are the neighbors of ${k}`, `which countries are next to ${k}`].filter((q) => /borders/.test(ask(q)) && ask(q).includes(n)).length >= 2, `borders ${k}`);
  }
  assert.match(ask("what countries border germany"), /nine countries/);
  assert.match(ask("where is georgia"), /Tbilisi.*Atlanta/);
});

test("answers that were right stay right", () => {
  installPack(buildPack(""));
  assert.match(ask("who is the president of the united states"), /Trump/);
  assert.match(ask("what is the capital of canada"), /Ottawa/);
  assert.match(ask("how many ounces in a cup"), /8 fluid ounces/);
  assert.match(ask("convert 100 f to c"), /37\.8°C/);
  assert.match(ask("what is 15% of 80"), /12/);
  assert.match(ask("who invented the telephone"), /Bell, 1876/);
  assert.match(ask("how tall is the eiffel tower"), /330 m/);
  assert.match(ask("what is the eiffel tower"), /wrought-iron/);
  assert.match(ask("who was bill gates"), /Microsoft/);
  assert.match(ask("what is photosynthesis"), /sunlight/);
});

test("everyday sums said in words", () => {
  installPack(buildPack(""));
  assert.equal(ask("split a $60 bill 4 ways"), "$60 split 4 ways is $15 each.");
  assert.equal(ask("split $120 4 ways with a 20% tip"), "With a 20% tip the total is $144, so each of 4 people pays $36.");
  assert.equal(ask("divide $85 between 3 people"), "$85 split 3 ways is $28.33 each.");
  assert.equal(ask("if i save $100 a month how much will i have in a year"), "Saving $100 a month for 1 year adds up to $1,200, before any interest.");
  assert.equal(ask("if i save 20 dollars a week how much in 2 years"), "Saving $20 a week for 2 years adds up to $2,080, before any interest.");
  assert.equal(ask("convert 5 feet 10 inches to cm"), "5 ft 10 in is about 177.8 cm.");
  assert.equal(ask("6 ft 2 in to meters"), "6 ft 2 in is about 1.88 m.");
  assert.match(ask("convert 10 inches to cm"), /25\.4/);
});

test("word meanings asked any way, and no coin flip for big decisions", () => {
  installPack(buildPack(""));
  for (const q of ["what is the meaning of the word serendipity", "serendipity meaning", "what is the meaning of serendipity"]) assert.match(ask(q), /happy chance/, q);
  assert.match(ask("what does the word ubiquitous mean"), /everywhere/);
  assert.match(ask("what is the meaning of life"), /42/);
  assert.doesNotMatch(ask("should i buy or lease a car"), /I'd go with/);
  assert.match(ask("should i buy or lease a car"), /Buying vs\. leasing/);
  assert.match(ask("should i rent or buy a house"), /Renting vs\. buying/);
  assert.match(ask("should i have pizza or tacos"), /I'd go with (pizza|tacos)/);
  assert.match(ask("what's the difference between weather and climate"), /30 years/);
  assert.match(ask("gratitude meaning"), /appreciating/);
});

test("the closest fact is shown only when it's really about what was asked", () => {
  installPack(buildPack(""));
  for (const q of ["is god real", "what happens when you die", "how often should i work out"]) assert.doesNotMatch(ask(q), /Neptune|Die Hard|mixed-breed/, q);
  assert.match(ask("who founded apple"), /Steve Jobs, Steve Wozniak/);
  assert.match(ask("are you better than chatgpt"), /I'm Ari/);
});

test("summarize, rewrite and more formal, on the device", () => {
  installPack(buildPack(""));
  const text = "The meeting has been moved from Thursday to Friday at 3pm because the conference room is being renovated. Please bring your quarterly reports and be ready to discuss the budget for next year. Lunch will be provided. The renovation should be finished by March. After that we will go back to the usual schedule.";
  const r = at(`summarize this: ${text}`);
  assert.equal(r.kind, "write");
  assert.equal(r.actions.length, 0);
  assert.match(r.reply, /^\*\*Summary\*\*\n\nThe meeting has been moved from Thursday to Friday at 3pm/);
  assert.ok(r.reply.length < text.length + 80);
  assert.match(ask("make this sound more professional: hey can u send me the report asap"), /Hello,? can you send me the report as soon as possible/);
  assert.match(ask("rewrite this: i cant come to the party sorry"), /^\*\*Rewritten\*\*\n\nI can't come/);
  assert.match(ask("summarize"), /Paste the text/);
});
