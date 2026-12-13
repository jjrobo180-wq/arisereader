// Round five of the page-by-page check on a phone: what was found and fixed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(p, "utf8");

test("a tracker opened as its own app does not show its name twice", () => {
  const ui = read("client/src/pages/fit/fitUi.tsx");
  assert.match(ui, /export const FitTitleCtx = createContext\(""\)/);
  assert.match(ui, /const sameTitle = !!useContext\(FitTitleCtx\)/);
  assert.match(read("client/src/components/super-apps/CookedInDuo.tsx"), /<FitTitleCtx\.Provider value=\{t\.name\}>/);
});

test("tool-only trackers show their tools as cards, not an empty page", () => {
  const page = read("client/src/pages/fit/FitGroupPage.tsx");
  assert.match(page, /data-testid="fit-tool-cards"/);
  assert.doesNotMatch(page, /Tap one above to open it/);
});

test("the no-scrollbar class the pages use is defined", () => {
  assert.match(read("client/src/index.css"), /\.no-scrollbar \{ scrollbar-width: none;/);
});

test("a link or notification closes the phone's Plugins menu in every hub", () => {
  assert.match(read("client/src/pages/AriseTodo.tsx"), /setLookMenu\(false\)/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /if \(go\) setLookMenu\(false\);/);
});

test("trackers name Arise To Do, not the old Cooked app", () => {
  assert.doesNotMatch(read("client/src/pages/fit/FitTrackers.tsx"), /Cooked account/);
  assert.match(read("client/src/pages/fit/FitCircle.tsx"), /Join my workout circle on Arise To Do!/);
  assert.match(read("client/src/pages/fit/FitSleepLab.tsx"), /inDuo \? "Arise To Do" : "Cooked"/);
});

test("the plain phone look keeps fitness pages and the App Store card grey, not violet", () => {
  const css = read("client/src/quiet-menu.css");
  assert.match(css, /html:has\(\[data-phone-look="lilac"\]\[data-phone-night\]\)\[data-fit-duo="dark"\] \{/);
  assert.match(css, /html:has\(\[data-phone-look="lilac"\]:not\(\[data-phone-night\]\)\)\[data-fit-duo="light"\] \{/);
  assert.match(css, /\[data-phone-look="lilac"\]:not\(\[data-phone-night\]\) \[data-testid="get-todo-app"\] \{/);
});

test("a guided session's blurb never names a length that can disagree with the minutes shown beside it", async () => {
  const { SESSIONS } = await import("../shared/fitSessions");
  const words = /\b(one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|\d+)[ -](minutes?|min)\b/i;
  // Couch to 5K blurbs give the running time, worked out from the plan itself.
  for (const s of SESSIONS.filter((x) => x.category !== "c25k")) assert.doesNotMatch(s.blurb, words, s.id);
});
