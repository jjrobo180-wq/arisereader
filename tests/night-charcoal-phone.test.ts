import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(p, "utf8");
const NAVY = ["#0e0d1a", "#14121f", "#17162b", "#0b1220", "#111a2e", "#1a2540", "#221f3c", "#1f2b47", "#2e2b55"];

test("phone night in LifeHub and WorkHub is the computer's charcoal, not navy (Dec 13, 2026)", () => {
  const todo = read("client/src/pages/todoNight.css"), hub = read("client/src/components/teacher-hub/hubNight.css"), gaps = read("client/src/nightGaps.css");
  assert.match(todo, /\.todo-night \{ color-scheme: dark; background: #191919;/);
  assert.match(todo, /\.todo-night \.bg-white, \.todo-night \.hover\\:bg-white:hover \{ background-color: #202020; \}/);
  for (const css of [todo, hub, gaps]) for (const navy of NAVY) assert.ok(!css.toLowerCase().includes(navy), `${navy} is still in a night file`);
});

test("the phone's Switch hub menu is dark at night (Dec 13, 2026)", () => {
  const menu = read("client/src/quiet-menu.css");
  assert.match(menu, /:is\(html\[data-hub-night="1"\], \.todo-night, \.hub-night\) \.plm-hubmenu \{ background: #252525;/);
});

test("Fitness Stats inside To Do shows one settings gear, the top bar's (Dec 13, 2026)", () => {
  const fit = read("client/src/pages/fit/FitApp.tsx");
  assert.match(fit, /onSettings\?: \(\) => void;/);
  assert.match(fit, /right=\{onSettings && <button/);
  assert.match(fit, /onSettings=\{embed && inline \? undefined : \(\) => setSettings\(true\)\}/);
});

test("Cooked PT inside To Do has one big heading, its page title smaller under the tabs (Dec 13, 2026)", () => {
  const pt = read("client/src/pages/trainer/TrainerApp.tsx");
  assert.match(pt, /const inDuo = useContext\(InDuoCtx\);/);
  assert.match(pt, /if \(inDuo\) return <div[^\n]*<h2 className="text-\[20px\] font-bold/);
  assert.match(read("client/src/components/super-apps/super-shell.css"), /\.super-cookedpt \.sx-head-name \{ font-size: 26px;/);
});

test("Gifts & Dates and the other bundles pick their pages in the page, not in a pop-up (Dec 13, 2026)", () => {
  const b = read("client/src/components/family-hub/BundleApp.tsx");
  assert.match(b, /\{picker \? <section aria-label=\{bundle\.pickerTitle\} data-testid="bundle-picker"/);
  assert.doesNotMatch(b, /<Modal /);
  assert.match(b, /data-testid="bundle-save">Done<\/button>/);
});
