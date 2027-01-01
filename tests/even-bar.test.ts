import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The owner, Jan 1, 2027, of the tab bar prototypes: "I like number 1 but … make the buttons smaller", then "push to all
// themes and hubs - there are some themes that don't have the plugins button, that's intentional so don't add it".
// Home · Tasks · Plugins · + · Recents · AI · You: seven even spots with the + in the middle, in every look that uses the
// floating bar, in LifeHub, FamilyHub and WorkHub.
const bar = readFileSync("client/src/components/family-hub/PhoneTabBar.tsx", "utf8");
const floating = bar.slice(bar.indexOf('data-bar-layout="even"'), bar.indexOf("</nav> : launcher ? launcherDock"));

test("seven even spots, + in the middle, in this order", () => {
  assert.match(floating, /grid h-16 max-w-md grid-cols-7 items-center rounded-full/);
  const order = ["tab-home", "tab-tasks", "tab-apps", "tab-add", "tab-recents", "tab-ai", "tab-you"].map((t) => floating.indexOf(`data-testid={id("${t}")}`));
  assert.ok(order.every((i) => i > 0), "every button is there");
  assert.deepEqual([...order].sort((a, b) => a - b), order, "in order");
  // Seven spots exactly: Home, Tasks, the third spot, the +'s, Recents', AI's and You's.
  assert.equal((floating.match(/<span aria-hidden \/>/g) || []).length, 3, "an empty spot where the third, Recents or AI is missing");
});

test("smaller buttons, so nothing is squished", () => {
  assert.match(bar, /const tab = \(active: boolean\) => `relative flex h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-full text-\[10\.5px\]/);
  assert.match(floating, /inline-flex h-\[42px\] w-\[42px\] shrink-0 items-center justify-center rounded-full/);
  assert.doesNotMatch(floating, /h-\[22px\] w-\[22px\]" \/>/, "icons are 21px");
  assert.doesNotMatch(floating, /tab-add-label/, "no word under the +");
});

test("no Plugins where a theme has none (Marquee): its Store keeps the spot; elsewhere the Store is in Plugins", () => {
  assert.match(floating, /\{look !== "marquee" \? <button[^]*?data-testid=\{id\("tab-apps"\)\}[^]*?: onStore \? <button[^]*?data-testid=\{id\("tab-store"\)\}/);
  assert.equal((floating.match(/data-testid=\{id\("tab-store"\)\}/g) || []).length, 1);
  assert.equal((floating.match(/data-testid=\{id\("tab-apps"\)\}/g) || []).length, 1);
  // The Plugin Store stays pinned at the top of Plugins in every look.
  assert.match(readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8"), /const openStore = onStore \?\? storeItem\?\.onClick;/);
});

test("Recents opens the switcher and shows how many plugins it holds", () => {
  assert.match(floating, /onClick=\{\(\) => \{ shut\(\); haptic\("light"\); onSwitcher\(\); \}\}/);
  assert.match(floating, /recentCount > 9 \? "9\+" : recentCount/);
  const sw = readFileSync("client/src/components/hub-pieces/PluginSwitcher.tsx", "utf8");
  assert.match(sw, /const count = switcherCards\(recent, items\)\.length;/);
  assert.match(sw, /window\.dispatchEvent\(new CustomEvent\(RECENT_COUNT_EVENT, \{ detail: count \}\)\)/);
  for (const page of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(readFileSync(page, "utf8"), /<PhoneTabBar[^>]*onSwitcher=\{\(\) => \{ setAddMenu\(false\); setSwitcherOpen\(true\); \}\}/, page);
});
