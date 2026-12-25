// Knowledge batch 60 on the server (Dec 25, 2026): more space (small worlds, black holes and cosmology, spaceflight,
// agencies and companies) and more biology (plant and cell parts, genes, microbes, life cycles, classification).
// Every entry answers two ways, and the app's own space and plant answers still win.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH60, batch60Lines } from "../server/offlineAiPackBatch60";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const ALL = Object.values(BATCH60).flat();

test("batch 60 rows are well formed and in the pack", () => {
  const pack = buildPack("");
  assert.ok(ALL.length >= 85);
  for (const line of batch60Lines().split("\n")) assert.ok(pack.qa.includes(line), line.slice(0, 40));
  for (const [name, , a] of ALL) assert.ok(name && a.length >= 120 && a.length <= 500, name);
});

test("every batch 60 entry answers two ways", () => {
  installPack(buildPack(""));
  // The app's calendar takes "event" and its planets take "genus" (Venus) for "what is"; these asks still work.
  const OTHER: Record<string, string[]> = { "event horizon": ["explain event horizon", "black hole event horizon"], genus: ["genus meaning", "define genus"] };
  for (const [name, , a] of ALL) {
    const qs = OTHER[name] ?? [`what is ${name}`, `what is a ${name}`, `explain ${name}`];
    assert.ok(qs.filter((q) => ask(q) === a).length >= 2, name);
  }
  assert.match(ask("how big is the universe"), /46 billion light-years/);
  assert.match(ask("what is a seed round"), /startup/);
});

test("the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.match(ask("how old is the universe"), /13.8 billion/);
  assert.match(ask("is pluto a planet"), /dwarf planet/);
  assert.match(ask("what is the speed of light"), /299,792 km/);
  assert.match(ask("what is a leaf blower"), /air/);
});
