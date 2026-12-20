// The guide that keeps going after the first-run tour (components/AppWalkthrough.tsx): the first time someone opens
// WorkHub or FamilyHub, the Plugin Store, or any plugin, a short card says what it is and what to try first.
// Each tip shows once per account (on any device), and "Turn off tips" stops them (⋯ → How to use starts them again).
// The words for a plugin come from the Plugin Store itself, so every plugin has one and it never goes stale.
import type { Plugin } from "./pluginStore";
import { PLUGIN_COUNT_LABEL } from "./pluginCount";

export type GuideSpace = "life" | "family" | "work";
export type GuideTip = { key: string; title: string; body: string; points: string[]; icon: string; color: string };

/** The first visit to a hub the tour didn't start in. */
const HUB_TIPS: Record<GuideSpace, GuideTip> = {
  life: { key: "hub:life", icon: "Home", color: "#5b4fe0", title: "This is LifeHub",
    body: "Your own space: your tasks, calendar, notes and the plugins you add. Nobody else sees it.",
    points: ["Switch hubs with the icons at the top", "Tap + to add anything", "Tap AI to ask Arise Intelligence"] },
  family: { key: "hub:family", icon: "Users", color: "#d97706", title: "This is FamilyHub",
    body: "Shared by everyone you invite: the family calendar, chores, groceries, meals, bills and lists. Your LifeHub stays private.",
    points: ["Invite people with the family code in ⋯ → Who's in FamilyHub", "Anything you add here, they see too", "Plugins here don't use your free plugins"] },
  work: { key: "hub:work", icon: "Briefcase", color: "#0f766e", title: "This is WorkHub",
    body: "Your work, kept apart from home: its own calendar, to-dos, notes and work plugins.",
    points: ["Your free plugins are shared by every hub", "Tap + to add a task or event", "Switch back with the icons at the top"] },
};

const GALLERY_TIP: GuideTip = { key: "store", icon: "LayoutGrid", color: "#0f766e", title: "The Plugin Store",
  body: `${PLUGIN_COUNT_LABEL} plugins for every part of life and work. Tap one to see what it does before you add it.`,
  points: ["Free includes 3 plugins; ones marked Included don't count", "Remove a plugin any time; its data is kept", "Free also has 5 tries of the AI; Todo Super App Unlimited unlocks every plugin and the AI"] };

/** A plugin's own words, cut to fit a small card. */
const short = (s: string, max: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  return end > max * 0.5 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}…`;
};

/** The tip for one plugin: its name, what it does, and up to three things it has. */
export function pluginTip(p: Plugin): GuideTip {
  return { key: `plugin:${p.id}`, icon: p.icon, color: p.color, title: p.name,
    body: short(p.description || p.tagline, 190), points: (p.features ?? []).slice(0, 3) };
}

/** Finds the plugin behind a place in a hub. `place` is "section:<id>" (LifeHub, FamilyHub), "tab:<id>" (WorkHub),
 *  "fit:<plugin id>", "pro:<app>" or "kit:<id>" (an app opened inside the hub). Built-in pages have none. */
export function pluginAt(space: GuideSpace, place: string, plugins: readonly Plugin[]): Plugin | null {
  const hub = space === "work" ? "work" : "life";
  const [kind, ...rest] = place.split(":");
  const id = rest.join(":");
  if (!id) return null;
  const mine = plugins.filter((p) => p.hub === hub);
  if (kind === "section") return mine.find((p) => p.target.kind === "section" && p.target.section === id) ?? null;
  if (kind === "tab") return mine.find((p) => p.target.kind === "tab" && p.target.tab === id) ?? null;
  if (kind === "fit") return mine.find((p) => p.id === id) ?? null;
  if (kind === "pro") return mine.find((p) => p.target.kind === "officeApp" && new RegExp(`^#/pro\\?app=${id.replace(/[^a-z0-9-]/gi, "")}(?:&|$)`, "i").test(p.target.href)) ?? null;
  if (kind === "kit") return mine.find((p) => p.target.kind === "kit" && p.target.id === id) ?? mine.find((p) => p.id === id) ?? null;
  return null;
}

/** The tip for where someone is now, or null (nothing to say, or they've seen it). `start` is the hub the tour ran in:
 *  its own hub tip is the tour itself. */
export function tipFor(space: GuideSpace, place: string, plugins: readonly Plugin[], seen: readonly string[], start: GuideSpace = "life"): GuideTip | null {
  let tip: GuideTip | null = null;
  if (place === "hub") tip = space === start ? null : HUB_TIPS[space];
  else if (place === "store") tip = GALLERY_TIP;
  else { const p = pluginAt(space, place, plugins); tip = p ? pluginTip(p) : null; }
  return tip && !tipSeen(tip.key, seen) ? tip : null;
}
/** A plugin is the same plugin in every hub (life-quizzes and work-quizzes): its tip shows once, not once per hub. */
export const tipFamily = (key: string) => key.replace(/^plugin:(?:life|work|family)-/, "plugin:");
/** Seen already, under this key or the same plugin's key in another hub. */
export const tipSeen = (key: string, seen: readonly string[]) => { const k = tipFamily(key); return seen.some((x) => x === key || tipFamily(x) === k); };

/** What's remembered on this device: the tips seen, and whether tips are off. */
export type GuideState = { seen: string[]; off: boolean };
export function cleanGuideState(raw: unknown): GuideState {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const seen = Array.isArray(r.seen) ? r.seen.filter((x): x is string => typeof x === "string").slice(-600) : [];
  return { seen: [...new Set(seen)], off: r.off === true };
}
