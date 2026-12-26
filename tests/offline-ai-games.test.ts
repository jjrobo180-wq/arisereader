// Games with Arise Offline AI (Dec 24, 2026) and lists from the server: trivia, hangman, word scramble, guess my
// number, rock paper scissors, would you rather, advice and quotes.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { setGameRandom, resetGame, gameOn } from "../shared/offlineAi/games";
import { cleanPack } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const now = new Date("2026-12-24T10:00:00");
const say = (q: string) => offlineAnswer(q, { pic, now, history: [] }).reply;
beforeEach(() => { resetGame(); let s = 7; setGameRandom(() => { s = (s * 16807) % 2147483647; return s / 2147483647; }); });

test("a menu of games, and trivia keeps score", () => {
  assert.match(say("let's play a game"), /Trivia[\s\S]*Hangman[\s\S]*Word scramble[\s\S]*Guess my number[\s\S]*Rock paper scissors/);
  const q1 = say("quiz me");
  assert.match(q1, /^\*\*Question 1:\*\* .+\?\nA\. .+\nB\. .+\nC\. .+\nD\. .+/);
  assert.equal(gameOn(), "trivia");
  const r = say("a");
  assert.match(r, /^(✅ Correct!|❌ Not quite\. It's \*\*.+\*\*\.) Score: [01]\/1\.\n\n\*\*Question 2:\*\*/);
  assert.match(say("skip"), /^It's \*\*.+\*\*\. Score: [01]\/2\./);
  assert.match(say("stop"), /^Good game! You got [01] of 2 right\.$/);
  assert.equal(gameOn(), null);
});

test("hangman, scramble, number and rock paper scissors play by the rules", () => {
  assert.match(say("hangman"), /^Hangman! The word has \d+ letters\./);
  const h = say("z");
  assert.match(h, /Lives: (❤️){5,6}/);
  assert.match(say("z"), /already guessed Z/);
  say("stop");
  assert.match(say("word scramble"), /^Unscramble this word: \*\*[A-Z]+\*\*/);
  assert.match(say("hint"), /^It starts with \*\*[A-Z]\*\*/);
  assert.match(say("give up"), /^It was \*\*[A-Z]+\*\*\.\n\nNext: \*\*[A-Z]+\*\*$/);
  say("stop");
  say("guess my number");
  let lo = 1, hi = 100, last = "";
  for (let i = 0; i < 10; i++) { const g = Math.floor((lo + hi) / 2); last = say(String(g)); if (/You got it/.test(last)) break; if (/^Higher/.test(last)) lo = g + 1; else hi = g - 1; }
  assert.match(last, /🎉 You got it! It was \*\*\d+\*\*/);
  say("rock paper scissors");
  assert.match(say("paper"), /^I picked \*\*(rock|paper|scissors)\*\*\. (It's a tie!|You win! 🎉|I win! 😄) Score: you [01], me [01]\. Again\?$/);
});

test("a long message during a game goes to Ari as usual, and the game waits", () => {
  say("guess my number");
  const r = offlineAnswer("remind me to call mom tomorrow at 5", { pic, now, history: [] });
  assert.equal(r.actions[0]?.type, "add_task");
  assert.equal(gameOn(), "number");
  assert.match(say("50"), /^(Higher|Lower|🎉)/);
});

test("would you rather answers a pick, and the server's lists add jokes, riddles, trivia, advice and quotes", () => {
  assert.match(say("would you rather"), /^Would you rather .+ or .+\? Tell me which/);
  assert.match(say("the first one"), /^Good pick!/);
  const pack = cleanPack({ version: "sets-test", qa: "", news: [], sets: { jokes: ["Server joke: why did the server cross the road?"], advice: ["Server advice: back up your photos."], quotes: ["\"Server quote.\" — Someone"], riddles: ["What has keys but no locks?|A piano."], trivia: ["What color is a ripe banana?|Yellow|Blue|Purple|Red"], bogus: ["x"] } })!;
  assert.deepEqual(Object.keys(pack.sets!).sort(), ["advice", "jokes", "quotes", "riddles", "trivia"]);
  installPack(pack);
  let saw = new Set<string>();
  for (let i = 0; i < 80; i++) { const a = offlineAnswer("give me some advice", { pic, now: new Date(now.getTime() + i * 1009), history: [] }).reply; if (/Server advice/.test(a)) saw.add("advice"); }
  for (let i = 0; i < 80; i++) { const a = offlineAnswer("tell me a joke", { pic, now: new Date(now.getTime() + i * 61_000), history: [] }).reply; if (/Server joke/.test(a)) saw.add("joke"); }
  assert.ok(saw.has("advice") && saw.has("joke"), [...saw].join() + " / " + offlineAnswer("give me some advice", { pic, now, history: [] }).reply);
});
