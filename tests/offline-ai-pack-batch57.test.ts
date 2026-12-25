// Knowledge batch 57 on the server (Dec 25, 2026): US cities — where each is and what it's known for. Every city
// answers two ways, and the app's own "where is", capital, time-zone and distance answers still win.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH57, batch57Lines } from "../server/offlineAiPackBatch57";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;

test("batch 57 rows are well formed and in the pack", () => {
  const pack = buildPack("");
  assert.ok(BATCH57.US_CITIES.length >= 75);
  for (const line of batch57Lines().split("\n")) assert.ok(pack.qa.includes(line), line.slice(0, 40));
  for (const [name, , a] of BATCH57.US_CITIES) assert.ok(name && a.length >= 120 && a.length <= 500, name);
});

test("every city answers two ways", () => {
  installPack(buildPack(""));
  // "What is buffalo" is the animal; the city answers when it's clear the city is meant.
  const OTHER: Record<string, string[]> = { buffalo: ["what is buffalo known for", "what is buffalo new york"] };
  for (const [name, , a] of BATCH57.US_CITIES) {
    const qs = OTHER[name] ?? [`what is ${name}`, `tell me about ${name}`, `what is ${name} known for`];
    assert.ok(qs.filter((q) => ask(q) === a).length >= 2, name);
  }
  assert.match(ask("what is detroit style pizza"), /Buddy's/);
  assert.match(ask("what is madison avenue"), /advertising/);
  assert.match(ask("what is charlotte's web"), /E. B. White/);
});

test("the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.match(ask("where is tulsa"), /Oklahoma/);
  assert.match(ask("what is the capital of ohio"), /Columbus/);
  assert.match(ask("how far is dallas from houston"), /360 km/);
  assert.match(ask("what is a buffalo"), /bison/);
  assert.match(ask("what are buffalo wings"), /chicken wings/);
});
