import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The owner, Dec 30, 2026: a white band showed under the Plugin Store's tabs, by day and at night. A Tasks design paints
// every page's main area with its own background on a phone, and that reached the store's page too.
const designs = readFileSync("client/src/components/teacher-hub/taskDesigns.css", "utf8");
const store = readFileSync("client/src/components/plugin-store/pluginStore.css", "utf8");
const tsx = readFileSync("client/src/components/plugin-store/PluginStore.tsx", "utf8");

test("no Tasks design rule reaches the Plugin Store's page", () => {
  const bare = designs.match(/html\[data-td-page\] main(?!:not\(\[data-plugin-store\] \*\))\b/g) ?? [];
  assert.deepEqual(bare, []);
});

test("the store's page is pinned to its own color (black in Dark, white in Day)", () => {
  assert.match(store, /html body \[data-plugin-store\] > main \{ background: var\(--st-page\) !important; \}/);
  assert.match(tsx, /<main ref=\{listRef\} className="min-h-0 flex-1 bg-\[var\(--st-page\)\]/);
});
