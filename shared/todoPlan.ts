// Todo Super App: Free, and the Todo Super App Unlimited upgrade.
//
// Free (for everyone, including people on a $10 Arise Reader plan): every built-in section, plus up
// to 3 apps from the App Store (across WorkHub and LifeHub together), and no AI. Unlimited, $5 a
// month or $50 a year (the yearly price is a limited-time offer): every app in the App Store, and
// AI (under a fair-use policy).
//
// An "app" is something added from the App Store beyond what a hub comes with: a LifeHub add-on
// section (a calorie counter, habits, recipes, a kit...), or a Notes, Sheets, Drive, Drop or Kit app.
// What each hub comes with never counts: Home, Calendar, Tasks and Notes in WorkHub, and Home,
// Tasks, Calendar, Notes, Notifications and Settings in LifeHub.
//
// Every plugin is one of the 3 (Dec 22, 2026, the owner: "the user can download way way more than 3 plugins before
// the popup comes to upgrade, please fix"): Docs, Slides, Sheets and Designs are 4, each Arise Arcade game is 1, and
// News, Today in history, What's trending and Dictionary are 4, where before each group counted as one. FamilyHub's
// plugins count too, against the person who adds them (they used to count against no one).
//
// Nothing is ever taken away: someone over 3 (an account from before) keeps every app they have;
// they just can't add another until they're back under 3 or on Unlimited. The page and the server
// both count with these functions, so they always agree.
import { ALL_ACCESS } from "./allAccess";
import { isPluginApp } from "./superApps";
import { ADD_ON_SECTIONS, cleanFamily, isOn, type Family } from "./familyHub";
import { parentOf } from "./appBundles";
import { WORK_ADD_ON_TABS, isTabOn, type HubTab } from "./teacherHub";
import { kitHub } from "./kitIndex";
import { notesAppPlugin, officeAppPlugin, sheetsAppPlugin, type Plugin } from "./pluginStore";
import { FIT_PLUGIN_BY_ID } from "./fitGroups";

export const FREE_APPS = 3;
/** Add-on sections every account comes with, which never use one of Free's 3 plugins: Reminders (the routine made in
 *  setup; "AI Reminders" in the Plugin Store) is part of the app (the owner, Nov 30, 2026). */
export const INCLUDED_SECTIONS: ReadonlySet<string> = new Set(["lifeplan"]);
/** Free accounts can try the AI: this many uses in all (not each month), then it's part of Todo Super App Unlimited (Nov 30, 2026). */
export const FREE_AI_TRIES = ALL_ACCESS.freeAiTries;
/** A paying account's AI has no monthly limit (the owner, Dec 19, 2026). The server reports this many "left" so
 *  older builds that still count down never stop; the app shows "Unlimited questions". */
export const UNLIMITED_AI_LEFT = 999_999;
export { UNLIMITED_MONTHLY_CENTS, UNLIMITED_YEARLY_CENTS, UNLIMITED_YEARLY_OFFER } from "./todoPrices";

export const UNLIMITED_NAME = "Todo Super App Unlimited (every app, and AI)";
export const FAIR_USE =
  "Unlimited is meant for normal personal, family and classroom use. Using it in ways that put unusual strain on our service, like bulk data, automated use or anything far beyond normal use, isn't covered. If an account goes well beyond normal use, we'll contact you first. If it continues, we may limit the account or cancel the subscription and refund any unused time. Your data stays yours, and you can always export a copy.";

/** The code the server answers with when a free account has no room for another app. */
export const APPS_FULL = "todo_apps_full";
/** The code the server answers with when AI needs Unlimited (or its fair-use ceiling is reached). */
export const AI_LIMIT = "todo_ai_limit";

/** The office's own Home page (life-office-home) comes with Docs, Slides, Sheets and Designs: it isn't a plugin of its own.
 *  Arise Reader (life-reader, work-reader) comes with a teacher or parent account and is added for them when they sign in
 *  on arisereader.com (shared/readerHandoff.ts), so it isn't one of Free's 3 either (Dec 22, 2026). */
const OFFICE_HOME = /^(life|work)-(office-home|reader)$/;
/** A plugin by Arise from the server, by its id (shared/webPlugins.ts cleanMiniApp). */
const WEB_PLUGIN_ID = /^[a-z0-9][a-z0-9-]{1,47}$/;
const uniq = (xs: unknown): string[] => (Array.isArray(xs) ? Array.from(new Set(xs.filter((x): x is string => typeof x === "string"))) : []);

/** The App Store apps a LifeHub workspace has added. */
export function lifeApps(workspace: unknown): string[] {
  const w: any = workspace && typeof workspace === "object" ? workspace : {};
  const family: Family = cleanFamily(w.family);
  return [
    // A bundled plugin (Health Lite, Kitchen…) is one app, however many pages it holds (shared/appBundles.ts).
    // News, Today in history, What's trending and Dictionary are a plugin each (Dec 22, 2026).
    ...uniq(ADD_ON_SECTIONS.filter((id) => !parentOf(id) && !isPluginApp(id) && !INCLUDED_SECTIONS.has(id) && isOn(id, family)).map((id) => `section:${id}`)),
    // The App Store also offers independent widgets and a WorkHub calendar layer. They count just like
    // any other installed app. Arise Intelligence (the AI tab) doesn't: Free's AI is its 5 tries, not a plugin
    // (the owner, Dec 11, 2026), so opening the AI tab never uses one of the 3.
    ...(family.widgets?.board ? ["widget:board"] : []),
    ...(family.widgets?.stickies ? ["widget:stickies"] : []),
    ...(family.layers?.hub ? ["layer:hub"] : []),
    ...uniq(family.notesInstalled).filter((id) => !!notesAppPlugin("life", id)).map((id) => `notes:${id}`),
    ...uniq(family.sheetsInstalled).filter((id) => !OFFICE_HOME.test(id) && (!!sheetsAppPlugin("life", id) || !!officeAppPlugin("life", id))).map((id) => `sheets:${id}`),
    ...(family.driveInstalled ? ["drive"] : []),
    ...(family.dropInstalled ? ["drop"] : []),
    ...uniq(family.kitInstalled).filter((id) => !!kitHub(id)).map((id) => `kit:${id}`),
    // Plugins by Arise from the server (shared/webPlugins.ts) are plugins like the rest (the owner, Dec 29, 2026).
    ...uniq(family.webInstalled).filter((id) => WEB_PLUGIN_ID.test(id)).map((id) => `web:${id}`),
    // Each Health & Fitness tracker (Food Diary, Workouts, Sleep Score…) is a plugin like any other (the owner, Nov 30,
    // 2026: only Calendar and Tasks come with the app). Someone who had the old all-in-one Health & Fitness app was given
    // its trackers when it was split up (fitSplit); those were free then, and nothing is taken away, so they don't count.
    ...(family.fitSplit ? [] : uniq(family.fitInstalled).filter((id) => FIT_PLUGIN_BY_ID.has(id)).map((id) => `fit:${id}`)),
  ];
}

/** The App Store apps a WorkHub workspace has added. WorkHub comes with Home, Calendar, Tasks and
 *  Notes; every other screen is added from the App Store and counts, the same as a LifeHub add-on. */
export function workApps(workspace: unknown): string[] {
  const w: any = workspace && typeof workspace === "object" ? workspace : {};
  const visible = (w.visibleTabs || {}) as Partial<Record<HubTab, boolean>>;
  return [
    ...WORK_ADD_ON_TABS.filter((tab) => isTabOn(tab, visible)).map((tab) => `tab:${tab}`),
    ...(w.widgetsOn ? ["widget:board"] : []),
    ...uniq(w.notesInstalled).filter((id) => !!notesAppPlugin("work", id)).map((id) => `notes:${id}`),
    // Docs, Slides, Sheets, Designs, each Arcade game and each daily read are a plugin each (Dec 22, 2026).
    ...uniq(w.sheetsInstalled).filter((id) => !OFFICE_HOME.test(id) && (!!sheetsAppPlugin("work", id) || !!officeAppPlugin("work", id))).map((id) => `sheets:${id}`),
    ...(w.driveInstalled ? ["drive"] : []),
    ...(w.dropInstalled ? ["drop"] : []),
    ...uniq(w.kitInstalled).filter((id) => kitHub(id) === "work").map((id) => `kit:${id}`),
    ...uniq(w.webInstalled).filter((id) => WEB_PLUGIN_ID.test(id)).map((id) => `web:${id}`),
  ];
}

/** Does adding this App Store item use one of Free's 3 apps? (Built-in sections and tabs don't.) Every plugin is one:
 *  `family` is no longer needed, and is accepted so older callers keep working. */
export function countsAsApp(hub: "work" | "life", p: Plugin, _family?: Pick<Family, "sections">): boolean {
  const t = p.target;
  if (t.kind === "officeApp" && OFFICE_HOME.test(p.id)) return false;
  if (t.kind === "webPlugin") return true;
  if (t.kind === "notesApp" || t.kind === "sheetsApp" || t.kind === "officeApp" || t.kind === "driveApp" || t.kind === "dropApp" || t.kind === "kit") return true;
  // Arise Intelligence ("assistant") isn't one of the 3: Free's AI is limited by its 5 tries instead.
  if (t.kind === "widget" || t.kind === "layer" || t.kind === "fitPart") return true;
  if (hub === "work" && t.kind === "tab") return WORK_ADD_ON_TABS.includes(t.tab);
  // Cooked, Personal Training, Arise Notes and Podster (shared/superApps.ts) each have their own free version, and Audiobooks,
  // Music, Radio, Study Podster and Arise Social are free with a login (the owner, Dec 12, 2026).
  return hub === "life" && t.kind === "section" && ADD_ON_SECTIONS.includes(t.section) && !isPluginApp(t.section) && !INCLUDED_SECTIONS.has(t.section);
}

export const appsIn = (hub: "work" | "life" | "family", workspace: unknown) => (hub === "work" ? workApps(workspace) : lifeApps(workspace)).length;

/** Would this change take a free account past its apps? Totals are both hubs together. (An account already over can keep what it has.) */
export function growsPastFree(beforeTotal: number, afterTotal: number, limit = FREE_APPS): boolean {
  return afterTotal > limit && afterTotal > beforeTotal;
}

/** Which hub's plugins: Free's 3 are across WorkHub, LifeHub and the family's FamilyHub together (FamilyHub since Dec 22, 2026). */
export type PlanHub = "work" | "life" | "family";
export type PlanApps = { work: number; life: number; family?: number; limit: number | null };
/** Plugins in the other hubs, from the plan (/api/todo-plan). An older server leaves FamilyHub out: 0. */
export function otherHubApps(apps: PlanApps | null | undefined, hub: PlanHub): number {
  if (!apps) return 0;
  const all = { work: apps.work || 0, life: apps.life || 0, family: apps.family || 0 };
  return all.work + all.life + all.family - all[hub];
}
/** Would a change from `before` to `after` plugins in this hub take a free account past its 3? Unknown plan: Free. */
export function appsBlockedFor(plan: { unlimited: boolean; apps: PlanApps } | null, hub: PlanHub, before: number, after: number): boolean {
  if (plan?.unlimited || after <= before) return false;
  const other = otherHubApps(plan?.apps, hub);
  return growsPastFree(before + other, after + other, plan?.apps.limit ?? FREE_APPS);
}
/** Is a free account already at its 3 (with `here` plugins in this hub now)? Unknown plan: Free. */
export function appsFullFor(plan: { unlimited: boolean; apps: PlanApps } | null, hub: PlanHub, here: number): boolean {
  if (plan?.unlimited) return false;
  return here + otherHubApps(plan?.apps, hub) >= (plan?.apps.limit ?? FREE_APPS);
}

/** This month, as "YYYY-MM" (UTC), for counting AI uses. */
export const aiMonth = (now = Date.now()) => new Date(now).toISOString().slice(0, 7);
