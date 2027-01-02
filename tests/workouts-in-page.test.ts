// Workouts in a hub, rebuilt (the owner, Dec 7, 2026: "access everything without pop up", in the new look, and
// "build a workout easily"): its screens open in the page, the newest showing in the page's place, with Back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ui = readFileSync("client/src/pages/fit/fitUi.tsx", "utf8");
const app = readFileSync("client/src/pages/fit/FitApp.tsx", "utf8");

test("a sheet or full-screen layer in Workouts goes into the page, not over it", () => {
  assert.match(ui, /export const FitPagesCtx = createContext<HTMLElement \| null>\(null\);/);
  assert.match(ui, /if \(host\) return createPortal\(<div data-fit-subpage="">\{children\}<\/div>, host\);/);
  assert.match(ui, /if \(pages\) return <Layer><section aria-label=\{title\} data-testid=\{testId\} data-fit-page="">/);
  assert.match(ui, /data-testid="fit-page-back"><ArrowLeft className="h-4 w-4" \/>Back<\/button>/);
  // Only the newest shows; the page hides under it; a full-screen layer lies in the page's flow.
  assert.match(ui, /\[data-fit-subpages\]>\[data-fit-subpage\]:not\(:last-child\)\{display:none\}/);
  assert.match(ui, /\[data-fit-pages\]:has\(>\[data-fit-subpages\]>\[data-fit-subpage\]\)>\[data-fit-pagebody\]\{display:none\}/);
  assert.match(ui, /\[data-fit-subpages\]>\[data-fit-subpage\]>\.fixed\.inset-0\{position:relative!important/);
  // A page doesn't lock the page's scroll the way a sheet does.
  assert.match(ui, /duo && !inline && !pages \? lockPageScroll/);
});

test("only Workouts (the tracker with Train) gets it, and the plain hub look", () => {
  assert.match(app, /const workoutsPage = !!only\?\.parts\.some\(\(x\) => x\.id === "train"\);/);
  assert.match(app, /<FitPlainCtx\.Provider value=\{workoutsPage\}><FitPagesCtx\.Provider value=\{workoutsPage \? pagesHost : null\}>/);
  assert.match(app, /<div ref=\{setPagesHost\} data-fit-subpages="" data-testid="fit-subpages" \/>/);
  assert.match(ui, /\[data-fit-workouts\]\{--fit-font:'Inter'/);
  // No cover art in the plain look: cards, tiles and today's workout.
  assert.match(readFileSync("client/src/pages/fit/FitVideo.tsx", "utf8"), /if \(useContext\(FitPlainCtx\)\) \{/);
  assert.match(readFileSync("client/src/pages/fit/fitArt.tsx", "utf8"), /if \(useContext\(FitPlainCtx\)\) return <span className=\{`grid shrink-0 place-items-center rounded-\[10px\]/);
  assert.match(readFileSync("client/src/pages/fit/FitSmart.tsx", "utf8"), /\{plain \? <div className="px-4 pt-4" data-testid=\{`\$\{testId\}-head`\}>/);
  // Workouts, Templates and Maxes as the underlined tab row.
  assert.match(readFileSync("client/src/pages/fit/FitGroupPage.tsx", "utf8"), /if \(plain\) return <button key=\{p\.id\} type="button" role=\{tool \? undefined : "tab"\}/);
});

test("Build a workout: pick exercises, then Start workout now or Save as template", () => {
  const ed = readFileSync("client/src/pages/fit/FitMaxes.tsx", "utf8");
  assert.match(ed, /title=\{building \? "Build a workout" :/);
  assert.match(ed, /footer=\{onStartNow \? <Btn className="w-full" disabled=\{!r\.exercises\.length\} onClick=\{\(\) => onStartNow\(r\)\} testId="fit-build-start">/);
  assert.match(app, /onStartNow=\{\(r\) => \{ setBuilding\(null\); setActive\(startWorkout\(\{ name: r\.name\.trim\(\) \|\| "Workout"/);
});

test("every part opens from the week: Train's parts scroll into view; tools open as pages", () => {
  assert.match(app, /if \(id === "gym" \|\| id === "scan" \|\| id === "gyms" \|\| id === "library" \|\| id === "ask"\) \{ setOver\(id\); return; \}/);
  assert.match(app, /\{over === "gym" && <GymSheet /);
  const train = readFileSync("client/src/pages/fit/FitTrain.tsx", "utf8");
  for (const id of ["extras", "types", "programs", "videos", "mytemplates", "stats", "history"]) assert.ok(train.includes(`id="fit-train-${id}"`), id);
  assert.match(train, /document\.getElementById\(`fit-train-\$\{goto\}`\)\?\.scrollIntoView/);
});

test("the Home heading hides while an app is open, in every hub", () => {
  // Since Dec 31, 2026 the page head shows in Spotlight and Marquee on a computer too (the owner: "on desktop the
  // settings button isn't here along with the logout button"); those looks keep their own Home heading, so this one
  // also waits for !spotHome && !spotTasks && !mqHome, the same in every hub.
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /\{!spotHome && !spotTasks && !mqHome && shown === "home" && !kitOpen && !notesAppOpen && !sheetsAppOpen && !driveOpen && !dropOpen && <h2 className="quiet-title flex items-center gap-3"><span className="min-w-0 flex-1">Home<\/span><span data-home-title-slot \/><\/h2>\}/);
  assert.match(readFileSync("client/src/pages/TeacherHub.tsx", "utf8"), /\{!spotHome && !spotTasks && !mqHome && tab === "overview" && !kitOpen && !store && <h2 className="quiet-title flex items-center gap-3"><span className="min-w-0 flex-1">Home<\/span><span data-home-title-slot \/><\/h2>\}/);
});

test("no plan yet: the week asks to pick one, three to open and See all plans, and Not now quiets it for a week", () => {
  const week = readFileSync("client/src/pages/fit/FitWeek.tsx", "utf8");
  assert.match(week, /const askPlan = !data\.program && !later;/);
  assert.match(week, /data-testid="fit-pick-plan"/);
  assert.match(week, /onClick=\{\(\) => onPlan\(p\.id\)\}/);
  assert.match(week, /onClick=\{\(\) => onGo\("programs"\)\}[^\n]*data-testid="fit-pick-plan-all">See all plans/);
  assert.match(week, /Date\.now\(\) \+ 7 \* 864e5/);
  assert.match(app, /\{planOpen && PROGRAM_BY_ID\.get\(planOpen\) && <ProgramDetail /);
});

test("Premium, Settings and Edit tabs open in Workouts' page too, in the plain look", () => {
  const plus = readFileSync("client/src/pages/fit/FitPlus.tsx", "utf8");
  assert.match(plus, /\{open && !hosted && <PlusSheet /);
  assert.match(plus, /export function PlusHost\(/);
  assert.match(plus, /setStatus\(\{ \.\.\.freeStatus\(\), \.\.\.got \}\)/, "a status missing fields can't break the Premium page");
  assert.match(app, /\{workoutsPage && <PlusHost say=\{say\} \/>\}/);
  const frame = readFileSync("client/src/pages/fit/FitSettingsFrame.tsx", "utf8");
  assert.match(frame, /if \(useContext\(FitPlainCtx\)\) return <Sheet title=\{title\} onClose=\{onClose\} testId=\{testId\} right=\{<Btn kind="soft"/);
  assert.match(app, /<SettingsFrame title="Health & Fitness" onClose=\{onClose\} testId="fit-duo-settings">/);
  assert.match(readFileSync("client/src/pages/fit/FitTabsEditor.tsx", "utf8"), /<SettingsFrame title="Edit Tabs"/);
  assert.match(app, /isNativeApp\(\) \|\| !status\.price \? "Get Premium"/, "no \"Get Premium · undefined\"");
});
