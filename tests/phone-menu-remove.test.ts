// Dec 26, 2026: plugins can be removed right in the phone menu ("Make it so users can delete plugins on this screen on
// mobile"): swipe a row left for Remove, or Edit for a red minus, then an iPhone sheet asks. In every look and every hub.
// And Spotlight's menu has everything Lilac's has: Search, Notifications, stars, Pinned, categories, removing.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REMOVE_WIDTH, swipeDirection, swipeEnd, swipeOffset } from "../shared/menuSwipe";

const read = (p: string) => readFileSync(p, "utf8");
const menu = read("client/src/components/family-hub/PhoneLookMenu.tsx");

test("a swipe: a short one does nothing, half the button shows Remove, most of the way across asks", () => {
  assert.equal(swipeDirection(4, 2), null, "too small to tell");
  assert.equal(swipeDirection(-20, 5), "across");
  assert.equal(swipeDirection(-6, 30), "down", "scrolling the menu isn't a swipe");
  assert.equal(swipeOffset(0, 40, 300), 0, "never right of its place");
  assert.equal(swipeOffset(0, -1000, 300), -276, "never all the way off");
  assert.equal(swipeOffset(-REMOVE_WIDTH, 30, 300), -58, "an open row drags from where it is");
  assert.equal(swipeEnd(-20, 300), "close");
  assert.equal(swipeEnd(-50, 300), "open");
  assert.equal(swipeEnd(-200, 300), "ask");
});

test("every look's plugin rows can be removed, with Edit at the plugins' heading and the iPhone sheet asking", () => {
  assert.match(menu, /function SwipeRow\(/);
  assert.match(menu, /function RemoveAsk\(/);
  assert.match(menu, /Remove “\{item\.label\}”\?/);
  assert.match(menu, /item\.removeNote \|\| "Everything saved in it stays\. Add it back any time from the Plugin Store\."/);
  assert.match(menu, /data-testid="phone-look-remove-yes">Remove Plugin</);
  assert.match(menu, /window\.addEventListener\("keydown", esc, true\)/, "Escape closes the question, not the menu");
  assert.match(menu, /if \(!item\.onRemove\) return editing/, "rows that can't go get no minus");
  // Quiet, Finder, iPad, Lilac, Spotlight, Rail, Night and White's app grid and Launcher's App Library (Dec 29, 2026) and Marquee's drawer (Dec 30, 2026) each draw the question.
  assert.equal((menu.match(/\{ask\}/g) || []).length, 10);
  for (const heading of [`pluginsLabel("Plugins")`, `pluginsLabel("ALL PLUGINS", "plm-ilabel")`, `pluginsLabel("Your plugins", "plm-spot-label")`, `pluginsLabel("Plugins", "plm-nlabel")`]) assert.ok(menu.includes(heading), heading);
  assert.doesNotMatch(menu, /\{label\("Plugins"\)\}/);
  const css = read("client/src/quiet-menu.css");
  // The menu is a scrolling column: a row that clips must not shrink to nothing (it did, Dec 26).
  assert.match(css, /\.plm-swipe \{ position: relative; flex: none; overflow: hidden;/);
  assert.match(css, /\.plm-ask \{ position: fixed; inset: 0; z-index: 9700;/);
});

test("Spotlight's menu has Lilac's features: Search, Notifications, stars and Pinned, categories, removing", () => {
  const spot = menu.slice(menu.indexOf('if (look === "spotlight")'), menu.indexOf('if (look === "rail")'));
  assert.match(spot, /onClick=\{search\} data-testid="phone-look-search"/);
  assert.match(spot, /\{inbox\("plm-spot-row plm-spot-inbox"\)\}/);
  assert.match(spot, /ess\.map\(\(item\) => starred\(item, bigRow\(item, ESS\[item\.id\]\), "ess"\)\)/);
  assert.match(spot, /grouped\(rest, \(item\) => <button[^]*?"plm-group plm-spot-group"\)/);
  assert.doesNotMatch(spot, /rest\.map\(/, "no longer one flat list");
});

test("each hub says what can be removed and removes it the way its computer menu does", () => {
  const life = read("client/src/pages/AriseTodo.tsx");
  assert.match(life, /items=\{withRemove\(\[\.\.\.phoneItems\.filter/);
  assert.match(life, /const phoneRemove = \(id: string\)/);
  assert.match(life, /\(TOGGLEABLE as readonly string\[\]\)\.includes\(id\)/, "the hub's own apps (Home, Tasks…) stay");
  assert.match(life, /note: "This deletes the table and everything in it\."/);
  const work = read("client/src/pages/TeacherHub.tsx");
  assert.match(work, /const workPhoneRemove = \(id: string\)/);
  assert.match(work, /if \(entry\) return isStoreGroup\(entry\) \? \{ run: \(\) => dropGroup\(entry, true\) \} : null;/);
  assert.match(work, /onClick: d\.onClick, \.\.\.\(r \? \{ onRemove: r\.run, removeNote: r\.note \} : \{\}\)/);
  // The computer menu and the phone share one way to take out a table or a kit.
  assert.match(work, /remove: \(\) => removeWorkTable\(t\), node:/);
  assert.match(work, /remove: \(\) => removeWorkKit\(d\), node:/);
  const type = read("client/src/components/family-hub/PhoneMenu.tsx");
  assert.match(type, /onRemove\?: \(\) => void;/);
});
