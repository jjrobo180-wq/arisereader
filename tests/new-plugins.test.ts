// "New" on plugins just added from the Plugin Store, until their first use (Dec 13, 2026), and adding a plugin keeps
// you in the store, and "Premium plugins" (not apps) everywhere.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { isNewKey, markNew, markUsed, newKeysOf } from "../client/src/lib/newPlugins";

test("an added plugin is new under its id and its menu keys until it's opened or removed", () => {
  const memories = { id: "office-memories", target: { kind: "officeApp", id: "memories-app", href: "#/pro?app=memories" } } as any;
  assert.deepEqual(newKeysOf(memories), ["office-memories", "memories-app", "memories", "pro:memories"]);
  markNew(memories);
  assert.equal(isNewKey("office-memories"), true);
  assert.equal(isNewKey("memories-app"), true);
  assert.equal(isNewKey("something-else"), false);
  markUsed("memories-app"); // a click on its menu row
  assert.equal(isNewKey("office-memories"), false);
  const notes = { id: "work-notes", target: { kind: "tab", tab: "tasks" } } as any;
  markNew(notes);
  assert.ok(newKeysOf(notes).length >= 2);
  markUsed("work-notes"); // opened from the store
  assert.equal(isNewKey("tasks"), false);
});

test("the menu tile shows New, and the store marks new on add and used on Open or remove", () => {
  const tile = readFileSync("client/src/components/MenuTile.tsx", "utf8");
  assert.match(tile, /const isNew = useSyncExternalStore\(subscribeNew, \(\) => isNewKey\(key\), \(\) => false\);/);
  assert.match(tile, /data-testid=\{`menu-new-\$\{key\}`\}/);
  const store = readFileSync("client/src/components/plugin-store/PluginStore.tsx", "utf8");
  assert.match(store, /if \(installedNow\.current\(p\)\) \{ markNew\(p\);/);
  assert.match(store, /if \(!on\) \{ markUsed\(p\.id\);/);
  assert.match(store, /const openPlugin = \(p: Plugin\) => \{ markUsed\(p\.id\);/);
});

test("adding a plugin never leaves the Plugin Store: it opens only from Open", () => {
  const life = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  const work = readFileSync("client/src/pages/TeacherHub.tsx", "utf8");
  assert.ok(!life.includes("if (proNow) { setStore(false);"));
  assert.ok(!work.includes("if (inHubNow) { setStore(false);"));
  assert.ok(!/setMessage\("Widgets added to Home\. Tap Add widget to pick your first one\."\);\s*setStore\(false\);/.test(life));
});

test("they're Premium plugins, never Premium apps, everywhere on the site and in the app", () => {
  const out = execSync("grep -rIil 'premium app' client/src client/public shared server || true", { encoding: "utf8" }).trim();
  assert.equal(out, "");
});
