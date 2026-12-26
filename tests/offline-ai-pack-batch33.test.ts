// Knowledge batch 33 on the server (Dec 25, 2026): the chemical elements Ari didn.t know
// (symbol, number, what each is like and used for), and questions about the elements as a whole.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH33, batch33Lines } from "../server/offlineAiPackBatch33";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;

test("batch 33 lines are well formed, answers are a good length, names aren't repeated", () => {
  for (const l of batch33Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
  const seen = new Set<string>();
  for (const [name, alts, a] of BATCH33.ELEMENTS) {
    assert.ok(a.length >= 120 && a.length <= 500, name);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) { assert.ok(!seen.has(n), n); seen.add(n); }
  }
});

test("every batch 33 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  // The app's people names take "explain carbon" (Rachel Carson) and "explain copernicium" (Copernicus) first.
  const TABLE = new Set(["carbon", "copernicium"]);
  for (const [name, , a] of BATCH33.ELEMENTS) {
    assert.equal(ask(`what is ${name}`), a, name);
    assert.equal(ask(TABLE.has(name) ? `what is ${name} used for` : `explain ${name}`), a, name);
  }
  assert.match(ask("what is lead"), /Pb, element 82/);
  assert.match(ask("what is a lead role"), /main part/);
  assert.match(ask("what is the heaviest element"), /oganesson/);
  assert.match(ask("what is the lightest element"), /hydrogen/);
  assert.match(ask("how many elements are there"), /118/);
  assert.match(ask("what is a tin can"), /tin coating/);
  assert.equal(ask("who will lead the team").includes("element 82"), false);
});

test("commands and the app's own answers keep working", () => {
  installPack(buildPack(""));
  for (const q of ["remind me to buy silver polish", "add iron supplements to my shopping list"]) assert.equal(at(q).kind, "action", q);
  assert.match(ask("what is the symbol for gold"), /Au/);
  assert.match(ask("what is the atomic number of carbon"), /6/);
  assert.match(ask("how much sodium per day"), /2,300 mg/);
  assert.match(ask("how do i iron a shirt"), /collar/);
});
