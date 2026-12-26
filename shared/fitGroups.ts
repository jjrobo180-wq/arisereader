// Health & Fitness inside Todo Super App (Nov 25, 2026): a few tabs, each a page of related parts with a switcher at the
// top, in place of one tab per part. Daily holds the everyday trackers; Food holds the diary, meal prep, the grocery
// list, recipes and eating out; Training, Yoga, Progress and Friends hold the rest. Every tab and every part can be
// switched off (Period starts off unless you'd added it) and the tabs put in order; saved with the person's fitness
// data (FitApps.groups), so it's the same on every device. The screens are in client/src/pages/fit/FitGroupPage.tsx.
import type { FitAppId } from "./fitApps";

/** A part of a tab: one of Cooked's apps, or a Food screen that isn't an app of its own (meal prep, grocery list). */
export type FitPartId = FitAppId | "prep" | "grocery";
export type FitGroupId = "g-daily" | "g-food" | "g-train" | "g-yoga" | "g-progress" | "g-friends";
export type FitPart = { id: FitPartId; label: string; icon: string; detail: string; plus?: boolean };
export type FitGroup = { id: FitGroupId; label: string; icon: string; detail: string; parts: FitPart[] };

export const FIT_GROUPS: FitGroup[] = [
  { id: "g-daily", label: "Daily", icon: "HeartPulse", detail: "Water, medicine, period, breathing, sleep and fasting", parts: [
    { id: "water", label: "Water", icon: "Droplets", detail: "Glasses and bottles toward your goal" },
    { id: "meds", label: "Medicine", icon: "Pill", detail: "Today's doses and refills" },
    { id: "period", label: "Period", icon: "CalendarHeart", detail: "Your cycle, symptoms and what's next" },
    { id: "mind", label: "Breathe", icon: "Wind", detail: "Breathing and meditation" },
    { id: "sleep", label: "Sleep", icon: "Moon", detail: "Last night and your sleep score" },
    { id: "fast", label: "Fasting", icon: "Timer", detail: "Your fasting timer and streak" },
    { id: "sounds", label: "Sleep sounds", icon: "Waves", detail: "Rain, ocean and fan on a timer", plus: true },
    { id: "pillow", label: "Pillow tracking", icon: "Bed", detail: "Smart alarm from your sleep", plus: true },
    { id: "counter", label: "Counter", icon: "CircleDot", detail: "Count breaths or rounds, or a quiet timer" },
  ] },
  { id: "g-food", label: "Food", icon: "Apple", detail: "Food diary, meal prep, grocery list, recipes and eating out", parts: [
    { id: "food", label: "Diary", icon: "Apple", detail: "What you've eaten today" },
    { id: "prep", label: "Meal prep", icon: "CalendarRange", detail: "Plan the week's meals" },
    { id: "grocery", label: "Grocery list", icon: "ShoppingCart", detail: "What to buy for your plan" },
    { id: "recipes", label: "Recipes", icon: "ChefHat", detail: "Meals that fit what's left today" },
    { id: "eat", label: "Eat out", icon: "Utensils", detail: "What to order to stay on plan", plus: true },
  ] },
  { id: "g-train", label: "Training", icon: "Dumbbell", detail: "Workouts, templates, maxes, intervals, 5K and runs", parts: [
    { id: "train", label: "Workouts", icon: "Dumbbell", detail: "Programs, routines and the exercise library" },
    { id: "templates", label: "Templates", icon: "ClipboardList", detail: "Your own workouts, ready to start" },
    { id: "maxes", label: "Maxes", icon: "Trophy", detail: "Your best on every lift" },
    { id: "hiit", label: "Intervals", icon: "Zap", detail: "HIIT and an interval timer" },
    { id: "c25k", label: "Couch to 5K", icon: "Medal", detail: "Nine weeks to 30 minutes" },
    { id: "run", label: "Run", icon: "Route", detail: "GPS runs, walks and trails" },
    { id: "form", label: "Form check", icon: "ScanFace", detail: "The camera coaches each rep" },
    { id: "scan", label: "Scan a machine", icon: "ScanLine", detail: "Learn any gym machine" },
    { id: "gyms", label: "Gyms near me", icon: "MapPin", detail: "Prices and how busy", plus: true },
    { id: "travel", label: "Travel mode", icon: "Plane", detail: "Train and eat around a trip" },
  ] },
  { id: "g-yoga", label: "Yoga", icon: "Flower2", detail: "Yoga flows and mobility stretches", parts: [
    { id: "yoga", label: "Yoga", icon: "Flower2", detail: "Guided flows with a pose for every step" },
    { id: "mobility", label: "Mobility", icon: "PersonStanding", detail: "Stretches for hips, back and desk days" },
  ] },
  { id: "g-progress", label: "Progress", icon: "BarChart3", detail: "Stats, recovery and steps", parts: [
    { id: "progress", label: "Stats", icon: "BarChart3", detail: "Volume, records, calories and weight" },
    { id: "recovery", label: "Recovery", icon: "HeartPulse", detail: "Today's readiness and fresh muscles" },
    { id: "steps", label: "Steps", icon: "Footprints", detail: "Daily steps and your week" },
  ] },
  { id: "g-friends", label: "Friends", icon: "Users", detail: "Your workout circle, buddy and coach", parts: [
    { id: "friends", label: "Friends", icon: "Users", detail: "Your circle and workout buddy" },
    { id: "coach", label: "Coach", icon: "UserCheck", detail: "Plans and check-ins with a trainer" },
  ] },
];
export const FIT_GROUP_BY_ID = new Map(FIT_GROUPS.map((g) => [g.id, g]));
const GROUP_IDS = new Set<string>(FIT_GROUPS.map((g) => g.id));
const PART_IDS = new Set<string>(FIT_GROUPS.flatMap((g) => g.parts.map((p) => p.id)));

/** Parts shown as a page inside their tab; the rest (camera, sounds, coach...) open over it from the tab's tools row. */
export const INLINE_PARTS = new Set<FitPartId>(["water", "meds", "period", "mind", "sleep", "fast", "food", "prep", "grocery", "recipes", "eat",
  "train", "templates", "maxes", "hiit", "c25k", "run", "yoga", "mobility", "progress", "recovery", "steps", "friends"]);

/** Which tab a part lives in. */
export function groupOf(part: string): FitGroupId | null {
  for (const g of FIT_GROUPS) if (g.parts.some((p) => p.id === part)) return g.id;
  return null;
}
export const isGroupId = (x: string): x is FitGroupId => GROUP_IDS.has(x);

export type FitGroupPrefs = { order: FitGroupId[]; off: FitGroupId[]; partsOff: FitPartId[] };
/** New: every tab on in the order above; Period off unless the person had added it. */
export function defaultGroupPrefs(added?: FitAppId[]): FitGroupPrefs {
  return { order: FIT_GROUPS.map((g) => g.id), off: [], partsOff: added?.includes("period") ? [] : ["period"] };
}
export function cleanGroupPrefs(raw: any): FitGroupPrefs | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const ids = (v: unknown, ok: Set<string>) => [...new Set((Array.isArray(v) ? v : []).map(String).filter((x) => ok.has(x)))];
  const order = ids(raw.order, GROUP_IDS) as FitGroupId[];
  for (const g of FIT_GROUPS) if (!order.includes(g.id)) order.push(g.id);
  return { order, off: ids(raw.off, GROUP_IDS) as FitGroupId[], partsOff: ids(raw.partsOff, PART_IDS) as FitPartId[] };
}
export const groupPrefsOf = (p: FitGroupPrefs | undefined, added?: FitAppId[]) => p ?? defaultGroupPrefs(added);

/** The tabs that are on, in order. */
export function groupsOn(p: FitGroupPrefs): FitGroup[] {
  return p.order.filter((id) => !p.off.includes(id)).map((id) => FIT_GROUP_BY_ID.get(id)!).filter((g) => partsOn(p, g).length > 0);
}
/** A tab's parts that are on. */
export const partsOn = (p: FitGroupPrefs, g: FitGroup): FitPart[] => g.parts.filter((x) => !p.partsOff.includes(x.id));

export function setGroupOn(p: FitGroupPrefs, id: FitGroupId, on: boolean): FitGroupPrefs {
  return { ...p, off: on ? p.off.filter((x) => x !== id) : [...new Set([...p.off, id])] };
}
export function setPartOn(p: FitGroupPrefs, id: FitPartId, on: boolean): FitGroupPrefs {
  return { ...p, partsOff: on ? p.partsOff.filter((x) => x !== id) : [...new Set([...p.partsOff, id])] };
}
/** Moves a tab one place earlier (-1) or later (+1) among the tabs that are on. */
export function moveGroup(p: FitGroupPrefs, id: FitGroupId, by: -1 | 1): FitGroupPrefs {
  const on = p.order.filter((x) => !p.off.includes(x));
  const i = on.indexOf(id), j = i + by;
  if (i < 0 || j < 0 || j >= on.length) return p;
  const swap = on[j];
  return { ...p, order: p.order.map((x) => (x === id ? swap : x === swap ? id : x)) };
}

// ── One plugin per tracker (Nov 29, 2026) ──────────────────────────────────────────────────────────────────────
// The owner: Health & Fitness "separated into more plugins: food should be one, workouts another, sleep…". Each
// plugin below is one or a few parts of a tab; adding it turns those parts on (and Health & Fitness itself, if it
// wasn't), removing it turns them off. Nothing is stored apart from the tabs' own settings (FitGroupPrefs), so what
// people had added before shows as added here. All of them together are the Health and Fitness plugin bundle.
export type FitPlugin = { id: string; name: string; tagline: string; icon: string; color: string; description: string; features: string[]; group: FitGroupId; parts: FitPartId[] };
const fp = (id: string, name: string, group: FitGroupId, parts: FitPartId[], icon: string, color: string, tagline: string, description: string, features: string[]): FitPlugin =>
  ({ id: `life-fit-${id}`, name, group, parts, icon, color, tagline, description, features });
export const FIT_PLUGINS: FitPlugin[] = [
  fp("water", "Water", "g-daily", ["water"], "Droplets", "#0ea5e9", "Glasses and bottles toward your goal", "Tap in a glass or a bottle, watch the day fill toward your goal, and get a nudge when you fall behind. Works from the Home Screen widget and Apple Watch too.", ["One-tap glasses and bottles", "A daily goal that fits you", "Reminders when you fall behind", "Widget and Apple Watch"]),
  fp("sleep", "Sleep Score", "g-daily", ["sleep", "sounds", "pillow"], "Moon", "#6366f1", "Last night, your sleep score and sleep sounds", "Log or track last night's sleep, see your sleep score and week, fall asleep to rain, ocean or a fan, and wake with a smart alarm.", ["Bedtime, wake time and quality", "Sleep score and your week", "Sleep sounds on a timer", "Smart alarm (Premium)"]),
  fp("meds", "Medicine", "g-daily", ["meds"], "Pill", "#db2777", "Today's doses and refills", "Every medicine and vitamin with its times, checked off as you take them, with a heads-up before you run out.", ["Doses and times", "Check off as you take them", "Refill reminders"]),
  fp("fasting", "Fasting", "g-daily", ["fast"], "Timer", "#f59e0b", "A fasting timer and streak", "Start a fast, watch the timer through each stage, and keep your streak going. 16:8, 18:6, OMAD or your own.", ["Fasting timer with stages", "Your streak and history", "Popular plans or your own"]),
  fp("period", "Period Tracker", "g-daily", ["period"], "CalendarHeart", "#e11d48", "Your cycle, symptoms and what's next", "Log your period and symptoms, and see when the next one and your fertile days are likely. Private to you.", ["Period and symptom log", "Next period and fertile days", "Private to you"]),
  fp("breathe", "Breathing & Meditation", "g-daily", ["mind", "counter"], "Wind", "#14b8a6", "Guided breathing, meditation and a quiet counter", "Box breathing, 4-7-8 and calm-down breaths with a guide to follow, short meditations, and a counter for breaths or rounds.", ["Guided breathing patterns", "Short meditations", "A breath and round counter"]),
  fp("food", "Food Diary", "g-food", ["food"], "Apple", "#16a34a", "Calories and macros for everything you eat", "Log what you eat with calories, protein, carbs and fat. Scan a barcode, snap a photo of your plate or just type it, and see what's left today.", ["Calories and macros", "Barcode and photo logging", "What's left today", "Your goal, worked out for you"]),
  fp("meal-prep", "Meal Prep & Grocery List", "g-food", ["prep", "grocery"], "CalendarRange", "#65a30d", "Plan the week's meals and shop for them", "Plan breakfast, lunch and dinner for the week, then turn the plan into a grocery list sorted by aisle.", ["Plan the week's meals", "A grocery list from your plan", "Sorted by aisle"]),
  fp("recipes", "Healthy Recipes", "g-food", ["recipes"], "ChefHat", "#ca8a04", "Meals that fit what's left today", "Recipes with their calories and macros, picked to fit what you have left today, and logged in one tap when you cook one.", ["Recipes with macros", "Picked for what's left today", "Log a recipe in one tap"]),
  fp("eat-out", "Eat Out", "g-food", ["eat"], "Utensils", "#b45309", "What to order to stay on plan", "At a restaurant, see what to order from the menu to stay on plan. Part of Health & Fitness Premium.", ["Picks from the menu", "Stays within your day", "Premium"]),
  fp("workouts", "Workouts", "g-train", ["train", "templates", "maxes"], "Dumbbell", "#ea580c", "Programs, live workouts and personal bests", "Lifting programs with every set, rep and rest timer, your own workout templates, the exercise library, and your best on every lift.", ["Programs and live workouts", "Your own templates", "Exercise library", "Personal bests"]),
  fp("hiit", "HIIT & Intervals", "g-train", ["hiit"], "Zap", "#f97316", "Interval workouts and a timer", "Ready-made HIIT workouts and an interval timer you can set for any work and rest.", ["HIIT workouts", "Custom interval timer"]),
  fp("running", "Running & Couch to 5K", "g-train", ["run", "c25k"], "Route", "#dc2626", "GPS runs, walks and nine weeks to a 5K", "Track runs, walks and trails with GPS, and go from the couch to 30 minutes of running in nine weeks.", ["GPS runs, walks and trails", "Couch to 5K plan", "Pace and distance"]),
  fp("form", "Form Check & Gym Machines", "g-train", ["form", "scan"], "ScanFace", "#7c3aed", "The camera coaches each rep and explains machines", "Point the camera at yourself for coaching on each rep, or at a gym machine to learn how to use it.", ["Form coaching on every rep", "Scan any gym machine"]),
  fp("gyms", "Gyms & Travel", "g-train", ["gyms", "travel"], "MapPin", "#0891b2", "Gyms near you and training on a trip", "Find gyms near you with prices and how busy they are, and keep training and eating well while you travel.", ["Gyms near me (Premium)", "Travel mode"]),
  fp("yoga", "Yoga", "g-yoga", ["yoga"], "Flower2", "#8b5cf6", "Guided yoga flows", "Guided yoga flows with a pose for every step, for any level.", ["Guided flows", "A pose for every step", "For any level"]),
  fp("mobility", "Mobility & Stretching", "g-yoga", ["mobility"], "PersonStanding", "#a855f7", "Stretches for hips, back and desk days", "Short mobility routines for tight hips, sore backs and long days at a desk.", ["Hips, back and shoulders", "Desk-day routines", "Short and easy"]),
  fp("stats", "Fitness Stats", "g-progress", ["progress"], "BarChart3", "#0284c7", "Volume, records, calories and weight over time", "Your training volume, records, calories and weight over time, on charts you can read at a glance.", ["Training volume and records", "Calories and weight charts"]),
  fp("recovery", "Recovery", "g-progress", ["recovery"], "HeartPulse", "#0369a1", "Today's readiness and fresh muscles", "How ready you are to train today and which muscles are fresh, from your workouts and sleep.", ["Readiness score", "Fresh and tired muscles"]),
  fp("steps", "Steps", "g-progress", ["steps"], "Footprints", "#0d9488", "Daily steps and your week", "Today's steps toward your goal and your week, from your phone or Apple Health.", ["Daily steps and goal", "Your week", "From Apple Health"]),
  fp("friends", "Workout Friends", "g-friends", ["friends"], "Users", "#0d9488", "Your workout circle and buddy", "Work out with friends: a circle that sees each other's workouts, and a buddy to keep you going.", ["Your workout circle", "A workout buddy"]),
  fp("coach", "Personal Trainer", "g-friends", ["coach"], "UserCheck", "#0f766e", "Plans and check-ins with a real trainer", "Work with a real personal trainer: plans made for you, check-ins, and you choose what they can see.", ["Plans from a real trainer", "Check-ins", "You choose what they see"]),
];
export const FIT_PLUGIN_BY_ID = new Map(FIT_PLUGINS.map((p) => [p.id, p]));

/** Each tracker is its own app (the owner, Nov 29, 2026: "each plugin should be a separate plugin, not in the same
 *  plugin"): added to family.fitInstalled, shown in the menu by its own name and opened on its own, with only its own
 *  screens. The data is Health & Fitness's, so a glass of water logged in Water shows in Health & Fitness too. */
export const fitInstalledOn = (installed: readonly string[] | undefined, id: string) => !!installed?.includes(id);
export function setFitInstalled(installed: readonly string[] | undefined, id: string, on: boolean): string[] {
  const now = (installed ?? []).filter((x) => FIT_PLUGIN_BY_ID.has(x) && x !== id);
  return on && FIT_PLUGIN_BY_ID.has(id) ? FIT_PLUGINS.map((p) => p.id).filter((x) => x === id || now.includes(x)) : now;
}
/** The Health and Fitness plugin bundle: every tracker, each added as its own app. */
export const allFitPlugins = () => FIT_PLUGINS.map((p) => p.id);
export const fitBundleOn = (installed: readonly string[] | undefined) => FIT_PLUGINS.every((p) => installed?.includes(p.id));
/** The parts a tracker app shows, as one page of Health & Fitness (FitGroupPage draws it). */
export function fitPluginGroup(p: FitPlugin): FitGroup {
  const parts = p.parts.map((id) => FIT_GROUPS.flatMap((g) => g.parts).find((x) => x.id === id)!).filter(Boolean);
  return { id: p.group, label: p.name, icon: p.icon, detail: p.tagline, parts };
}

/**
 * Someone who had the old all-in-one Health & Fitness app (section "cooked" on) gets every tracker as its own app,
 * once (family.fitSplit). The combined app leaves the menu (AriseTodo.tsx), but its section stays on, so links into it
 * (a meal reminder, the Home card) and the daily check-ins it feeds keep working. Trackers they had already are kept.
 * Returns null when there's nothing to do.
 */
export function splitCombinedFit<F extends { fitInstalled?: string[]; fitSplit?: boolean }>(f: F, combinedOn: boolean): F | null {
  if (f.fitSplit || !combinedOn) return null;
  return { ...f, fitInstalled: [...new Set([...(f.fitInstalled ?? []), ...allFitPlugins()])], fitSplit: true };
}
/** Whether the combined Health & Fitness app shows in the menu: not once it's been split into its trackers. */
export const combinedFitInMenu = (f: { fitSplit?: boolean; fitInstalled?: string[] }) => !f.fitSplit && !(f.fitInstalled?.length);

/**
 * The old all-in-one "Arise Health & Fitness" app is gone (the owner, Nov 30, 2026: "it should be deleted on all
 * devices and nothing should be wired to it"). Everything that used to open it opens the tracker that does the job:
 * a meal or the Home card opens Food Diary, a workout opens Workouts, water opens Water.
 */
export function trackerForPart(part?: string | null): string {
  const hit = part ? FIT_PLUGINS.find((x) => (x.parts as string[]).includes(part)) : undefined;
  return (hit ?? FIT_PLUGIN_BY_ID.get("life-fit-food")!).id;
}
/** Health & Fitness is on when any tracker is added. */
export const fitTrackersOn = (f: { fitInstalled?: string[] }) => !!f.fitInstalled?.some((x) => FIT_PLUGIN_BY_ID.has(x));
/** What the Home card opens: Food Diary (it shows calories) if added, otherwise the first tracker they have. */
export const homeFitTracker = (installed: readonly string[] | undefined) =>
  installed?.includes("life-fit-food") ? "life-fit-food" : installed?.find((x) => FIT_PLUGIN_BY_ID.has(x)) ?? "life-fit-food";
/** The part a reminder's action is about ("go=cooked&do=sleep-start" → sleep, "do=breathe" → breathing). */
export function partForAction(action?: string | null): string | null {
  const a = String(action || "").toLowerCase();
  if (!a) return null;
  const rules: [RegExp, string][] = [[/^(train|workout)/, "train"], [/^sleep|^bed|^wake/, "sleep"], [/^yoga/, "yoga"], [/^(breathe|meditat|mind)/, "mind"],
    [/^(stretch|mobility)/, "mobility"], [/^fast/, "fast"], [/^water|^drink/, "water"], [/^(med|pill|dose)/, "meds"], [/^(run|walk)/, "run"], [/^step/, "steps"]];
  return rules.find(([r]) => r.test(a))?.[1] ?? "food";
}
