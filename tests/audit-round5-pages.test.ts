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

test("trackers name Todo Super App, not the old Cooked app", () => {
  assert.doesNotMatch(read("client/src/pages/fit/FitTrackers.tsx"), /Cooked account/);
  assert.match(read("client/src/pages/fit/FitCircle.tsx"), /Join my workout circle on Todo Super App!/);
  assert.match(read("client/src/pages/fit/FitSleepLab.tsx"), /inDuo \? "Todo Super App" : "Cooked"/);
});

test("the plain phone look keeps fitness pages and the App Store card grey, not violet", () => {
  const css = read("client/src/quiet-menu.css"), fit = read("client/src/pages/fit/fitUi.tsx");
  assert.match(fit, /html:has\(\[data-phone-look="lilac"\]\[data-phone-night\]\)\[data-fit-duo="dark"\]\{--fit-bg:#191919!important;/);
  assert.match(fit, /html:has\(\[data-phone-look="lilac"\]:not\(\[data-phone-night\]\)\)\[data-fit-duo="light"\]\{--fit-bg:#ffffff!important;/);
  assert.match(css, /\[data-phone-look="lilac"\]:not\(\[data-phone-night\]\) \[data-testid="get-todo-app"\] \{/);
});

test("a guided session's blurb never names a length that can disagree with the minutes shown beside it", async () => {
  const { SESSIONS } = await import("../shared/fitSessions");
  const words = /\b(one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|\d+)[ -](minutes?|min)\b/i;
  // Couch to 5K blurbs give the running time, worked out from the plan itself.
  for (const s of SESSIONS.filter((x) => x.category !== "c25k")) assert.doesNotMatch(s.blurb, words, s.id);
});

test("readiness never says you slept well when no sleep has been tracked", async () => {
  const { readiness } = await import("../shared/fitReadiness");
  const r = readiness({ workouts: [], sleep: { nights: [] } } as never);
  assert.doesNotMatch(r.advice, /slept well/);
});

test("fitness pages inside Todo Super App don't send people to the old Cooked iPhone app", () => {
  for (const f of ["FitSiri", "FitGym", "FitSleep", "FitApps", "FitOnboard", "FitHealth"]) assert.doesNotMatch(read(`client/src/pages/fit/${f}.tsx`), /Cooked iPhone app/, f);
  assert.match(read("client/src/pages/fit/fitUi.tsx"), /export function AppName\(\) \{ return <>\{useContext\(InDuoCtx\) \? "Todo Super App" : "Cooked"\}<\/>; \}/);
});

test("Eat Out keeps the whole 'What should I order?' question in one card", () => {
  const near = read("client/src/pages/fit/FitNearby.tsx");
  assert.match(near, /data-testid="fit-menu-place" \/>\n      \{askRow\}\n    <\/Card>\}/);
  assert.doesNotMatch(read("client/src/pages/fit/FitRun.tsx"), /Location is off for Cooked/);
});

test("the daily brief's phone-size icon buttons say what they do", () => {
  const b = read("client/src/components/DailyBrief.tsx");
  assert.match(b, /onClick=\{speak\} aria-label=\{speaking \? "Stop reading" : "Read aloud"\}/);
  assert.match(b, /onClick=\{\(\) => void copy\(\)\} aria-label=\{copied \? "Copied" : "Copy the brief"\}/);
});

test("Eat Out and Gyms don't say 'Finding you…' under a location error", () => {
  assert.match(read("client/src/pages/fit/FitNearby.tsx"), /from \? from\.label : err \? "No place set yet" : "Finding you…"/);
});

test("at night, plugin pages' chips, sort menus and dark 'on' chips use the charcoal colours, not navy", () => {
  const q = read("client/src/quiet-menu.css");
  assert.match(q, /main button\[class\*="ring-slate"\]\{--tw-ring-color:var\(--qn-line\)!important\}/);
  assert.match(q, /main :is\(button,select,input,textarea\)\[class\*="border-slate"\]:not\(:focus\)\{border-color:var\(--qn-line\)!important\}/);
  assert.match(q, /main button\[class~="bg-slate-900"\]\{background-color:var\(--qn-text\)!important;color:var\(--qn-page\)!important\}/);
});

test("a computer's side menu doesn't reorder under the pointer when a plugin is opened", () => {
  const m = read("client/src/lib/menuUse.ts");
  assert.match(m, /document\.querySelector\("\[data-quiet-menu\]:hover"\); if \(side\) side\.addEventListener\("pointerleave", f, \{ once: true \}\); else f\(\);/);
  assert.match(m, /window\.addEventListener\(CHANGED, later\);/);
});

test("FamilyHub's start page follows Night instead of staying bright white", () => {
  const f = read("client/src/pages/FamilyHub.tsx");
  assert.match(f, /const \[night\] = useState\(\(\) => readNight\("life"\)\);/);
  assert.match(f, /night \? `bg-\[#191919\] \$\{NIGHT_START\}` : "bg-\[#f6f7fc\]"/);
  assert.match(f, /<HubSwitch current="family" night=\{night\} \/>/);
});
