// Offline Ari's helper for what it can't look up: the phone's own AI model, handed the closest facts Ari knows
// (shared/phoneAi.ts, shared/offlineAi relatedFacts, LifeAssistant send()).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PHONE_AI_SYSTEM, phoneAiPrompt, phoneAiReply, wantsPhoneAi } from "../shared/phoneAi";
import { relatedFacts } from "../shared/offlineAi";

test("requests to write, reword, summarize, plan or brainstorm go to the phone's model even when Ari matched a fact", () => {
  for (const q of [
    "write a short poem about the eiffel tower",
    "Can you write a thank-you note to my neighbor",
    "please rewrite this to sound nicer: send it now",
    "summarize this: the meeting moved to friday at 3",
    "give me 5 ideas for a rainy day with kids",
    "help me plan a trip to japan in spring",
    "brainstorm names for a dog",
    "make this shorter: I wanted to let you know that I will be late",
    "proofread this: their going to the store",
    "tell me a story about a brave turtle",
  ]) assert.equal(wantsPhoneAi(q, true, false), true, q);
});

test("a question Ari couldn't answer goes to the phone's model; one it answered stays Ari's checked answer", () => {
  assert.equal(wantsPhoneAi("why do cats knead blankets with their paws", false, false), true);
  assert.equal(wantsPhoneAi("how tall is the eiffel tower", true, false), false);
  assert.equal(wantsPhoneAi("explain photosynthesis", true, false), false);
  assert.equal(wantsPhoneAi("explain photosynthesis to a five year old in detail", false, false), true);
});

test("never for live information, app changes Ari made, or empty messages", () => {
  assert.equal(wantsPhoneAi("what's the latest news", false, false), false);
  assert.equal(wantsPhoneAi("what's the weather tomorrow", false, false), false);
  assert.equal(wantsPhoneAi("who won the game last night", false, false), false);
  assert.equal(wantsPhoneAi("write a summary of today's headlines", false, false), false);
  assert.equal(wantsPhoneAi("add milk to my grocery list", true, true), false);
  assert.equal(wantsPhoneAi("   ", false, false), false);
  assert.equal(wantsPhoneAi("hi", false, false), false);
});

test("the instructions keep it honest: notes for facts, no live info, no claims of changing the app", () => {
  assert.match(PHONE_AI_SYSTEM, /no internet/i);
  assert.match(PHONE_AI_SYSTEM, /never make one up/i);
  assert.match(PHONE_AI_SYSTEM, /can't check that without internet/i);
  assert.match(PHONE_AI_SYSTEM, /never say you added/i);
});

test("the prompt carries the facts, the last turns and the request, within bounds", () => {
  const p = phoneAiPrompt("write a poem about it", ["The Eiffel Tower is in Paris.", "", "It opened in 1889."], [
    { role: "user", content: "tell me about the eiffel tower" }, { role: "assistant", content: "It's a wrought-iron tower in Paris." },
  ]);
  assert.match(p, /Notes \(facts you can rely on\):\n- The Eiffel Tower is in Paris\.\n- It opened in 1889\./);
  assert.match(p, /They said: tell me about the eiffel tower\nYou said: It's a wrought-iron tower in Paris\./);
  assert.match(p, /They say: write a poem about it$/);
  assert.equal(phoneAiPrompt("hello there friend", []), "They say: hello there friend");
  const big = phoneAiPrompt("x".repeat(9000), Array(9).fill("f".repeat(2000)), Array(9).fill({ role: "user", content: "y".repeat(2000) }));
  assert.ok(big.length < 3500 + 5 * 610 + 4 * 420 + 200, String(big.length));
});

test("the model's answer is cleaned, and an unfit one is turned down (Ari's own answer shows instead)", () => {
  assert.equal(phoneAiReply("Ari: Here's a short poem."), "Here's a short poem.");
  assert.equal(phoneAiReply('{"reply":"Paris is lovely in spring.\\nGo in April.","actions":[]}'), "Paris is lovely in spring.\nGo in April.");
  assert.equal(phoneAiReply("## Ideas\nPark, museum"), "Ideas\nPark, museum");
  assert.equal(phoneAiReply(""), null);
  assert.equal(phoneAiReply(null), null);
  assert.equal(phoneAiReply("[1,2,3]"), null);
  assert.equal(phoneAiReply("Sure! I've added milk to your list."), null);
  assert.equal(phoneAiReply("I have set a reminder for 5pm."), null);
  assert.ok(phoneAiReply("word ".repeat(3000))!.length <= 6001);
});

test("Ari hands the model the facts closest to the question", () => {
  const has = (q: string, re: RegExp) => assert.ok(relatedFacts(q, 4).some((f) => re.test(f)), `${q}: ${relatedFacts(q, 4).join(" | ").slice(0, 300)}`);
  has("write a short poem about the eiffel tower", /Eiffel Tower/);
  has("explain photosynthesis to a 5 year old", /Photosynthesis/);
  has("why do octopuses have three hearts", /three hearts/);
  has("help me plan a trip to japan in spring", /Japan/);
  assert.ok(relatedFacts("write a short poem about the eiffel tower").length <= 4);
  assert.deepEqual(relatedFacts("write me something"), []);
  assert.deepEqual(relatedFacts(""), []);
  for (const f of relatedFacts("tell me about the moon", 6)) assert.ok(f.length <= 700);
});

test("the chat asks the phone's model only with no internet (or Try it), on its own, and labels what it wrote", () => {
  const src = readFileSync(new URL("../client/src/components/LifeAssistant.tsx", import.meta.url), "utf8");
  assert.match(src, /if \(\(noNet \|\| forced\) && !sent\.length && latest\.current\.prefs\.local !== false && wantsPhoneAi\(/);
  assert.match(src, /localAsk\(PHONE_AI_SYSTEM, phoneAiPrompt\(content, facts/);
  assert.match(src, /m\.relatedFacts\(content, 4\)/);
  assert.match(src, /Written by \$\{t\.onPhone === "computer" \? "Chrome's" : "Apple's"\} AI/);
});

test("ordinary requests that mention time or scores still reach the model", () => {
  assert.equal(wantsPhoneAi("I'm bored right now, what could I do", false, false), true);
  assert.equal(wantsPhoneAi("write a story about a girl who scores the winning goal", true, false), true);
  assert.equal(wantsPhoneAi("what are today's games", false, false), false);
  assert.equal(wantsPhoneAi("live scores please now", false, false), false);
});
