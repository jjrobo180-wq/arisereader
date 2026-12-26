// Knowledge batch 43 on the server (Dec 25, 2026): the "why" and "how does it work" questions kids and grown-ups ask.
// Every line answers at least two ways, plurals in keys also match the singular, and the app's own answers still win.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { WHY_LINES, HOW_LINES, batch43Lines } from "../server/offlineAiPackBatch43";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;
const said = (key: string) => key.split(" ").map((g) => g.split("|")[0]).join(" ");

test("batch 43 lines are well formed, in the pack, and the right length", () => {
  const pack = buildPack("");
  const all = [...WHY_LINES(), ...HOW_LINES()];
  assert.ok(all.length >= 70);
  for (const line of batch43Lines().split("\n")) assert.ok(pack.qa.includes(line), line.slice(0, 40));
  for (const { keys, answer } of all) {
    assert.ok(keys.length >= 2 && keys.every((k) => k.trim().split(" ").length >= 2), keys.join(" ; "));
    assert.ok(answer.length >= 120 && answer.length <= 500, answer.slice(0, 40));
  }
  assert.match(batch43Lines(), /why dogs\|dog bark/);
});

test("every batch 43 line answers at least two ways, and the way people ask", () => {
  installPack(buildPack(""));
  for (const { keys, answer } of [...WHY_LINES(), ...HOW_LINES()]) assert.ok(keys.map(said).filter((q) => ask(q) === answer).length >= 2, keys[0]);
  assert.match(ask("why is the ocean salty"), /rivers carry/);
  assert.match(ask("why is my dog barking"), /communicate/);
  assert.match(ask("why does my ear pop on a plane"), /air pressure/);
  assert.match(ask("how do airplanes stay in the air"), /lift/);
  assert.match(ask("how does my apple watch measure heart rate"), /green LED/);
});

test("the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.match(ask("why is the sky blue"), /scatters blue/);
  assert.match(ask("how do magnets work"), /poles/);
  assert.match(ask("how far is the moon"), /384,400 km/);
  assert.equal(at("remind me why i came here").kind, "action");
});
