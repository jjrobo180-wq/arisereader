// Adding a plugin says so once (Dec 23, 2026: the owner saw "X was added to your LifeHub" and "X added. Find it in your
// menu." together). In the Plugin Store, the store says it, only once the plugin really is in; anywhere else, the hub.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the hubs stay quiet about an add while the Plugin Store is open (it says it itself)", () => {
  const life = read("client/src/pages/AriseTodo.tsx"), work = read("client/src/pages/TeacherHub.tsx");
  assert.match(life, /const sayAdded = \(msg: string\) => \{ if \(!store\) setMessage\(msg\); \};/);
  assert.match(work, /const sayAdded = \(msg: string\) => \{ if \(!store\) toasts\.show\(msg, \[\]\); \};/);
  for (const [name, src, say] of [["LifeHub", life, /setMessage\(/], ["WorkHub", work, /toasts\.show\(/]] as const) {
    const start = src.indexOf("const sayAdded"); const body = src.slice(start, src.indexOf("\n  };", start + 200));
    const loud = body.split("\n").filter((l) => /\badded\b/.test(l) && say.test(l) && !/const sayAdded/.test(l));
    assert.deepEqual(loud, [], `${name}: every "added" message goes through sayAdded`);
  }
  assert.match(read("client/src/components/plugin-store/PluginStore.tsx"), /if \(installedNow\.current\(p\)\) \{ markNew\(p\); setNote\(`\$\{p\.name\} was added to your/);
});
