// WorkHub opens the Plugin Store on one plugin from a link (#/workhub?go=store&plugin=<id>), like LifeHub does
// (a shared plugin, or the whole-app audit, script/fullAudit.ts, opening every plugin; Dec 25, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const hub = readFileSync(new URL("../client/src/pages/TeacherHub.tsx", import.meta.url), "utf8");

test("WorkHub's go=store link opens the store on the plugin it names", () => {
  assert.match(hub, /const plugin = \(params\.get\("plugin"\) \|\| ""\)\.replace\(\/\[\^a-z0-9-\]\/gi, ""\)/);
  assert.match(hub, /setStoreOpenApp\(go === "templates" \? "@templates" : go === "market" \? "@market" : plugin \|\| null\)/);
  assert.match(hub, /params\.delete\("plugin"\);\n\s+const rest = params\.toString\(\);/);
});

test("a link to another plugin while the store is open moves the store to that plugin", () => {
  const store = readFileSync(new URL("../client/src/components/plugin-store/PluginStore.tsx", import.meta.url), "utf8");
  assert.match(store, /if \(!initialOpen \|\| initialOpen === firstOpen\.current\) return;\s+firstOpen\.current = initialOpen;\s+setRunning\(null\); setOpenId\(initialOpen\);/);
  assert.match(store, /\}, \[initialOpen\]\);/);
});
