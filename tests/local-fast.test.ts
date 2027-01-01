// Local Places answers fast (the owner, Jan 1, 2027: "takes forever to load"): the first radius's list shows as soon as
// it's good enough while the search widens, the app's follow-up gets the full list, and lists are kept on the phone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { QUICK_PLACES, nearKey, quickEnough, widenSearch } from "../shared/local";

test("a first radius is good enough with 12 places, or any after 6 seconds", () => {
  assert.equal(QUICK_PLACES, 12);
  assert.equal(quickEnough(12, 0), true);
  assert.equal(quickEnough(5, 1000), false);
  assert.equal(quickEnough(5, 6000), true);
  assert.equal(quickEnough(0, 60_000), false, "nothing found is never shown early");
});

test("the radius search tells each step, with everything found so far", async () => {
  const steps: [number, number][] = [];
  const p = (id: string, km: number) => ({ id, name: id, cat: "todo", kind: "Museum", lat: 0, lon: 0, km }) as any;
  const r = await widenSearch(async (km) => Array.from({ length: km * 5 }, (_, i) => p(`${km}-${i}`, km)), { onStep: (s) => steps.push([s.km, s.places.length]) });
  assert.deepEqual(steps, [[3, 15], [8, 55]]);
  assert.equal(r.km, 8);
});

test("a device keeps lists by spot (about 100 m) and kind", () => {
  assert.equal(nearKey(39.74213, -104.99171, "todo"), "39.742,-104.992:todo");
});

test("the app shows a kept list at once, refreshes it quietly, and gives up in 20 seconds", () => {
  const ui = readFileSync("client/src/components/local/LocalApp.tsx", "utf8");
  assert.match(ui, /const KEPT_KEY = "arise-local-lists-v1", KEPT_FOR = 7 \* 24 \* 3600_000/);
  assert.match(ui, /new Map<string, \{ at: number \} & Found>\(readKept\(\)\)/);
  assert.match(ui, /if \(!again && had && Date\.now\(\) - had\.at < KEPT_FOR\) \{ show\(had\); void run\(key, .*, undefined, true\); return; \}/);
  assert.match(ui, /\{ timeoutMs: 20_000 \}\), \(r\) => \{/);
  const server = readFileSync("server/local.ts", "utf8");
  assert.match(server, /const main = Promise\.race\(\[run\.full, run\.early\]\);/);
  assert.match(server, /more: kept\.src === "nominatim" \|\| !!kept\.part/);
  assert.match(server, /\{ stagger: 1500, deadline: 10_000 \}/);
});
