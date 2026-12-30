// Ari's knowledge base (Dec 13, 2026): what Arise is and what every plugin does, so Ari answers questions about the
// app from facts instead of guessing. Plugins come straight from the Plugin Store (shared/pluginStore.ts) and prices
// from the numbers billing uses (shared/plans.ts, allAccess.ts, todoPlan.ts), so nothing here can drift from the app.
// The few topics written by hand below say only what the app does today; add one when a feature ships.
//
// server/lifeAssistant.ts puts the topics that match a question about the app in front of Ari, and Ari can look at any other
// ("guide" for the list, "guide.<id>" for one). The rules (ASSISTANT_SYSTEM) say: about Arise itself, answer only
// from the guide, and say you're not sure when it doesn't cover something.
import { PLUGINS, pluginTier, RETIRED_IDS, type Plugin } from "./pluginStore";
import { ALL_ACCESS } from "./allAccess";
import { PLANS } from "./plans";
import { FREE_APPS, FREE_AI_TRIES } from "./todoPlan";

export type GuideTopic = { id: string; title: string; words: string[]; text: string };

const usd = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
const hubsOf = (hubs: Set<string>) => (hubs.has("life") && hubs.has("work") ? "LifeHub, FamilyHub and WorkHub" : hubs.has("life") ? "LifeHub and FamilyHub" : "WorkHub");
const base = (id: string) => id.replace(/^(life|work)-/, "");
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

/** One topic per plugin (the same plugin in both hubs is one topic), from the Plugin Store itself. */
function pluginTopics(): GuideTopic[] {
  const byKey = new Map<string, { p: Plugin; hubs: Set<string> }>();
  for (const p of PLUGINS) {
    if (RETIRED_IDS.has(p.id) || p.teacherOnly && p.hub !== "work") continue;
    const key = `${base(p.id)}|${p.name}|${p.tagline}|${p.description}`;
    const got = byKey.get(key);
    if (got) got.hubs.add(p.hub); else byKey.set(key, { p, hubs: new Set([p.hub]) });
  }
  const seen = new Set<string>();
  return Array.from(byKey.values()).map(({ p, hubs }) => {
    let id = `p-${slug(base(p.id))}`; if (seen.has(id)) id = `${id}-${p.hub}`; while (seen.has(id)) id += "-2"; seen.add(id);
    const tier = pluginTier(p) === "premium" ? "Premium plugin (a full app of its own)" : pluginTier(p) === "game" ? "Game (Arise Arcade: play the computer or someone you know)" : "Mini plugin (one small job)";
    const price = p.premium ? ` Paid add-on: ${usd(Math.round(p.premium.priceMonthly * 100))} a month per hub, billed on its own${p.premium.note ? ` (${p.premium.note})` : ""}.` : "";
    const steps = p.steps?.length ? ` Setup: ${p.steps.join(" ")}` : "";
    const text = `${p.name}: ${p.tagline}. ${tier}, category ${p.category}, in ${hubsOf(hubs)}${p.teacherOnly ? " (teachers only)" : ""}.${price} ${p.description}${p.features.length ? ` Features: ${p.features.join("; ")}.` : ""}${steps} Add it from the Plugin Store.`;
    const words = Array.from(new Set([p.name.toLowerCase(), p.name.toLowerCase().replace(/^arise /, ""), base(p.id).replace(/-/g, " ")])).filter((w) => w.length >= 4);
    return { id, title: p.name, words, text: text.replace(/\s+/g, " ").trim() };
  });
}

/** How the app works, written by hand. Only what the app does today. */
function appTopics(): GuideTopic[] {
  const price = usd(PLANS.allAccess.monthlyCents);
  return [
    { id: "plans", title: "Free and Todo Super App Unlimited (prices)", words: ["price", "cost", "unlimited", "subscription", "subscribe", "free plan", "trial", "pay", "upgrade", "storage", "how much"],
      text: `Free: every built-in section, plus up to ${FREE_APPS} plugins from the Plugin Store (LifeHub and WorkHub together), ${FREE_AI_TRIES} tries of Arise Intelligence in all (they never reset) and 1 GB of storage. ${ALL_ACCESS.name}: ${price} a month. It unlocks every plugin in every hub, Arise Intelligence with no monthly limit, ${ALL_ACCESS.storageGb} GB of storage, Notes Plus and the premium fitness and health plugins, with a ${ALL_ACCESS.trialDays}-day free trial for first-time subscribers. It's bought on the website (arisetodo.com); in the US iPhone app the price and a link are shown. Manage or cancel it from Manage billing on your plan page. Some plugins are paid add-ons billed on their own; their topic says so.` },
    { id: "hubs", title: "LifeHub, FamilyHub and WorkHub", words: ["hub", "lifehub", "familyhub", "workhub", "switch hub", "family hub", "work hub"],
      text: "Todo Super App has three hubs, switched at the top: LifeHub (your personal life), FamilyHub (shared with family members you invite: everyone sees the same lists, calendar and plugins you share) and WorkHub (work and teaching). Each hub has its own to-dos, menu and plugins; anything you add to one hub you add again in another if you want it there." },
    { id: "plugin-store", title: "Adding, removing and opening plugins", words: ["plugin store", "add a plugin", "remove a plugin", "install", "uninstall", "gallery", "my apps"],
      text: `Open the Plugin Store from its button at the top of your hub (\"Add plugins and apps\"). Tap a plugin to see what it does, then Add. It appears in your menu (and in My Apps). To remove one, open it in the Plugin Store and remove it. Premium plugins are full apps; Mini plugins do one small job. On Free you can have ${FREE_APPS} plugins; Unlimited has them all. Ari can add, remove and open plugins for you.` },
    { id: "customize", title: "Themes, night mode, menu and widgets", words: ["theme", "dark mode", "night mode", "light mode", "customize", "layout", "menu order", "home screen", "colors"],
      text: "... > Customize: pick a theme, day or night mode (or Automatic, which follows your device), where the menu sits, the order of your menu, your Home layout and its widgets. Ari can switch the theme and night mode for you." },
    { id: "sharing", title: "Sharing lists, notes, calendars and boards", words: ["share", "sharing", "invite", "collaborate", "team", "shared list"],
      text: "To-do lists, notes, calendars and Kanban boards can be shared with people or with your Chat teams, from the share button inside each one, in every hub. People you share with can view or edit, as you choose. FamilyHub shares with your family as a whole." },
    { id: "notifications", title: "Notifications", words: ["notification", "notifications", "alerts", "mute", "silence", "spam", "badge"],
      text: "... > Notification settings holds every notification the app sends. Mail and Messenger have their own choices there and inside each app (the two stay in sync): Mail can ring for the Main, Updates and Deals tabs separately (Spam and Trash never ring), only for people you pick (VIPs), never for muted people or @domains, and can hide the sender and subject; Messenger can ring for all messages, one-to-one chats and mentions, or mentions only, and calls can be turned off. Reminders are to-dos with a due date and time: the app notifies you then." },
    { id: "widgets", title: "Widgets: iPhone and Home page", words: ["widget", "widgets", "home screen widget", "lock screen"],
      text: "There are more than 100 widgets, and every premium plugin comes with its own. On iPhone: touch and hold the Home Screen, tap Edit, then Add Widget, and pick Todo Super App; many also go on the Lock Screen. Inside the app: add the Widgets plugin from the Plugin Store, then pick from the gallery on your hub's Home, in eleven themes and three sizes. Tapping a premium plugin's widget opens that plugin." },
    { id: "iphone", title: "iPhone app, Apple Health and connections", words: ["iphone", "apple health", "apple watch", "reminders app", "iphone calendar", "connections", "sync"],
      text: "The iPhone app syncs with your account on every device. ... > iPhone connections (in the iPhone app) links Apple Health, notifications, iPhone Calendar and Reminders. There are also Apple Watch and Apple TV apps. New features reach the iPhone app with each app update from the App Store." },
    { id: "account", title: "Account, privacy, export and deleting", words: ["account", "privacy", "delete my account", "export", "password", "passcode", "sign out", "log out"],
      text: "... > Account & privacy: your account, your data and deleting it. ... > Passcode & locks can lock chosen apps behind a passcode. Arise never shows your things to other people unless you share them." },
    { id: "ari", title: "Arise Intelligence (Ari)", words: ["ari", "arise intelligence", "assistant", "ai", "chatbot"],
      text: `Ari is the assistant in Todo Super App. It knows your to-dos, calendar, goals, habits, food, workouts, sleep, money and the plugins you use (only the areas you choose to share, in its settings), can add and change things for you with an Undo for each change, add or open plugins, switch themes, make documents, and look up current facts on the web. Free accounts get ${FREE_AI_TRIES} tries in all; Unlimited has no limit. Ari asks before removing things.` },
  ];
}

let cache: GuideTopic[] | null = null;
/** Every topic: how the app works first, then every plugin. */
export function guideTopics(): GuideTopic[] {
  if (!cache) cache = [...appTopics(), ...pluginTopics()];
  return cache;
}

/** The list Ari sees when it looks at "guide": one line per topic. */
export function guideIndex(): string {
  return `The Arise guide (look at "guide.<id>" for any topic):\n${guideTopics().map((t) => `${t.id}: ${t.title}`).join("\n")}`;
}

/** Is this a question about Arise itself (a plugin, a setting, the plans), rather than about their own things? */
export function aboutTheApp(q: string): boolean {
  return /\b(how (do|can|to|much|does)|where (is|do|can)|what (is|are|does|do|can)|can (i|you|it|arise)|does (it|arise|the)|is there|plugins?|apps?|features?|settings?|prices?|cost|plans?|subscri\w*|unlimited|premium|free (plan|trial|version)|trial|upgrade|widgets?|notifications?|share|sharing|theme|dark mode|night mode)\b/i.test(q);
}

/** The topics a question about the app is about (by plugin names and key words), best first, at most `max`. */
export function guideFor(question: string, max = 4): GuideTopic[] {
  if (!aboutTheApp(question)) return [];
  const q = ` ${question.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ")} `;
  const scored = guideTopics().map((t) => {
    let s = 0;
    for (const w of t.words) { const ww = w.replace(/[^a-z0-9 ]+/g, " ").trim(); if (ww && q.includes(` ${ww} `)) s += ww.length >= 8 ? 3 : 2; else if (ww.length >= 6 && q.includes(` ${ww.replace(/s$/, "")}`)) s += 1; }
    return { t, s };
  }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  return scored.slice(0, max).map((x) => x.t);
}

/** Look-ups for the server: "guide" and "guide.<id>". */
export function guideLooks(): Record<string, string> {
  const out: Record<string, string> = { guide: guideIndex() };
  for (const t of guideTopics()) out[`guide.${t.id}`] = t.text;
  return out;
}
