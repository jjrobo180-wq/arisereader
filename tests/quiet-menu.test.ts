import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Design #19, the quiet side menu (the owner, Dec 3, 2026): on a computer WorkHub drops its top bar and the
// sidebar holds Search, Ask AI, Inbox, Spaces, Home and every plugin A–Z, then Settings.
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const hub = read("client/src/pages/TeacherHub.tsx");
const css = read("client/src/quiet-menu.css");

test("the quiet menu stylesheet and its font load with the app", () => {
  assert.match(read("client/src/main.tsx"), /import "\.\/quiet-menu\.css";/);
  assert.match(read("client/index.html"), /family=Inter:/);
});

test("WorkHub turns it on only on a wide screen with the sidebar menu", () => {
  assert.match(hub, /const quiet = wideScreen && deskSidebar && !deskCompact && !osOn;/);
  assert.match(hub, /data-quiet-menu=\{quiet \? "md" : undefined\}/);
});

test("in the quiet layout the top bar and banner give way to the sidebar and the page head", () => {
  assert.match(hub, /\{!quiet && <header/);
  assert.match(hub, /\{!quiet && <HubBanner/);
  for (const id of ["quiet-search", "quiet-ask-ai", "quiet-workspace", "quiet-page-head", "quiet-admin"]) assert.ok(hub.includes(`data-testid="${id}"`), id);
  assert.match(hub, /bellFor\("quiet-row", "Inbox"\)/);
  assert.match(hub, /<HubSwitch current=\{space \? `space:\$\{space\.id\}` : "hub"\} list \/>/);
});

test("plugins are listed A–Z after Home in the quiet layout", () => {
  assert.match(hub, /rows\.sort\(\(a, b\) => a\.label\.localeCompare\(b\.label/);
});

test("the prototype's colors and sizes", () => {
  for (const v of ["#f7f7f5", "#37352f", "#6b6a66", "#ebebea", "min-height: 32px", "font: 700 40px/1.15"]) assert.ok(css.includes(v), v);
  assert.match(css, /aside\[data-quiet-menu="lg"\]/);
});
