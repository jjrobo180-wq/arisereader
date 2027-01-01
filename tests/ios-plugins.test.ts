// The owner's picked plugin layouts (the canvas "Plugin prototypes: 5 layouts each", Dec 31, 2026), built on the
// shared iOS kit (components/ios/IosKit.tsx). Each plugin's test checks its layout's parts are there.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { memoriesOf, slideshowLength, type FpLibItem } from "../shared/familyPhotos";
const read = (p: string) => readFileSync(p, "utf8");

test("the iOS kit: day and night colors, the plugin's accent, tabs under the title and a button above the hub's menu", () => {
  const css = read("client/src/components/ios/ios.css"), kit = read("client/src/components/ios/IosKit.tsx");
  assert.match(css, /\.ios \{[^}]*--bg: #ffffff/);
  assert.match(css, /\.ios\.is-night \{[^}]*--bg: #000000/);
  assert.match(css, /\.ios-float \{[^}]*bottom: calc\(max\(\.75rem, env\(safe-area-inset-bottom\)\) \+ 74px\)/, "just above the hub's menu");
  for (const part of ["IosPage", "IosLarge", "IosTabs", "IosSeg", "IosGroup", "IosRow", "IosCard", "IosRing", "IosBars", "IosLine", "IosHero", "IosSheet", "IosFloat", "IosFab"])
    assert.match(kit, new RegExp(`export function ${part}\\b`), part);
});

const item = (at: string, i: number, kind: "photo" | "video" = "photo"): FpLibItem => ({ post: `p${i}`, at, by: "Mom", hearted: false, mine: false,
  media: { id: `m${i}`, path: `f${i}`, kind, contentType: "image/jpeg", size: 1 } });

test("1 Family Photos, layout D: the memory on top is today's date in years past, then each month, with a slideshow length", () => {
  const items = [item("2026-12-31T10:00:00Z", 1), item("2026-12-25T10:00:00Z", 2), item("2025-12-31T10:00:00Z", 3), item("2025-12-31T11:00:00Z", 4, "video"), item("2026-11-02T10:00:00Z", 5)];
  const m = memoriesOf(items, "2026-12-31");
  assert.equal(m[0].label, "1 year ago today");
  assert.equal(m[0].kicker, "ON THIS DAY");
  assert.deepEqual(m.slice(1).map((x) => x.label), ["December 2026", "November 2026", "December 2025"]);
  assert.equal(slideshowLength(m[0].items), "0:11");
  const app = read("client/src/components/family-photos/FamilyPhotosApp.tsx");
  assert.match(app, /<IosHero height=\{430\}>/);
  assert.match(app, /<IosSheet testId="fp-sheet">/);
  assert.match(app, /useState<"feed" \| LibTab>\("memories"\)/, "opens on Memories, as on the canvas");
  assert.match(app, />Family Photos<\/h1>/, "the store's name in the sheet");
  for (const t of ["Memories", "Library", "Albums", "Feed"]) assert.match(app, new RegExp(`label: "${t}"`));
});

test("2 Food Diary, layout B: label nutrients are read, saved and added up; calories left counts exercise", async () => {
  const { parseOffProduct, parseFdcFood, cleanAiFoods } = await import("../shared/foodLookup");
  const { cleanFit } = await import("../shared/fit");
  const { dayNutrients, nutrientText, exerciseKcal, caloriesLeft, weekCalories, logStreak, NUTRIENTS } = await import("../shared/foodDiary");
  // Open Food Facts gives grams per serving; sodium and vitamins are turned into mg and µg.
  const off = parseOffProduct({ product_name: "Oat bar", serving_size: "40 g", nutriments: { "energy-kcal_serving": 180, proteins_serving: 4, carbohydrates_serving: 28, fat_serving: 6, fiber_serving: 3, sugars_serving: 11, sodium_serving: 0.12, "vitamin-d_serving": 0.000002 } });
  assert.ok(off?.n, "the bar's label nutrients were read");
  assert.equal(off!.n!.fiber, 3); assert.equal(off!.n!.sodium, 120); assert.equal(off!.n!.vitD, 2);
  const fdc = parseFdcFood({ description: "Banana", foodNutrients: [{ nutrientNumber: "208", value: 89 }, { nutrientNumber: "203", value: 1.1 }, { nutrientNumber: "205", value: 23 }, { nutrientNumber: "204", value: 0.3 }, { nutrientNumber: "291", value: 2.6 }, { nutrientNumber: "306", value: 358 }] });
  assert.ok(fdc?.n?.fiber && fdc.n.potassium, "USDA fiber and potassium were read");
  assert.equal(cleanAiFoods({ items: [{ name: "Apple", serving: "1 medium", calories: 95, protein: 0.5, carbs: 25, fat: 0.3, fiber: 4.4, sodium: 2 }] })[0]?.n?.fiber, 4.4);
  // Saving keeps them, and drops what isn't a number.
  const saved = cleanFit({ v: 1, foods: [{ id: "a", date: "2026-12-31", meal: "lunch", name: "Bowl", kcal: 800, p: 40, c: 80, f: 20, servings: 1, n: { fiber: 14, sodium: 1400, iron: "x", bogus: 5 } }] });
  assert.deepEqual(saved.foods[0].n, { fiber: 14, sodium: 1400 });
  const foods = [
    { id: "1", date: "2026-12-31", meal: "breakfast", name: "Yogurt", kcal: 260, p: 20, c: 32, f: 6, servings: 2, n: { calcium: 250, sodium: 80 } },
    { id: "2", date: "2026-12-31", meal: "lunch", name: "Quick add", kcal: 500, p: 0, c: 0, f: 0, servings: 1 },
    { id: "3", date: "2026-12-30", meal: "dinner", name: "Salmon", kcal: 640, p: 42, c: 70, f: 18, servings: 1 },
    { id: "4", date: "2026-12-28", meal: "dinner", name: "Pasta", kcal: 700, p: 20, c: 90, f: 20, servings: 1 },
  ] as any[];
  const day = dayNutrients(foods, "2026-12-31");
  assert.deepEqual(day, { total: { calcium: 500, sodium: 160 }, known: 1, of: 2 });
  assert.equal(nutrientText("calcium", 650), "50%"); assert.equal(nutrientText("sodium", 1640), "1,640 mg"); assert.equal(nutrientText("fiber", undefined), "—");
  assert.equal(NUTRIENTS.length, 9);
  // A 45-minute workout and a 30-minute walk at 80 kg: 5 × 80 × .75 + 3.5 × 80 × .5 = 440.
  assert.equal(exerciseKcal({ workouts: [{ date: "2026-12-31", secs: 2700 }] as any, runs: [{ date: "2026-12-31T08:00", kind: "walk", secs: 1800 }] }, "2026-12-31", 80), 440);
  assert.equal(caloriesLeft(2100, 1020, 440), 1520);
  const week = weekCalories(foods, "2026-12-31");
  assert.equal(week.length, 7); assert.equal(week[6].kcal, 1020); assert.equal(week[5].kcal, 640); assert.equal(week[4].kcal, 0);
  assert.equal(logStreak(foods, "2026-12-31"), 2);
  assert.equal(logStreak(foods.filter((f) => f.date !== "2026-12-31"), "2026-12-31"), 1, "today with nothing yet still counts yesterday's run");
  // The screen: layout B's parts, under the store's name.
  const src = readFileSync("client/src/pages/fit/FoodDiaryIos.tsx", "utf8");
  assert.match(src, /title="Food Diary"/);
  for (const id of ["fd-summary", "fd-scan", "fd-log", "fd-progress", "fd-nutrients", "fd-me"]) assert.ok(src.includes(id), id);
  assert.match(readFileSync("client/src/pages/fit/FitFood.tsx", "utf8"), /FitTitleCtx\) === "Food Diary"/);
});

test("3 Meal Prep & Grocery List, layout D: prep day is a guided timer built from the week's recipes, saved as it goes", async () => {
  const m = await import("../shared/mealPrepPlus");
  const { cleanFit } = await import("../shared/fit");
  const { RECIPES } = await import("../shared/fitRecipes");
  assert.equal(m.stepMinutes("Steam the broccoli 4–5 minutes"), 5);
  assert.equal(m.stepMinutes("Simmer 20 to 25 min, stirring"), 25);
  assert.equal(m.stepMinutes("Bake for 1 hour"), 60);
  assert.equal(m.stepMinutes("Cover and refrigerate overnight (or at least 4 hours)."), 0);
  assert.equal(m.stepMinutes("Top with berries."), 0);
  const chili = RECIPES.find((r) => r.name === "White chicken chili")!;
  const oats = RECIPES.find((r) => r.name === "Protein overnight oats")!;
  const prep = { start: "2026-12-28", foods: [
    { id: "a", date: "2026-12-28", meal: "dinner", name: chili.name, kcal: 480, p: 40, c: 40, f: 12, servings: 1 },
    { id: "b", date: "2026-12-29", meal: "lunch", name: chili.name, kcal: 480, p: 40, c: 40, f: 12, servings: 1 },
    { id: "c", date: "2026-12-30", meal: "breakfast", name: oats.name, kcal: 420, p: 33, c: 52, f: 9, servings: 1 },
    { id: "d", date: "2026-12-28", meal: "snack", name: "Hard-boiled eggs", kcal: 140, p: 12, c: 1, f: 10, servings: 1 },
    { id: "e", date: "2026-12-29", meal: "snack", name: "Hard-boiled eggs", kcal: 140, p: 12, c: 1, f: 10, servings: 1 },
    { id: "f", date: "2026-12-30", meal: "snack", name: "Apple", kcal: 95, p: 0, c: 25, f: 0, servings: 1 },
  ] } as any;
  const steps = m.prepSteps(prep, RECIPES);
  assert.equal(steps.length, chili.steps.length + oats.steps.length + 2, "each recipe's steps once, the eggs as one batch, then portioning");
  assert.match(steps[0].text, /\(2 servings\)$/, "the chili is planned twice, so make 2 servings");
  assert.equal(steps[0].dish, chili.name);
  assert.equal(steps[steps.length - 2].text, "Make Hard-boiled eggs, 2 servings");
  assert.equal(steps[steps.length - 1].text, "Portion into 5 containers");
  assert.ok(!steps.some((s) => s.dish === "Apple"), "a food planned once is not prepped");
  assert.deepEqual(m.prepDishes(steps), [chili.name, oats.name, "Hard-boiled eggs"]);
  assert.equal(m.prepSteps({ start: "2026-12-28", foods: [] }, RECIPES).length, 0);
  assert.equal(m.prepLength([{ id: "1", text: "", dish: "", mins: 45 }]), "about 45 min");
  assert.equal(m.prepLength([{ id: "1", text: "", dish: "", mins: 100 }]), "about 1.5 hours");
  // The timer: a timed step waits to be started; an untimed one counts up; +1 min; pause; next; done.
  const t0 = 1_800_000_000_000;
  const timed = [{ id: "1", text: "Roast", dish: "Potatoes", mins: 10 }, { id: "2", text: "Chop", dish: "Peppers", mins: 0 }, { id: "3", text: "Portion", dish: "", mins: 0 }];
  let run = m.startPrep(timed, "2026-12-31", t0);
  assert.deepEqual(m.prepClock(run, t0), { step: { ...timed[0], done: false }, timed: true, secs: 600, running: false, over: false, total: 600 });
  run = m.togglePrep(run, t0);
  assert.equal(run.endsAt, t0 + 600_000);
  assert.equal(m.prepClock(run, t0 + 60_000).secs, 540);
  run = m.addPrepMinutes(run, 1, t0 + 60_000);
  assert.equal(m.prepClock(run, t0 + 60_000).secs, 600);
  run = m.togglePrep(run, t0 + 120_000);
  assert.equal(run.endsAt, undefined); assert.equal(run.left, 540, "paused with 9 minutes left");
  assert.equal(m.prepClock(m.togglePrep(run, t0 + 200_000), t0 + 200_000 + 540_000).over, true, "rings when it runs out");
  run = m.nextPrep(run, t0 + 130_000);
  assert.equal(run.at, 1); assert.equal(run.steps[0].done, true); assert.equal(run.since, t0 + 130_000);
  assert.deepEqual([m.prepClock(run, t0 + 190_000).timed, m.prepClock(run, t0 + 190_000).secs], [false, 60], "an untimed step counts up");
  const withTimer = m.addPrepMinutes(run, 5, t0 + 190_000);
  assert.equal(withTimer.endsAt, t0 + 190_000 + 300_000); assert.equal(withTimer.since, undefined);
  run = m.checkPrepStep(run, 0, t0);
  assert.equal(run.steps[0].done, false, "tapping a done step undoes it");
  run = m.nextPrep(m.nextPrep(m.nextPrep(run, t0), t0), t0);
  assert.equal(run.at, 3, "every step done");
  // Saved with the rest, and cleaned.
  const saved = cleanFit({ v: 1, prepRun: { ...m.startPrep(timed, "2026-12-31", t0), endsAt: t0 + 5000, steps: [...timed, { text: "" }, { id: "x", text: "Wash up", mins: 9999 }] } });
  assert.equal(saved.prepRun?.steps.length, 4); assert.equal(saved.prepRun?.steps[3].mins, 600); assert.equal(saved.prepRun?.endsAt, t0 + 5000);
  assert.equal(cleanFit({ v: 1, prepRun: { day: "nope", steps: timed } }).prepRun, undefined);
  // The screen: layout D's parts, under the store's name, in every hub's tracker.
  const src = readFileSync("client/src/pages/fit/MealPrepIos.tsx", "utf8");
  assert.equal(m.MEAL_PREP_NAME, "Meal Prep & Grocery List");
  assert.match(src, /<IosNav title=\{MEAL_PREP_NAME\}/);
  assert.match(src, /<IosHero height=\{372\}>/);
  assert.match(src, /PREP DAY · STEP \{run\.at \+ 1\} OF \{run\.steps\.length\}/);
  for (const id of ["mp-sheet", "mp-tab-plan", "mp-tab-recipes", "mp-tab-grocery", "mp-tab-prepday", "mp-plus", "mp-pause", "mp-next", "mp-start"]) assert.ok(src.includes(`"${id}"`), id);
  assert.match(readFileSync("client/src/pages/fit/FitMealPrep.tsx", "utf8"), /schedule: \{ at: new Date\(run\.endsAt\)/, "a phone notification when a step's timer ends");
  assert.match(readFileSync("client/src/pages/fit/FitGroupPage.tsx", "utf8"), /group\.label === MEAL_PREP_NAME/);
  assert.match(readFileSync("client/src/components/super-apps/CookedInDuo.tsx", "utf8"), /"life-fit-meal-prep"/);
});

test("6 Arise Notetaker, layout D: recording takes the whole screen with the time, live sound and the transcript", () => {
  const src = readFileSync("client/src/components/notetaker/NotetakerApp.tsx", "utf8");
  const css = readFileSync("client/src/components/notetaker/notetaker.css", "utf8");
  assert.match(src, /if \(recording \|\| phase === "saving"\) return <div className="nt-live"/);
  assert.match(css, /\.nt-live \{ position: fixed; inset: 0; z-index: 95;/, "over the hub's banner and menu");
  assert.match(src, /<h2[^>]*>Live transcript<\/h2>/);
  for (const id of ["notetaker-mark", "notetaker-stop", "notetaker-pause", "notetaker-clock"]) assert.ok(src.includes(`data-testid="${id}"`), id);
  assert.match(src, /setWave\(\(w\) => \[\.\.\.w\.slice\(1\), level\]\)/, "the waveform is the microphone's real level");
  assert.match(src, /for \(const x of r\.segments!\) by\.set\(x\.idx, x\)/, "a line sent twice shows once");
});

test("7 Yoga, D as the home page and C as the menu: today's flow big, flow cards by time of day, the session on D", async () => {
  const { yogaToday, YOGA_SHELVES } = await import("../shared/yogaPlus");
  const { sessionsIn, SESSION_BY_ID } = await import("../shared/fitSessions");
  const list = sessionsIn("yoga");
  assert.equal(yogaToday(list, "yoga-core", 8, []).id, "yoga-core", "the challenge's day comes first");
  assert.equal(yogaToday(list, undefined, 7, []).id, "yoga-morning");
  assert.equal(yogaToday(list, undefined, 21, []).id, "yoga-bedtime");
  assert.equal(yogaToday(list, undefined, 14, ["yoga-hips"]).id, "yoga-hips", "a favorite in the middle of the day");
  for (const ids of Object.values(YOGA_SHELVES)) for (const id of ids) assert.ok(SESSION_BY_ID.get(id), id);
  const src = readFileSync("client/src/pages/fit/YogaIos.tsx", "utf8");
  assert.match(src, /<IosNav title="Yoga"/);
  for (const id of ["yoga-start", "yoga-sheet", "yoga-tab-today", "yoga-tab-flows", "yoga-tab-progress", "yoga-flow", "yoga-fav", "yoga-remind-on", "yoga-build-float"]) assert.ok(src.includes(`"${id}"`), id);
  assert.match(src, /<SessionPlayer session=\{playing\} ios=\{\{ accent: YOGA_ACCENT, title: "Yoga" \}\}/);
  const player = readFileSync("client/src/pages/fit/FitSession.tsx", "utf8");
  assert.match(player, /\{session\.name\.toUpperCase\(\)\} · \{i \+ 1\} OF \{session\.phases\.length\}/);
  assert.match(player, />Up next</);
  assert.match(readFileSync("client/src/pages/fit/FitApps.tsx", "utf8"), /props\.kind === "yoga" && props\.inline && title === "Yoga"/);
});

test("8 Arise Document Sign, layout E: a document's full record, with who it's waiting on, Activity, Signers and Details", () => {
  const src = readFileSync("client/src/components/sign/SignApp.tsx", "utf8");
  assert.match(src, /<IosNav back left="Back" onLeft=\{onBack\} title="Arise Document Sign"/);
  assert.match(src, /`Waiting on \$\{waitingOn\.map/);
  assert.match(src, /options=\{\[\["history", "Activity"\], \["people", "Signers"\], \["doc", "Details"\]\]\}/);
  assert.match(src, /useState<"people" \| "doc" \| "history">\("history"\)/, "it opens on Activity");
  assert.match(src, /\[\.\.\.env\.audit\]\.reverse\(\)/, "newest first, from the document's own history");
  for (const id of ["sign-history", "sign-detail-person", "sign-detail-new", "sign-download"]) assert.ok(src.includes(id), id);
});

test("9 Photo & File Storage, E and B: Recents is the dashboard, Activity is day by day, Browse is every file", async () => {
  const { driveActivity, driveSpaceByKind } = await import("../shared/driveApp");
  const f = (id: string, type: string, size: number, at: string, extra = {}) => ({ id, path: id, name: `${id}.x`, size, contentType: type, uploadedAt: at, ...extra });
  const files = [f("a", "image/jpeg", 100, "2026-12-31T09:00:00"), f("b", "image/jpeg", 100, "2026-12-31T09:05:00"), f("c", "application/pdf", 50, "2026-12-30T12:00:00", { folder: "Taxes" }),
    f("d", "video/mp4", 900, "2026-11-01T12:00:00"), f("e", "application/pdf", 20, "2026-10-01T12:00:00", { deletedAt: "2026-12-31T08:00:00" })];
  assert.deepEqual(driveSpaceByKind(files as any), { photos: 200, videos: 900, files: 70, other: 0 });
  const week = driveActivity(files as any, "week", new Date("2026-12-31T18:00:00"));
  assert.deepEqual(week.map((d) => d.label), ["Today", "Yesterday"]);
  assert.deepEqual(week[0].events.map((e) => e.title), ["You added 2 photos", "You deleted 1 item"]);
  assert.equal(week[1].events[0].sub, "Taxes");
  assert.equal(driveActivity(files as any, "day", new Date("2026-12-31T18:00:00")).length, 1);
  const src = readFileSync("client/src/components/family-hub/DriveApp.tsx", "utf8");
  for (const id of ["drive-space", "drive-status", "drive-recent", "drive-open-trash", "drive-activity", "drive-tab-recents", "drive-tab-activity", "drive-tab-browse"]) assert.ok(src.includes(id), id);
});

test("10 Send Files to Your Devices, layout C: photos edge to edge, tick several, Send from the floating button", () => {
  const src = readFileSync("client/src/components/family-hub/DropApp.tsx", "utf8");
  assert.match(src, /<h2[^>]*>Send Files to Your Devices<\/h2>/);
  assert.match(src, /tabs=\{\[\{ id: "send", label: "Send"/);
  assert.match(src, /options=\{\[\["photos", "Photos"\], \["files", "Files"\], \["recent", "Recent"\]\]\}/);
  assert.match(src, /`Send \$\{selected\.length\}`/);
  assert.match(src, /await upload\(selected\.map\(\(p\) => p\.file\)\)/, "the ticked ones go through the same upload, each its own drop");
  for (const id of ["drop-grid", "drop-picked", "drop-send-float", "drop-code-input", "drop-notify"]) assert.ok(src.includes(id), id);
});

test("11 Period Tracker, layout D: the cycle as a ring with today on it; log, calendar, insights and settings in the sheet", async () => {
  const { cycleRing } = await import("../shared/fitCycle");
  const r = cycleRing({ cycleLength: 28, periodLength: 5, lastStart: "2026-12-06", dayOfCycle: 26, fertileStart: "2026-12-15", fertileEnd: "2026-12-20" });
  assert.deepEqual(r.arcs.map((a) => a.kind), ["period", "follicular", "fertile", "luteal"]);
  assert.equal(r.arcs[0].to, 5 / 28);
  assert.equal(r.arcs[2].from, 9 / 28); assert.equal(r.arcs[2].to, 15 / 28);
  assert.ok(Math.abs((r.at ?? 0) - 25.5 / 28) < 1e-9, "today near the end of the cycle");
  assert.equal(cycleRing({ cycleLength: 28, periodLength: 5, lastStart: null, dayOfCycle: null, fertileStart: null, fertileEnd: null }).at, null);
  const src = readFileSync("client/src/pages/fit/PeriodIos.tsx", "utf8");
  assert.match(src, /<IosNav title="Period Tracker"/);
  for (const id of ["period-today-dot", "period-days", "period-tab-today", "period-tab-calendar", "period-tab-insights", "period-tab-settings", "period-remind", "period-start"]) assert.ok(src.includes(id), id);
  assert.match(readFileSync("client/src/pages/fit/FitTrackers.tsx", "utf8"), /useContext\(FitTitleCtx\) === "Period Tracker"/);
});

test("12 Potty Training, D and A: the timer huge with one-tap logging, today's list in the sheet", () => {
  const ios = readFileSync("client/src/components/pro/potty/PottyIos.tsx", "utf8");
  const app = readFileSync("client/src/components/pro/potty/PottyApp.tsx", "utf8");
  assert.match(ios, /"Potty time in"/);
  for (const k of ["pee", "poop", "acc-pee"]) assert.ok(ios.includes(`["${k}",`), k);
  assert.match(ios, /`Today · \$\{wins\} on the potty, \$\{oops\} accident/);
  assert.doesNotMatch(ios, /KINDS\[e\.kind\]\.emoji/, "symbols, not emoji, in the list");
  // Jan 1, 2027: taller, for the Stop and Restart row under the timer and the Ate and Drank pills.
  assert.match(app, /<IosHero height=\{520\}><PottyFocus \/><\/IosHero>/);
  for (const id of ["potty-tab-today", "potty-tab-rewards", "potty-tab-charts", "potty-tab-settings"]) assert.ok(app.includes(id), id);
  assert.match(app, /className="potty-app potty-legacy"/, "the app's older pages keep their own look inside the sheet");
});

test("13 Local Places & Reviews, D and A: the list of places first, and a place's own page with its picture on top", () => {
  const src = readFileSync("client/src/components/local/LocalApp.tsx", "utf8");
  assert.match(src, /<IosLarge title="Local Places & Reviews"/);
  assert.match(src, /placeholder="Search places near you"/);
  assert.match(src, /<IosHero height=\{250\}/);
  for (const w of ["Directions", "Call", "Website", "Add to plan"]) assert.ok(src.includes(`/>${w}</`), w);
  for (const id of ["local-place", "local-place-view", "local-place-sheet", "local-review", "local-open-now", "local-share"]) assert.ok(src.includes(id), id);
});

test("14 Breathing & Meditation, layout C: courses and breathing as big calm cards, the round button starts a silent timer", async () => {
  const { silentSit, courseFirst, COURSES } = await import("../shared/meditatePlus");
  const s = silentSit(10);
  assert.equal(s.phases.reduce((t, p) => t + p.secs, 0), 600);
  assert.ok(s.phases.every((p) => p.kind === "still"), "no voice cues to breathe in and out");
  assert.equal(courseFirst(undefined).id, COURSES[0].id);
  assert.equal(courseFirst({ courses: { sleep5: [1, 2] } }).id, "sleep5", "a course under way comes first");
  const src = readFileSync("client/src/pages/fit/MindIos.tsx", "utf8");
  assert.match(src, /<h1[^>]*>Breathing &amp; Meditation<\/h1>/);
  for (const id of ["mind-tab-today", "mind-tab-courses", "mind-tab-breathe", "mind-timer", "mind-timer-start", "mind-remind", "mind-now"]) assert.ok(src.includes(id), id);
  assert.match(readFileSync("client/src/pages/fit/FitApps.tsx", "utf8"), /props\.kind === "mind" && props\.inline && title === "Breathing & Meditation"/);
});

test("15 Night Clock & Sleep Sounds, D and C: sounds you mix, up to three at their own volume, and the dim red night clock", async () => {
  const { toggleSound, cleanMix, mixName, stopsIn, MAX_MIX } = await import("../shared/sleepMix");
  let m = toggleSound({}, "rain").mix; m = toggleSound(m, "fan").mix; m = toggleSound(m, "brown").mix;
  assert.equal(Object.keys(m).length, MAX_MIX);
  assert.equal(toggleSound(m, "ocean").full, true, "a fourth sound is refused");
  assert.equal(mixName(m), "Rain + Box fan + Brown noise");
  assert.deepEqual(toggleSound(m, "fan").mix, { rain: 60, brown: 60 });
  assert.deepEqual(cleanMix({ rain: 40, ocean: 200, fan: "x", thunder: 10 }), { rain: 40, thunder: 10 });
  assert.equal(stopsIn(Date.now() + 38 * 60_000 - 1000), "stops in 38 min");
  const src = readFileSync("client/src/components/night/NightClockApp.tsx", "utf8");
  assert.match(src, /<h1[^>]*>Night Clock &amp; Sleep Sounds<\/h1>/);
  assert.match(src, /color:#ff453a/, "dim red on black");
  for (const id of ["nightclock-tab-clock", "nightclock-tab-sounds", "nightclock-tab-alarm", "nightclock-moon", "nightclock-done", "nightclock-scenic", "nightclock-alarm-on"]) assert.ok(src.includes(id), id);
  assert.match(readFileSync("client/src/pages/ProApps.tsx", "utf8"), /if \(id === "nightclock"\) return/);
  assert.match(readFileSync("client/src/lib/nightAlarmPhone.ts", "utf8"), /export async function scheduleAlarm/);
});

test("16 Personal Trainer Hub, all five: B's dashboard over A's list, E's day by the hour, D's client page and C's chat", async () => {
  const { weekProgram, workoutLine, stepsAverage, shortCount, weightChange } = await import("../shared/trainerIos");
  const now = new Date("2026-12-31T12:00:00");
  const w = (date: string, done?: string) => ({ id: date, name: "Lower A", items: [{ exId: "s", name: "Squat", sets: 5, reps: "5", rest: 90 }, { exId: "r", name: "RDL", sets: 3, reps: "8", rest: 90 }], date, ...(done ? { done } : {}) });
  assert.deepEqual(weekProgram([w("2027-01-03"), w("2026-12-29", "x"), w("2026-12-27"), w("2026-12-26")], now).map((x) => x.date), ["2026-12-27", "2026-12-29"], "Sunday to Saturday");
  assert.equal(workoutLine(w("2026-12-29")), "Squat 5×5, RDL 3×8");
  assert.equal(stepsAverage({ "2026-12-31": 7000, "2026-12-30": 8000, "2026-12-01": 20000 }, 7, now), 7500);
  assert.equal(shortCount(7240), "7.2k");
  assert.equal(weightChange([{ date: "2026-12-05", kg: 80 }, { date: "2026-12-30", kg: 81 }], "kg", 30, now), 1);
  assert.equal(weightChange([{ date: "2026-12-30", kg: 81 }], "lb", 30, now), null);
  const ios = read("client/src/pages/trainer/TrainerIos.tsx"), app = read("client/src/pages/trainer/TrainerApp.tsx");
  assert.match(app, /<IosLarge long title="Personal Trainer Hub"/);
  for (const id of ["tr-today", "tr-unread", "tr-needs-checkin", "tr-schedule", "tr-session", "tr-rings", "tr-week-program", "tr-message", "tr-book", "tr-edit-program", "tr-this-week"]) assert.ok(ios.includes(id), id);
  assert.match(ios, /\["all", `All \$\{data\.clients\.length\}`\], \["needs", `Needs You/);
  assert.match(ios, /\["day", "Day"\], \["week", "Week"\], \["month", "Month"\]/);
  assert.match(read("client/src/pages/trainer/TrainerClient.tsx"), /if \(ios && data && data\.status !== "requested" && !deep\) return <ClientIos/);
});

test("19 Today in History, C and A: one story at a time as a full Wikipedia picture, and every event by era with its picture", async () => {
  const { bigPicture, swipeOrder } = await import("../shared/historyLook");
  assert.equal(bigPicture("https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Moon.jpg/320px-Moon.jpg"), "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Moon.jpg/800px-Moon.jpg");
  assert.equal(bigPicture("https://example.com/x.jpg"), "https://example.com/x.jpg");
  const e = (year: number, image: string) => ({ year, text: String(year), title: "", url: "", image });
  assert.deepEqual(swipeOrder([e(2000, ""), e(1999, "p"), e(1800, "q")]).map((x) => x.year), [1999, 1800, 2000], "pictures first");
  const src = read("client/src/components/family-hub/TodayInHistory.tsx");
  assert.match(src, /useReadView\("history", family, setFamily, "swipe"\)/, "Swipe (C) is the main page");
  for (const id of ["history-swipe", "history-story", "history-save", "history-list", "history-day", "history-surprise"]) assert.ok(src.includes(id), id);
  assert.match(src, /scroll-snap-type:y mandatory/, "swipe up for the next");
});

test("HIIT & Intervals C and Running & Trails B (Jan 1, 2027)", async () => {
  const { hiitLine, timerLine, weekDistance, nextC25k, c25kPattern } = await import("../shared/hiitRun");
  const { SESSION_BY_ID, sessionsIn } = await import("../shared/fitSessions");
  const { TIMER_PRESETS } = await import("../shared/fitTimers");
  assert.equal(hiitLine(SESSION_BY_ID.get("hiit-30-30")!), "9.0 / 3.5 mph");
  assert.match(hiitLine(SESSION_BY_ID.get("hiit-12-3-30")!), /^Incline to \d+%$/);
  assert.equal(timerLine(TIMER_PRESETS[0]), "8 × 20s / 10s");
  assert.equal(timerLine(TIMER_PRESETS.find((t) => t.id === "preset-emom")!), "Every minute, 12");
  const now = Date.parse("2027-01-01T12:00:00Z");
  assert.equal(weekDistance([{ date: "2026-12-31T07:00:00Z", meters: 1609.344 * 3 }, { date: "2026-12-01T07:00:00Z", meters: 9999 }], "mi", now), 3);
  const c = sessionsIn("c25k");
  assert.equal(nextC25k(c, new Set(["c25k-w1d1"]))!.id, "c25k-w1d2");
  assert.equal(c25kPattern(c.find((s) => s.id === "c25k-w1d1")!), "Run 1 min, walk 1 min 30 s × 8");
  const hiit = read("client/src/pages/fit/HiitIos.tsx"), run = read("client/src/pages/fit/RunningIos.tsx");
  assert.match(hiit, /<IosLarge title="HIIT & Intervals"/); assert.ok(hiit.includes("hiit-grid"));
  assert.match(run, /<IosLarge title="Running & Trails"/);
  for (const id of ["run-week", "run-c25k-today", "run-start", "run-tab-trails", "run-tab-c25k"]) assert.ok(run.includes(id), id);
});

test("18 Team, layout D: the important note big with Open the sheet, Mark read and read by N of M; the rest in a sheet", async () => {
  const { markBulletinRead, bulletinReads, cleanItemData } = await import("../shared/paraTeam");
  const b = { title: "Tracker", body: "", from: "2026-10-01", until: "", color: "orange" as const, important: true, links: [], files: [] };
  const once = markBulletinRead(markBulletinRead(b, 7), 7);
  assert.deepEqual(once.readBy, [7], "once each");
  assert.deepEqual(bulletinReads({ ...once, readBy: [7, 9] }, [{ userId: 7 }, { userId: 8 }, { userId: 9, left: true }]), { read: 1, of: 2 }, "people who left don't count");
  const clean = cleanItemData("bulletin", { ...b, readBy: [7, "x", 7, -1] });
  assert.ok(clean.ok && (clean.data as any).readBy.join() === "7", "kept when saved");
  const server = read("server/paraTeam.ts");
  assert.match(server, /item\.kind === "bulletin" && req\.body\?\.data\?\.read === true && Object\.keys\(req\.body\.data\)\.length === 1/, "anyone on the team can mark it read, and only that");
  const src = read("client/src/components/para-team/TeamFocus.tsx");
  for (const id of ["team-focus-note", "team-open-link", "team-mark-read", "team-sheet", "team-board", "testId: `team-tab-${id}`", "team-invite", "team-post"]) assert.ok(src.includes(id), id);
  assert.match(src, /read by \{reads\.read\} of \{reads\.of\}/);
  assert.match(read("client/src/pages/ParaTeam.tsx"), /<TeamFocus teams=\{teams\}/);
});
