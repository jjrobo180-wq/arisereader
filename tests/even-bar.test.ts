import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The owner, Jan 1, 2027, of the tab bar prototypes: "I like number 1 but … make the buttons smaller", "push to all
// themes and hubs - there are some themes that don't have the plugins button, that's intentional so don't add it", and
// then "Who told you to get rid of store ?! … I can have them all on there". Home · Tasks · Plugins · Store · + ·
// Recents · AI · You, every spot the same width, in every look that uses the floating bar, in every hub.
const bar = readFileSync("client/src/components/family-hub/PhoneTabBar.tsx", "utf8");
const floating = bar.slice(bar.indexOf('data-bar-layout="even"'), bar.indexOf("</nav> : launcher ? launcherDock"));

test("every button on the bar, in this order, in even spots", () => {
  assert.match(floating, /grid h-16 max-w-md grid-flow-col auto-cols-fr items-center rounded-full/);
  const order = ["tab-home", "tab-tasks", "tab-apps", "tab-store", "tab-add", "tab-recents", "tab-ai", "tab-you"].map((t) => floating.indexOf(`data-testid={id("${t}")}`));
  assert.ok(order.every((i) => i > 0), "every button is there, the Store too");
  assert.deepEqual([...order].sort((a, b) => a - b), order, "in order");
  assert.doesNotMatch(floating, /<span aria-hidden \/>/, "no empty spots: a missing button takes none");
});

test("small buttons, so nothing is squished", () => {
  assert.match(bar, /const tab = \(active: boolean\) => `relative flex h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-full text-\[10px\]/);
  assert.match(floating, /inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full/);
  assert.doesNotMatch(floating, /h-\[22px\] w-\[22px\]" \/>/, "icons are 21px");
});

test("no Plugins where a theme has none (Marquee); never added", () => {
  assert.match(floating, /\{look !== "marquee" && <button[^]*?data-testid=\{id\("tab-apps"\)\}/);
  assert.equal((floating.match(/data-testid=\{id\("tab-apps"\)\}/g) || []).length, 1);
  assert.match(floating, /\{onStore && <button type="button" onClick=\{\(\) => \{ shut\(\); onStore\(\); \}\}/);
});

test("Recents opens the switcher and shows how many plugins it holds", () => {
  assert.match(floating, /onClick=\{\(\) => \{ shut\(\); haptic\("light"\); onSwitcher\(\); \}\}/);
  assert.match(floating, /recentCount > 9 \? "9\+" : recentCount/);
  const sw = readFileSync("client/src/components/hub-pieces/PluginSwitcher.tsx", "utf8");
  assert.match(sw, /const count = switcherCards\(recent, items\)\.length;/);
  assert.match(sw, /window\.dispatchEvent\(new CustomEvent\(RECENT_COUNT_EVENT, \{ detail: count \}\)\)/);
  for (const page of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(readFileSync(page, "utf8"), /<PhoneTabBar[^>]*onSwitcher=\{\(\) => \{ setAddMenu\(false\); setSwitcherOpen\(true\); \}\}/, page);
});
