// White (MenuLook "simple"), the owner, Dec 29, 2026: "simple nothing crazy minimalist theme with basic colors", then
// White with menu 2 (a tab bar that is always there) from the canvas, "make sure to build it into the setup".
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { MENU_LOOKS, PHONE_ACCENT, SETUP_LOOKS, cleanLayout, phoneLookOf } from "../shared/hubLayout";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("White is a look people can pick, in Customize and in setup, and is kept when picked", () => {
  const white = MENU_LOOKS.find((l) => l.id === "simple");
  assert.equal(white?.label, "Simple", "renamed from White on Dec 29, 2026");
  assert.ok(SETUP_LOOKS.some((l) => l.id === "simple" && l.kind === "menu"), "setup's Choose your look");
  assert.equal(cleanLayout({ menuLook: "simple" }).menuLook, "simple");
  assert.equal(phoneLookOf("simple", false), "simple");
  assert.equal(phoneLookOf("simple", true), "simple", "night mode keeps Simple's own menu and plugin grid, in black");
  assert.equal(PHONE_ACCENT.simple, "#111111");
  assert.ok(existsSync(new URL("../client/public/setup2/look-simple.webp", import.meta.url)), "setup's picture");
  assert.ok(existsSync(new URL("../client/public/setup-looks/simple.jpg", import.meta.url)), "the real screenshot");
  assert.match(read("client/src/components/DuoSetup.tsx"), /simple: "Simple"/);
});

test("on a phone, White's tab bar is always there with a word under every button", () => {
  const bar = read("client/src/components/family-hub/PhoneTabBar.tsx");
  assert.match(bar, /data-phone-bar="simple"/);
  for (const word of ["Home", "To-dos", "Calendar", "Plugins", "More"]) assert.match(bar, new RegExp(`\\)\\}${word}</button>`), word);
  assert.match(bar, /id\("tab-more"\)/);
  assert.match(bar, /label: "All my plugins"/, "More holds the plugins, then the settings");
  assert.match(bar, /className=\{`simple-add /, "a round + adds something");
});

test("Calendar and Notes open in every hub", () => {
  assert.match(read("client/src/pages/AriseTodo.tsx"), /onCalendar=\{\(\) => \{ closeApps\(\); setStore\(false\); setAddMenu\(false\); goSection\("calendar"\); \}\}/);
  assert.match(read("client/src/pages/AriseTodo.tsx"), /onNotes=\{\(\) => \{ closeApps\(\); setStore\(false\); setAddMenu\(false\); goSection\("notes"\); \}\}/);
  const work = read("client/src/pages/TeacherHub.tsx");
  assert.match(work, /onCalendar=\{visible\.calendar !== false \? \(\) => \{ setAddMenu\(false\); goTab\("calendar"\); \} : undefined\}/);
  assert.match(work, /onNotes=\{visible\.notes !== false \? \(\) => \{ setAddMenu\(false\); goTab\("notes"\); \} : undefined\}/);
});

test("its styles: white, black and thin gray lines, on a phone and a computer", () => {
  const css = read("client/src/simple.css");
  assert.match(css, /\.simple-bar \{ position: fixed;/);
  assert.match(css, /\[data-quiet-look="simple"\] aside\[data-quiet-menu\] \{ border-right: 1px solid #ececec !important; \}/);
  assert.match(read("client/src/components/family-hub/PhoneLookMenu.tsx"), /import "@\/simple\.css";/);
  assert.doesNotMatch(css, /gradient/);
});

test("White's plugins menu is an app grid: big square buttons with names, Edit to remove, Add more for the Store", () => {
  const menu = read("client/src/components/family-hub/PhoneLookMenu.tsx");
  assert.match(menu, /if \(look === "simple"\) \{/);
  assert.match(menu, /className=\{`plm-sg-grid\$\{editing \? " plm-sg-moving" : ""\}`\}>\{tiles\.map\(tile\)\}/);
  assert.match(menu, /className="plm-sg-minus" aria-label=\{`Remove \$\{item\.label\}`\}/);
  assert.match(menu, />Add more plugins<\/button>/);
  const simple = menu.slice(menu.indexOf('if (look === "simple") {'));
  assert.ok(simple.indexOf(">Add more plugins</button>") < simple.indexOf('className={`plm-sg-grid'), "Add more plugins is at the top, above the plugins");
  assert.match(read("client/src/simple.css"), /\.plm-sg-grid \{ display: grid; grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);/);
});

// Jan 1, 2027, the owner: "in dark mode it switches the menu look and the plugin drawer etc??! Fix that".
test("Simple at night: the same More sheet and plugin grid, in black", () => {
  const css = readFileSync("client/src/simple.css", "utf8");
  for (const sel of ['[data-phone-look="simple"][data-phone-night] { background: #000000; }', ".plm-simple-grid .plm-sg-panel { background: #1c1c1e;", ".plm-sg-icon { background: #2c2c2e;", "[data-simple-more] button span[class*=\"text-slate-500\"] { color: #f2f2f2 !important; }"]) assert.ok(css.includes(sel), sel);
});
