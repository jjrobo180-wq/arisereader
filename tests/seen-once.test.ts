// To Do's setup and walkthrough show once per account, not once per device.
// Run with: npx tsx --test tests/seen-once.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the account remembers setup and the walkthrough", () => {
  const server = read("server/ariseTodo.ts");
  assert.match(server, /app\.get\("\/api\/arise-todo\/seen", authMiddleware/);
  assert.match(server, /app\.post\("\/api\/arise-todo\/seen", authMiddleware/);
  assert.match(server, /`seen:\$\{userId\}`/);
  const setup = read("client/src/components/DuoSetup.tsx");
  assert.match(setup, /markSeen\("setup"\); onClose\(\)/);
  const walk = read("client/src/components/AppWalkthrough.tsx");
  assert.match(walk, /markSeen\("walkthrough"\)/);
  assert.match(walk, /if \(seen\?\.walkthrough\)/);
  const todo = read("client/src/pages/AriseTodo.tsx");
  assert.match(todo, /if \(seen\?\.setup\) rememberDuoSetupDone\(user\.id\); else setSetupOpen\(true\)/);
  assert.match(todo, /!setupOpen && setupChecked && <AppWalkthrough/);
});

test("each quick tip shows once per account (any device), even if it's closed by leaving the page", () => {
  const server = read("server/ariseTodo.ts");
  // The account keeps the tips shown and whether tips are off, and saving setup doesn't drop them.
  assert.match(server, /tips: tipList\(seen\.tips\), tipsOff: seen\.tipsOff === true/);
  assert.match(server, /JSON\.stringify\(\{ setup: !!seen\.setup, walkthrough: !!seen\.walkthrough, tips: had, tipsOff:/);
  const walk = read("client/src/components/AppWalkthrough.tsx");
  // The account's tips are merged in before any tip shows.
  assert.match(walk, /void accountTips\(\)\.then\(\(acct\) => \{/);
  assert.match(walk, /\.\.\.acct\.tips\]/);
  // Counted as seen the moment it shows, on this device and the account.
  assert.match(walk, /writeGuide\(userId, \{ seen: \[\.\.\.new Set\(\[\.\.\.g\.seen, next\.key\]\)\], off: g\.off \}\);\n\s*markTipShowing\(\);\n\s*markTippedToday\(userId\);\n\s*saveTips\(\{ tips: \[next\.key\] \}\);\n\s*setTip\(next\);/);
  // Never two at once (another hub or split screen).
  assert.match(walk, /document\.querySelector\('\[data-testid="guide-tip"\]'\)/);
  // Turn off tips counts everywhere; ⋯ → How to use starts them over everywhere.
  assert.match(walk, /if \(off\) saveTips\(\{ tipsOff: true \}\);/);
  assert.match(walk, /saveTips\(\{ tipsReset: true \}\); forgetAccountTips\(\);/);
});

test("Arise asks: clean icons (no emoji), the back button inside the card, every hub", () => {
  const ui = read("client/src/components/teacher-hub/AriseAsks.tsx");
  assert.doesNotMatch(ui, /KIND_EMOJI/);
  assert.doesNotMatch(ui, /[\u{1F300}-\u{1FAFF}✉✅✨]/u);
  assert.match(ui, /data-testid="arise-asks-back"/);
  assert.match(ui, /<KindIcon kind=\{a\.kind\} \/>/);
  const tasks = read("client/src/components/teacher-hub/HubTasks.tsx");
  assert.doesNotMatch(tasks, /← Back to to-dos/);
  assert.match(tasks, /onBack=\{\(\) => \{ setAiTab\(false\); openAsk\(null\); \}\}/);
  // LifeHub/FamilyHub and WorkHub both use these Tasks.
  assert.match(read("client/src/components/family-hub/LifeTasksScreen.tsx"), /from "@\/components\/teacher-hub\/HubTasks"/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /from "@\/components\/teacher-hub\/HubTasks"/);
});

test("a quick tip shows once: the same plugin in another hub, two copies of the app, and two saves at once (Dec 2, 2026)", async () => {
  const { tipSeen, tipFamily } = await import("../shared/guideTips");
  assert.equal(tipFamily("plugin:work-quizzes"), "plugin:quizzes");
  assert.ok(tipSeen("plugin:work-quizzes", ["plugin:life-quizzes"]), "seen in LifeHub counts in WorkHub");
  assert.ok(tipSeen("plugin:life-fit-recovery", ["plugin:life-fit-recovery"]));
  assert.ok(!tipSeen("plugin:life-fit-water", ["plugin:life-fit-recovery"]));
  assert.ok(!tipSeen("store", ["hub:work"]));
  const w = readFileSync("client/src/components/AppWalkthrough.tsx", "utf8");
  assert.match(w, /merge\(await accountTips\(true\)\)/, "asks the account again just before showing one");
  assert.match(w, /tipShowingElsewhere\(\)/, "one at a time across both sides of split screen");
  const server = readFileSync("server/ariseTodo.ts", "utf8");
  assert.match(server, /seenSaving\.set\(userId, chain\)/, "saves for one account go one at a time, so none is lost");
});

test("quick tips stop by themselves: one a day at most, three ever per account (Dec 2, 2026)", () => {
  const w = readFileSync("client/src/components/AppWalkthrough.tsx", "utf8");
  assert.match(w, /export const TIP_LIMIT = 3;/);
  assert.match(w, /if \(g\.seen\.length >= TIP_LIMIT \|\| tippedToday\(userId\)\) return null;/);
  assert.match(w, /markTipShowing\(\);\n\s*markTippedToday\(userId\);/);
  assert.match(w, /localStorage\.removeItem\(DAY_KEY\(userId\)\)/, "How to use starts them over");
});
