// The Plugin Store on its own at the top of every hub, out of the ⋯ menu (the owner, Dec 8, 2026).
// Run with: npx tsx --test tests/plugin-store-top.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the ⋯ menu no longer has the Plugin Store", () => {
  assert.ok(!read("client/src/components/HubMoreMenu.tsx").includes('id: "gallery"'));
});

test("LifeHub, FamilyHub and WorkHub show a Plugin Store button at the top, in the quiet row and in the header bar", () => {
  const life = read("client/src/pages/AriseTodo.tsx"), work = read("client/src/pages/TeacherHub.tsx");
  assert.match(life, /<div className="quiet-crumbs"><span className="flex-1" \/>\n\s+<PluginStoreButton quiet onClick=\{\(\) => setStore\(true\)\} testId="life-store-top" \/>/);
  assert.match(life, /<PluginStoreButton onClick=\{\(\) => setStore\(true\)\} testId="life-store-top" className="hidden sm:inline-flex" \/>/);
  assert.match(work, /<div className="quiet-crumbs"><span className="flex-1" \/>\n\s+<PluginStoreButton quiet onClick=\{\(\) => setStore\(true\)\} testId="hub-store-top" \/>/);
  assert.match(work, /<PluginStoreButton onClick=\{\(\) => setStore\(true\)\} testId="hub-store-top" className="hidden sm:inline-flex" \/>/);
});

test("it keeps its color in the quiet looks, day and night", () => {
  const css = read("client/src/quiet-menu.css");
  assert.match(css, /:not\(\[role="menu"\], \[role="menu"\] \*, \.hub-store-btn\) \{ background: transparent !important;/);
  assert.match(css, /\.quiet-page-head \.quiet-crumbs > button\.hub-store-btn\.hub-store-btn \{ position: relative; z-index: 3; width: auto !important;[^}]*background: #6e5ae0 !important; color: #fff !important;/);
});
