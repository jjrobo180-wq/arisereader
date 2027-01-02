// The Arise Plugin Store: everything a person can add to their Arise WorkHub or Arise LifeHub.
//
// A plugin is one of four kinds:
//  - "tab":        a WorkHub tab. Adding it switches the tab on (workspace.visibleTabs).
//  - "section":    a LifeHub section. Adding it switches the section on (family.sections).
//  - "layer":      a LifeHub calendar layer (the WorkHub calendar shown in LifeHub).
//  - "connection": a link to an outside app that is set up inside a tab (calendar feeds, Apple
//                  Reminders, email forwarding, Apple Health). It can't be "added" on its own; the
//                  store opens the place it is set up, once the tab it lives in is added.
//  - "app":        an Arise app (History, Math, Social), a paid add-on with its own page.
//
// Adding or removing a plugin only changes what shows: removing never deletes anything, so adding
// it back brings everything back. What is added is saved with the hub itself, so it syncs between
// devices like any other change. The store page is client/src/components/plugin-store/PluginStore.tsx.

import { GOAL_KINDS, GOAL_KIND_INFO, type GoalKind } from "./goalKits";
import { CLEAR_NAMES } from "./plainNames";
import { isTabOn, type HubTab } from "./teacherHub";
import type { MiniApp } from "./webPlugins";
import { BUNDLES, BUNDLE_PARENT, BUNDLE_BY_SECTION, bundleMembers } from "./appBundles";
import { isOn, type Family, type FamilySection } from "./familyHub";
import { KIT_DEFS, type KitDef } from "./pluginKit";
import { showSection } from "./hubLayout";
import { cleanLifeLayout } from "./lifeLayout";
import { AI_TOOL_TO_PRO, PRO_GROUPS, liveProApps, type ProApp } from "./pro/apps";
import { FIT_PLUGINS, type FitGroupId, type FitPartId } from "./fitGroups";
import { SUPER_APPS } from "./superApps";
import { MEDIA_PLUGINS } from "./mediaPlugins";
import { KIT_WORK_INDEX } from "./kitIndex";
import { GAMES, type GameInfo } from "./arcade/catalog";
import { GAMES_CATEGORY, GAME_SHELF, HUB_WORLDS, gameHref, gameOfPlugin, gamePluginId } from "./arcade/hubArcade";
import { ROAD_GAMES, isRoadside } from "./arcade/roadTrip";
import { ADVENTURE_GAMES } from "./arcade/adventure";
import { HISTORY_CATEGORY, WAR_LIST, realTimeLine, warYears, type WarMeta } from "./warList";

export type PluginHub = "work" | "life";

export type PluginTarget =
  | { kind: "tab"; tab: HubTab }
  | { kind: "section"; section: FamilySection }
  | { kind: "layer"; layer: "hub"; opens: FamilySection }
  /** Something added to Home: LifeHub's sticky notes, or the Widgets board (in both hubs). */
  | { kind: "widget"; widget: "stickies" | "board"; opens: FamilySection }
  /** A WorkHub Plugin Kit plugin: added to workspace.kitInstalled and opened from the store. */
  | { kind: "kit"; id: string }
  /** The Notes app, installed into a hub it isn't built into: added to workspace.notesInstalled or
   *  family.notesInstalled and opened from the store. Its notes are separate from the hub's own. */
  | { kind: "notesApp"; id: string; label: string }
  /** The Sheets app (shared/sheetsApp.ts): added to family.sheetsInstalled, opened from the store. */
  | { kind: "sheetsApp"; id: string; label: string }
  /** A cloud-saved Office editor or standalone AI utility, installed from the App Store. */
  | { kind: "officeApp"; id: string; href: string }
  /** The Drive app (shared/driveApp.ts): added to family.driveInstalled, opened from the store. */
  | { kind: "driveApp" }
  /** The Drop app (shared/dropApp.ts): added to family.dropInstalled, opened from the store. */
  | { kind: "dropApp" }
  | { kind: "connection"; needs: { tab: HubTab } | { section: FamilySection } }
  /** The AI assistant: a chat button on every page of the hub. */
  | { kind: "assistant" }
  /** One tab of Arise Health & Fitness (Daily, Food, Training...) as its own plugin (Nov 29, 2026). */
  /** One Arise Health & Fitness tracker (Water, Sleep, Food Diary, Workouts…: shared/fitGroups.ts FIT_PLUGINS), Nov 29, 2026. */
  | { kind: "fitPart"; group: FitGroupId; parts: FitPartId[] }
  /** The Daily Brief (shared/dailyBrief.ts): today at a glance, opened from the store, the menu or
   *  search, and once each morning by itself. It used to be a header button, which had nowhere to
   *  fit — the label only appeared on very wide screens and the icon alone was easy to miss. */
  | { kind: "brief" }
  /** Arise Tips (shared/ariseTips.ts): the Tip of the day and every tip, opened from the store, the menu or search.
   *  On in every hub until it is removed (the owner, Dec 20, 2026). */
  | { kind: "tips" }
  /** Arise AI Pro: the premium, metered assistant ($10/mo, see shared/plans.ts's "ai_pro" kind and
   *  shared/aiProApp.ts's usage cap). A paid add-on like the Arise apps below, not a toggle. */
  | { kind: "assistantPro" }
  | { kind: "app"; app: "history" | "math" | "social"; href: string }
  /** A plugin by Arise made on the server (shared/webPlugins.ts, App Store guideline 4.7): added to family.webInstalled
   *  or workspace.webInstalled, counted like any plugin, and opened in its sealed window. New ones need no app update. */
  | { kind: "webPlugin"; id: string };

export type Plugin = {
  id: string;
  hub: PluginHub;
  name: string;
  /** One line on the card. */
  tagline: string;
  /** A short paragraph on the detail page. */
  description: string;
  /** What it does, three or four short points. */
  features: string[];
  category: string;
  /** A lucide icon name, looked up in the store page. */
  icon: string;
  /** The tile colour. */
  color: string;
  target: PluginTarget;
  /** Shown first, in the big row at the top. */
  featured?: boolean;
  /** Set on a plugin offered in a hub it wasn't built for. Everything that can work in both hubs is
   *  offered in both; this only says which hub it was designed around, so the store can mark it
   *  "Recommended for Arise LifeHub" rather than hiding it. What can't cross is structural: a
   *  WorkHub tab or a LifeHub section is a screen the other hub doesn't have, so those stay put. */
  recommendedFor?: PluginHub;
  /** A bundle for one kind of job (Nov 25, 2026): shown first, under "Bundles by job". */
  industry?: boolean;
  /** Only teachers (and admins) see it. */
  teacherOnly?: boolean;
  /** For a connection: how to set it up, shown in the store before it sends you anywhere. */
  steps?: string[];
  /** The steps in the iPhone app, when they differ (Apple Reminders and Health connect there with one tap, no Shortcut). */
  appSteps?: string[];
  /** The note in the iPhone app, when it differs. */
  appNote?: string;
  /** For a connection: what it needs, in one line (an iPhone, the site admin...). */
  needsNote?: string;
  /** For a connection: a CSS selector for its setup box, which Start setup scrolls to and highlights. */
  anchor?: string;
  /** A paid add-on, billed on its own instead of being part of a plan. Shown as a price badge on its
   *  tile and card; "Add" sends to Billing to subscribe instead of switching the plugin on directly.
   *  $ is per month, per hub (one subscription covers everyone in that WorkHub or LifeHub). */
  premium?: { priceMonthly: number; note?: string };
  /** Set by pluginsFor: a Premium plugin (a full app of its own, like Docs or Cooked) or a Mini plugin
   *  (one small job, like a final grade calculator). The gallery shows the two apart. */
  tier?: PluginTier;
  /** Set by pluginsFor: the shelf it sits on in the gallery (see PREMIUM_SHELVES and MINI_SHELVES). */
  shelf?: string;
  /** Set by pluginsFor({ includeRetired }): no longer offered. Shown only under Added, so anyone who
   *  has it can still find and remove it. */
  retired?: boolean;
};

const PRO_CATEGORIES = Object.values(PRO_GROUPS).map((g) => g.category);
export const PLUGIN_CATEGORIES: Record<PluginHub, readonly string[]> = {
  work: ["Premium", "Games", HISTORY_CATEGORY, ...PRO_CATEGORIES, "Planning", "Students & IEPs", "Classroom", "Families", "Teaching tools", "Checklists", "Ideas", "Wellness", "Connections", "Arise apps", "For teachers", "Business", "Creators & media", "Pros & services", "Trades & field", "Health care"],
  life: ["Premium", "Games", HISTORY_CATEGORY, "Super apps", "Health & Fitness", ...PRO_CATEGORIES, "Family", "Kitchen", "Health & wellness", "Money & home", "Everyday", "Checklists", "Fun", "Tools", "Inspiration", "Discover", "Connections", "Arise apps"],
};

const tab = (t: HubTab): PluginTarget => ({ kind: "tab", tab: t });

/** A Plugin Kit definition as a store plugin. LifeHub ones are sections; WorkHub ones open from the store. */
function kitPlugin(d: KitDef): Plugin {
  return {
    id: `${d.hub}-kit-${d.id}`, hub: d.hub, name: d.name, tagline: d.tagline, description: d.description, features: d.features,
    category: d.category, icon: d.icon, color: d.color, featured: d.featured,
    target: d.hub === "life" ? { kind: "section", section: d.id as FamilySection } : { kind: "kit", id: d.id },
  };
}
const section = (s: FamilySection): PluginTarget => ({ kind: "section", section: s });

/** A History plugin (shared/warList.ts): the same page for every war, in LifeHub, FamilyHub and WorkHub. */
function warPlugin(hub: PluginHub, w: WarMeta): Plugin {
  return {
    id: `${hub}-${w.key}`, hub, name: w.id === "ww2" ? "Wartime" : w.name, tagline: w.tagline, category: HISTORY_CATEGORY, icon: w.icon, color: w.color,
    ...(w.id === "ww2" && hub === "life" ? { featured: true } : {}),
    target: hub === "work" ? tab(w.key as HubTab) : section(w.key as FamilySection),
    description: `${hub === "work" ? "The same as in LifeHub and FamilyHub, handy for history class too. " : ""}Relive ${w.short} on the same day it happened. Today, see this date in every year of the war, ${warYears(w)}: what happened, which day of the war it was, where things stood and what was coming. Tap through it as a story, each slide with a real photo from the archives, answer a question about what you would have done, and keep your answers in a war journal. Or relive it day by day from the start (${realTimeLine(w)}), moving forward Day 1, Day 2, Day 3 regardless of today's date. Every front on this date, a timeline of the turning points, a calendar of the days you've relived, and a daily reminder that opens the day's story.`,
    features: ["This date in every year of the war", "Each day told as a story you tap through", "Real photos from the archives on every slide", "Day-by-day mode: relive in order from Day 1", "Every front, the timeline and turning points", "A war journal, a streak, family-friendly or full history"],
  };
}

export const ARISE_APPS_RETIRED = (hub: PluginHub): Plugin[] => [
  { id: `${hub}-app-history`, hub, name: "Arise History", tagline: "True stories and quizzes", category: "Arise apps", icon: "Landmark", color: "#b7791f",
    description: "Short true stories from history, each with a quiz. Readers earn points right next to their reading.",
    features: ["Stories at every reading level", "A quiz after each story", "Points that count toward prizes"], target: { kind: "app", app: "history", href: "/history/" } },
  { id: `${hub}-app-math`, hub, name: "Arise Math", tagline: "Practice that levels up", category: "Arise apps", icon: "Calculator", color: "#2b6cb0",
    description: "Math practice that grows with each student, from counting to algebra, with levels to climb.",
    features: ["Levels that adjust as they go", "Quick daily practice", "Points that count toward prizes"], target: { kind: "app", app: "math", href: "/math/" } },
  { id: `${hub}-app-social`, hub, name: "Arise Social", tagline: "Explore every career", category: "Arise apps", icon: "Users", color: "#6b46c1",
    description: "Students explore careers, what each job is like and the path to get there.",
    features: ["Hundreds of careers", "What a day on the job looks like", "Points that count toward prizes"], target: { kind: "app", app: "social", href: "/social/" } },
];

/** The Daily Brief, in both hubs. On unless it is removed, so it does not vanish for anyone who
 *  was using the header button it replaces. */
/** Arise Tips, in both hubs: on for everyone until removed, in the Premium section to add back (Dec 20, 2026). */
const TIPS_PLUGIN = (hub: PluginHub): Plugin => ({
  id: `${hub}-arise-tips`, hub, name: "Arise Tips", tagline: "A tip of the day and quick ways to do more", category: hub === "work" ? "Premium" : "Super apps",
  icon: "Lightbulb", color: "#6a55dc", target: { kind: "tips" },
  description: "A new Tip of the day every day, and every tip in one place. Tap a tip to see it full screen, then tap through the rest like a story. New tips show up by themselves.",
  features: ["A Tip of the day", "Tips full screen, one after another", "Show me takes you right there", "New tips arrive without an update"],
});

const BRIEF_PLUGIN = (hub: PluginHub): Plugin => ({
  id: `${hub}-brief`, hub, name: "Daily Brief", tagline: "Today at a glance, every morning", category: hub === "work" ? "Teaching tools" : "Tools",
  icon: "Sun", color: "#f29a14", featured: true, target: { kind: "brief" },
  description: hub === "work"
    ? "One page each morning with what today holds: your classes and service minutes, meetings, tasks due, and what is coming up this week. It opens by itself the first time you sign in each morning, and is always a tap away after that."
    : "One page each morning with what today holds: everyone's events, what is due, meals planned, and what is coming up this week. It opens by itself the first time you open LifeHub each morning, and is always a tap away after that.",
  features: ["Opens once each morning, on its own", "Reads itself aloud", "Copy it to share, or print it", "Turn the morning pop-up off any time"],
});

const WIDGETS_PLUGIN = (hub: PluginHub): Plugin => ({
  id: `${hub}-widgets`, hub, name: "Widgets", tagline: "A widget for every premium plugin, plus clocks, calendars and more", category: hub === "work" ? "Teaching tools" : "Tools",
  icon: "AlarmClock", color: "#6d28d9", featured: true, target: { kind: "widget", widget: "board", opens: "home" },
  description: hub === "work"
    ? "Put live widgets on your WorkHub Home: a flip clock, a next-bell countdown, the school day's progress, a month calendar, a timer, world clocks and more. There is one for every premium plugin too. Pick your widget, one of 11 themes and one of three sizes."
    : "Put live widgets on your LifeHub Home: clocks of every kind, calendars, countdowns to trips and birthdays, the moon tonight, dice, a coin flip and more. There is one for every premium plugin too. Pick your widget, one of 11 themes and one of three sizes.",
  features: ["More than 100 widgets: one for every premium plugin, plus clocks, calendars, countdowns, fun and focus", "11 themes, from Classic and Paper to Neon and Terminal", "Small, wide or large", "Saved to your account on every device"],
});


/** The ten goal plugins (the owner, Dec 29, 2026; shared/goalKits.ts): black and white, premium, in every hub. Each
 *  opens full screen over the hub (#/pro?app=goals-<kind>, components/goal-kits/GoalKitApp.tsx). */
const GOAL_PLUGINS = (hub: PluginHub): Plugin[] => GOAL_KINDS.map((k): Plugin => {
  const g = GOAL_KIND_INFO[k];
  return {
    id: `${hub}-goals-${k}`, hub, name: g.name, tagline: g.tagline, description: `${g.description} Black and white, no clutter, saved to your account on every device.`,
    features: g.features, category: hub === "work" ? "Planning" : "Everyday", icon: GOAL_ICONS[k], color: "#111113",
    target: { kind: "officeApp", id: `${hub}-goals-${k}`, href: `#/pro?app=goals-${k}` },
  };
});
const GOAL_ICONS: Record<GoalKind, string> = { yearly: "CalendarRange", savings: "PiggyBank", habits: "Repeat", reading: "BookOpen", fitness: "Dumbbell", okrs: "Target", milestones: "Route", bucket: "Mountain", deadlines: "Hourglass", wheel: "Gauge" };

/** Office editors and AI utilities appear as individual installable App Store apps in BOTH hubs. */
const OFFICE_APPS = (hub: PluginHub): Plugin[] => [
  ...GOAL_PLUGINS(hub),
  // TTS Buddy (shared/ttsBuddy.ts): snap a worksheet and a student hears it read aloud on a laptop. Opens inside the
  // hub like the other plugins (components/super-apps/BuddyInDuo.tsx); students use arisetodo.com/buddy.
  { id: `${hub}-google`, hub, name: "Account sync", tagline: "Bring in your docs and calendar", description: "Connect your Google account. Make a Google Doc from a to-do and attach it, and put to-dos with a time on Google Calendar." + (hub === "work" ? " Teachers can bring in Google Classroom assignments too." : "") + " Connect only the parts you want; Google asks you to allow each one.", features: ["Make a new Doc from a to-do", "Your Docs from To Do on Home", "Put to-dos on Google Calendar", ...(hub === "work" ? ["Google Classroom assignments as to-dos"] : [])], icon: "FileText", color: "#1a73e8", category: "Connections", target: { kind: "officeApp", id: `${hub}-google`, href: "#/pro?app=google" } },
  // Arise Classroom (Dec 3, 2026): a Canvas-style student work portal inside the hub (components/classroom/ClassroomApp.tsx);
  // students use arisetodo.com/class with the class code and their own code.
  { id: `${hub}-classroom`, hub, name: "Arise Classroom", tagline: hub === "work" ? "Assignments, rubrics, grades and discussions with your students" : "Assignments and grades for homeschool and tutoring", description: "An online class for your students. Make a course, add your students (each gets their own sign-in code, no email or account), and post assignments with instructions, files, due dates and rubrics. Students sign in at arisetodo.com/class to see what's due, turn in typed answers, links, photos or files, read the rubric, and see their grades and your feedback. Grade in a SpeedGrader where a tap on each rubric row adds up the score, keep a gradebook with weighted groups and late and missing work, post announcements, and run discussions where students post before they see others' answers.", features: ["Assignments with files, due dates and rubrics", "Students turn in text, links, photos and files", "SpeedGrader: tap the rubric, the score adds up", "Gradebook with weighted groups, late and missing, CSV", "Announcements and discussions", "Sign-in codes and printable cards, no student email"], category: hub === "work" ? "Classroom" : "Family", icon: "GraduationCap", color: "#4f46e5", featured: true, target: { kind: "officeApp", id: `${hub}-classroom`, href: "#/pro?app=classroom" } },
  // Arise Sign (Dec 3, 2026): send documents to be signed, DocuSign-style, inside the hub (components/sign/SignApp.tsx).
  { id: `${hub}-sign`, hub, name: "Arise Document Sign", tagline: "Send documents to sign, sign anything", description: "Upload a PDF or snap photos of a form, drop signature, initial, date and text boxes on it (or let Arise find the signature lines), and send it. Everyone signs from their own private link on any phone or computer, no account needed, one after another or all at once. Track who has opened and signed, send reminders, sign in person on your own device, reuse templates, and download the signed PDF with a certificate of completion and full history.", features: ["Signature, initials, date, name, text and checkbox fields", "Finds the signature lines for you", "Signing order, reminders and expiry", "Sign in person, or sign it yourself", "Templates for forms you send often", "Signed PDF with certificate and history"], category: "Premium", icon: "FileSignature", color: "#4b2a8a", featured: true, target: { kind: "officeApp", id: `${hub}-sign`, href: "#/pro?app=sign" } },
  // Arise Notetaker (Dec 11, 2026): records meetings, conversations and Messenger calls, then writes the transcript, a summary,
  // decisions and action items. Action items go to Tasks and notes to Docs (components/notetaker/NotetakerApp.tsx, shared/notetaker.ts).
  { id: `${hub}-notetaker`, hub, name: "Arise Notetaker", tagline: "AI notes for calls, meetings and conversations", description: "Record a meeting, an in-person conversation or a Messenger call, and Arise writes the transcript and a summary with the decisions and action items. Add the action items to Tasks with one tap, and save the notes as a document in Docs to edit, share or print. On a Messenger call, tap Notes and everyone in the call sees that it's being recorded.", features: ["Record meetings, conversations and Messenger calls", "Transcript written while you record", "Summary, decisions and action items", "Action items go straight to Tasks", "Notes saved as a document in Docs", "Mark key moments while you record"], category: "Premium", icon: "AudioLines", color: "#0e7490", featured: true, target: { kind: "officeApp", id: `${hub}-notetaker`, href: "#/pro?app=notetaker" } },
  // Arise Arcade (Dec 15, 2026): Arise Reader's games inside the hub, in the hub's own look. Play the computer or
  // someone you know in Arise; never Reader's students (shared/arcade/pools.ts). The store gives it its own section.
  { id: `${hub}-arcade`, hub, name: "Arise Arcade", tagline: "Board, card, word and brain games for a break", description: "A break between to-dos. Classic board games like Fourfall (Four in a Row), Kingmaker (Checkers) and Eclipse (Reversi), quick games, brain battles, cards and dice, word games and math and trivia. Play the computer on Easy, Medium or Hard, or challenge someone you know in Arise: your Chat, teams and family get a notification and can play from their own hub. Everything wears your hub's theme, light or dark.", features: ["Board classics, quick games and brain battles", "Cards and dice, word games, math and trivia", "Play the computer on three levels", "Challenge your family, friends and teams", "Matches your hub's theme, light or dark", "Picks up where you left off"], category: "Premium", icon: "Gamepad2", color: "#5b4bd6", featured: true, target: { kind: "officeApp", id: `${hub}-arcade`, href: "#/pro?app=arcade" } },
  // Arise Memories (Dec 11, 2026): a premium family photo vault (components/memories/MemoriesApp.tsx, server/memories.ts).
  // In a FamilyHub family everyone shares one vault; otherwise it is your own. Nothing in it is ever public.
  { id: `${hub}-memories`, hub, name: "Arise Memories", tagline: "The family photo vault: albums, AI search and a yearly photo book", description: "Keep the family's photos in one private place. Make shared albums, tag who is in each photo, and find any moment by typing it the way you'd say it: \"Grandma at the beach, 2024\". AI looks at each photo so a search for a cake, the snow or the dog finds it. On this day brings back photos from the same date in earlier years, and every year Arise lays out a yearbook for you, ready to print as a photo book. In FamilyHub everyone in the family shares the vault; nothing is ever public. Photos use your Arise storage space: 1 GB free, 50 GB with Todo Super App Unlimited.", features: ["Shared family albums, private to your family", "AI search: \"Grandma at the beach, 2024\"", "On this day: the same date in earlier years", "An automatic yearbook, ready to print as a book", "Tag people, places and favorites", "Uses your Arise storage space: 1 GB free, 50 GB with Unlimited"], category: "Premium", icon: "Images", color: "#c2410c", featured: true, target: { kind: "officeApp", id: `${hub}-memories`, href: "#/pro?app=memories" } },
  // Six premium plugins (the owner, Dec 20, 2026: "make them all listed under premium"), each a full app like the paid
  // one it's modelled on, opened inside the hub (pages/ProApps.tsx ProAppInHub): Arise Forms (components/forms/FormsApp.tsx,
  // shared/hubForms.ts), Arise PDF (components/pdf/PdfApp.tsx), Arise Scan (components/scan/ScanApp.tsx, shared/scanImage.ts),
  // Arise Read Later (components/read-later/ReadLaterApp.tsx, server/readLater.ts), Arise Bookings (components/bookings/
  // BookingsApp.tsx, server/ariseBookings.ts) and Arise Quit Coach (components/quit/QuitApp.tsx, shared/quitCoach.ts).
  { id: `${hub}-forms`, hub, name: "Arise Forms", tagline: "Beautiful forms and surveys anyone can fill in from a link", description: "Make contact forms, RSVPs, order forms, sign-ups, applications and surveys in minutes. Thirteen kinds of question (multiple choice, dropdowns, star ratings, a 0 to 10 scale, numbers, email, phone, dates and more), logic that skips to the right question from an answer, eight looks, and one question at a time or all on one page. Share a link or a QR code: people fill it in on any phone or computer with no account. Answers come back with charts, averages and a Net Promoter Score, a notification for each one if you like, and a spreadsheet download. Close it on a date or after so many answers.", features: ["13 kinds of question, with logic jumps", "One question at a time, or all on one page", "8 looks, a welcome and a thank-you screen", "Share by link or QR code, or put it on a website", "Results with charts, averages and NPS", "Download every answer as a spreadsheet"], category: "Premium", icon: "ClipboardList", color: "#7c3aed", featured: true, target: { kind: "officeApp", id: `${hub}-forms`, href: "#/pro?app=forms" } },
  { id: `${hub}-pdf`, hub, name: "Arise PDF", tagline: "Edit, sign, combine and shrink PDFs", description: "Everything you'd pay a PDF app for. Add text, highlights, drawings, boxes, white-out, checkmarks, dates and pictures to any page, and sign with your own signature. Fill in a PDF's form boxes. Combine PDFs and pictures into one file; reorder, turn, copy, delete or pull out pages; split a PDF into parts; number the pages or stamp a watermark. Turn photos into a PDF or a PDF into pictures, make a big PDF small enough to email, and ask the AI to summarize it or answer questions about it. Your files stay on your device; recent ones are a tap away.", features: ["Add text, highlights, drawings, white-out and pictures", "Sign with your own signature, and fill in PDF forms", "Combine, reorder, turn, split and pull out pages", "Pictures to PDF, and PDF to pictures", "Make a PDF smaller to email or upload", "Ask AI for a summary or anything about it"], category: "Premium", icon: "FileStack", color: "#dc2626", featured: true, target: { kind: "officeApp", id: `${hub}-pdf`, href: "#/pro?app=pdf" } },
  { id: `${hub}-scan`, hub, name: "Arise Scan", tagline: "Your phone becomes a document scanner", description: "Take a photo of any page and Arise finds its edges, straightens it and cleans it up: crisp colour, grey, or black and white, with shadows taken out. Scan many pages into one document, put them in order, crop again or turn them, then save or share it as a PDF or as pictures in Letter, A4 or the page's own size. Tap Read text and the AI reads the words, to copy or to make a searchable PDF. Great for permission slips, receipts, homework, contracts and whiteboards. Scans stay on your device.", features: ["Finds the page's edges and straightens it", "Clean colour, grey, black and white or photo", "Many pages in one PDF, in any order", "Read the words with AI, copy them or make a searchable PDF", "Save or share as a PDF or pictures", "Letter, A4 or the page's own size"], category: "Premium", icon: "ScanLine", color: "#0d9488", featured: true, target: { kind: "officeApp", id: `${hub}-scan`, href: "#/pro?app=scan" } },
  { id: `${hub}-readlater`, hub, name: "Arise Read Later", tagline: "Save articles, read them clean, keep the best parts", description: "Save any article with its link and read it later without ads, pop-ups or clutter, on any device and even offline. Change the text size, font, width and page colour, or have it read aloud. Highlight passages in four colours and add notes, find them all in one place, and copy them as Markdown for your notes. A daily review brings back five of your highlights so the ideas stick. Tag, favorite and archive to keep your list short, and pick up where you left off.", features: ["Clean reader: no ads, works offline", "Highlights in 4 colours, with notes", "A daily review of your best highlights", "Listen: it reads articles aloud", "Text size, font, width and page colour", "Tags, favorites, archive and search"], category: "Premium", icon: "BookMarked", color: "#e0583c", featured: true, target: { kind: "officeApp", id: `${hub}-readlater`, href: "#/pro?app=readlater" } },
  { id: `${hub}-bookings`, hub, name: "Arise Bookings", tagline: "Your own booking page: people pick a time, it lands on your calendar", description: "Share one link and let people book time with you. Set your meeting types (how long, where, free time before and after, how far ahead, a daily limit, questions to ask) and the hours you're open, with days off and special hours. Guests see only times that are free on your LifeHub or WorkHub calendar, in their own time zone, and book with no account. The booking goes on your calendar with their details, you get a notification and an email, and they get a confirmation with a calendar file and a link to cancel. Great for parent conferences, office hours, lessons, appointments and calls.", features: ["Your own link: arisetodo.com/b/your-name", "Only times free on your calendar are offered", "Meeting types, buffers, limits and questions", "Guests book in their own time zone, no account", "Confirmation emails, calendar files and cancel links", "Bookings go straight onto your calendar"], category: "Premium", icon: "CalendarCheck", color: "#2563eb", featured: true, target: { kind: "officeApp", id: `${hub}-bookings`, href: "#/pro?app=bookings" } },
  // Arise CRM (Dec 24, 2026; the owner's pick of ten Home styles, "Executive", refined to look like Apple made it):
  // components/crm/CrmApp.tsx, shared/ariseCrm.ts.
  { id: `${hub}-crm`, hub, name: "Arise CRM", tagline: "Deals, contacts and your day's sales, beautifully simple", description: "A CRM made simple. Your Home shows the greeting and today's meetings, the open pipeline, what you've won this month, your win rate and average deal, revenue won over six months, today's priorities and your largest deals. Drag deals across the board from Lead to Won, keep the people behind them with their email and phone, log calls, emails and notes, and add tasks and meetings in a tap. Everything adds itself up, and it's saved to your account on every device.", features: ["A Home with your day, pipeline and wins", "Drag deals from Lead to Won", "Win rate, average deal and revenue by month", "Contacts with their deals, email and phone", "Tasks, meetings and an activity log", "Saved to your account on every device"], category: "Premium", icon: "TrendingUp", color: "#5b3df5", featured: true, target: { kind: "officeApp", id: `${hub}-crm`, href: "#/pro?app=crm" } },
  // Prevention & Health Screenings (Dec 30, 2026; prototype 1 "Plan first" with 5's daily steps):
  // components/prevention/PreventionApp.tsx, shared/prevention.ts, shared/preventionStudies.ts. Free. Education only.
  { id: `${hub}-prevention`, hub, name: "Prevention & Health Screenings", tagline: "Which screenings you're due for, what your family history means, and how to lower your risk", description: "See which cancer screenings, checkups and vaccines you're due for at your age, from U.S. Preventive Services Task Force and CDC advice, and mark them done so you know when the next one comes. Add your family history (who had cancer, dementia, heart disease or diabetes, and at what age) and see what it means for you, like starting colon screening earlier or asking about genetic counseling, then share a summary with your doctor. Connect Apple Health for your steps, exercise, sleep, heart rate and blood pressure, and see your risks for breast, colon, prostate, lung and skin cancer, heart disease, diabetes and dementia in plain words, with the 14 dementia risk factors you can change. Get four small steps each day, read real studies explained simply, watch videos from the National Library of Medicine, and get a daily tip and a reminder when something's due. Education, not a diagnosis.", features: ["Screenings due at your age, and when the next one is", "Family history and what it means for you", "Apple Health: steps, exercise, sleep and blood pressure", "Your risks in plain words, and what lowers them", "Real studies and videos, explained simply", "Daily steps, a daily tip and reminders when due"], icon: "ShieldCheck", color: "#0f766e", category: hub === "work" ? "Wellness" : "Health & Fitness", target: { kind: "officeApp", id: `${hub}-prevention`, href: "#/pro?app=prevention" } },
  // Famous Quotes & Life Lessons (Dec 29, 2026; was Drake Quotes, the owner's pick "3B · Quiet list"; the id and
  // saved data stay "drake"): components/legends/LegendsApp.tsx, shared/legends.ts, shared/legendsData/. Free.
  // Quotes from interviews, speeches, books and posts with sources and lessons; no song lyrics, no lines from roles.
  { id: `${hub}-drake`, hub, name: "Famous Quotes & Life Lessons", tagline: "What artists, actors, athletes and founders said, and the lesson in it", description: "Real quotes from artists, actors, athletes and business founders and owners, from Drake, Beyoncé and Jay-Z to Denzel Washington, Serena Williams, LeBron James, Oprah and Steve Jobs. Each one says where and when it was said and the lesson in it, from interviews, speeches, books and posts. Browse by person or by topic: work ethic, failure and comebacks, loyalty and family, business and ownership, critics and doubters, being yourself and where they came from. Read how each of them came up. Save the ones that hit, add your own, and get one every day as a notification at the hour you pick, from everyone, one group, one topic or one person. No song lyrics or lines from movie roles. Not affiliated with or endorsed by anyone quoted.", features: ["Artists, actors, athletes, founders and owners", "Where and when each was said, and the lesson", "Seven topics and how each of them came up", "A quote every day, at your hour, about what you pick", "Save quotes and add your own"], icon: "Quote", color: "#111113", category: hub === "work" ? "Wellness" : "Inspiration", target: { kind: "officeApp", id: `${hub}-drake`, href: "#/pro?app=drake" } },
  { id: `${hub}-quit`, hub, name: "Arise Quit Coach", tagline: "Quit smoking, vaping or nicotine, one craving at a time", description: "A coach to help you quit cigarettes, vaping, nicotine pouches, cigars or dip. Stop on a set day or cut down first with a plan that reaches zero. Watch your time free, the money you keep and the health you get back tick up, with milestones from the WHO's and the NHS's timelines. When a craving hits, tap Craving help for a guided breathing timer, your own reasons and things to do until it passes. Log cravings and slips to learn your triggers and hardest hours, check in with a journal, earn achievements, and save the money toward a reward. Free help from 1-800-QUIT-NOW is one tap away.", features: ["Time free, money kept and life back, live", "Craving help: breathing, your reasons, distractions", "Health milestones and achievements", "Cut down first, or stop on a set day", "Triggers and hardest hours, from your own log", "A journal and rewards bought with what you save"], category: "Premium", icon: "CigaretteOff", color: "#0f9d76", featured: true, target: { kind: "officeApp", id: `${hub}-quit`, href: "#/pro?app=quit" } },
  // Family Photos (Dec 14, 2026; the owner's pick of prototype 1, "Family Feed"): the family's own photo feed
  // (components/family-photos/FamilyPhotosApp.tsx, server/familyPhotos.ts). A share link lets anyone see it and add
  // photos with no account; videos, hearts and comments need a free account.
  { id: `${hub}-family-photos`, hub, name: "Family Photos", tagline: "The family's own photo feed, with a link anyone can add photos to", description: "A private feed for the family's photos and videos. Post a few photos or a video with a line about it, and everyone in the family sees it, hearts it and comments. In FamilyHub the whole family shares one feed. Turn on a share link for grandparents, cousins and friends: anyone with it can see the feed and add their own photos without making an account. With a free Todo Super App account they can join the feed to share videos, heart and comment too. Turn the link off or make a new one at any time. Photos and videos use your Arise storage space: 1 GB free, 50 GB with Todo Super App Unlimited.", features: ["A private photo and video feed for the family", "Hearts and comments on every post", "A share link: anyone can see and add photos, no account needed", "Videos, hearts and comments with a free account", "Turn the link off or make a new one any time", "Uses your Arise storage space: 1 GB free, 50 GB with Unlimited"], category: "Premium", icon: "Camera", color: "#d97706", featured: true, target: { kind: "officeApp", id: `${hub}-family-photos`, href: "#/pro?app=family-photos" } },
  // Arise Local (shared/local.ts, Dec 12, 2026; the owner's pick of prototypes 1, 2 and 3 in one): places near you
  // from OpenStreetMap, Arise's own reviews, a map, trips by day, and Ari to plan a day from real places.
  { id: `${hub}-local`, hub, name: "Arise Local", tagline: "Places near you, real reviews and trip plans", description: "Find restaurants, coffee, things to do, parks, nightlife, groceries, shopping, gas and EV charging, hotels, health care, banks, services, schools and more near you or anywhere you're going, on a list or a map. See what people on Arise rate each place and write your own reviews. Save places, plan trips day by day with times, and let Ari plan a whole day from real places nearby, then add it to your trip in one tap. Deals: see deals that local businesses post, coupon codes people found (with whether they worked), save the ones you want, and keep a running total of what you've saved.", features: ["Places near you or in any city, on a list or a map", "17 kinds of places, with hours, phone, website and open now", "Ratings and reviews from people on Arise", "Save places for later", "Trips with days, times and a budget", "Ari plans a day from real places nearby", "Deals from local businesses and coupon codes that work", "A savings tracker for what you've saved", "Directions in your maps app"], category: "Premium", icon: "MapPin", color: "#d63a1f", featured: true, target: { kind: "officeApp", id: `${hub}-local`, href: "#/pro?app=local" } },
  // Arise Bank is a page inside the Money plugin (shared/appBundles.ts), not a plugin of its own.
  // { id: `${hub}-bank`, hub, name: "Arise Bank", tagline: "Your bank and card accounts, spending and subscriptions in one place", description: "Connect your bank and credit cards securely through Plaid (read-only: nothing can move money). See every account's balance, all your transactions with search and filters, and the subscriptions you pay for, found from charges that repeat. In LifeHub, FamilyHub and your own hubs, Arise Bank fills Budget & bills with your real spending automatically, each charge once in the category it fits, and adds any subscription as a bill in one tap.", features: ["Connect banks and credit cards with Plaid", "Every balance in one place", "Transactions with search and filters", "Finds your subscriptions", "Fills Budget & bills with real spending", "Read-only: nothing can move money"], category: "Premium", icon: "Wallet", color: "#16a34a", featured: true, target: { kind: "officeApp", id: `${hub}-bank`, href: "#/pro?app=bank" } },
  // Arise Sites (Dec 11, 2026): a real website from templates, built in the hub (components/sites/SitesApp.tsx,
  // shared/ariseSites.ts). Bookings go on the hub's calendar and paid orders into Money; pictures can come from Designs.
  { id: `${hub}-sites`, hub, name: "Arise Website Maker", tagline: "Your own website, link-in-bio and Book now", description: "Make a real website from a template in minutes: your name, photos, what you offer and how to reach you, at arisetodo.com/s/your-name or on your own domain. Add a Book now or Order section: people pick a time from your open hours (your LifeHub or WorkHub calendar's busy times stay closed) or order with a quantity, and pay you through your own payment link. Bookings go on your calendar, messages, orders and bookings land in your Inbox with a notification, and paid ones go into Money with one tap. You also get a link-in-bio page for Instagram and TikTok, and you can use any of your Designs as your logo or photos. 24 templates (gyms, restaurants, salons, barbers, bakeries, auto shops, pet care, law and tax offices, photographers, churches, real estate, tutors, nonprofits, home services, events, musicians, spas, startups, portfolios and more) start filled in for your kind of business. Add an announcement bar, highlights, real reviews from customers, questions and answers, opening hours with Open now, your team, upcoming events with Add to calendar, a video, an email list people can join, a countdown, a map, menu or service groups, directions and your socials, and put the sections in any order. On phones, Call, Directions and Book now stay at the bottom of the screen, and you choose the words Google shows. Every template looks right in light and dark mode, and tells Google your hours, address and phone.", features: ["24 templates, filled in for your kind of business", "Team, events, video, countdown and an email list", "Reviews, questions, highlights and opening hours", "Menu and service groups, in any order", "Your own address or your own domain", "Book now from your open hours, on your calendar", "Order and pay with your own payment link", "Contact form and an Inbox with notifications", "Link-in-bio page", "Logos and photos from Designs", "Paid orders go into Money"], category: "Premium", icon: "Globe", color: "#0f766e", featured: true, target: { kind: "officeApp", id: `${hub}-sites`, href: "#/pro?app=sites" } },
  // Arise Reader as a plugin (the owner, Dec 22, 2026: "The Collection", the best of five layouts in one; shared/readerPlugin.ts).
  // A teacher's class, or a parent's children, inside the hub (components/reader-plugin/ReaderPlugin.tsx).
  { id: `${hub}-reader`, hub, name: "Arise Reader", tagline: hub === "work" ? "Your reading class: approvals, grading and the school's reading races" : "Your children's reading, quizzes and points", description: "Arise Reader inside your hub. Teachers see their whole class on one page: what needs approving and grading as a small board you can say Yes or No to, the school's reading races, the class at a glance, the top readers and every student as a table or cards. The Reader's pages (students, approvals, grading, parents, the book catalog, live quizzes, scenes, game time and prizes) are tabs across the top. Parents see their children's reading. Comes with a teacher or parent account.", features: ["Needs you today: approve and grade in one tap", "The school's reading races", "Your class as a table or cards", "Every Reader page as a tab", "Parents see their children's reading"], category: "Premium", icon: "BookOpen", color: "#6e5ae0", target: { kind: "officeApp", id: `${hub}-reader`, href: "#/pro?app=reader" } },
  // Arise Offline AI (the owner, Dec 22, 2026): Ari with no internet and no AI model. It controls the app and answers common
  // questions right on the device (shared/offlineAi, components/offline-ai/OfflineAiApp.tsx).
  { id: `${hub}-offline-ai`, hub, name: "Arise Offline AI", tagline: "Ari with no internet: runs the app and answers common questions", description: "Ari, right on your device. With no internet (or whenever you choose), say things like \"remind me to call mom tomorrow at 3\", \"add eggs and milk to my grocery list\", \"dentist Friday at 2:30\", \"I had 2 eggs and toast for breakfast\" or \"night mode\", and it makes the change, with Undo. Ask what's on your calendar, what's overdue or how many calories you have left. Ask common questions too: capitals, conversions, tips, holidays, cooking temperatures, science and history basics. Nothing you say leaves your device.", features: ["Works with no internet", "Adds, checks off and moves your things", "Food, water, workouts, weight and sleep", "Common questions, answered instantly", "Private: nothing leaves your device"], category: "Premium", icon: "Brain", color: "#5b53df", target: { kind: "officeApp", id: `${hub}-offline-ai`, href: "#/pro?app=offline-ai" } },
  // Plugin Maker (the owner, Dec 22, 2026: prototypes 3 and 2): build your own plugin from blocks, a look, a layout and
  // buttons, from a template or from nothing, then use it or sell it in the store (shared/pluginMaker.ts,
  // components/plugin-maker/MakerApp.tsx). What it makes is settings, never code.
  // Arise Pages (the owner, Dec 22, 2026: "yes" to giving pages their own app, since Plugin Maker is now only for
  // making plugins with Ari): pages of text, lists, to-dos, toggles, pictures, tables and the hub's real to-dos and
  // calendar (components/plugin-maker/PagesApp.tsx, shared/pluginMaker.ts). Settings, never code.
  { id: `${hub}-pages`, hub, name: "Arise Pages", tagline: "Plans, notes, lists and tables on one page", description: "Make pages for anything: a weekly plan, meeting notes, a reading list, a trip. Type to write, press / for any block (headings, lists, to-dos, toggles, callouts, pictures, tables, pages inside pages), and drag blocks to move them or put them side by side. Add your real to-dos and calendar from this hub, tick and add right on the page. Start blank or from a template, and pick a cover and colors.", features: ["Type / for any block", "Drag blocks, or put them side by side", "Your real to-dos and calendar on the page", "Tables with views, filters and totals", "Templates: My Day, Weekly Planner, Meeting Notes"], category: "Premium", icon: "FileText", color: "#5b4bd6", featured: true, target: { kind: "officeApp", id: `${hub}-pages`, href: "#/pro?app=pages" } },
  { id: `${hub}-plugin-maker`, hub, name: "Plugin Maker", tagline: "Tell Ari the plugin you want, and it builds it", description: "Say or type the plugin you want (a plant care tracker, a chore chart, a study timer with flashcards) and Ari, Arise's smart AI, builds it. Then change anything by asking: \"make it blue\", \"add a timer\", \"make the list bigger\". Beside the chat are hundreds of plugs to add by hand: timers, clocks, calendars, word boxes, checklists, trackers, goals, charts, dice, pickers, quizzes, calculators and more. Drag any plug anywhere, size it to anything, and give it its own color, background, type and corners. Use it yourself, or set a price and send it to Arise: once it's approved, it's in the Plugin Store with your name on it.", features: ["Ari builds it from what you say or type", "Hundreds of plugs: timers, calendars, word boxes and more", "Drag and size anything, any color and type", "Works on phone and computer", "Set a price and sell it in the Plugin Store"], category: "Premium", icon: "Blocks", color: "#6e5ae0", featured: true, target: { kind: "officeApp", id: `${hub}-plugin-maker`, href: "#/pro?app=plugin-maker" } },
  { id: `${hub}-mail`, hub, name: "Arise Email", tagline: "Your own email address, with all your email in one inbox", description: "Get your own Arise email address and forward your other email accounts (personal, school or work) to it, so every account lands in one inbox (each email shows which account it came to). Everything you'd expect from a full email app: Main, Updates and Deals tabs, conversations, labels, stars, pins, snooze, search with from:, has:attachment and older_than:, reply, reply all and forward with files, a signature, templates, send later, undo send, an auto-reply, rules and blocked senders. Clean up deletes in bulk: everything from a sender, a whole tab, old mail, or everything a search finds, and unsubscribes for you. Arise Intelligence sums up long emails and suggests replies.", features: ["Your own Arise address", "All your email accounts in one inbox", "Clean up: delete thousands at once by sender, tab or age", "Unsubscribe and block in one tap", "Snooze, send later, undo send, templates", "Rules, labels, search and keyboard shortcuts", "AI summaries and suggested replies"], category: "Premium", icon: "Mail", color: "#2f6fde", featured: true, target: { kind: "officeApp", id: `${hub}-mail`, href: "#/pro?app=mail" } },
  { id: `${hub}-buddy`, hub, name: "TTS Buddy", tagline: "Worksheets read aloud to students", description: "Snap a photo of any worksheet with your phone. TTS Buddy splits it into one question at a time, and a student on a laptop hears each question and every answer choice read aloud in a natural voice while the words light up. The student opens arisetodo.com/buddy and you pair with a 4-digit code: no student accounts or names needed.", features: ["Snap a worksheet, ready in seconds", "Natural voice with words that light up", "Supports: simpler wording, hints, word banks", "Pairs with a 4-digit code, no student accounts"], category: "Premium", icon: "AudioLines", color: "#0ea5a4", featured: true, target: { kind: "officeApp", id: `${hub}-buddy`, href: "#/pro?app=buddy" } },
  { id: `${hub}-arise-notes`, hub, name: "Arise Notes", tagline: "AI note taker: record, transcribe, summarize", description: "Record a meeting, class or visit (or upload one, up to 2 hours) and get a transcript with times, a clear summary, decisions and action items. Check the to-dos and they go straight into your planner. Templates for IEP meetings, parent conferences, lectures and doctor visits, parent-friendly emails in any language, flashcards and quizzes, and Ask your notes. Free: 60 minutes a month.", features: ["Record live or upload audio and video", "Summaries, decisions and action items", "To-dos and dates into your planner, after you check them", "IEP mode, parent emails, study tools", "Audio deleted after transcription by default"], category: "Premium", icon: "NotebookPen", color: "#6a55dc", featured: true, target: { kind: "officeApp", id: `${hub}-arise-notes`, href: `#/arise-notes?hub=${hub}` } },
  { id: `${hub}-sleep-studio`, hub, name: "Arise Sleep Studio", tagline: "Ultra-realistic rain and sleep sounds", description: "An immersive landscape sanctuary with cinematic raindrops on glass, photo scenery, customizable rain intensity, rich ambient sound, wind mixing, bedtime clock and an automatic sleep timer.", features: ["Rain on glass with detailed reflections", "Looping layered rain and wind sound", "Sleep timer from 15 minutes to 8 hours", "Full screen, high-resolution, landscape-first"], category: hub === "work" ? "Wellness" : "Health & wellness", icon: "Moon", color: "#788cbb", featured: true, target: { kind: "officeApp", id: `${hub}-sleep-studio`, href: `#/ambient?mode=sleep&hub=${hub}` } },
  { id: `${hub}-atmosphere`, hub, name: "Arise Standby", tagline: "Real night scenery, live clock, weather and sleep sounds", description: "A premium clock display for your desk or bedside, on a phone held either way. Six long 4K video scenes that run 10 minutes to nearly an hour before repeating (northern lights, starry skies, city nights, rainy city, campfire, or a mix), your own video link for hour-long videos, 28 short 4K loops and eighteen real night photographs shown in up to 4K, with shooting stars, fireflies, snow and drifting mist, plus kite scenes and scenery that follows your live weather. A big clock, your WorkHub or LifeHub Daily Brief, and a Sleep Studio with rain, ocean, breeze and deep soundscapes and a sleep timer.", features: ["Long 4K video scenes (10+ minutes), or paste your own video link", "Live Weather turns to night scenery after dark", "Clock styles, 12 or 24 hour, big-clock layout", "Mix rain, ocean, box fan, forest, brown noise and thunder, each at its own volume, with a sleep timer", "A dim red night clock with your alarm", "True full screen on phones, with controls that hide themselves"], category: "Premium", icon: "CloudSun", color: "#c8a878", featured: true, target: { kind: "officeApp", id: `${hub}-atmosphere`, href: `#/pro?app=nightclock&hub=${hub}` } },
  // Kindle Fridge Screen (the owner, Jan 1, 2027: "a kindle plugin where users can change the layout of their kindle,
  // leave note, etc"): the Kindle pages at arisetodo.com/kindle (server/kindle.ts) set up from the phone, with a live
  // preview (components/kindle/KindleApp.tsx, shared/kindleSettings.ts). WorkHub's Kindle shows to-dos and the calendar only.
  { id: `${hub}-kindle`, hub, name: "Kindle Fridge Screen", tagline: "Turn an old Kindle into a screen for your fridge", description: hub === "work" ? "Put an old Kindle on your desk or classroom door as a quiet e-ink screen with your to-dos and calendar. Choose its layout and which boxes it shows, leave notes that show big on it, set its text size and time zone, and give it quiet night hours, all from your phone, with a live preview of exactly what the Kindle shows. Nothing about a student is ever sent to it." : "Put an old Kindle on the fridge as a quiet e-ink screen for the whole house: today's to-dos, what's next on the calendar, the grocery list, dinner and chores. Choose its layout and which boxes it shows, leave notes that show big on it (\"Dentist at 3!\"), set its text size and time zone, and give it quiet night hours, all from your phone, with a live preview of exactly what the Kindle shows.", features: ["Three layouts: Widgets, Big list and Calendar first", "Pick the boxes it shows and their order", "Leave notes that show big on the Kindle, pinned or until a day", "Night hours with a quiet clock", "Text size, time zone and how often it refreshes", "A live preview on your phone"], category: "Premium", icon: "Tablet", color: "#3f3f46", target: { kind: "officeApp", id: `${hub}-kindle`, href: `#/pro?app=kindle&hub=${hub}` } },
  { id: `${hub}-office-sheet`, hub, name: "Arise Sheets", tagline: "Cloud spreadsheets with formulas", description: "Cloud spreadsheets with formulas. Your files are saved to your Arise account and are available on your other devices.", features: ["Private account-saved files", "Available in My Apps after adding", "Access from phone or computer"], category: "Premium", icon: "Table", color: "#0d9488", featured: true, target: { kind: "officeApp", id: `${hub}-office-sheet`, href: "#/pro?app=essentials-sheet" } },
  // WorkHub Essentials in one place (the owner picked prototype 1, "Launcher", Dec 6, 2026): Docs, Slides, Sheets and
  // Designs as tiles, one search over every file and the most recent files from all four (pages/AriseOffice.tsx).
  { id: `${hub}-office-home`, hub, name: "WorkHub Essentials", tagline: "Docs, Slides, Sheets and Designs in one place", description: "Docs, Slides, Sheets and Designs together: start a new file in any of them, search every file at once and pick up the ones you used last. Your files are saved to your Arise account and are available on your other devices.", features: ["All four apps in one place", "One search for every file", "Recent files from all four"], category: "Premium", icon: "Briefcase", color: "#191919", featured: true, target: { kind: "officeApp", id: `${hub}-office-home`, href: "#/pro?app=essentials" } },
  { id: `${hub}-office-doc`, hub, name: "Arise Docs", tagline: "Write, edit and save documents", description: "Write, edit and save documents. Your files are saved to your Arise account and are available on your other devices.", features: ["Private account-saved files", "Available in My Apps after adding", "Access from phone or computer"], category: "Premium", icon: "FileText", color: "#6d5dfc", featured: true, target: { kind: "officeApp", id: `${hub}-office-doc`, href: "#/pro?app=essentials-doc" } },
  { id: `${hub}-office-slides`, hub, name: "Arise Slides", tagline: "Build and present slide decks", description: "Build and present slide decks. Your files are saved to your Arise account and are available on your other devices.", features: ["Private account-saved files", "Available in My Apps after adding", "Access from phone or computer"], category: "Premium", icon: "Presentation", color: "#db2777", featured: true, target: { kind: "officeApp", id: `${hub}-office-slides`, href: "#/pro?app=essentials-slides" } },
  // Each of the four is its own plugin (the owner, Dec 11, 2026: "separate each of these plugins into its own plugin").
  { id: `${hub}-office-design`, hub, name: "Arise Designs", tagline: "Posters, flyers, invitations and social posts", description: "Make posters, flyers, invitations, business cards, social posts and more from 500 templates (many in matching sets of sizes) or a blank page. Add photos with filters and adjustments, curved text, QR codes, and your brand's colors, fonts and logos. Download PNG, JPG or PDF. Your files are saved to your Arise account and are available on your other devices.", features: ["Private account-saved files", "Available in My Apps after adding", "Access from phone or computer"], category: "Premium", icon: "Palette", color: "#7c3aed", featured: true, target: { kind: "officeApp", id: `${hub}-office-design`, href: "#/pro?app=essentials-design" } },
  // Every file Arise Intelligence made, in one place (Nov 30, 2026: "I'm not seeing the document at all").
  { id: `${hub}-office-ai`, hub, name: "AI Files", tagline: "Everything Arise Intelligence made for you", description: "Every document, spreadsheet and slide deck Arise Intelligence made for you, in one list, newest first. Tap one to open it in Docs, Sheets or Slides. Ask the AI to \"make a missing assignments tracker\" and it shows up here.", features: ["Every file the AI made, in one place", "Opens in Docs, Sheets or Slides", "On every device"], category: "Premium", icon: "Sparkles", color: "#7c3aed", featured: true, target: { kind: "officeApp", id: `${hub}-office-ai`, href: "#/pro?app=essentials-ai" } },
  { id: `${hub}-ai-meeting-agenda`, hub, name: "Meeting Agenda", tagline: "Plan and time team meetings", description: "Plan and time team meetings. Arise AI generation uses the Unlimited plan allowance; drafts are saved privately to your account.", features: ["AI-generated drafts and ideas", "Your creations saved across devices", "Uses your Todo Super App AI allowance"], category: "Premium", icon: "ClipboardList", color: "#7c3aed", target: { kind: "officeApp", id: `${hub}-ai-meeting-agenda`, href: "#/ai-apps?task=meeting-agenda" } },
  { id: `${hub}-ai-meeting-summary`, hub, name: "Meeting Minutes", tagline: "Organize meeting notes and actions", description: "Organize meeting notes and actions. Arise AI generation uses the Unlimited plan allowance; drafts are saved privately to your account.", features: ["AI-generated drafts and ideas", "Your creations saved across devices", "Uses your Todo Super App AI allowance"], category: "Premium", icon: "FileClock", color: "#7c3aed", target: { kind: "officeApp", id: `${hub}-ai-meeting-summary`, href: "#/ai-apps?task=meeting-summary" } },
  { id: `${hub}-ai-email-rewrite`, hub, name: "Email Helper", tagline: "Polish a message in your voice", description: "Polish a message in your voice. Arise AI generation uses the Unlimited plan allowance; drafts are saved privately to your account.", features: ["AI-generated drafts and ideas", "Your creations saved across devices", "Uses your Todo Super App AI allowance"], category: "Premium", icon: "Mail", color: "#7c3aed", target: { kind: "officeApp", id: `${hub}-ai-email-rewrite`, href: "#/ai-apps?task=email-rewrite" } },
  { id: `${hub}-ai-resume-bullets`, hub, name: "Résumé Builder", tagline: "Write compelling experience bullets", description: "Write compelling experience bullets. Arise AI generation uses the Unlimited plan allowance; drafts are saved privately to your account.", features: ["AI-generated drafts and ideas", "Your creations saved across devices", "Uses your Todo Super App AI allowance"], category: "Premium", icon: "BriefcaseBusiness", color: "#7c3aed", target: { kind: "officeApp", id: `${hub}-ai-resume-bullets`, href: "#/ai-apps?task=resume-bullets" } },
  { id: `${hub}-ai-cover-letter`, hub, name: "Cover Letter", tagline: "Draft a job application letter", description: "Draft a job application letter. Arise AI generation uses the Unlimited plan allowance; drafts are saved privately to your account.", features: ["AI-generated drafts and ideas", "Your creations saved across devices", "Uses your Todo Super App AI allowance"], category: "Premium", icon: "FileUser", color: "#7c3aed", target: { kind: "officeApp", id: `${hub}-ai-cover-letter`, href: "#/ai-apps?task=cover-letter" } },
  { id: `${hub}-ai-brainstorm`, hub, name: "Idea Generator", tagline: "Brainstorm ideas for any project", description: "Brainstorm ideas for any project. Arise AI generation uses the Unlimited plan allowance; drafts are saved privately to your account.", features: ["AI-generated drafts and ideas", "Your creations saved across devices", "Uses your Todo Super App AI allowance"], category: "Premium", icon: "Lightbulb", color: "#7c3aed", target: { kind: "officeApp", id: `${hub}-ai-brainstorm`, href: "#/ai-apps?task=brainstorm" } },
  { id: `${hub}-ai-rubric`, hub, name: "Rubric Builder", tagline: "Create a classroom grading rubric", description: "Create a classroom grading rubric. Arise AI generation uses the Unlimited plan allowance; drafts are saved privately to your account.", features: ["AI-generated drafts and ideas", "Your creations saved across devices", "Uses your Todo Super App AI allowance"], category: "Premium", icon: "ClipboardCheck", color: "#7c3aed", target: { kind: "officeApp", id: `${hub}-ai-rubric`, href: "#/ai-apps?task=rubric" } },
  { id: `${hub}-ai-newsletter`, hub, name: "Newsletter Writer", tagline: "Create school and family updates", description: "Create school and family updates. Arise AI generation uses the Unlimited plan allowance; drafts are saved privately to your account.", features: ["AI-generated drafts and ideas", "Your creations saved across devices", "Uses your Todo Super App AI allowance"], category: "Premium", icon: "Newspaper", color: "#7c3aed", target: { kind: "officeApp", id: `${hub}-ai-newsletter`, href: "#/ai-apps?task=newsletter" } },
  { id: `${hub}-ai-flashcards`, hub, name: "Flashcards", tagline: "Generate question-and-answer study cards", description: "Generate question-and-answer study cards. Arise AI generation uses the Unlimited plan allowance; drafts are saved privately to your account.", features: ["AI-generated drafts and ideas", "Your creations saved across devices", "Uses your Todo Super App AI allowance"], category: "Premium", icon: "BookCopy", color: "#7c3aed", target: { kind: "officeApp", id: `${hub}-ai-flashcards`, href: "#/ai-apps?task=flashcards" } },
  { id: `${hub}-ai-essay-outline`, hub, name: "Essay Outline", tagline: "Organize essay topics and paragraphs", description: "Organize essay topics and paragraphs. Arise AI generation uses the Unlimited plan allowance; drafts are saved privately to your account.", features: ["AI-generated drafts and ideas", "Your creations saved across devices", "Uses your Todo Super App AI allowance"], category: "Premium", icon: "NotebookPen", color: "#7c3aed", target: { kind: "officeApp", id: `${hub}-ai-essay-outline`, href: "#/ai-apps?task=essay-outline" } },
  { id: `${hub}-ai-study-guide`, hub, name: "Study Guide", tagline: "Turn notes into a study plan", description: "Turn notes into a study plan. Arise AI generation uses the Unlimited plan allowance; drafts are saved privately to your account.", features: ["AI-generated drafts and ideas", "Your creations saved across devices", "Uses your Todo Super App AI allowance"], category: "Premium", icon: "BookOpenCheck", color: "#7c3aed", target: { kind: "officeApp", id: `${hub}-ai-study-guide`, href: "#/ai-apps?task=study-guide" } },
  { id: `${hub}-ai-vocab`, hub, name: "Vocabulary Helper", tagline: "Definitions, examples and synonyms", description: "Definitions, examples and synonyms. Arise AI generation uses the Unlimited plan allowance; drafts are saved privately to your account.", features: ["AI-generated drafts and ideas", "Your creations saved across devices", "Uses your Todo Super App AI allowance"], category: "Premium", icon: "BookOpenText", color: "#7c3aed", target: { kind: "officeApp", id: `${hub}-ai-vocab`, href: "#/ai-apps?task=vocab" } },
  { id: `${hub}-ai-mnemonic`, hub, name: "Memory Tricks", tagline: "Create memorable study aids", description: "Create memorable study aids. Arise AI generation uses the Unlimited plan allowance; drafts are saved privately to your account.", features: ["AI-generated drafts and ideas", "Your creations saved across devices", "Uses your Todo Super App AI allowance"], category: "Premium", icon: "Brain", color: "#7c3aed", target: { kind: "officeApp", id: `${hub}-ai-mnemonic`, href: "#/ai-apps?task=mnemonic" } },
  { id: `${hub}-ai-workout-plan`, hub, name: "Workout Planner", tagline: "Plan workouts for your goals", description: "Plan workouts for your goals. Arise AI generation uses the Unlimited plan allowance; drafts are saved privately to your account.", features: ["AI-generated drafts and ideas", "Your creations saved across devices", "Uses your Todo Super App AI allowance"], category: "Premium", icon: "Dumbbell", color: "#7c3aed", target: { kind: "officeApp", id: `${hub}-ai-workout-plan`, href: "#/ai-apps?task=workout-plan" } },
  { id: `${hub}-ai-meal-plan`, hub, name: "AI Meal Planner", tagline: "Make a weekly menu and grocery list", description: "Make a weekly menu and grocery list. Arise AI generation uses the Unlimited plan allowance; drafts are saved privately to your account.", features: ["AI-generated drafts and ideas", "Your creations saved across devices", "Uses your Todo Super App AI allowance"], category: "Premium", icon: "UtensilsCrossed", color: "#7c3aed", target: { kind: "officeApp", id: `${hub}-ai-meal-plan`, href: "#/ai-apps?task=meal-plan" } },
  { id: `${hub}-ai-journal-reflect`, hub, name: "Journal Reflection", tagline: "Reflect on a journal entry", description: "Reflect on a journal entry. Arise AI generation uses the Unlimited plan allowance; drafts are saved privately to your account.", features: ["AI-generated drafts and ideas", "Your creations saved across devices", "Uses your Todo Super App AI allowance"], category: "Premium", icon: "Heart", color: "#7c3aed", target: { kind: "officeApp", id: `${hub}-ai-journal-reflect`, href: "#/ai-apps?task=journal-reflect" } },
  { id: `${hub}-ai-thought-reframe`, hub, name: "Thought Reframer", tagline: "Find a balanced way to view challenges", description: "Find a balanced way to view challenges. Arise AI generation uses the Unlimited plan allowance; drafts are saved privately to your account.", features: ["AI-generated drafts and ideas", "Your creations saved across devices", "Uses your Todo Super App AI allowance"], category: "Premium", icon: "Sun", color: "#7c3aed", target: { kind: "officeApp", id: `${hub}-ai-thought-reframe`, href: "#/ai-apps?task=thought-reframe" } },
  { id: `${hub}-ai-gift-ideas`, hub, name: "AI Gift Ideas", tagline: "Find thoughtful gifts within a budget", description: "Find thoughtful gifts within a budget. Arise AI generation uses the Unlimited plan allowance; drafts are saved privately to your account.", features: ["AI-generated drafts and ideas", "Your creations saved across devices", "Uses your Todo Super App AI allowance"], category: "Premium", icon: "Gift", color: "#7c3aed", target: { kind: "officeApp", id: `${hub}-ai-gift-ideas`, href: "#/ai-apps?task=gift-ideas" } },
  { id: `${hub}-ai-party-plan`, hub, name: "Party Planner", tagline: "Organize a celebration checklist", description: "Organize a celebration checklist. Arise AI generation uses the Unlimited plan allowance; drafts are saved privately to your account.", features: ["AI-generated drafts and ideas", "Your creations saved across devices", "Uses your Todo Super App AI allowance"], category: "Premium", icon: "PartyPopper", color: "#7c3aed", target: { kind: "officeApp", id: `${hub}-ai-party-plan`, href: "#/ai-apps?task=party-plan" } },
];

/** A premium plugin (shared/pro/apps.ts) as a store listing. It opens its own page, #/pro?app=<id>. */
function proPlugin(hub: PluginHub, a: ProApp, id = `${hub}-pro-${a.id}`): Plugin {
  return {
    id, hub, name: a.name, tagline: a.tagline, description: a.description, features: a.features,
    category: PRO_GROUPS[a.group].category, icon: a.icon, color: a.color,
    target: { kind: "officeApp", id, href: `#/pro?app=${a.id}&hub=${hub}` },
    ...(a.teacher && hub === "life" ? { recommendedFor: "work" as const } : {}),
  };
}
/** Office editors, AI tools and premium plugins. An AI tool that a premium plugin has replaced keeps its
 *  id but shows and opens the premium plugin; that premium plugin then isn't listed a second time. */
const PREMIUM_APPS = (hub: PluginHub): Plugin[] => {
  const live = liveProApps(); const taken = new Set<string>();
  const office = OFFICE_APPS(hub).map((p) => {
    const task = p.id.replace(`${hub}-ai-`, ""); const proId = p.id.startsWith(`${hub}-ai-`) ? AI_TOOL_TO_PRO[task] : undefined;
    const app = proId ? live.find((x) => x.id === proId) : undefined;
    if (!app) return p;
    taken.add(app.id);
    return proPlugin(hub, app, p.id);
  });
  return [...office, ...live.filter((x) => !taken.has(x.id)).map((x) => proPlugin(hub, x))];
};

/** Cooked, Personal Training, Arise Notes and Podster (shared/superApps.ts): each its own App Store app, and also a
 *  LifeHub plugin that opens inside Todo Super App, signed in with the To Do account. Their own add-ons
 *  (Arise's plugins, the Notes apps, Podster's pages) are picked inside each one. They don't use one of
 *  Free's 3 plugins (shared/todoPlan.ts): each has its own free version, the same as on its own. */
const SUPER_APP_PLUGINS: readonly Plugin[] = SUPER_APPS.map((a): Plugin => ({
  id: a.id === "arisenotes" ? "life-arise-notes" : `life-${a.id}`, hub: "life", name: a.name, tagline: a.tagline, description: a.description,
  features: a.features, category: "Super apps", icon: a.icon, color: a.color, featured: true, target: section(a.section),
}));

/** Audiobooks, Music, Radio, Study Podster and Arise Social: parts of Arise Podcasts that are their own plugins now
 *  (shared/superApps.ts MEDIA_PLUGINS, Dec 12, 2026). Each is a LifeHub section. */
const MEDIA_APP_PLUGINS: readonly Plugin[] = MEDIA_PLUGINS.map((m): Plugin => ({
  id: `life-${m.id}`, hub: "life", name: m.name, tagline: m.tagline, description: `${m.description} Free with your Todo Super App login.`, features: [...m.features, "Free with your Todo Super App login"],
  // Premium plugins on the Super apps shelf, free with a Todo Super App login (the owner, Dec 12, 2026: "make them all
  // premium plugins that require only login from arisetodo"): no extra sign-in, no plan, not one of Free's plugins.
  category: "Super apps", icon: m.icon, color: m.color, featured: true, target: section(m.id),
}));

/** Classroom apps that open their own page (WorkHub only). */
const CLASSROOM_APPS: readonly Plugin[] = [
  {
    id: "work-class-goal", hub: "work", name: "Class Goal Board", tagline: "A big goal and reward for your class, to show on the board",
    category: "Classroom", icon: "Trophy", color: "#e8a317", featured: true,
    description: "Set a goal for the class, for the week, the month or any dates you choose, and pick the reward, like a pizza party. Add points for behavior, academics or anything else you choose, and the students watch the reward fill up on the classroom board. You add points from your phone or laptop while the board updates by itself.",
    features: ["Pick the goal, the dates and the reward", "Add points by behavior, academics or your own categories", "Big, bright board for students, with a cheer when the goal is met", "Add points from your phone while the board shows on the screen", "Undo a mistake, keep past goals, and run more than one class"],
    target: { kind: "officeApp", id: "work-class-goal", href: "#/class-goal" },
  },
  {
    id: "work-math-lessons", hub: "work", name: "Math Lessons", tagline: "Grade 7 math, taught step by step in kid words, with every answer",
    category: "Classroom", icon: "BookOpenCheck", color: "#0f766e", featured: true, teacherOnly: true,
    description: "A guide for special education teachers to teach Grade 7 math even with no math background: all 13 lessons of Unit 1, Scale Drawings, plus Unit 4 Lesson 8 on percent increase and decrease, explained in elementary-student words. Each lesson explains the idea in plain words, shows how to run every activity step by step, and gives the correct answers. Every answer is marked as checked or as depending on your own printed sheet. Simplified, modified and extension supports are included, plus a scale calculator.",
    features: ["Plain-English background for each lesson, for teachers who have never taught it", "Step-by-step how to for every activity, with the correct answers", "Simplified, modified and extension supports for each lesson", "Common mistakes, words to teach and an exit check", "A scale helper to check answers, and a print button", "SPED Exemplar Maker: paste any lesson and get a teacher exemplar and a separate practice pack, every answer checked"],
    target: { kind: "officeApp", id: "work-math-lessons", href: "#/math-lessons" },
  },
];

/** Arise Arcade's games, each its own plugin (Dec 16, 2026, the owner: "each game needs to be able to download
 *  separately like the other plugins"). Added one at a time, they sit together under Games in the hub's menu and
 *  open inside the hub (ProApps.tsx "game-<id>"). They're the store's third kind, after Premium and Mini ("game"),
 *  and count toward the plugin total. Play the computer or someone you know; never Reader's students (shared/arcade/pools.ts). */
const GAME_PLUGINS = (hub: PluginHub): Plugin[] => [...HUB_WORLDS.map((g) => WORLD_PLUGIN(hub, g)), ...ADVENTURE_GAMES.map((g) => ADVENTURE_PLUGIN(hub, g)), ...ROAD_GAMES.map((g) => ROAD_PLUGIN(hub, g)), ...GAMES.map((g): Plugin => ({
  // Named for the game it is ("Checkers", not "Kingmaker"), the owner, Dec 29, 2026; the arcade keeps its titles.
  id: gamePluginId(hub, g.id), hub, name: g.name, tagline: g.tagline,
  description: `${g.blurb} ${g.how.join(" ")} Play the computer on Easy, Medium or Hard, or challenge someone you know in Arise (your Chat, teams and family); they get a notification. About ${g.minutes} ${g.minutes === 1 ? "minute" : "minutes"} a game.`,
  features: [...(g.blurb.length <= 48 ? [g.blurb.replace(/[.!]$/, "")] : []), "Play the computer: Easy, Medium or Hard", "Challenge family and friends in Arise", `About ${g.minutes} ${g.minutes === 1 ? "minute" : "minutes"} a game`],
  category: GAMES_CATEGORY, icon: "Gamepad2", color: g.color,
  target: { kind: "officeApp", id: gamePluginId(hub, g.id), href: gameHref(g.id) },
}))];
/** One of Arise Reader's premium action games as a plugin (Dec 25, 2026; shared/arcade/adventure.ts): played alone,
 *  against the computer, full screen. */
const ADVENTURE_PLUGIN = (hub: PluginHub, g: GameInfo): Plugin => ({
  id: gamePluginId(hub, g.id), hub, name: g.title, tagline: g.tagline,
  description: `${g.blurb} ${g.how.join(" ")} One player, against the computer, full screen. From Arise Reader's premium games.`,
  features: [...g.how.slice(0, 3).map((h) => h.replace(/\.$/, "")), "One player, full screen", "Premium"],
  category: GAMES_CATEGORY, icon: "Gamepad2", color: g.color,
  target: { kind: "officeApp", id: gamePluginId(hub, g.id), href: gameHref(g.id) },
});
/** A Road trip game as a plugin (Dec 21, 2026): premium, hands-free, played out loud in the car. */
const ROAD_PLUGIN = (hub: PluginHub, g: GameInfo): Plugin => ({
  id: gamePluginId(hub, g.id), hub, name: g.title, tagline: g.tagline,
  description: isRoadside(g.id)
    ? `${g.blurb} ${g.how.join(" ")} Stories come from Wikipedia and the news about the places around you, read aloud, with their sources on screen. Premium: every story is written fresh for where you are, with Todo Super App Unlimited.`
    : `${g.blurb} ${g.how.join(" ")} Up to six players, each answering out loud on their turn, with scores read aloud. Premium: new questions every round with Todo Super App Unlimited, so a long drive never repeats.`,
  features: isRoadside(g.id)
    ? ["Stories about the place you're driving through, every few miles", "History, civil rights, famous people, news and landmarks", "Hands-free: say “tell me more”, “next” or “pause”", "Every story shows its sources", "Premium"]
    : ["Hands-free: questions read aloud, answers said out loud", "Up to six players taking turns", "Say “repeat”, “hint” or “skip” any time", "New questions every round", "Premium"],
  category: GAMES_CATEGORY, icon: "Gamepad2", color: g.color,
  target: { kind: "officeApp", id: gamePluginId(hub, g.id), href: gameHref(g.id) },
});
/** An open world as a game plugin (Haven City, Dec 21, 2026): the hubs' own city, full screen. */
const WORLD_PLUGIN = (hub: PluginHub, g: GameInfo): Plugin => ({
  id: gamePluginId(hub, g.id), hub, name: g.title, tagline: g.tagline,
  description: `${g.blurb} ${g.how.join(" ")} It's the hubs' own city: you only see people you know in Arise (your Chat, teams and family), never Arise Reader's students. Works on a computer with the keyboard, and on a phone or tablet with on-screen controls.`,
  features: ["A whole 3D city to drive and walk", "Races at Haven Speedway and rides at Haven Fair", "Hidden stars to find", "Meet up with people you know in Arise"],
  category: GAMES_CATEGORY, icon: "Gamepad2", color: g.color,
  target: { kind: "officeApp", id: gamePluginId(hub, g.id), href: gameHref(g.id) },
});

export const PLUGINS: readonly Plugin[] = [
  ...PREMIUM_APPS("work"),
  ...GAME_PLUGINS("work"),
  ...GAME_PLUGINS("life"),
  ...CLASSROOM_APPS,
  // Arise Notes in LifeHub is its own plugin now (SUPER_APP_PLUGINS below), opened inside To Do.
  ...PREMIUM_APPS("life").filter((p) => p.id !== "life-arise-notes"),
  ...SUPER_APP_PLUGINS,
  ...MEDIA_APP_PLUGINS,
  // ── Arise WorkHub ──────────────────────────────────────────────────────────
  WIDGETS_PLUGIN("work"),
  BRIEF_PLUGIN("work"),
  TIPS_PLUGIN("work"),
  { id: "work-assistant", hub: "work", name: "Arise Intelligence", tagline: "An AI that knows your work and updates WorkHub for you", category: "Planning", icon: "Sparkles", color: "#0f766e", featured: true,
    description: "Your AI, on every page of WorkHub. It knows your to-dos, notes, meetings, lessons, emails and schedule, and it changes them when you ask: \"add a meeting Tuesday at 3\", \"what's due this week?\", \"draft a reply to that email\". Send it photos, screenshots, PDFs and documents, or talk to it. Students' records are only shared if you turn that on. Every change has an Undo.",
    features: ["A button on every page and in the tab bar", "Knows your whole WorkHub", "Photos, PDFs, documents and talking", "Every change has an Undo"], target: { kind: "assistant" } },
  { id: "work-lifehub-notes", hub: "work", name: "LifeHub Notes", tagline: "Quick pinnable notes, the LifeHub way", category: "Planning", icon: "StickyNote", color: "#e5b04f", target: { kind: "notesApp", id: "work-lifehub-notes", label: "LifeHub Notes" },
    description: "The same simple, colorful note cards LifeHub users keep for codes, lists and ideas — now in WorkHub too. A separate set of notes from Work Notes, just for the quick stuff you'd normally jot on a sticky note.",
    features: ["Color-coded note cards", "Pin your most-used notes to the top", "Search across every note", "Its own notes, separate from Work Notes"] },
  // Reading records stayed in WorkHub when Arise Reader moved to its own page. It is an
  // App Store screen now like the rest, so it needs to be here or there would be no way to add it.
  { id: "work-arise-records", hub: "work", name: "Reading records", tagline: "What your class has read, at a glance", category: "Students & IEPs", icon: "BookOpen", color: "#6d28d9", target: tab("arise"),
    description: "Your class's Arise Reader activity kept in WorkHub: what each student has read, their quizzes and how they're doing over time.",
    features: ["Each student's reading in one place", "Quizzes and scores", "Progress over the year"] },
  { id: "work-lessons", hub: "work", name: "Lesson Planning", tagline: "Plan lessons by subject and group", category: "Planning", icon: "BookOpenCheck", color: "#2563eb", target: tab("lessons"),
    description: "Plan lessons with their objective, materials and the group they're for.",
    features: ["Objective and materials", "By subject and group", "Dated, so you can plan ahead"] },
  { id: "work-caseload", hub: "work", name: "Caseload", tagline: "Every student, their IEP and levels", category: "Students & IEPs", icon: "Users", color: "#7c3aed", featured: true, target: tab("caseload"),
    description: "Your students in one place: accommodations, IEP and reevaluation dates, reading and math levels, and each student's team.",
    features: ["IEP and reevaluation dates", "Accommodations and disabilities", "Each student's team", "A profile for every student"] },
  { id: "work-incidents", hub: "work", name: "Incident reports", tagline: "Write it up, then check in on the days you pick", category: "Students & IEPs", icon: "ShieldAlert", color: "#e11d48", target: tab("incidents"),
    description: "Write up an incident with a student (bullying, a peer conflict, a safety concern): what happened, who was involved, what was done and who it was reported to. Then set a check-in plan: the student, their classes, their parents or the counselor, on the days of the week you pick, until a date. Today's check-ins wait at the top to log as doing well, okay or a concern, missed ones are flagged, and every report shows on the student's profile.",
    features: ["Check-in plan on the days you pick", "Check in with the student, classes and parents", "Today's check-ins and missed ones", "On the student's profile, printable"] },
  { id: "work-oneonone", hub: "work", name: "1-on-1 meetings", tagline: "Meet with a student, take notes, follow up", category: "Students & IEPs", icon: "MessagesSquare", color: "#0f766e", target: tab("oneonone"),
    description: "Schedule 1-on-1 meetings with a student, once or as a run (every week, every 2 weeks or on certain days, until a date), on your calendar. Hold the meeting with an agenda started for you (check-in, goals, grades, behavior plan, social and emotional, transition), notes, the student's own words and how they're feeling. Next steps go on your to-do list, and last time's open steps come up first. Every meeting is on the student's profile, and printable.",
    features: ["Schedule once or as a run, on your calendar", "Agenda, notes and how they're feeling", "Next steps fill your to-dos", "On the student's profile"] },
  { id: "work-profiles", hub: "work", name: "Student profiles", tagline: "Every student's whole profile, one tap away", category: "Students & IEPs", icon: "Users", color: "#0e7490", target: tab("profiles"),
    description: "A shortcut to every student's full profile, caseload and supplementary alike: find a student, pin the ones you open most, see who you opened lately, and open their whole picture (notes, minutes, lessons, behavior, grades, incident reports, 1-on-1s and more) right there.",
    features: ["Find any student", "Pin your most-opened students", "Opened lately", "The whole profile in one tap"] },
  { id: "work-makeups", hub: "work", name: "Makeup tests", tagline: "Who still needs to test, and everything about it", category: "Students & IEPs", icon: "FileCheck", color: "#7c3aed", target: tab("makeups"),
    description: "Track makeup tests and quizzes for one student or several: when it was missed and why, the makeup day, time, room and proctor, accommodations filled in from each student's profile, and each score. Each makeup goes on your calendar and your to-dos, its notes save to Notes (with the AI note tools), and you can attach photos and PDFs. Every makeup shows on the student's profile, past-due ones are flagged, and it prints.",
    features: ["Several students at once, or a new one", "On your calendar and to-dos", "Notes saved to Notes, photos and PDFs attached", "Accommodations and scores; on each profile"] },
  { id: "work-retakes", hub: "work", name: "Missing work & retakes", tagline: "Every missing or failed assignment, followed until it's done", category: "Students & IEPs", icon: "ClipboardCheck", color: "#7c3aed", target: tab("retakes"), featured: true,
    description: "Paste or upload a student's missing assignments and bad grades (the class, teacher, block, assignment, type, grade, missing or done badly, and how it was given) and they go on the student's profile. Copy a ready email to the class teacher with the parents and advisory cc'd: can it still be made up, by when, how to get it and give it, and any notes. Record the answer (can be made up, can't, waiting, turned in, graded), then pull the student at a time from their own schedule (never the class it's for, at most two students), on your calendar and to-dos. Mark if it was submitted or needs another pull, and send the family a last email that says what you did.",
    features: ["Paste or upload; the AI reads it", "One email to the teacher, parents and advisory cc'd", "Pull times from each student's own schedule", "A last email to the family from what you tracked"] },
  { id: "work-solver", hub: "work", name: "Problem Solver", tagline: "Snap a problem, get the steps and a checked answer", category: "Teaching tools", icon: "Calculator", color: "#7c3aed", target: tab("solver"), featured: true,
    description: "Take a picture of a worksheet problem in any subject (math, reading, writing, science, social studies) and get step-by-step directions for how to solve it, and the answer. You see exactly what was read first and can fix it. Every answer is solved twice on its own and its math is recomputed; if anything disagrees it's solved a third time, and it tells you when to look it over. Fractions show as real fractions.",
    features: ["Camera, screenshot, PDF or typed", "Steps a student can follow, and the answer", "Solved twice; every calculation rechecked", "Real fractions, not 1/2"] },
  { id: "work-gradeplans", hub: "work", name: "Missing and Make up Work Plans", tagline: "Missing and failed work, turned into a plan", category: "Students & IEPs", icon: "ClipboardList", color: "#db2777", target: tab("gradeplans"), featured: true,
    description: "Upload grades (a gradebook export, a PDF, a screenshot or a photo) and the AI finds missing work and failed tests and worksheets. Pick what to act on and it writes each student's plan: an email to the class teacher asking for a retake and where to find the work, one to the parents and one to the advisor. Pick an open time on your calendar to pull the student; it goes on your calendar and Makeup tests, and the plan's to-dos go on Tasks.",
    features: ["Reads any grade report", "Emails to the teacher, parents and advisor, ready to copy", "Retake time picked from your open calendar", "To-dos on Tasks; retakes in Makeup tests"] },
  { id: "work-coach", hub: "work", name: "Coach", tagline: "How to explain it, right now, for this student", category: "Students & IEPs", icon: "Lightbulb", color: "#4f46e5", target: tab("coach"),
    description: "Live coaching in the middle of class: tap a student, say what they're working on and what's happening (won't start, stuck, shut down), and get a 10-word direction, the first step, three ways to explain it (hands-on, a picture, their interests), a 'show me' check and help from least to most, read into your AirPod if you want. One tap logs what worked, so it learns each student and writes it as an IEP progress note. Lesson prep shows how to explain each problem before you teach it.",
    features: ["A 10-word direction and the first step", "Hands-on, picture and interest-based ways to explain", "Read into your AirPod", "Learns what works for each student", "IEP progress note from it", "Lesson prep: mistakes, worked and partly done examples"] },
  { id: "work-focus", hub: "work", name: "Focus", tagline: "Focus blocks, right in the Dynamic Island", category: "Planning", icon: "Timer", color: "#6e5ae0", target: tab("focus"),
    description: "Work in focused blocks with short breaks (25/5, 50/10 or 15/3), with a chime at each switch and your focused minutes for today and the week. In the Todo Super App iPhone app, each block and break shows on your Lock Screen and in the Dynamic Island while it runs.",
    features: ["Lock Screen and Dynamic Island timer (iPhone app)", "Focus blocks with breaks", "A chime at each switch", "Focused minutes today and this week"] },
  { id: "work-prep", hub: "work", name: "Prep", tagline: "A checklist of jobs that repeat", category: "Planning", icon: "ClipboardCheck", color: "#4f46e5", target: tab("prep"),
    description: "Your planning-period checklist: jobs like collecting a teacher's paper, making the modified version of a lesson, or making worksheets, each repeating every school day, on the days you pick, every 2 weeks, every month or once. Check them off day by day, see anything missed this week, pause a job, and print your week.",
    features: ["Jobs that repeat on the days you pick", "Check off each day", "What you missed this week", "Pause a job, print your week"] },
  { id: "work-schedules", hub: "work", name: "Student schedules", tagline: "Who is where, and when", category: "Students & IEPs", icon: "Clock", color: "#9333ea", target: tab("schedules"),
    description: "Each student's week, so you always know where they are.",
    features: ["A week per student", "Times and places", "Fits with your minutes"] },
  { id: "work-meetings", hub: "work", name: "Case Manager", tagline: "Meetings, notes, accommodations, progress and minutes in one place", category: "Students & IEPs", icon: "Handshake", color: "#c026d3", featured: true, target: tab("iep"),
    description: "Plan every IEP meeting from first notice to signatures, with the deadline it has to beat and polls to find a time.",
    features: ["Ten-step meeting plan", "Deadline warnings", "Find a time with a poll", "Booked meetings go on your calendar"] },
  { id: "work-start", hub: "work", name: "Getting started", tagline: "A simple guide to everything in WorkHub", category: "Teaching tools", icon: "Rocket", color: "#0d9488", target: tab("start"),
    description: "Pick the guide for teachers, parents or students, tick off the first few steps, and learn every main feature and how to make WorkHub your own.",
    features: ["First steps checklist", "Every main feature explained", "Customizing your hub"] },
  { id: "work-goals", hub: "work", name: "Goals", tagline: "Goals board for students and class, plus IEP goal tracking", category: "Students & IEPs", icon: "Target", color: "#db2777", target: tab("goals"),
    description: "Track each IEP goal from baseline to target with a reading every time you check.",
    features: ["Baseline and target", "A chart of progress", "Up or down goals"] },
  { id: "work-minutes", hub: "work", name: "Minutes", tagline: "Service minutes, owed and given", category: "Students & IEPs", icon: "Timer", color: "#e11d48", target: tab("minutes"),
    description: "Log service minutes in a tap and see who is behind this week, block by block.",
    features: ["One-tap logging", "Who is behind this week", "By block of the day", "Missed sessions with a reason"] },
  { id: "work-gradebook", hub: "work", name: "Gradebook", tagline: "Assignments, scores and overall grades", category: "Classroom", icon: "GraduationCap", color: "#ea580c", target: tab("gradebook"),
    description: "Weighted categories, every assignment and score, missing, late and excused work, and an overall grade with a letter. Share it with families and other staff when you choose.",
    features: ["Weighted categories and a letter scale", "Score a whole class fast", "Missing, late, excused and comments", "Families see each assignment and the overall grade", "CSV export"] },
  { id: "work-behavior", hub: "work", name: "Student Behavior", tagline: "Points for the choices that count", category: "Classroom", icon: "Smile", color: "#d97706", target: tab("behavior"),
    description: "Give and take points with a reason, see each student's week, and share it with families and other staff when you choose.",
    features: ["Points with a reason and a note", "Your own behaviors and point values", "Reports by student and CSV", "Families see their own child's", "Other staff can look students up"] },
  { id: "work-screen", hub: "work", name: "Arise Movies", tagline: "Movies and shows as a swipe feed of trailers", category: "Creators & media", icon: "Clapperboard", color: "#b45309", target: tab("screen"),
    description: "The same Arise Movies as in LifeHub: swipe up through movies and shows with the trailer on every card. It learns what you like from what you watch, save and skip. Tap for the cast, rating, length and where it's streaming, and keep a watchlist on every device. Handy for a film to show in class, too: turn on Family-friendly only.",
    features: ["A trailer on every card", "Learns your taste as you swipe", "Watchlist on every device", "Cast, rating and where to stream", "Search any movie or show", "Family-friendly only, if you want"] },
  { id: "work-checkin", hub: "work", name: "Daily Check-in", tagline: "A 60-second check-in every day", category: "Wellness", icon: "CircleCheckBig", color: "#5b53df", target: tab("checkin"),
    description: "A 60-second check-in each day: your check-ins for the day in one place (food, habits, pills, chores and more from the plugins you use), your streak, a week view, and the reason you started, shown where you'll see it. Once added, the card also sits at the top of Today in Tasks.", features: ["The day's check-ins in about a minute", "Your streak and a week view", "Your reason, where you'll see it", "Shows at the top of Today in Tasks"] },
  { id: "work-spinners", hub: "work", name: "Fidget Spinners", tagline: "Ten full-screen spinners you can feel", category: "Wellness", icon: "Disc3", color: "#3a3a3c", target: tab("spinners"),
    description: "The same Fidget Spinners as in LifeHub. Ten fidget spinners, each full screen: Tri, Bar, Quad, Hex, Ring, Blade, Disc, Star, Gear and Orbit. Flick one and it keeps spinning on its own bearing, and you feel a click every time an arm passes. Plain gray and white on a dark or light ground, no color and no effects, just the spin and its speed in RPM.",
    features: ["Ten spinners, each full screen", "Feel every arm pass (haptics)", "Real spin: each one has its own weight and bearing", "Speed in RPM", "Dark or light, gray and white, nothing flashy"] },
  { id: "work-quizzes", hub: "work", name: "Arise Quizzes", tagline: "Quizzes kids take on their laptops", category: "Students & IEPs", icon: "ClipboardCheck", color: "#6d28d9", target: tab("quizzes"),
    description: "Make a quiz in about a minute: type what it's on (or add a worksheet you already have) and Arise's best AI model writes it, with every answer checked. Kids go to arisetodo.com/q and type the code (or open your link) on their laptops, put in their name and take it one question at a time with big buttons. It's graded the moment they hand it in, and their scores and answers show up here. No student accounts. Mix up the order for each kid, show or hide their score, and close it when time's up.",
    features: ["Type what you want, or add a worksheet", "Kids join with a link or a 6-letter code", "Graded the moment they hand it in", "Every kid's score and answers", "Mix up the order, close it when time's up", "Your own banner picture, colors and typeface"] },
  // The step-by-step kind of Online quizzes, to try side by side and keep the one you like (Dec 1, 2026).
  { id: "work-stepquizzes", hub: "work", name: "Step-by-step quizzes", tagline: "A reading part, then its question", category: "Students & IEPs", icon: "Footprints", color: "#0f766e", target: tab("stepquizzes"),
    description: "Like a scaffolded worksheet, online: kids read one short part, answer the question under it, and see right away if they got it. If not, they look back and try again. Any part can be read out loud. Make one by typing what it's on or adding a worksheet, or tap Make an online quiz on any worksheet, lesson worksheet or modified test. Timer, tries, question count, results, pass mark, closing time and every other setting, plus a link, a QR code and a code. Scores come back to you.",
    features: ["A short reading part, then its question", "Right or wrong straight away, then try again", "Read it to me", "Timer, tries, results and more settings", "Link, QR code or a 6-letter code", "Your own banner picture, colors and typeface"] },
  { id: "work-teamchat", hub: "work", name: "Arise Messenger", tagline: "Group chat, channels and calls for your school", category: "Connections", icon: "MessagesSquare", color: "#6e5ae0", target: tab("teamchat"),
    description: "Team chat, right in your hub. Make teams with channels (General, Lesson plans…), or chat with one person or a group. Reply in threads, @mention people, react, edit, pin and save messages, mark them important or urgent, and send later. Share files and photos, and run polls. Call anyone by video or voice right inside the app (up to 8 people, screen sharing on a computer), and schedule a meeting everyone joins with one tap. Every chat has Files, Notes and To-dos tabs, and any message can become a to-do. Arise AI catches you up on what you missed and helps you write. Activity shows @mentions and replies, and notifications come to your phone.",
    features: ["Teams with channels, and group chats", "Threads, @mentions, reactions, pins", "Files, photos and polls", "Video and voice calls, right in the app", "Files, Notes and To-dos in every chat", "Arise AI: catch me up, help me write"] },
  // The History plugins (shared/warList.ts): World War II (as "Wartime", shown as "World War II, Day by Day") and World
  // War I, the Civil War, the Korean War and the Vietnam War, each its own plugin, in a category of their own (Jan 1, 2027).
  ...WAR_LIST.map((w) => warPlugin("work", w)),
  { id: "work-sports", hub: "work", name: "Sports", tagline: "Your teams, live scores and game-day to-dos", category: "Arise apps", icon: "Trophy", color: "#ea580c", target: tab("sports"),
    description: "The same Sports as in LifeHub and FamilyHub. Follow your teams in the NFL, NBA, MLB, NHL, WNBA, MLS, the Premier League and college football and basketball. See today's games with live scores, the week ahead, the last week's results and your teams' records, all in one quiet page. A short to-do list for the next game keeps the jersey, the snacks and the time to leave in one place, and any game goes on your calendar in one tap.",
    features: ["Live scores for the teams you follow", "Today, the week ahead and recent results", "Nine leagues, pro and college", "A to-do list for the next game", "Add a game to your calendar"] },
  // Study (Dec 16, 2026): Quizlet-style sets, flashcards, Learn and Match (shared/study.ts); the same in every hub.
  { id: "work-study", hub: "work", name: "Study", tagline: "Flashcards, Learn and Match for any set", category: "Teaching tools", icon: "BookCopy", color: "#191919", target: tab("study"),
    description: "The same Study as in LifeHub and FamilyHub. Make sets of terms and definitions (type them, or paste a list copied from another study app, a spreadsheet or your notes), then study them three ways. Flashcards: flip each card, then mark it Know it or Still learning. Learn: multiple choice until every term is right, with the ones you miss coming back. Match: a timed game, term to definition, with your best time. Add a test date and Due today lists what to review each day; send any study session to your to-do list. Your sets are saved to your account.",
    features: ["Sets of terms and definitions", "Paste a list from a spreadsheet or notes", "Flashcards: Know it or Still learning", "Learn: multiple choice until it sticks", "Match: a timed game with your best time", "Due today from your test dates", "Study sessions in your to-do list"] },
  { id: "work-safety", hub: "work", name: "Family Safety", tagline: "See where your family is, and know they got there", category: "Arise apps", icon: "ShieldCheck", color: "#0f766e", target: tab("safety"),
    description: "The same Family Safety as in FamilyHub and LifeHub. Live location sharing for your FamilyHub family, the way a family safety app does it. Each person turns sharing on for themselves, on their own phone, and can turn it off at any time. See where everyone who shares is and when their phone last checked in. Save places like home, school and work, and get an alert when someone arrives or leaves. Driving reports show each drive with its distance, top speed, hard brakes and fast stretches, for drivers who choose to show them. The SOS button sends everyone in your family an alert with where you are; it does not call emergency services, so it also offers a button to call 911 yourself. In the iPhone app, sharing keeps working while the app is closed.",
    features: ["Live location of everyone who shares", "Arrival and departure alerts for saved places", "Driving reports: distance, top speed, hard brakes", "SOS alert with your location to your family", "Each person chooses to share, and can stop any time", "Keeps sharing when the iPhone app is closed"] },
  { id: "work-passes", hub: "work", name: "Hall passes", tagline: "Who's out, where, and for how long", category: "Classroom", icon: "DoorOpen", color: "#0f766e", target: tab("passes"),
    description: "Start a pass in one tap, watch the time live, and keep a history by student. Share it with families and other staff when you choose.",
    features: ["Live timers with your limits", "Your own places and how many at once", "History by student and CSV", "Families see their own child's", "Other staff can look students up"] },
  { id: "work-attendance", hub: "work", name: "Attendance", tagline: "Present, tardy, absent, excused", category: "Classroom", icon: "ClipboardCheck", color: "#65a30d", target: tab("attendance"),
    description: "Take attendance in seconds, with minutes late and notes, and see each student's rate. Families can be told the same day when you share it.",
    features: ["One tap per student", "Everyone else present", "Rates and reports with CSV", "Families told of absences and tardies", "Other staff can look students up"] },
  { id: "work-wall", hub: "work", name: "Student wall", tagline: "Posts, newsletters and messages with families", category: "Families", icon: "Newspaper", color: "#6e5ae0", target: tab("wall"),
    description: "Post photos, announcements and newsletters to the whole class or chosen students, message each family, and choose what families and staff see. Families can open a private link with no account.",
    features: ["Photos, announcements and newsletters", "Whole class or chosen students", "Messages with each family", "Family links with no sign-in", "School overview for admins"] },
  { id: "work-parents", hub: "work", name: "Parents", tagline: "A log of every family contact", category: "Families", icon: "MessageCircle", color: "#0284c7", target: tab("parents"),
    description: "Keep track of every call, email and note home, and what still needs following up.",
    features: ["Every contact in one log", "Follow-up status", "By student"] },
  { id: "work-email", hub: "work", name: "Email", tagline: "Emails that need something from you", category: "Families", icon: "Mail", color: "#0369a1", target: tab("email"),
    description: "Forward emails in and keep the ones that need an answer, with a draft reply.",
    features: ["Forward emails in", "Flag what matters", "Turn an email into a to-do"] },
  { id: "work-calendar-feeds", hub: "work", name: "Calendars", tagline: "Your iPhone's calendars, or a calendar link", category: "Connections", icon: "CalendarPlus", color: "#4f46e5", target: { kind: "connection", needs: { tab: "calendar" } },
    anchor: '[data-testid="calendar-whose"]',
    steps: ["In the iPhone app, open Calendar and tap Connect iPhone Calendar: every calendar on your iPhone comes in (iCloud, Google, Outlook, school).", "A school calendar that can't be added to your iPhone: copy its calendar link (iCal or ICS) and paste it under Calendar instead.", "Its events show up and stay up to date on their own."],
    needsNote: "Uses the calendars on your iPhone. A link works for any other calendar.",
    description: "Every calendar on your iPhone shows up here, kept up to date. If your school's calendar can't go on your iPhone, add it by its link.",
    features: ["Every calendar on your iPhone", "Or any calendar by its link", "Colleagues' calendars, busy times only"] },
  { id: "work-apple-reminders", hub: "work", name: "Reminders sync", tagline: "Reminders become WorkHub to-dos", category: "Connections", icon: "BellRing", color: "#475569", target: { kind: "connection", needs: { tab: "tasks" } },
    anchor: '[data-testid="apple-steps"]',
    steps: ["Open the Todo Super App on your iPhone.", "In WorkHub, open ⋯ More › Connected accounts and tap Connect Apple Reminders, then allow access.", "Your reminders come in as to-dos, and check-offs stay in step both ways."],
    needsNote: "Connects in the Todo Super App iPhone app.",
    appSteps: ["In WorkHub, open ⋯ More › Connected accounts (or ⋯ → iPhone connections).", "Tap Connect Apple Reminders and allow access.", "Your reminders come into LifeHub → Tasks each time you open the app, and check-offs stay in step both ways."],
    appNote: "Reads the Reminders app on this iPhone. Nothing to copy or set up.",
    description: "Send reminders from your iPhone straight into your WorkHub to-do list.",
    features: ["From Siri or the Reminders app", "Lands in Tasks", "Set up once"] },
  // Google (server/googleConnect.ts): each part connects on its own from the Google box in ⋯ More › Connected accounts.
  { id: "work-google-classroom", hub: "work", name: "Class assignments sync", tagline: "Assignments become to-dos", category: "Connections", icon: "GraduationCap", color: "#4f46e5", target: { kind: "officeApp", id: "work-google-classroom", href: "#/pro?app=google" },
    anchor: '[data-plugin-anchor="google"]',
    steps: ["In WorkHub, open ⋯ More › Connected accounts.", "Tap Connect next to Google Classroom and allow it with your Google account.", "Assignments come in as to-dos with their due dates and check off when they're turned in. Teachers also see their classes and students, and can turn on posting."],
    needsNote: "Needs a Google account with Classroom.",
    description: "Google Classroom assignments in your to-do list, kept in step by themselves. Teachers can see class lists and post announcements and assignments.",
    features: ["Assignments as to-dos", "Checks off when turned in", "Class lists and posting for teachers"] },
  { id: "work-google-calendar", hub: "work", name: "Online calendar sync", tagline: "Both ways with your calendar", category: "Connections", icon: "CalendarPlus", color: "#7c3aed", target: { kind: "officeApp", id: "work-google-calendar", href: "#/pro?app=google" },
    anchor: '[data-plugin-anchor="google"]',
    steps: ["In WorkHub, open ⋯ More › Connected accounts.", "Tap Connect next to Google Calendar and allow it.", "See what's coming up, and put any to-do with a date on your Google Calendar."],
    needsNote: "Needs a Google account.",
    description: "See your Google Calendar next to your to-dos, and send to-dos to it.",
    features: ["Next 30 days", "To-dos onto the calendar"] },
  { id: "work-gmail", hub: "work", name: "Email to to-do", tagline: "Forward an email, get a to-do", category: "Connections", icon: "Mail", color: "#475569", target: { kind: "connection", needs: { tab: "email" } },
    anchor: '[data-testid="hub-forwarding"]',
    steps: ["Open Email in WorkHub and copy your To Do address.", "In Gmail, forward any email to that address (or add it as a forwarding address).", "It shows up as a to-do with the email attached."],
    needsNote: "Works with any Gmail account. To Do never signs in to your inbox.",
    description: "Turn a Gmail email into a to-do by forwarding it to your To Do address. No inbox permission needed.",
    features: ["Forward to make a to-do", "Email attached", "No inbox access"] },
  { id: "work-email-forwarding", hub: "work", name: "Email forwarding", tagline: "Forward an email, get a to-do", category: "Connections", icon: "Forward", color: "#334155", target: { kind: "connection", needs: { tab: "email" } },
    anchor: '[data-testid="hub-forwarding"]',
    steps: ["Open Email in WorkHub and get your forwarding address.", "Save it as a contact in your email app so it's easy to find.", "Forward any email to it.", "It shows up in Email, ready to answer or turn into a to-do."],
    needsNote: "The site admin turns email on once for the whole site.",
    description: "Your own WorkHub address: forward any email to it and it becomes something to do.",
    features: ["Your own forwarding address", "Works from any email app", "Shows up in Email and Tasks"] },
  // Para Team (pages/ParaTeam.tsx): a teacher's shared space with their paras and 1:1s. Added from
  // the Plugin Store like anything else, by the teacher or by a para joining a team.
  { id: "work-para-team", hub: "work", name: "Para Team", tagline: "Your paras and 1:1s, all in one place", category: "Premium", icon: "HeartHandshake", color: "#0f766e",
    target: { kind: "officeApp", id: "work-para-team", href: "#/pro?app=para" },
    description: "A shared space for a teacher and their paraprofessionals: schedules, student notes and messages, so everyone knows the plan.",
    features: ["Make a team or join one", "Shared schedules and notes", "Works with free accounts"] },
  // Arise Math, History and Social are no longer offered (Nov 25, 2026): ARISE_APPS stays out of the store.

  // ── Arise LifeHub ──────────────────────────────────────────────────────────
  ...BUNDLES.filter((b) => true).map((b): Plugin => ({ id: `life-${b.id}`, hub: "life", name: b.name, tagline: b.tagline, category: b.category, icon: b.icon, color: b.color, featured: true, target: section(b.section), description: b.description, features: b.features })),
  { id: "life-drive", hub: "life", name: "Drive", tagline: "Upload photos from your camera roll", category: "Premium", icon: "FolderOpen", color: "#2563eb", featured: true,
    description: "A simple photo drive for the family: upload pictures straight from a phone's camera roll or a computer, browse them in one place, and share what you need. 1 GB free, and 50 GB with Todo Super App Unlimited.",
    features: ["Upload from camera roll or files", "1 GB free storage", "50 GB with Todo Super App Unlimited", "Private to your hub"], target: { kind: "driveApp" } },
  { id: "life-sheets", hub: "life", name: "Sheets", tagline: "A simple spreadsheet, right in LifeHub", category: "Premium", icon: "Table", color: "#0d9488", featured: true,
    description: "A real spreadsheet for budgets, packing lists or anything with rows and columns: text or number cells, and formulas like SUM, AVERAGE and basic math between cells. No external app, no export needed.",
    features: ["A real grid: up to 60 rows, 18 columns", "SUM, AVERAGE, MIN, MAX, COUNT and +-*/", "Save as many sheets as you like", "Saved to your account on every device"], target: { kind: "sheetsApp", id: "life-sheets", label: "Sheets" } },
  { id: "life-drop", hub: "life", name: "Drop", tagline: "Send a file to another device, AirDrop-style", category: "Premium", icon: "QrCode", color: "#db2777", featured: true,
    description: "Send a file from this device to another with a 6-character code, a QR code to scan, or a link — whichever's easiest. No account needed on the receiving end. Files stay for one hour and can be picked up as many times as you need, up to 200MB each.",
    features: ["Code, QR, or link — receiver picks what's easiest", "No sign-in needed to receive", "Up to 200MB per file", "Stays an hour — download it as often as you need"], target: { kind: "dropApp" } },
  { id: "life-chores", hub: "life", name: "Chores", tagline: "300 chores by room, any schedule, streaks and levels", category: "Family", icon: "Sparkles", color: "#f59e72", featured: true, target: section("chores"),
    description: "Pick from about 300 chores in every room, say how often (daily, weekdays, every 3 days, monthly, yearly or your own), and they show up in your task list on the right days. XP, levels, streaks, badges and how fresh each room is keep it going, and the swipe mode deals out quick chores one at a time instead of scrolling. Families get turns, owners and stars.",
    features: ["About 300 chores by room", "Any schedule, any day or set days", "Shows in your task list", "XP, levels, streaks and badges", "Swipe through quick chores", "Turns, owners and stars for families"] },
  { id: "life-behavior", hub: "life", name: "Behavior", tagline: "Kid behavior tracker and rewards", category: "Family", icon: "Smile", color: "#e5b04f", target: section("behavior"),
    description: "Points for good choices, with rewards kids can save up for.",
    features: ["Points with a note", "A reward shop", "Counts with chore stars if you like"] },
  { id: "life-polls", hub: "life", name: "Polls", tagline: "Dinner ideas, weekend plans and votes", category: "Family", icon: "Vote", color: "#db77ac", target: section("polls"),
    description: "Let the family vote on dinner, the weekend, or anything else.",
    features: ["Dinner and weekend polls", "Anyone can add ideas", "See the winner"] },
  { id: "life-trips", hub: "life", name: "Trips", tagline: "Trip planner and packing lists", category: "Family", icon: "Plane", color: "#619ee6", target: section("trips"),
    description: "Plan the trip day by day, with costs, and a packing list for each person.",
    features: ["Day-by-day plan", "Trip budget", "Packing list per person"] },
  { id: "life-health", hub: "life", name: "Food & fitness", tagline: "Food diary, exercise, water and weight", category: "Health & wellness", icon: "Apple", color: "#5fb35b", featured: true, target: section("health"),
    description: "A food diary with calories and macros, exercise, water, steps and weight, for each adult in the family.",
    features: ["Food diary with macros", "Exercise, water and steps", "Weight over time", "Goals made for you"] },
  { id: "life-cycle", hub: "life", name: "Cycle", tagline: "Period and cycle tracker with insights", category: "Health & wellness", icon: "Droplets", color: "#e0566b", target: section("cycle"),
    description: "Track periods and symptoms, and see your next period and fertile window.",
    features: ["Predictions", "Symptoms and notes", "Daily tips"] },
  { id: "life-pills", hub: "life", name: "Pills", tagline: "Pill and vitamin reminders", category: "Health & wellness", icon: "Pill", color: "#36b6a5", target: section("pills"),
    description: "Reminders for every pill and vitamin in the family, with refill warnings.",
    features: ["Reminders by time", "Taken or skipped", "Refill warnings"] },
  { id: "life-mood", hub: "life", name: "Mood", tagline: "Daily mood check-in and patterns", category: "Health & wellness", icon: "SmilePlus", color: "#9b87f5", target: section("mood"),
    description: "A quick daily check-in and the patterns that show up over time.",
    features: ["One-tap check-in", "Tags and notes", "Patterns over time"] },
  { id: "life-money", hub: "life", name: "Budget & bills", tagline: "Bills, budget and spending", category: "Money & home", icon: "Wallet", color: "#16a34a", featured: true, target: section("money"),
    description: "Every bill with its due day, a monthly budget and where the money went.",
    features: ["Bill due dates", "Budget by category", "Spending this month"] },
  { id: "life-work-notes", hub: "life", name: "Work Notes", tagline: "A second, separate set of notes", category: "Money & home", icon: "StickyNote", color: "#ca8a04", target: { kind: "notesApp", id: "life-work-notes", label: "Work Notes" },
    description: "The same note-card feature as LifeHub Notes, as a second, separate app. Handy if you want to keep work-related notes apart from everything else in LifeHub Notes.",
    features: ["Color-coded note cards", "Pin your most-used notes to the top", "Search across every note", "Its own notes, separate from LifeHub Notes"] },
  { id: "life-start", hub: "life", name: "Getting started", tagline: "A simple guide to everything in LifeHub", category: "Tools", icon: "Rocket", color: "#7c3aed", target: section("start"),
    description: "Pick the guide for parents, students or just you, tick off the first few steps, and learn every main feature and how to make LifeHub your own.",
    features: ["First steps checklist", "Every main feature explained", "Customizing your hub"] },
  { id: "life-goals", hub: "life", name: "Goals", tagline: "Personal and family goals", category: "Everyday", icon: "Target", color: "#7566e8", target: section("goals"),
    description: "Personal and family goals with progress you can see.",
    features: ["Goals by area of life", "Progress bars", "Family goals too"] },
  { id: "life-news", hub: "life", name: "News", tagline: "Today's headlines and local news", category: "Everyday", icon: "Newspaper", color: "#64748b", target: section("news"),
    description: "Live headlines on the topics you pick, news from your town and stories about the things you follow. Read it three ways: Live, a timeline that grows as stories come in; Swipe, one story at a time; and Digest, three from each topic. Save stories for later, hide outlets you don't want, and get alerts on your phone.",
    features: ["Live timeline with new stories as they come in", "Swipe through stories one at a time", "A daily digest, three from each topic", "Follow a team, a company or a place", "Local news for your town", "Alerts: headlines, a morning brief and what you follow", "Save to read later and share", "Hide outlets you don't want"] },
  { id: "life-journal", hub: "life", name: "Journal", tagline: "A daily journal with prompts", category: "Everyday", icon: "NotebookPen", color: "#8b5cf6", featured: true, target: section("journal"),
    description: "Write a few lines a day, with a fresh prompt when you don't know where to start. Add a mood, search old entries, and look back on how far you've come.",
    features: ["A new prompt every day", "Mood for each entry", "Search past entries", "Saved to your account"] },
  { id: "life-countdowns", hub: "life", name: "Countdowns", tagline: "Days until the big days", category: "Everyday", icon: "Hourglass", color: "#f97316", target: section("countdowns"),
    description: "Count down to birthdays, trips, holidays and the last day of school, with big friendly numbers the whole family can watch go down.",
    features: ["Days and weeks to go", "An emoji for each one", "Past ones tucked away"] },
  { id: "life-grocery", hub: "life", name: "Grocery list", tagline: "A shopping list sorted by aisle", category: "Money & home", icon: "ShoppingCart", color: "#22c55e", featured: true, target: section("grocery"),
    description: "Type what you need and it sorts itself by aisle, so you're not running back across the store. Check things off as they go in the cart.",
    features: ["Sorts itself by aisle", "Add many at once with commas", "Check off as you shop", "Copy the list to text someone"] },
  { id: "life-meditate", hub: "life", name: "Meditate", tagline: "Guided breathing and a quiet timer", category: "Health & wellness", icon: "Wind", color: "#0ea5e9", featured: true, target: section("meditate"),
    description: "Follow a breathing circle (calm breath, box breathing or 4-7-8), or sit quietly until a soft bell. Your minutes and streak are kept.",
    features: ["Three guided breathing patterns", "A quiet timer with a bell", "1 to 20 minutes", "Streak and weekly minutes"] },
  { id: "life-bible", hub: "life", name: "Bible", tagline: "Today's reading, your streak and any passage", category: "Inspiration", icon: "BookMarked", color: "#b45309", target: section("bible"),
    description: "A quiet daily Bible page. Follow a reading plan (the Bible in a year, the Gospels in 90 days, Proverbs in a month and more) and today's chapters are waiting each morning. Keep a streak, see your week and how much of the Bible you've read, learn memory verses toward a goal, and read any passage in six public-domain translations, from the King James Version to the World English Bible.",
    features: ["Today's reading from your plans", "Six reading plans", "Streaks, your week and chapters read", "Memory verses with a goal", "KJV, WEB, ASV and three more", "All 66 books, a line on each"] },
  { id: "work-bible", hub: "work", name: "Bible", tagline: "Today's reading, your streak and any passage", category: "Wellness", icon: "BookMarked", color: "#b45309", target: tab("bible"),
    description: "The same Bible as in LifeHub and FamilyHub. Follow a reading plan and today's chapters are waiting each morning. Keep a streak, learn memory verses toward a goal, and read any passage in six public-domain translations.",
    features: ["Today's reading from your plans", "Six reading plans", "Streaks, your week and chapters read", "Memory verses with a goal", "KJV, WEB, ASV and three more", "All 66 books, a line on each"] },
  { id: "life-quotes", hub: "life", name: "Daily quote", tagline: "A motivational quote every day", category: "Inspiration", icon: "Quote", color: "#6366f1", target: section("quotes"),
    description: "Start each day with a quote worth thinking about. Shuffle for another, and save the ones that stick.",
    features: ["A new quote every day", "Shuffle for more", "Save your favorites"] },
  { id: "life-history", hub: "life", name: "Today in history", tagline: "What happened on this day", category: "Discover", icon: "History", color: "#a16207", target: section("history"),
    description: "What happened on this day over the years, who was born, who we lost and the day's observances, from Wikipedia. Read it on a timeline by era, swipe through it with Guess the year, or get a digest. Any day of the year, or a surprise one.",
    features: ["Timeline by era, with years ago", "Swipe cards with Guess the year", "A digest of the day", "Born and died on this day", "Any day, or Surprise me", "Save and share moments"] },
  { id: "life-trending", hub: "life", name: "What's trending", tagline: "Top searches and most-read stories", category: "Discover", icon: "TrendingUp", color: "#e11d48", target: section("trending"),
    description: "What people across the United States are searching for right now, with the news behind it, and the stories everyone is reading. See what's new since you last looked, swipe through the top ten, follow a trend in News, and save what you want to read later.",
    features: ["Top searches, ranked, with how many", "The news behind each one", "Most-read stories", "New since you last looked", "Swipe cards and a digest", "Follow a trend in News", "Updates on its own"] },
  { id: "life-assistant", hub: "life", name: "Arise Intelligence", tagline: "An AI that knows your day and updates your app for you", category: "Tools", icon: "Sparkles", color: "#7968e5", featured: true,
    description: "Your personal AI, on every page of LifeHub and FamilyHub. It knows your to-dos, calendar, goals, habits, groceries, food diary, workouts and weight, and it changes them when you ask: \"I had eggs and toast\" logs breakfast, \"remind me to call mom Friday at 5\" adds the to-do, \"what's left today?\" tells you. It remembers what you tell it, looks up current info on the web, and every change has an Undo. You choose what it can see.",
    features: ["A button on every page and in the tab bar", "Knows your whole app and its history", "Photos, PDFs, documents and talking", "Every change has an Undo"], target: { kind: "assistant" } },
  // Arise Health & Fitness, one plugin per tracker (Nov 29, 2026): Water, Sleep, Medicine, Food Diary, Workouts,
  // Running, Yoga, Steps… (shared/fitGroups.ts FIT_PLUGINS). All of them together are the "Arise Health and Fitness
  // plugin bundle" (life-cooked). Each is its own app in the menu (family.fitInstalled).
  ...FIT_PLUGINS.map((f): Plugin => ({ id: f.id, hub: "life", name: f.name, tagline: f.tagline, category: "Health & Fitness", icon: f.icon, color: f.color,
    description: f.description, features: f.features, target: { kind: "fitPart", group: f.group, parts: f.parts } })),
  WIDGETS_PLUGIN("life"),
  BRIEF_PLUGIN("life"),
  TIPS_PLUGIN("life"),
  { id: "life-stickies", hub: "life", name: "Sticky notes", tagline: "Notes you can put anywhere on Home", category: "Everyday", icon: "StickyNote", color: "#eab308", featured: true,
    target: { kind: "widget", widget: "stickies", opens: "home" },
    description: "Stick colorful notes anywhere on your LifeHub Home screen. Drag them where you want them, change the color, and they stay put on every device.",
    features: ["Put them anywhere on Home", "Drag to move", "Six colors", "Saved to your account"] },
  { id: "life-randomizer", hub: "life", name: "Randomizer", tagline: "Pick from a list, flip a coin, roll dice", category: "Everyday", icon: "Shuffle", color: "#14b8a6", target: section("randomizer"),
    description: "Settle it fairly: pick a name or a dinner from a list, flip a coin, roll dice or pick a number. Save lists you use often.",
    features: ["Pick from a list", "Coin flip and dice", "Random number", "Save your lists"] },
  { id: "life-relationships", hub: "life", name: "Relationships", tagline: "Tips, conversation starters and date ideas", category: "Family", icon: "HeartHandshake", color: "#f43f5e", target: section("relationships"),
    description: "A practical relationship tip every day, tips by topic (talking, disagreements, appreciation, romance, trust, teamwork), conversation starters and date ideas.",
    features: ["A tip every day", "Tips by topic", "Conversation starters", "Date ideas for any budget"] },
  { id: "life-dictionary", hub: "life", name: "Dictionary", tagline: "Look up any word, plus a word a day", category: "Discover", icon: "BookOpenText", color: "#0891b2", target: section("dictionary"),
    description: "Definitions, how to say it, examples, similar and opposite words for any English word, a new word every day, and flashcards for the words you keep. This week's words, your recent look-ups and My words, A to Z.",
    features: ["Any English word", "Hear it said", "Similar and opposite words", "Word of the day and this week's words", "Flashcards from your words", "Recent look-ups", "Copy and share"] },
  { id: "life-links", hub: "life", name: "Link page", tagline: "All your links on one shareable page", category: "Everyday", icon: "Link2", color: "#7c3aed", target: section("links"),
    description: "Like a link tree: put your socials, shop, calendar or favorite sites on one tidy page, and share it with a single link anyone can open.",
    features: ["A link tree or a directory with folders", "My links on Home, one tap away", "A name and a short bio", "Share with one link"] },
  { id: "life-lifeplan", hub: "life", name: "AI Reminders", tagline: "Tell it the life you want. It builds your reminders.", category: "Tools", icon: "Sparkles", color: "#7c3aed", featured: true, target: section("lifeplan"),
    description: "Say what kind of life you're driving toward — closer to God, healthier, calmer, more organized — and AI builds a full schedule of reminders around your day: Bible reading, logging meals, workouts, water, winding down for sleep. Each one comes with the research-backed reason it helps, and a plan that lays out how it all fits together. Reminders come to your phone with snooze.",
    features: ["A full reminder schedule built for you", "The science behind every habit", "Snooze, done or skip from your phone", "Opens your Food diary, Workouts, Bible and more"] },
  { id: "life-habits", hub: "life", name: "Habits", tagline: "Build habits, one day at a time", category: "Health & wellness", icon: "Repeat", color: "#8b5cf6", featured: true, target: section("habits"),
    description: "Tap off each habit every day, see your week at a glance, and grow a streak.",
    features: ["Check off in one tap", "See the whole week", "Streaks for every habit", "Quick-add ideas"] },
  { id: "life-wiki", hub: "life", name: "Arise Wiki", tagline: "All of Wikipedia as an endless feed that learns you", category: "Discover", icon: "Globe", color: "#0f172a", featured: true, target: section("wiki"),
    description: "Every one of Wikipedia's 6 million articles as a full-screen feed you swipe up through. It watches what holds you (how long you stay, what you open, like, save, share and comment on) and finds more like it, mixed with what the world is reading today and fresh discoveries so it never gets stale. Tap any card for the whole article with every link working; follow links as deep as you like. Like, save, comment and share. Your taste and saves follow you to every device.",
    features: ["Every Wikipedia article, endless", "Learns what you like as you scroll", "Full articles with every link", "Like, save, comment and share", "Search any article", "Mature topics filtered (always for students)"] },
  { id: "life-screen", hub: "life", name: "Arise Movies", tagline: "Movies and shows as a swipe feed of trailers", category: "Discover", icon: "Clapperboard", color: "#b45309", featured: true, target: section("screen"),
    description: "Swipe up through movies and shows, one full-screen card at a time, with the trailer right there. It learns what you like from how long you stay, which trailers you play, what you add to your watchlist and what you skip, and finds more like it, mixed with what's trending this week and things you'd never have found. Tap a card for the cast, the rating, how long it is and where it's streaming. Keep a watchlist that follows you to every device. Student accounts only get family-friendly titles.",
    features: ["A trailer on every card", "Learns your taste as you swipe", "Watchlist on every device", "Cast, rating and where to stream", "Search any movie or show", "Family-friendly only, if you want"] },
  { id: "life-checkin", hub: "life", name: "Daily Check-in", tagline: "A 60-second check-in every day", category: "Health & wellness", icon: "CircleCheckBig", color: "#5b53df", target: section("checkin"),
    description: "A 60-second check-in each day: your check-ins for the day in one place (food, habits, pills, chores and more from the plugins you use), your streak, a week view, and the reason you started, shown where you'll see it. Once added, the card also sits at the top of Today in Tasks.", features: ["The day's check-ins in about a minute", "Your streak and a week view", "Your reason, where you'll see it", "Shows at the top of Today in Tasks"] },
  { id: "life-spinners", hub: "life", name: "Fidget Spinners", tagline: "Ten full-screen spinners you can feel", category: "Discover", icon: "Disc3", color: "#3a3a3c", target: section("spinners"),
    description: "Ten fidget spinners, each full screen: Tri, Bar, Quad, Hex, Ring, Blade, Disc, Star, Gear and Orbit. Flick one and it keeps spinning on its own bearing, and you feel a click every time an arm passes. Plain gray and white on a dark or light ground, no color and no effects, just the spin and its speed in RPM.",
    features: ["Ten spinners, each full screen", "Feel every arm pass (haptics)", "Real spin: each one has its own weight and bearing", "Speed in RPM", "Dark or light, gray and white, nothing flashy"] },
  { id: "life-quizzes", hub: "life", name: "Arise Quizzes", tagline: "Quizzes your kids take on a laptop", category: "Discover", icon: "ClipboardCheck", color: "#6d28d9", target: section("quizzes"),
    description: "Make a quiz in about a minute: type what it's on (or add a worksheet you already have) and Arise's best AI model writes it, with every answer checked. Kids go to arisetodo.com/q and type the code (or open your link) on their laptops, put in their name and take it one question at a time with big buttons. It's graded the moment they hand it in, and their scores and answers show up here. No student accounts. Mix up the order for each kid, show or hide their score, and close it when time's up.",
    features: ["Type what you want, or add a worksheet", "Kids join with a link or a 6-letter code", "Graded the moment they hand it in", "Every kid's score and answers", "Mix up the order, close it when time's up", "Your own banner picture, colors and typeface"] },
  // The step-by-step kind of Online quizzes, to try side by side and keep the one you like (Dec 1, 2026).
  { id: "life-stepquizzes", hub: "life", name: "Step-by-step quizzes", tagline: "A reading part, then its question", category: "Discover", icon: "Footprints", color: "#0f766e", target: section("stepquizzes"),
    description: "Like a scaffolded worksheet, online: kids read one short part, answer the question under it, and see right away if they got it. If not, they look back and try again. Any part can be read out loud. Make one by typing what it's on or adding a worksheet, or tap Make an online quiz on any worksheet, lesson worksheet or modified test. Timer, tries, question count, results, pass mark, closing time and every other setting, plus a link, a QR code and a code. Scores come back to you.",
    features: ["A short reading part, then its question", "Right or wrong straight away, then try again", "Read it to me", "Timer, tries, results and more settings", "Link, QR code or a 6-letter code", "Your own banner picture, colors and typeface"] },
  { id: "life-teamchat", hub: "life", name: "Arise Messenger", tagline: "Group chat and calls with family and friends", category: "Family", icon: "MessagesSquare", color: "#6e5ae0", target: section("teamchat"),
    description: "Team chat, right in your hub. Make teams with channels (General, Lesson plans…), or chat with one person or a group. Reply in threads, @mention people, react, edit, pin and save messages, mark them important or urgent, and send later. Share files and photos, and run polls. Call anyone by video or voice right inside the app (up to 8 people, screen sharing on a computer), and schedule a meeting everyone joins with one tap. Every chat has Files, Notes and To-dos tabs, and any message can become a to-do. Arise AI catches you up on what you missed and helps you write. Activity shows @mentions and replies, and notifications come to your phone. In FamilyHub, your whole family is a team by itself.",
    features: ["Teams with channels, and group chats", "Threads, @mentions, reactions, pins", "Files, photos and polls", "Video and voice calls, right in the app", "Files, Notes and To-dos in every chat", "Arise AI: catch me up, help me write"] },
  ...WAR_LIST.map((w) => warPlugin("life", w)),
  // Arise Feed is a theme now (Customize > Look > Arise Feed), not a plugin: no listing at all (Nov 29, 2026).
  { id: "life-lifescore", hub: "life", name: "Life Score", tagline: "Every part of your life, scored, with how to raise it", category: "Everyday", icon: "Gauge", color: "#ff5a5f", featured: true, target: section("lifescore"),
    description: "One beautiful page for every part of your life: steps, exercise, sleep, heart, food, happiness, stress, energy, screen time, nature, relationships, faith, gratitude, goals, habits, money and cancer-prevention habits. Apple Health fills in what your iPhone and Apple Watch know; a one-minute check-in adds the rest. Every score shows 30 days of history, the research behind it and in-depth ways to raise it, and Patterns shows what your own best days have in common.",
    features: ["22 scores in six areas, and one Life Score", "Apple Health: steps, calories, sleep, heart, mindful minutes", "The science behind every score, and how to improve it", "Patterns in your own data", "Screenings due by age"] },
  { id: "life-mindset", hub: "life", name: "Mindset", tagline: "Swipe your way to a better mind, every day", category: "Everyday", icon: "Sun", color: "#7c3aed", featured: true, target: section("mindset"),
    description: "A full-screen feed you swipe through like short videos, built from a short questionnaire about what you want to work on: confidence, discipline, calm, purpose, relationships, money, focus, healing and more. Hundreds of quotes, practical advice, affirmations, mind lessons, reflection questions, daily challenges, true stories and breathing resets, plus Bible verses and Bible stories if you choose them. A dream board, a wins log, a reflection journal and an honest look at your progress: minutes, streaks, growth level and badges.",
    features: ["A questionnaire shapes your feed", "Swipe up through hundreds of cards", "Bible verses and stories, if you want them", "Dream board with steps", "Wins log and reflection journal", "Streaks, growth levels and badges"] },
  { id: "life-sports", hub: "life", name: "Sports", tagline: "Your teams, live scores and game-day to-dos", category: "Everyday", icon: "Trophy", color: "#ea580c", featured: true, target: section("sports"),
    description: "Follow your teams in the NFL, NBA, MLB, NHL, WNBA, MLS, the Premier League and college football and basketball. See today's games with live scores, the week ahead, the last week's results and your teams' records, all in one quiet page. A short to-do list for the next game keeps the jersey, the snacks and the time to leave in one place, and any game goes on your calendar in one tap.",
    features: ["Live scores for the teams you follow", "Today, the week ahead and recent results", "Nine leagues, pro and college", "A to-do list for the next game", "Add a game to your calendar"] },
  // Study (Dec 16, 2026): Quizlet-style sets, flashcards, Learn and Match (shared/study.ts); the same in every hub.
  { id: "life-study", hub: "life", name: "Study", tagline: "Flashcards, Learn and Match for any set", category: "Tools", icon: "BookCopy", color: "#191919", target: section("study"),
    description: "Make sets of terms and definitions (type them, or paste a list copied from another study app, a spreadsheet or your notes), then study them three ways. Flashcards: flip each card, then mark it Know it or Still learning. Learn: multiple choice until every term is right, with the ones you miss coming back. Match: a timed game, term to definition, with your best time. Add a test date and Due today lists what to review each day; send any study session to your to-do list. Your sets are saved to your account.",
    features: ["Sets of terms and definitions", "Paste a list from a spreadsheet or notes", "Flashcards: Know it or Still learning", "Learn: multiple choice until it sticks", "Match: a timed game with your best time", "Due today from your test dates", "Study sessions in your to-do list"] },
  { id: "life-safety", hub: "life", name: "Family Safety", tagline: "See where your family is, and know they got there", category: "Family", icon: "ShieldCheck", color: "#0f766e", featured: true, target: section("safety"),
    description: "Live location sharing for your FamilyHub family, the way a family safety app does it. Each person turns sharing on for themselves, on their own phone, and can turn it off at any time. See where everyone who shares is and when their phone last checked in. Save places like home, school and work, and get an alert when someone arrives or leaves. Driving reports show each drive with its distance, top speed, hard brakes and fast stretches, for drivers who choose to show them. The SOS button sends everyone in your family an alert with where you are; it does not call emergency services, so it also offers a button to call 911 yourself. In the iPhone app, sharing keeps working while the app is closed.",
    features: ["Live location of everyone who shares", "Arrival and departure alerts for saved places", "Driving reports: distance, top speed, hard brakes", "SOS alert with your location to your family", "Each person chooses to share, and can stop any time", "Keeps sharing when the iPhone app is closed"] },
  { id: "life-gratitude", hub: "life", name: "Gratitude", tagline: "Three good things a day", category: "Health & wellness", icon: "Heart", color: "#f43f5e", target: section("gratitude"),
    description: "Write three things you're thankful for each day, build a streak, and look back on good memories.",
    features: ["Three prompts a day", "A gratitude streak", "Random good memory", "Looking back"] },
  { id: "life-focus", hub: "life", name: "Focus timer", tagline: "Focus blocks with short breaks", category: "Everyday", icon: "Timer", color: "#6366f1", target: section("focus"),
    description: "Work in focused blocks (25, 50 or 15 minutes) with short breaks between, with a chime at each switch.",
    features: ["Three rhythms", "A chime when it's time to switch", "Minutes focused today and this week"] },
  { id: "life-bucket", hub: "life", name: "Bucket list", tagline: "The things you want to do someday", category: "Everyday", icon: "Mountain", color: "#0ea5e9", target: section("bucket"),
    description: "Places, adventures and goals you want to get to. Plan them, then check them off as life happens.",
    features: ["Someday, planned and done", "A category for each", "The date you did it"] },
  { id: "life-recipes", hub: "life", name: "Recipes", tagline: "Recipes, cook mode and the week's meals", category: "Kitchen", icon: "ChefHat", color: "#f97316", featured: true, target: section("recipes"),
    description: "500 recipes to discover in every category, each with a photo of the dish and some with a video from a well-known cook. Every recipe of yours in one place with a photo too. Save one from any recipe site with its link, scale it to how many you're feeding, cook one step at a time with timers, plan the week's meals and put everything you need on the Grocery list in one tap. Shared with your family.",
    features: ["500 recipes with photos, 30 with videos", "Save from any recipe link, photo included", "Scale servings, tap what you have", "Cook mode with step timers", "Cookbooks and favorites", "Plan the week, shop it in one tap", "Shared with the family"] },
  { id: "life-meals", hub: "life", name: "Meal planner", tagline: "Plan the week's meals", category: "Kitchen", icon: "UtensilsCrossed", color: "#ea580c", target: section("meals"),
    description: "Plan the week's meals from your recipes and shop for the whole week in one tap. Part of Recipes.",
    features: ["The whole week at a glance", "Pick from your recipes", "Shop the week in one tap"] },
  { id: "life-upkeep", hub: "life", name: "Home upkeep", tagline: "Never forget the filter again", category: "Money & home", icon: "Wrench", color: "#64748b", target: section("upkeep"),
    description: "Filters, smoke alarms, gutters and more, each with its own schedule. See what's due and check it off.",
    features: ["A dozen common jobs ready to add", "Shows what's due and overdue", "Your own schedule for each"] },
  { id: "life-plants", hub: "life", name: "Plant care", tagline: "Watering reminders for every plant", category: "Money & home", icon: "Flower2", color: "#16a34a", target: section("plants"),
    description: "Give each plant its own watering and feeding schedule, and see which ones are thirsty today.",
    features: ["A schedule per plant", "Water, feed, mist, repot", "Shows who's thirsty"] },
  { id: "life-birthdays", hub: "life", name: "Birthdays", tagline: "Never miss a birthday", category: "Family", icon: "Cake", color: "#ec4899", featured: true, target: section("birthdays"),
    description: "Birthdays and anniversaries soonest first, with how old someone's turning or which anniversary it is.",
    features: ["Soonest first", "How old they're turning", "Anniversaries too"] },
  { id: "life-gifts", hub: "life", name: "Gift ideas", tagline: "Gift ideas, all year round", category: "Family", icon: "Gift", color: "#db2777", target: section("gifts"),
    description: "Jot down gift ideas all year so the holidays are easy. Track who it's for, the price, and what's bought and given.",
    features: ["Who it's for", "Price and link", "Idea, bought, given", "What you've spent"] },
  { id: "life-pets", hub: "life", name: "Pet care", tagline: "Medicine, vet and grooming reminders", category: "Family", icon: "PawPrint", color: "#b45309", target: section("pets"),
    description: "Flea medicine, vet visits, grooming and food for every pet, each on its own schedule.",
    features: ["A schedule per pet", "Common care ready to add", "Shows what's due"] },
  { id: "life-contacts", hub: "life", name: "Important contacts", tagline: "The numbers you need, one tap away", category: "Family", icon: "Phone", color: "#0d9488", target: section("contacts"),
    description: "Doctors, school, babysitters, the plumber. Tap to call or email, and star emergency contacts to keep them on top.",
    features: ["Tap to call or email", "Star emergency contacts", "Notes for each"] },
  { id: "life-subscriptions", hub: "life", name: "Subscriptions", tagline: "See what subscriptions really cost", category: "Money & home", icon: "CreditCard", color: "#7c3aed", featured: true, target: section("subscriptions"),
    description: "Every subscription in one list, with the real monthly and yearly cost and which ones renew this week.",
    features: ["Monthly and yearly totals", "Renewing this week", "Weekly, monthly or yearly"] },
  { id: "life-jars", hub: "life", name: "Savings jars", tagline: "Watch your savings fill up", category: "Money & home", icon: "PiggyBank", color: "#16a34a", target: section("jars"),
    description: "Give each savings goal its own jar, add money as you save, and watch it fill.",
    features: ["A jar per goal", "Progress toward each", "Total saved"] },
  { id: "life-tips", hub: "life", name: "Tip & split", tagline: "Tip and split the bill", category: "Money & home", icon: "Calculator", color: "#0891b2", target: section("tips"),
    description: "Work out the tip and split the bill evenly, with an option to round each share up.",
    features: ["Quick tip buttons", "Split between anyone", "Round up each share"] },
  { id: "life-reading", hub: "life", name: "Reading list", tagline: "Books to read, reading and read", category: "Discover", icon: "BookOpen", color: "#9333ea", target: section("reading"),
    description: "Keep track of the books you want to read, what you're reading now, and how you rated them.",
    features: ["Want to read, reading, read", "Star ratings", "When you finished"] },
  { id: "life-watchlist", hub: "life", name: "Watchlist", tagline: "Movies and shows to watch", category: "Discover", icon: "Tv", color: "#dc2626", target: section("watchlist"),
    description: "Movies and shows to watch, what you're in the middle of, and how you'd rate them.",
    features: ["To watch, watching, watched", "Star ratings", "Where to watch"] },
  { id: "work-weather", hub: "work", name: "Weather", tagline: "Hour by hour and the week, two ways", category: "Wellness", icon: "CloudSun", color: "#0284c7", target: tab("weather"),
    description: "Your weather two ways, one tap apart: Simple, the forecast in one sentence with the best day outside and what to bring, or Poster, the temperature huge and a color poster when rain, snow, cold or heat is coming. Hour by hour, the week, feels like, wind, UV and sunset, your other places, and a morning heads-up on bad-weather days, in \u00b0F or \u00b0C.",
    features: ["Simple or Poster", "Hour by hour", "7-day forecast", "Feels like, wind, UV, sunset", "Your places", "Morning heads-up"] },
  { id: "life-weather", hub: "life", name: "Weather", tagline: "Hour by hour and the week, two ways", category: "Everyday", icon: "CloudSun", color: "#0284c7", featured: true, target: section("weather"),
    description: "Your weather two ways, one tap apart: Simple, the forecast in one sentence with the best day outside and what to bring, or Poster, the temperature huge and a color poster when rain, snow, cold or heat is coming. Hour by hour, the week, feels like, wind, UV and sunset, your other places, and a morning heads-up on bad-weather days, in \u00b0F or \u00b0C.",
    features: ["Simple or Poster", "Hour by hour", "7-day forecast", "Feels like, wind, UV, sunset", "Your places", "Morning heads-up"] },
  { id: "life-convert", hub: "life", name: "Unit converter", tagline: "Cups, miles, pounds and degrees", category: "Everyday", icon: "ArrowLeftRight", color: "#4f46e5", target: section("convert"),
    description: "Convert cooking measures, length, weight, temperature, speed and area, with the handy ones a tap away.",
    features: ["Cooking measures", "Oven temperatures", "Length, weight, speed, area"] },
  { id: "life-car", hub: "life", name: "Car care", tagline: "Oil changes, tires and registration", category: "Money & home", icon: "Car", color: "#475569", target: section("car"),
    description: "Oil changes, tire rotations, registration and more for every car in the family, each on its own schedule.",
    features: ["A schedule per car", "Common service ready to add", "Shows what's due"] },
  { id: "life-wishlist", hub: "life", name: "Wishlist", tagline: "Things you'd love", category: "Everyday", icon: "Heart", color: "#e11d48", target: section("wishlist"),
    description: "A wishlist with prices and links, ready whenever someone asks what you want. Track what you're saving for and what you got.",
    features: ["Prices and links", "Want, saving up, got it", "What you've spent"] },
  { id: "life-restaurants", hub: "life", name: "Restaurants", tagline: "Places to try, and how they rated", category: "Kitchen", icon: "Utensils", color: "#f97316", target: section("restaurants"),
    description: "Keep a list of restaurants you want to try, and star the ones you've been to.",
    features: ["Want to try and tried", "Star ratings", "Links to menus"] },
  { id: "life-learning", hub: "life", name: "Learning goals", tagline: "Skills you want to learn", category: "Everyday", icon: "GraduationCap", color: "#2563eb", target: section("learning"),
    description: "Skills and subjects you want to learn, what you're working on now, and what you've mastered.",
    features: ["Want to learn, learning, learned", "How you're learning it", "Links to courses"] },
  { id: "life-projects", hub: "life", name: "Home projects", tagline: "Repairs, upgrades and DIY ideas", category: "Money & home", icon: "Hammer", color: "#b45309", target: section("projects"),
    description: "Keep the house project list in one place: ideas, what's in progress, what's done, and what each might cost.",
    features: ["Ideas, in progress, done", "By room", "Estimated cost"] },
  { id: "life-loans", hub: "life", name: "Lent items", tagline: "Who has my stuff?", category: "Family", icon: "Handshake", color: "#0d9488", target: section("loans"),
    description: "Keep track of what you lent and to whom, so the drill and the good casserole dish find their way home.",
    features: ["What and who", "Lent out and returned", "When it came back"] },
  { id: "life-cleaning", hub: "life", name: "Cleaning schedule", tagline: "A tidy house, a little at a time", category: "Money & home", icon: "Sparkles", color: "#06b6d4", featured: true, target: section("cleaning"),
    description: "Spread the cleaning out: each job by room, on its own schedule. See what's due today and check it off.",
    features: ["A dozen common jobs ready to add", "By room", "Shows what's due today"] },
  { id: "life-checkups", hub: "life", name: "Health checkups", tagline: "Who's due for the dentist?", category: "Health & wellness", icon: "Stethoscope", color: "#e11d48", target: section("checkups"),
    description: "Physicals, dental cleanings, eye exams and shots for each person, with who's due next.",
    features: ["A schedule per person", "Common checkups ready to add", "Shows who's due"] },
  { id: "life-sleep", hub: "life", name: "Sleep", tagline: "Fall asleep tonight: sounds, stories, prayer and more", category: "Health & wellness", icon: "Moon", color: "#6366f1", featured: true, target: section("sleep"),
    description: "Tell it what's keeping you up and get the few things most likely to help, in order. Sounds made right on your phone, guided breathing, games for a racing mind, body relaxations, sleep stories, Scripture and prayer read aloud, a bedtime journal, and a screen that goes fully dark. Built with ADHD brains in mind, and every tool shows the research behind it. Your sleep log is here too.",
    features: ["What's keeping you up? Get the best tools, in order", "13 sounds to mix, with a fade-out timer", "Stories, Scripture and prayers read aloud", "Quiet-mind games for ADHD and racing thoughts", "Learns which tools work for you"] },
  { id: "life-sleepfinder", hub: "life", name: "Sleep Finder", tagline: "Find something to fall asleep to", category: "Health & wellness", icon: "Music", color: "#7c3aed", target: section("sleepfinder"),
    description: "Answer a few quick questions about what you're into (rain or piano, history talks or no voices at all, where you like to listen) and get sleep sounds, music, stories and podcasts picked for you, each with links. Build sleep playlists, make tonight's mix in one tap, or describe what you want and let AI find it.",
    features: ["Picks based on your interests", "Links to where you listen", "Build and play sleep playlists", "Tonight's mix in one tap", "Ask AI for anything"] },
  { id: "life-workouts", hub: "life", name: "Workout log", tagline: "Sets, reps and personal bests", category: "Health & wellness", icon: "Dumbbell", color: "#ef4444", target: section("workouts"),
    description: "Log sets, reps and weight for each exercise, see your history, and celebrate new personal bests.",
    features: ["Sets, reps and weight", "Personal bests", "History by day"] },
  { id: "life-routines", hub: "life", name: "Routines", tagline: "Checklists that start fresh each day", category: "Family", icon: "ListChecks", color: "#10b981", featured: true, target: section("routines"),
    description: "Morning, bedtime and after-school checklists that reset every day. Great for getting kids out the door.",
    features: ["Starts fresh every day", "Ready-made routines", "Progress bar", "Your own steps"] },
  { id: "life-milestones", hub: "life", name: "Milestones", tagline: "A timeline of the big little moments", category: "Family", icon: "Star", color: "#f59e0b", target: section("milestones"),
    description: "First words, first steps, first day of school. Save the moments with the date and the story.",
    features: ["A timeline by year", "For each person", "The story behind it"] },
  { id: "life-ious", hub: "life", name: "IOUs", tagline: "Who owes who", category: "Money & home", icon: "HandCoins", color: "#059669", target: section("ious"),
    description: "Keep track of money between you and friends: who owes you, who you owe, and settling up.",
    features: ["Owed to you and you owe", "By person", "Settle up in one tap"] },
  { id: "life-allowance", hub: "life", name: "Allowance", tagline: "Kids' allowance and savings", category: "Family", icon: "Coins", color: "#ca8a04", target: section("allowance"),
    description: "Track each kid's allowance, chore money and spending, and watch their balance grow.",
    features: ["A balance per kid", "Money in and spent", "History"] },
  { id: "life-giftcards", hub: "life", name: "Gift cards", tagline: "Never waste a gift card", category: "Money & home", icon: "CreditCard", color: "#8b5cf6", target: section("giftcards"),
    description: "Track what's left on each gift card and when it expires, so none go to waste.",
    features: ["Balance on each card", "Expiry warnings", "Total across cards"] },
  { id: "life-warranties", hub: "life", name: "Warranties", tagline: "Is it still under warranty?", category: "Money & home", icon: "ShieldCheck", color: "#16a34a", target: section("warranties"),
    description: "Log big purchases and their warranties, so when something breaks you know right away if it's covered.",
    features: ["Covered until when", "Where you bought it", "Expiring soon"] },
  { id: "life-mileage", hub: "life", name: "Mileage log", tagline: "Track miles for taxes", category: "Money & home", icon: "Gauge", color: "#475569", target: section("mileage"),
    description: "Log business, medical or volunteer miles as you go, see the year's total and what it's worth, and copy it to a spreadsheet.",
    features: ["Miles by trip", "Yearly total", "Your per-mile rate", "Copy to a spreadsheet"] },
  { id: "life-mortgage", hub: "life", name: "Loan calculator", tagline: "Monthly payment and interest", category: "Money & home", icon: "Landmark", color: "#1d4ed8", target: section("mortgage"),
    description: "See the monthly payment and total interest for a car, home or student loan, and what paying a little extra saves.",
    features: ["Monthly payment", "Total interest", "What extra payments save"] },
  { id: "life-clocks", hub: "life", name: "World clock", tagline: "What time is it there?", category: "Everyday", icon: "Globe", color: "#0ea5e9", target: section("clocks"),
    description: "Keep the time where family and friends live, and see whether it's a good time to call.",
    features: ["Up to 12 cities", "Hours ahead or behind", "Good time to call?"] },
  { id: "life-timers", hub: "life", name: "Kitchen timers", tagline: "Run several timers at once", category: "Kitchen", icon: "Timer", color: "#f43f5e", target: section("timers"),
    description: "Run as many named timers as you need at once (pasta, oven, laundry), each with an alarm when it's done.",
    features: ["Many timers at once", "Quick presets", "Alarm and vibration"] },
  { id: "life-accountability", hub: "life", name: "Accountability", tagline: "Keep each other on track, with proof", category: "Family", icon: "BadgeCheck", color: "#0d9488", featured: true, target: section("accountability"),
    description: "Share a space with your partner or family. Ask for something once or on repeat (teach the ABCs every weekday by 3pm), and they get a reminder every so often until it's done. They check it off with a photo or video, an AI worksheet they filled in, or a quiz your child took right on the phone. You see it all on one dashboard, and approve it or ask for a redo.",
    features: ["Nudges until it's done", "Photo or video proof", "AI worksheets and kid quizzes", "Dashboards with streaks"] },
  { id: "life-medical", hub: "life", name: "Medical info", tagline: "Health cards for the whole family", category: "Health & wellness", icon: "HeartPulse", color: "#dc2626", target: section("medical"),
    description: "A card for each person with allergies, conditions, medicines, blood type, doctor and insurance. Print it for the fridge or the babysitter.",
    features: ["A card per person", "Allergies stand out", "Print for the babysitter"] },
  { id: "life-workhub-calendar", hub: "life", name: "WorkHub calendar", tagline: "Your work calendar inside LifeHub", category: "Connections", icon: "Briefcase", color: "#0f766e", teacherOnly: true,
    target: { kind: "layer", layer: "hub", opens: "calendar" },
    description: "See your Arise WorkHub calendar on your family calendar, read live, so work and home never double-book.",
    features: ["Read live from WorkHub", "Nothing is copied", "Turn it off any time"] },
  { id: "life-apple-health", hub: "life", name: "Apple Health", tagline: "Steps, workouts and weight from your iPhone", category: "Connections", icon: "HeartPulse", color: "#e11d48", target: { kind: "connection", needs: { section: "health" } },
    anchor: '[data-plugin-anchor="apple-health"]',
    steps: ["Open the Todo Super App on your iPhone.", "Go to Food & fitness in LifeHub and pick the person to connect.", "Tap Connect Apple Health and allow access.", "Steps, active calories and weight come in every day on their own, on every device."],
    needsNote: "Connects in the Todo Super App iPhone app. Connect each adult separately.",
    appSteps: ["Open Food & fitness in LifeHub and pick the person to connect.", "Tap Connect Apple Health and allow access.", "Steps, active calories and weight come in every day on their own."],
    appNote: "Reads Apple Health on this iPhone. Nothing to copy or set up.",
    description: "Bring steps, workouts and weight in from Apple Health, so Food & fitness fills itself in.",
    features: ["Steps and workouts", "Weight", "Set up once per person"] },
  { id: "life-email-forward", hub: "life", name: "Email forwarding", tagline: "Forward an email, get a task", category: "Connections", icon: "Forward", color: "#334155", target: { kind: "connection", needs: { section: "tasks" } },
    anchor: '[data-plugin-anchor="email-forward"]',
    steps: ["Open Tasks in LifeHub and find “Forward emails here”.", "Tap “Get my forwarding address”.", "Add the email addresses you'll forward from, so strangers can't send you tasks.", "Forward any email (a bill, a flyer, an appointment) and it becomes a task in your Email list."],
    needsNote: "The site admin turns email on once for the whole site.",
    description: "Your own LifeHub address: forward any email to it and it becomes a task.",
    features: ["Your own forwarding address", "Works from any email app", "Lands in Tasks"] },
  { id: "life-para-team", hub: "life", name: "Para Team", tagline: "Join your teacher's team", category: "Premium", icon: "HeartHandshake", color: "#0f766e",
    target: { kind: "officeApp", id: "life-para-team", href: "#/pro?app=para" },
    description: "For paraprofessionals and 1:1 aides: join the team your teacher made, with the day's schedule, student notes and messages in one place.",
    features: ["Join with your teacher's code", "The day's schedule", "Notes and messages"] },
  // (Arise Math, History and Social left out, Nov 25, 2026.)
  // The Plugin Kit: 400 plugins drawn by shared tools (shared/pluginKit.ts).
  // The kit list "makeup-tests" is replaced by the Makeup tests plugin (its rows can be brought in from there).
  ...KIT_DEFS.filter((d) => d.id !== "makeup-tests").map(kitPlugin),
];

/** The plugins one person sees in one hub. */
// ── The same app in the other hub ────────────────────────────────────────────
// Most apps aren't really about teaching or about home — a water log, a packing checklist, a file
// hand-off — so keeping each one locked to the hub it was written for meant a teacher couldn't use
// a LifeHub app and a parent couldn't use a WorkHub one. Anything whose screen can be drawn in
// either hub is now offered in both, marked with the hub it was designed around.
//
// What can't cross is structural, not a policy: a "tab" is a WorkHub screen and a "section" is a
// LifeHub screen, and neither hub has the other's. Everything else here is self-contained.
const other = (hub: PluginHub): PluginHub => (hub === "work" ? "life" : "work");

/** A Kit plugin offered in the hub it wasn't written for. Both hubs run a Kit plugin the same way
 *  (a "kit" target, opened from the store and the menu), so every one of the 400 crosses over.
 *  A LifeHub kit is natively a menu section; in WorkHub it becomes a kit, and vice versa. */
const crossKitPlugin = (d: KitDef): Plugin => ({
  id: `${other(d.hub)}-kit-${d.id}`, hub: other(d.hub), name: d.name, tagline: d.tagline, description: d.description,
  features: d.features, category: d.category, icon: d.icon, color: d.color,
  target: { kind: "kit", id: d.id }, recommendedFor: d.hub,
});

/** The file and sheet apps, built for LifeHub, offered in WorkHub too: nothing in them is about
 *  home rather than school, and a teacher wanting a PDF on hand or a sheet of numbers is the same
 *  person with the same need. Each keeps its own id so an install in one hub is its own install. */
const CROSS_APPS: readonly Plugin[] = PLUGINS
  .filter((p) => p.hub === "life" && (p.target.kind === "driveApp" || p.target.kind === "dropApp" || p.target.kind === "sheetsApp"))
  .map((p) => ({ ...p, id: `work-${p.id.replace(/^life-/, "")}`, hub: "work" as const, recommendedFor: "life" as const }));

/** News, Today in history, What's trending and Dictionary in WorkHub too (the owner, Dec 16, 2026: every hub). They
 *  open inside WorkHub (#/pro?app=news…, components/teacher-hub/WorkReadsApp.tsx) and keep WorkHub's own topics,
 *  saved reads and words (workspace.reads); News alerts are in WorkHub's Notifications. */
const CROSS_READS: readonly Plugin[] = PLUGINS
  .filter((p) => /^life-(news|history|trending|dictionary)$/.test(p.id))
  .map((p) => { const app = p.id.slice(5); return { ...p, id: `work-${app}`, hub: "work" as const, recommendedFor: "life" as const, target: { kind: "officeApp" as const, id: `work-${app}`, href: `#/pro?app=${app}` } }; });

// LifeHub already has its own full Link page, so the WorkHub one isn't mirrored back.
const CROSS_PLUGINS: readonly Plugin[] = [...KIT_DEFS.filter((d) => d.id !== "link-page").map(crossKitPlugin), ...CROSS_APPS, ...CROSS_READS];

/** Everything on offer anywhere: built-for-this-hub plus crossed-over. A function, not a const, so
 *  the lookups defined above can call it without depending on declaration order. */
const allPlugins = (): readonly Plugin[] => [...PLUGINS, ...CROSS_PLUGINS];

/** The Plugin Store shows one app for one job (October 2026): where several did the same thing, the
 *  one kept is named for what it does (a "Calorie counter", not "Food & fitness" or "Apple Health"),
 *  and the others leave the gallery. Anyone who added one of them still has it; nothing is deleted. */
export const GALLERY_MERGES: { keep: string; name?: string; tagline?: string; drop: string[] }[] = [
  { keep: "Food & fitness", name: "Calorie counter", tagline: "Calories, food, water, exercise and Apple Health steps", drop: ["Food Journal", "Apple Health", "Weight & Measurements", "Health Calculators"] },
  { keep: "Step counter", name: "Steps & activity", drop: ["Steps & Activity"] },
  { keep: "Water tracker", drop: ["Water Goal Tracker"] },
  { keep: "Coffee counter", name: "Caffeine counter", drop: ["Caffeine Counter"] },
  { keep: "Mood", name: "Mood tracker", drop: ["Mood Tracker", "Energy level", "Stress level"] },
  { keep: "Gratitude", drop: ["Gratitude Journal"] },
  { keep: "Journal", drop: ["Daily Journal", "Journal prompts"] },
  { keep: "Habits", name: "Habit tracker", drop: ["Habit Tracker", "Healthy habit ideas"] },
  { keep: "Meditate", name: "Meditation & breathing", drop: ["Meditation Timer", "Guided Breathing", "Breathing exercises", "Mindful minutes", "Mindful moments"] },
  { keep: "Goals", drop: ["Goals & Key Results"] },
  { keep: "Pills", name: "Medications", tagline: "Pill and vitamin reminders, prescriptions and refills", drop: ["Medication Schedule", "Prescriptions", "Medicine cabinet"] },
  { keep: "Doctors & dentists", drop: ["Doctor Visits"] },
  { keep: "Medical info", drop: ["Medical ID Card"] },
  { keep: "Workout log", tagline: "Workouts, runs, rides, swims, sets and bests", drop: ["Running miles", "Bike miles", "Swim laps", "Strength Log", "Run & Ride Log", "Plank timer log", "Push-up challenge"] },
  { keep: "Yoga", drop: ["Yoga Flow"] },
  { keep: "Stretching", drop: ["Stretch Routines", "Stretch breaks"] },
  { keep: "Sleep", tagline: "Fall asleep tonight, a sleep log and a bedtime calculator", drop: ["Sleep Tracker", "Bedtime calculator", "In bed on time", "Better sleep tips"] },
  { keep: "Car care", drop: ["Car care tips"] },
  { keep: "Chores", drop: ["Chores done", "Chore trades"] },
  { keep: "Recipes", drop: ["Recipes to try", "Family recipes to save", "Meal planner"] },
  { keep: "Focus timer", drop: ["Pomodoro Focus"] },
  { keep: "Reading list", drop: ["Reading Log", "Pages read", "Reading minutes"] },
  { keep: "Budget & bills", drop: ["Bill due dates", "Daily spending", "Utility bills"] },
  { keep: "Kindness challenge", drop: ["Kindness Quest", "Kind acts"] },
  { keep: "World clock", drop: ["World Clock & Meeting Planner"] },
  { keep: "Screen time", drop: ["Screen Break Timer"] },
  { keep: "Tip & split", drop: ["Bill Splitter"] },
  { keep: "Countdowns", drop: ["Event Countdowns"] },
  { keep: "Self-care ideas", drop: ["Self-Care Bingo"] },
  { keep: "Daily affirmations", drop: ["Affirmation Cards"] },
  { keep: "Icebreakers", drop: ["Icebreaker Questions"] },
  { keep: "Math facts", drop: ["Math Facts Practice"] },
  { keep: "Specific praise", drop: ["Specific praise phrases"] },
  // Replaced by the walkthrough that opens the first time the app is used (and from the ⋯ menu).
  { keep: "", drop: ["Getting started"] },
];
const DROPPED = new Set(GALLERY_MERGES.flatMap((m) => m.drop));
const RENAMED = new Map<string, { name?: string; tagline?: string }>(GALLERY_MERGES.filter((m) => m.keep && (m.name || m.tagline)).map((m) => [m.keep, m]));
// Names that say what each plugin is (the owner, Dec 29, 2026: the names "may be difficult for people to know what it
// is"). Code-named games are called by the game they are; vague one-word names say what they do.
// The plain names (shared/plainNames.ts), used by the Plugin Store and by every hub's own menus.

for (const [old, v] of Object.entries(CLEAR_NAMES) as [string, { name: string; tagline?: string }][]) if (!RENAMED.has(old)) RENAMED.set(old, v);
// In the gallery, Health & Fitness is the bundle of its tracker plugins (Water, Sleep, Food Diary, Workouts…) (Nov 29, 2026); in the menu it keeps its name.
RENAMED.set("Arise Health & Fitness", { name: "Arise Health and Fitness plugin bundle" });
/** The gallery's name for an app (after the merges above). */
export const galleryName = (name: string) => RENAMED.get(name)?.name || name;

/** WorkHub categories made for teachers. People who didn't sign up as a teacher see them together,
 *  last, under "For teachers", so nothing assumes they teach. */
export const TEACHER_CATEGORIES = ["Students & IEPs", "Classroom", "Families", "Teaching tools", "Ideas", "Arise apps"];
const TEACHER_CHECKLIST = /\b(IEP|504|teach|teacher|student|class|classroom|school|sub\b|grading|report card|parent-teacher|field (day|trip)|picture day|open house|state test|test prep|science fair|fire drill|reevaluation|transition planning|observation|unit|graduation|winter break|end of year|back-to-school|first day|first month|monday ready|friday wrap)/i;

// ── Premium and Mini ─────────────────────────────────────────────────────────
// The gallery shows two kinds of plugin apart (November 2026):
//  - Premium: a full app of its own: Docs, Sheets, Slides, Drive, Drop, Notes, Cooked, Personal Training,
//    Podster, Arise Notes, Standby, Sleep Studio, Para Team and the Arise learning apps.
//  - Mini: one small job each, like a final grade calculator, gift dates and ideas, or a chore chart.
// Each sits on one shelf. The catalog's own categories grew over time (a Premium · School tool, a
// "Families" kit, a "Tools" widget); shelves fold them into one short list per kind, so nothing is
// left off every shelf and nothing sits on two.

/** "game": Arise Arcade's games (Dec 16, 2026), each its own plugin, in the store's Arcade section. */
export type PluginTier = "premium" | "mini" | "game";

/** Office apps that are full apps (the rest of the officeApp listings are Mini tools). */
const PREMIUM_OFFICE = /-(office-(doc|sheet|slides|design)|arise-notes|notetaker|atmosphere|kindle|sleep-studio|para-team|buddy|sign|sites|mail|bank|memories|local|family-photos|arcade|reader|plugin-maker|forms|pdf|scan|readlater|bookings|quit|crm|pages|pro-potty|goals-(?:yearly|savings|habits|reading|fitness|okrs|milestones|bucket|deadlines|wheel))$/;

/** Arise's own full apps that live in the hub menus: premium, like the others (the owner, Dec 1, 2026). Arise
 *  Intelligence, Money (the Money app), Arise Wiki, Arise Screen, Fidget Spinners and Wartime too (Dec 2, 2026), and
 *  Life Score (Dec 8, 2026), and Family Safety (Dec 11, 2026), Accountability and Chores (Dec 13, 2026), and Sports, Weather,
 *  Study, Bible and Arise Video (the owner, Dec 16, 2026: "all of the last plugins need to be listed under premium"). */
const PREMIUM_ARISE = /^(work|life)-(quizzes|teamchat|assistant|moneyhub|wiki|screen|spinners|wartime|ww1|civilwar|koreanwar|vietnamwar|lifescore|safety|accountability|chores|recipes|sports|weather|study|bible|kit-video-editor)$/;
/** Water, Period Tracker, Sleep Score and Medicine (pill reminders): premium plugins (the owner, Dec 13, 2026). */
export const PREMIUM_FIT = /^life-fit-(water|period|sleep|meds)$/;
/** News, Today in history, What's trending and Dictionary: premium plugins, on a "Daily reads" shelf (the owner, Dec 15, 2026). */
export const PREMIUM_READS = /^(life|work)-(news|history|trending|dictionary)$/;

export function pluginTier(p: Plugin): PluginTier {
  if (p.category === GAMES_CATEGORY && gameOfPlugin(p.id)) return "game";
  const k = p.target.kind;
  if (PREMIUM_ARISE.test(p.id) || PREMIUM_FIT.test(p.id) || PREMIUM_READS.test(p.id)) return "premium";
  if (k === "sheetsApp" || k === "driveApp" || k === "dropApp" || k === "notesApp" || k === "app") return "premium";
  if (k === "officeApp" && PREMIUM_OFFICE.test(p.id)) return "premium";
  if (p.category === "Super apps" || k === "tips") return "premium";
  return "mini";
}

export const PREMIUM_SHELVES: readonly string[] = ["Super apps", HISTORY_CATEGORY, "Goals", "WorkHub Essentials", "Health trackers", "Daily reads", "Sleep & Standby", "Learning apps"];
export const MINI_SHELVES: Record<PluginHub, readonly string[]> = {
  work: ["Teaching", "School & study", "Work & planning", "Everyday tools", "Checklists", "Health & wellness", "Family", "Kitchen", "Money & home", "Fun & inspiration", "Connections", "For teachers"],
  life: ["Family", "Everyday tools", "Connections", "Health & wellness", "Kitchen", "Money & home", "School & study", "Work & planning", "Checklists", "Fun & inspiration", "Teaching"],
};

/** The single-purpose AI tools, by task, to the shelf for what they make. */
const AI_TOOL_SHELF: Readonly<Record<string, string>> = {
  "email-rewrite": "Work & planning", "resume-bullets": "Work & planning", "cover-letter": "Work & planning", brainstorm: "Work & planning", newsletter: "Work & planning",
  "meeting-agenda": "Work & planning", "meeting-summary": "Work & planning", rubric: "Teaching",
  "study-guide": "School & study", mnemonic: "School & study", flashcards: "School & study", quiz: "School & study", "essay-outline": "School & study", vocab: "School & study",
  "meal-plan": "Kitchen", "gift-ideas": "Family", "party-plan": "Family",
  "workout-plan": "Health & wellness", "journal-reflect": "Health & wellness", "thought-reframe": "Health & wellness",
};
const CATEGORY_SHELF: Readonly<Record<string, string>> = {
  "Health & wellness": "Health & wellness", Wellness: "Health & wellness", "Premium · Health": "Health & wellness", "Premium · Fitness": "Health & wellness", "Premium · Mind": "Health & wellness",
  "Premium · Work": "Work & planning", "Premium · Meetings": "Work & planning", Planning: "Work & planning",
  "Premium · School": "School & study", "Premium · Teaching": "Teaching", "Premium · Money & home": "Money & home", "Premium · Create": "Fun & inspiration",
  "Students & IEPs": "Teaching", Classroom: "Teaching", "Teaching tools": "Teaching", Families: "Teaching", Ideas: "Teaching",
  Family: "Family", Kitchen: "Kitchen", "Money & home": "Money & home", Everyday: "Everyday tools", Tools: "Everyday tools", Checklists: "Checklists",
  Fun: "Fun & inspiration", Inspiration: "Fun & inspiration", Discover: "Fun & inspiration", Connections: "Connections", "For teachers": "For teachers",
};

/** The shelf a plugin sits on (its category as the hub shows it, so "For teachers" stays together). */
export function pluginShelf(p: Plugin): string {
  const game = p.category === GAMES_CATEGORY ? gameOfPlugin(p.id) : null;
  if (game) return GAME_SHELF[game.category].title;
  if (pluginTier(p) === "premium") {
    if (p.target.kind === "tips") return "Super apps";
    if (p.target.kind === "app" || /-buddy$/.test(p.id)) return "Learning apps";
    if (/-(atmosphere|sleep-studio|kindle)$/.test(p.id)) return "Sleep & Standby";
    if (PREMIUM_FIT.test(p.id) || /-pro-potty$/.test(p.id)) return "Health trackers";
    if (PREMIUM_READS.test(p.id)) return "Daily reads";
    // The History plugins: a shelf of their own, and their own section in the store (components/plugin-store).
    if (p.category === HISTORY_CATEGORY) return HISTORY_CATEGORY;
    if (/-goals-[a-z]+$/.test(p.id)) return "Goals";
    if (p.category === "Super apps" || /-(arise-notes|notetaker|para-team|memories|local|family-photos|arcade|reader|plugin-maker|forms|pdf|scan|readlater|bookings|quit|crm|pages)$/.test(p.id) || PREMIUM_ARISE.test(p.id)) return "Super apps";
    return "WorkHub Essentials";
  }
  if (p.category === "For teachers") return "For teachers";
  const k = p.target.kind;
  if (k === "brief" || k === "widget" || k === "assistant" || k === "assistantPro") return "Everyday tools";
  const ai = /^(?:work|life)-ai-(.+)$/.exec(p.id);
  if (ai && AI_TOOL_SHELF[ai[1]]) return AI_TOOL_SHELF[ai[1]];
  return CATEGORY_SHELF[p.category] ?? "Everyday tools";
}

/** Health & fitness plugins are not offered any more (Cooked and Personal Training cover fitness and food): the whole
 *  "Health & wellness" shelf, Apple Health and the Health & fitness starter set. */
/** Potty Training stays: a premium plugin for the family, with its own widget (the owner, Jan 2, 2027). */
export const isHealthPlugin = (p: Pick<Plugin, "id" | "category">) =>
  (["Health & wellness", "Premium · Fitness", "Premium · Health"].includes(p.category) && !/-pro-potty$/.test(p.id))
  || /^(life|work)-(apple-health|template-health|ai-workout-plan|ai-meal-plan)$/.test(p.id);

/** Plugins no longer offered: a bundle whose pages are now each their own Mini plugin. */
// Arise Feed is a theme now (shared/appThemes.ts "feed"), not a plugin; anyone who had added it can still remove it.
// "life-cooked" (the all-in-one Health & Fitness app) isn't offered any more: each tracker is its own plugin and the
// Health & Fitness pack in Bundles & packs adds them all (Nov 29, 2026). Anyone who had it keeps every tracker.
// "life-sheets" (the simple Sheets) isn't offered any more: Arise Sheets does all it did and more, and two Sheets
// side by side was confusing (Dec 2, 2026). Anyone with sheets saved in it keeps it in the menu (AriseTodo.tsx).
// Removed by the owner (Dec 2, 2026): Makeup tests (Missing and Make up Work Plans covers it), Missing work & retakes (its
// Academic Recovery referral form moved to Arise Quizzes), LifeHub Notes (the same as Notes) and Quiz Maker / Quiz Builder
// (Arise Quizzes makes quizzes and forms). Their tabs are hidden too, even for admins (RETIRED_TABS, shared/teacherHub.ts).
export const RETIRED_IDS = new Set<string>(["life-lifescore", "work-sheets", "life-office-home", "work-office-home", "life-feed", "life-cooked", "life-sheets", "work-makeups", "work-retakes", "work-lifehub-notes", "work-ai-quiz", "life-ai-quiz", "work-pro-quiz-maker", "life-pro-quiz-maker", "work-arise-notes", "life-arise-notes", "work-email", "work-gmail", "work-email-forwarding",
  // Arise Arcade as one plugin (Dec 15, 2026), now each game is its own (Dec 16): shown only under Added, to remove.
  "life-arcade", "work-arcade"]);
// The old Email plugin and the forwarding that fed it went once Arise Mail took their place (the owner, Dec 5, 2026).
// Arise Notes was replaced by Arise Docs (the owner, Dec 2, 2026): gone from the store and every hub's menu.
/** Connections (Dec 2, 2026): Google, calendars, email, Apple Reminders, Apple Health. They aren't plugins in the
 *  menu or the Plugin Store's lists: they have their own Connections section (the store's Connections tab, and
 *  ⋯ / You → Connections). Arise Messenger is filed under Connections too, but it's a Premium plugin. */
export const isConnection = (p: Pick<Plugin, "category" | "id"> & { tier?: string }) => p.category === "Connections" && p.tier !== "premium" && !/teamchat/.test(p.id);
/** Bundles whose pages show in the gallery on their own (their bundle is retired above). */
const RELEASED_BUNDLES = new Set<string>([]);

/** Every plugin this hub can add: the ones built for it, then the ones built for the other hub that
 *  work here all the same (marked `recommendedFor`). The Arise learning apps are only for teachers and
 *  parents who came from Arise Reader (`arise`). Each comes with its tier and shelf. Retired plugins
 *  are left out unless `includeRetired` (the gallery's Added list, so they can still be removed). */
// FamilyHub's gallery: only plugins that make sense to share with the people in it (a family calendar, chores,
// groceries, trips, games, checklists). Work and school tools, private things (a journal, mood, bank accounts,
// passwords) and one-person apps (a résumé, a cover letter, workouts) stay in LifeHub and WorkHub.
const FAMILY_NOT_CATEGORIES = new Set(["Students & IEPs", "Classroom", "Ideas", "Planning", "Teaching tools", "Wellness", "Families", "Business", "Pros & services", "Trades & field", "Health care", "Creators & media", "Premium · Work", "Premium · Meetings", "Premium · School", "Premium · Mind", "Inspiration"]);
const FAMILY_NOT_IDS = new Set([
  // one person's own
  "life-cooked", ...FIT_PLUGINS.map((f) => f.id),
  "life-dailyhub", "life-focushub", "life-links", "life-feed", "life-lifescore", "life-mindset", "life-relationships", "life-accountability",
  "life-work-notes", "life-para-team", "life-cookedpt", "life-podster", "life-buddy", "life-workhub-calendar", "life-email-forward",
  "life-ai-email-rewrite", "life-ai-resume-bullets", "life-ai-cover-letter", "life-ai-brainstorm", "life-ai-rubric", "life-ai-newsletter",
  "life-ai-study-guide", "life-ai-mnemonic", "life-kit-job-interview", "life-kit-teaching-interview",
  // private money and accounts
  "life-kit-passwords-hint", "life-kit-credit-cards", "life-kit-bank-accounts", "life-kit-debts",
]);
/** Whether a LifeHub plugin makes sense in FamilyHub, shared by everyone in it. */
/** In FamilyHub even though their category isn't (every hub, every time: the owner, Dec 31, 2026). */
const FAMILY_YES_IDS = new Set(["life-drake"]);
export function familyShareable(p: Plugin): boolean {
  if (p.hub === "life" && FAMILY_YES_IDS.has(p.id)) return true;
  if (p.hub !== "life" || FAMILY_NOT_IDS.has(p.id) || FAMILY_NOT_CATEGORIES.has(p.category)) return false;
  if (p.id.startsWith("life-kit-") && KIT_WORK_INDEX.includes(p.id.slice(9))) return false; // work and school kits
  if (isHealthPlugin(p)) return false; // one person's health
  return !/\b(journal|diary|mood|weight|period|cycle|therapy|résumé|resume|cover letter|password)\b/i.test(`${p.name} ${p.tagline}`) || /kids'? journal/i.test(p.name);
}

export function pluginsFor(hub: PluginHub, opts: { teacher: boolean; arise?: boolean; includeRetired?: boolean }): Plugin[] {
  const arise = opts.arise ?? opts.teacher;
  const bundled = (p: Plugin) => hub === "life" && p.target.kind === "section" && BUNDLE_PARENT.has(p.target.section) && !RELEASED_BUNDLES.has(BUNDLE_PARENT.get(p.target.section)!);
  const mine = (p: Plugin) => p.hub === hub && (!p.teacherOnly || opts.teacher) && !DROPPED.has(p.name) && !isHealthPlugin(p) && !bundled(p) && (p.category !== "Arise apps" || arise)
    && (opts.includeRetired || !RETIRED_IDS.has(p.id));
  const shown = (p: Plugin): Plugin => {
    const m = RENAMED.get(p.name);
    let out = m ? { ...p, name: m.name || p.name, tagline: m.tagline || p.tagline } : p;
    if (hub === "work" && !opts.teacher && (TEACHER_CATEGORIES.includes(out.category) || (out.category === "Checklists" && TEACHER_CHECKLIST.test(out.name)) || out.category === "Planning" && /lesson|PLC|PD hours|duty|testing|para|committee|observation|room & cart/i.test(out.name)))
      out = { ...out, category: "For teachers" };
    // A plugin shown as-is keeps its own object (tier and shelf are set on it once, below), so code
    // that finds a plugin in this list by identity still does.
    return out === p ? out : { ...out, shelf: pluginShelf(out) };
  };
  return [...PLUGINS.filter(mine), ...CROSS_PLUGINS.filter(mine)].map(shown);
}
// Each plugin's tier and shelf, worked out once.
for (const p of allPlugins()) {
  const m = p as { -readonly [K in keyof Plugin]: Plugin[K] };
  m.tier = pluginTier(p); m.shelf = pluginShelf(p);
  if (RETIRED_IDS.has(p.id)) { m.retired = true; m.featured = false; }
}

/** A plugin by Arise from the server (shared/webPlugins.ts) as a store plugin: on its own tier and shelf like the rest,
 *  so it's found, added, counted and removed the same way (the owner, Dec 29, 2026). */
export const webPluginId = (hub: PluginHub, id: string) => `${hub}-web-${id}`;
export function webPluginAsPlugin(a: MiniApp, hub: PluginHub): Plugin {
  const premium = a.tier === "premium" && PREMIUM_SHELVES.includes(a.shelf);
  const shelf = premium ? a.shelf : MINI_SHELVES[hub].includes(a.shelf) ? a.shelf : "Everyday tools";
  return { id: webPluginId(hub, a.id), hub, name: a.name, tagline: a.tagline, description: a.description, features: a.features.length ? a.features : [a.tagline],
    category: premium ? "Premium" : a.category, icon: a.icon, color: a.color, target: { kind: "webPlugin", id: a.id }, tier: premium ? "premium" : "mini", shelf };
}

/** Looks a plugin up by id across both the built-for-this-hub list and the crossed-over ones. */
export function pluginById(hub: PluginHub, id: string): Plugin | undefined {
  return allPlugins().find((p) => p.hub === hub && p.id === id);
}

/** A Notes-app plugin (see shared/notesApp.ts) by its App Store id, in the given hub. */
export function notesAppPlugin(hub: PluginHub, id: string): Plugin | undefined {
  return allPlugins().find((p) => p.hub === hub && p.id === id && p.target.kind === "notesApp");
}

/** A Sheets-app plugin (see shared/sheetsApp.ts) by its App Store id, in the given hub. */
export function sheetsAppPlugin(hub: PluginHub, id: string): Plugin | undefined {
  return allPlugins().find((p) => p.hub === hub && p.id === id && p.target.kind === "sheetsApp");
}
/** An installed Arise WorkHub Essentials or AI tool, stored in the same synchronized plugin-id list. */
/** Docs, Slides, Sheets and Designs, each its own plugin since Dec 11, 2026 (they were one, "WorkHub Essentials"). */
export const ESSENTIALS_KINDS = ["doc", "slides", "sheet", "design"] as const;
export const essentialsIds = (hub: PluginHub) => ESSENTIALS_KINDS.map((k) => `${hub}-office-${k}`);
/** A hub's added Office apps with the old all-in-one WorkHub Essentials swapped for the four (null: nothing to do). */
export function splitEssentials(hub: PluginHub, ids: string[] | undefined): string[] | null {
  const old = `${hub}-office-home`;
  if (!ids?.includes(old)) return null;
  return [...new Set(ids.flatMap((id) => (id === old ? essentialsIds(hub) : [id])))];
}

export function officeAppPlugin(hub: PluginHub, id: string): Plugin | undefined {
  return allPlugins().find((p) => p.hub === hub && p.id === id && p.target.kind === "officeApp");
}

/** The Drive-app plugin (see shared/driveApp.ts) in the given hub, if that hub offers one. */
export function driveAppPlugin(hub: PluginHub): Plugin | undefined {
  return allPlugins().find((p) => p.hub === hub && p.target.kind === "driveApp");
}

/** The Drop-app plugin (see shared/dropApp.ts) in the given hub, if that hub offers one. */
export function dropAppPlugin(hub: PluginHub): Plugin | undefined {
  return allPlugins().find((p) => p.hub === hub && p.target.kind === "dropApp");
}

/** Plugins that can be added and removed from the store (the rest open somewhere instead). */
export const isAddable = (p: Plugin) => p.target.kind === "brief" || p.target.kind === "tips" || p.target.kind === "fitPart" || p.target.kind === "tab" || p.target.kind === "section" || p.target.kind === "layer" || p.target.kind === "widget" || p.target.kind === "assistant" || p.target.kind === "kit" || p.target.kind === "notesApp" || p.target.kind === "sheetsApp" || p.target.kind === "officeApp" || p.target.kind === "driveApp" || p.target.kind === "dropApp";

/** Where a plugin opens in its hub: a WorkHub tab or a LifeHub section. null for an Arise app. */
export function pluginOpens(p: Plugin): { tab: HubTab } | { section: FamilySection } | null {
  const t = p.target;
  if (t.kind === "tab") return { tab: t.tab };
  if (t.kind === "section") return { section: t.section };
  if (t.kind === "layer" || t.kind === "widget") return { section: t.opens };
  if (t.kind === "connection") return t.needs;
  // A Health & Fitness tracker is its own app, opened by the hub (AriseTodo.tsx "fit:<id>"), not a page of one.
  if (t.kind === "fitPart") return null;
  return null;
}

// ── WorkHub ────────────────────────────────────────────────────────────────

/** Is this WorkHub plugin on? A tab is on unless it was switched off. */
export function workInstalled(p: Plugin, visibleTabs: Partial<Record<HubTab, boolean>>, kitInstalled?: readonly string[], assistant?: boolean, widgets?: boolean, notesInstalled?: readonly string[], briefOff?: boolean, sheetsInstalled?: readonly string[], driveInstalled?: boolean, dropInstalled?: boolean, tipsOff?: boolean): boolean {
  const t = p.target;
  if (t.kind === "tips") return !tipsOff;
  // The brief is on until it is taken off, so replacing the old header button with an app did not
  // quietly remove it from everyone who had been using it.
  if (t.kind === "brief") return !briefOff;
  if (t.kind === "widget") return t.widget === "board" && !!widgets;
  if (t.kind === "assistant") return !!assistant;
  if (t.kind === "kit") return !!kitInstalled?.includes(t.id);
  if (t.kind === "notesApp") return !!notesInstalled?.includes(t.id);
  // Sheets, Drive and Drop were built for LifeHub and are offered here too (see CROSS_APPS).
  if (t.kind === "sheetsApp" || t.kind === "officeApp") return !!sheetsInstalled?.includes(t.id);
  if (t.kind === "driveApp") return !!driveInstalled;
  if (t.kind === "dropApp") return !!dropInstalled;
  // An App Store screen counts as added only once it is on; the built-in four always are.
  if (t.kind === "tab") return isTabOn(t.tab, visibleTabs);
  if (t.kind === "connection" && "tab" in t.needs) return isTabOn(t.needs.tab, visibleTabs);
  return false;
}

/** WorkHub's added Plugin Kit plugins with this one added or removed. */
/** Add or remove a Kit plugin in a hub's kit list. Both hubs keep one (workspace.kitInstalled,
 *  family.kitInstalled), since Kit plugins cross between them. */
export function setKitInstalled(list: readonly string[] | undefined, p: Plugin, on: boolean): string[] {
  const cur = Array.isArray(list) ? list.filter((x) => typeof x === "string") : [];
  if (p.target.kind !== "kit") return cur;
  const id = p.target.id;
  return on ? (cur.includes(id) ? cur : [...cur, id]) : cur.filter((x) => x !== id);
}
/** Add or remove a Sheets-app install in a WorkHub workspace's list (same shape as the Notes one). */
export function setWorkSheetsApp(list: readonly string[] | undefined, p: Plugin, on: boolean): string[] {
  const cur = Array.isArray(list) ? list.filter((x) => typeof x === "string") : [];
  if (p.target.kind !== "sheetsApp" && p.target.kind !== "officeApp") return cur;
  const id = p.target.id;
  return on ? (cur.includes(id) ? cur : [...cur, id]) : cur.filter((x) => x !== id);
}
/** @deprecated Use setKitInstalled — kept so existing WorkHub call sites keep working. */
export function setWorkKit(list: readonly string[] | undefined, p: Plugin, on: boolean): string[] {
  const cur = Array.isArray(list) ? list.filter((x) => typeof x === "string") : [];
  if (p.target.kind !== "kit") return cur;
  const id = p.target.id;
  return on ? (cur.includes(id) ? cur : [...cur, id]) : cur.filter((x) => x !== id);
}

/** WorkHub's added Notes-app installs with this one added or removed. Removing keeps its saved notes:
 *  adding it back brings them right back, the same as any other plugin. */
export function setWorkNotesApp(list: readonly string[] | undefined, p: Plugin, on: boolean): string[] {
  const cur = Array.isArray(list) ? list.filter((x) => typeof x === "string") : [];
  if (p.target.kind !== "notesApp") return cur;
  const id = p.target.id;
  return on ? (cur.includes(id) ? cur : [...cur, id]) : cur.filter((x) => x !== id);
}

/** The WorkHub's tab switches with this plugin added or removed. Nothing else changes. */
export function setWorkPlugin<V extends Partial<Record<HubTab, boolean>>>(visibleTabs: V, p: Plugin, on: boolean): V {
  if (p.target.kind !== "tab") return visibleTabs;
  return { ...visibleTabs, [p.target.tab]: on };
}

// ── LifeHub ────────────────────────────────────────────────────────────────

/** Is this LifeHub plugin on? A section is on unless it was switched off. */
export function lifeInstalled(p: Plugin, family: Pick<Family, "sections" | "layers"> & Partial<Pick<Family, "widgets" | "driveInstalled" | "dropInstalled" | "briefOff" | "kitInstalled" | "tipsOff">>, notesInstalled?: readonly string[], sheetsInstalled?: readonly string[]): boolean {
  const t = p.target;
  if (t.kind === "tips") return !family.tipsOff;
  const sectionOn = (s: FamilySection) => isOn(s, family);
  if (t.kind === "brief") return !family.briefOff;
  if (t.kind === "section") return sectionOn(t.section);
  if (t.kind === "layer") return !!family.layers?.[t.layer];
  if (t.kind === "widget") return !!family.widgets?.[t.widget];
  if (t.kind === "assistant") return !!(family.widgets as { chat?: boolean } | undefined)?.chat;
  // A Kit plugin from WorkHub's shelf, added here. LifeHub's own kits are sections instead.
  if (t.kind === "kit") return !!family.kitInstalled?.includes(t.id);
  if (t.kind === "webPlugin") return !!(family as { webInstalled?: string[] }).webInstalled?.includes(t.id);
  if (t.kind === "fitPart") return !!(family as { fitInstalled?: string[] }).fitInstalled?.includes(p.id);
  if (t.kind === "notesApp") return !!notesInstalled?.includes(t.id);
  if (t.kind === "sheetsApp" || t.kind === "officeApp") return !!sheetsInstalled?.includes(t.id);
  if (t.kind === "driveApp") return !!family.driveInstalled;
  if (t.kind === "dropApp") return !!family.dropInstalled;
  if (t.kind === "connection" && "section" in t.needs) return sectionOn(t.needs.section);
  return false;
}

/** The family with this plugin added or removed. Adding the WorkHub calendar also adds the Calendar section it shows in. */
export function setLifePlugin<F extends Pick<Family, "sections" | "layers"> & Partial<Pick<Family, "widgets" | "layout" | "driveInstalled" | "dropInstalled" | "briefOff" | "tipsOff">>>(family: F, p: Plugin, on: boolean): F {
  const t = p.target;
  if (t.kind === "tips") return { ...family, tipsOff: !on };
  if (t.kind === "brief") return { ...family, briefOff: !on };
  // The Widgets board is a part of Home: adding it shows that part, removing it hides it again.
  if (t.kind === "widget" && t.widget === "board") return { ...family, widgets: { ...(family.widgets ?? { stickies: false }), board: on }, layout: showSection(cleanLifeLayout(family.layout), "widgets", on) };
  if (t.kind === "widget") return { ...family, widgets: { ...(family.widgets ?? { stickies: false }), [t.widget]: on } };
  if (t.kind === "assistant") return { ...family, widgets: { ...(family.widgets ?? { stickies: false }), chat: on } };
  if (t.kind === "section") {
    const bundle = BUNDLE_BY_SECTION.get(t.section);
    // Removing a bundled plugin takes its pages off with it (their saved records stay, as with any plugin).
    if (bundle && !on) return { ...family, sections: { ...family.sections, ...Object.fromEntries(bundleMembers(bundle).map((m) => [m, false])), [t.section]: false } };
    return { ...family, sections: { ...family.sections, [t.section]: on } };
  }
  if (t.kind === "driveApp") return { ...family, driveInstalled: on };
  if (t.kind === "dropApp") return { ...family, dropInstalled: on };
  if (t.kind === "layer") {
    const next = { ...family, layers: { ...family.layers, [t.layer]: on } };
    return on ? { ...next, sections: { ...next.sections, [t.opens]: true } } : next;
  }
  return family;
}

/** LifeHub's added Sheets-app installs with this one added or removed. Removing keeps its saved sheets. */
export function setLifeSheetsApp(list: readonly string[] | undefined, p: Plugin, on: boolean): string[] {
  const cur = Array.isArray(list) ? list.filter((x) => typeof x === "string") : [];
  if (p.target.kind !== "sheetsApp" && p.target.kind !== "officeApp") return cur;
  const id = p.target.id;
  return on ? (cur.includes(id) ? cur : [...cur, id]) : cur.filter((x) => x !== id);
}

/** LifeHub's added Notes-app installs with this one added or removed. Removing keeps its saved notes. */
export function setLifeNotesApp(list: readonly string[] | undefined, p: Plugin, on: boolean): string[] {
  const cur = Array.isArray(list) ? list.filter((x) => typeof x === "string") : [];
  if (p.target.kind !== "notesApp") return cur;
  const id = p.target.id;
  return on ? (cur.includes(id) ? cur : [...cur, id]) : cur.filter((x) => x !== id);
}

/** A connection whose tab or section isn't added yet: the plugin to add first. */
export function connectionNeeds(p: Plugin): Plugin | null {
  const t = p.target;
  if (t.kind !== "connection") return null;
  return PLUGINS.find((q) => q.hub === p.hub && (
    ("tab" in t.needs && q.target.kind === "tab" && q.target.tab === t.needs.tab) ||
    ("section" in t.needs && q.target.kind === "section" && q.target.section === t.needs.section))) ?? null;
}

/** Words in a text, lowercased, for whole-word and word-start matching. */
const wordsOf = (t: string): string[] => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
/** "fitness" -> "fit", "workouts" -> "workout": so a plural or "-ness" still finds the plain word. */
const stem = (w: string): string => {
  if (w.length <= 4) return w;
  if (/(ness|ing)$/.test(w)) return w.replace(/(ness|ing)$/, "");
  // "boxes", "watches" -> "box", "watch"; "notes", "dates" -> "note", "date" (not "not", "dat").
  if (/(s|x|z|ch|sh)es$/.test(w)) return w.slice(0, -2);
  if (/[^s]s$/.test(w)) return w.slice(0, -1);
  return w;
};

/** Words people search with that aren't in the name: "period" finds Cycle, "podcast" finds Podster.
 *  Keyed by the id without its hub, so both hubs' copies get them. Scored just under the name. */
const SEARCH_ALIASES: Readonly<Record<string, string>> = {
  "fit-food": "calorie calories calorie counter diet nutrition macros", "fit-workouts": "gym lifting strength exercise", "fit-water": "hydration drink",
  cycle: "period menstrual", health: "food diet nutrition calories", pills: "medicine meds vitamins", podster: "podcast podcasts podster", audiobooks: "audiobook audiobooks books listen", music: "music songs", radio: "radio stations live", studypod: "study podster notes episode", arisesocial: "social posts photos stories friends feed share",
  bible: "bible scripture verse verses reading plan devotional devotion faith christian god jesus psalms gospel kjv prayer church",
  study: "study flashcards flash cards quizlet learn match test exam vocabulary terms definitions review cram",
  "kit-video-editor": "video editor edit videos capcut clips movie trim cut captions reel tiktok",
  weather: "weather forecast rain snow temperature",
  sports: "sports scores score live game games team teams football nfl basketball nba baseball mlb hockey nhl soccer mls premier league college schedule standings results fan",
  safety: "family safety location share sharing where find my family gps tracker map arrive arrival leave alert geofence driving driver report speed teen sos emergency panic",
  mindset: "mindset mind self help self-help motivation motivational quotes affirmations advice inspiration inspire bible verses stories dream board vision board goals journal reflection mental health growth confidence discipline anxiety calm tiktok feed",
  feed: "feed swipe tiktok reels scroll week everything cards arise feed", lifescore: "life score scores stats statistics dashboard wellbeing well-being happiness sleep stress screen time faith relationships health apple health watch steps calories heart rate hrv cancer prevention screening longevity self improvement", cooked: "fitness workout recipes meals coach calorie calories food diary diet nutrition macros water weight steps run running gym exercise health cooked health fitness", cookedpt: "personal trainer clients coach", "arise-notes": "transcribe transcription recording meeting", notetaker: "otter fireflies meeting meetings notes transcribe transcription transcript recorder recording minutes call calls summary action items",
  "office-doc": "document word writing", "office-sheet": "spreadsheet excel", sheets: "spreadsheet excel", "office-slides": "presentation powerpoint deck",
  forms: "form forms survey surveys typeform jotform google forms questionnaire poll rsvp sign up signup registration order form application feedback nps contact form",
  pdf: "pdf acrobat adobe edit pdf sign pdf merge combine split compress shrink fill form annotate highlight watermark page numbers pdf to jpg images to pdf",
  scan: "scan scanner scanning camscanner adobe scan genius scan document camera receipt receipts ocr text recognition paper photo to pdf",
  readlater: "read later pocket instapaper readwise articles bookmark bookmarks save for later reader reading list highlights highlight",
  bookings: "booking bookings calendly appointment appointments schedule scheduling book a time office hours conferences parent teacher conference meeting link availability",
  ...Object.fromEntries(GOAL_KINDS.map((k) => [`goals-${k}`, `goals goal ${GOAL_KIND_INFO[k].keywords}`])),
  prevention: "prevention preventive screening screenings cancer screening mammogram colonoscopy colon pap smear prostate psa lung ct dementia alzheimers memory brain heart disease diabetes blood pressure family history genetics brca apple health checkup checkups vaccines health risk studies research",
  drake: "famous quotes quote life lessons daily quote motivation motivational inspiration inspiring wisdom celebrity celebrities artists musicians rappers actors athletes sports founders owners business ceo entrepreneurs drake jay-z beyonce rihanna taylor swift nipsey denzel will smith oprah steve jobs jordan kobe serena lebron",
  crm: "crm sales pipeline deals deal leads lead customers clients contacts pipedrive hubspot salesforce monday zoho close forecast win rate revenue prospects follow up follow-ups",
  quit: "quit smoking stop smoking vaping vape quit vaping nicotine cigarettes cigarette pouches zyn dip chew tobacco smoke free craving cravings",
  drive: "files photos storage upload", memories: "photos pictures photo album albums vault family photos yearbook photo book prints on this day google photos icloud", "family-photos": "photos pictures pics share sharing family feed videos video grandparents grandma grandpa relatives album link guests post posts instagram facebook", drop: "airdrop share send files", atmosphere: "clock nightstand standby", kindle: "kindle e-reader eink e-ink fridge screen old kindle paperwhite wall display dashboard notes", "sleep-studio": "rain sleep sounds white noise",
  datehub: "birthday birthdays anniversary anniversaries gifts", moneyhub: "budget bills finance", kitchen: "meals recipes grocery cooking", listhub: "reading watchlist bucket",
  focushub: "pomodoro timer routine", inspire: "journal quotes gratitude", "para-team": "paraprofessional aide", "work-notes": "notes", "lifehub-notes": "notes",
};
const aliasOf = (p: Plugin) => SEARCH_ALIASES[p.id.replace(/^(work|life)-(?:kit-|pro-)?/, "")] || "";

/** How well one search word fits one plugin. 0 = no match. Name and category count far more than the small print. */
function wordScore(p: Plugin, w: string): number {
  const st = stem(w);
  const hit = (text: string, exact: number, start: number): number => {
    const ws = wordsOf(text);
    if (ws.some((x) => x === w || x === st)) return exact;
    if (ws.some((x) => x.startsWith(w) || (st.length >= 3 && x.startsWith(st)))) return start;
    return 0;
  };
  return Math.max(
    hit(p.name, 100, 80),
    hit(p.category, 70, 60),
    hit(p.shelf || "", 70, 60),
    hit(aliasOf(p), 90, 70),
    hit(p.tagline, 40, 30),
    ...p.features.map((f) => hit(f, 12, 8)),
    hit(p.description, 4, 3),
  );
}

/**
 * Search by name, category, tagline and features, best match first. Words match the start of a word, never the
 * middle of one ("fit" finds Fitness, not "benefit"). Every word must match. The fine print (features and the
 * long description) only fills in when nothing matches by name, category or tagline, so "fitness" shows the
 * fitness apps rather than everything that mentions it once.
 */
export function searchPlugins(list: readonly Plugin[], query: string): Plugin[] {
  // Punctuation and "&" aren't words: "gift & dates" is "gift dates", "grade-calculator" is "grade calculator".
  const words = wordsOf(query);
  if (!words.length) return [...list];
  const phrase = words.join(" ");
  const scored = list.map((p, i) => {
    const each = words.map((w) => wordScore(p, w));
    // The whole query as the start of the name, or as a run of its words, comes first: "final grade"
    // puts Final Grade Calculator above everything that mentions grades.
    const name = wordsOf(p.name).join(" ");
    const bonus = name === phrase ? 400 : name.startsWith(phrase) ? 300 : ` ${name}`.includes(` ${phrase}`) ? 200 : 0;
    return { p, i, ok: each.every((n) => n > 0), score: each.reduce((a, n) => a + n, 0) + bonus, strong: each.every((n) => n >= 30) };
  }).filter((r) => r.ok);
  const strong = scored.filter((r) => r.strong);
  return (strong.length ? strong : scored).sort((x, y) => y.score - x.score || x.i - y.i).map((r) => r.p);
}

/** The session-storage key that opens the store when a hub loads (used to switch hubs from inside the store). */
export const OPEN_STORE_KEY = "arise_plugin_store";

// ── Plugin packs ─────────────────────────────────────────────────────────────
// A ready-made set of App Store plugins for one kind of person or job (Teacher essentials, Family,
// Couples...), shown as "Packs" at the top of the Plugin Store. Adding a pack adds every plugin in it,
// each exactly as if added on its own: nothing new is created to hold them, removing any one of them
// afterward works the same as always, and a plugin can be in more than one pack. (Called hub templates
// until Nov 23, 2026, when the three LifeHub ones were rebuilt: most of their plugins had since been
// folded into Money, Home & Car and Kitchen, and health plugins are no longer offered.)

export type HubTemplate = {
  id: string;
  hub: PluginHub;
  name: string;
  tagline: string;
  description: string;
  icon: string;
  color: string;
  /** The plugin ids this pack adds, in the order they'll show on its detail page. */
  plugins: readonly string[];
  /** Only teachers (and admins) see it. */
  teacherOnly?: boolean;
  /** A bundle for one line of work ("Bundles by job"), shown before the other packs. */
  industry?: boolean;
};

export const HUB_TEMPLATES: readonly HubTemplate[] = [
  // WorkHub
  { id: "work-pack-teacher", hub: "work", teacherOnly: true, name: "Teacher essentials", tagline: "Everything a classroom teacher uses every day", icon: "GraduationCap", color: "#6e5ae0",
    description: "The everyday classroom set, added together: behavior, hall passes, attendance and the gradebook, the Student wall for families, lessons, parents and email, plus a random student picker and a group maker. Choose what families see from the Student wall.",
    plugins: ["work-behavior", "work-passes", "work-attendance", "work-gradebook", "work-wall", "work-lessons", "work-parents", "work-brief", "work-kit-student-picker", "work-kit-group-maker"] },
  { id: "work-pack-families", hub: "work", teacherOnly: true, name: "Working with families", tagline: "Posts, messages, conferences and volunteers", icon: "Users", color: "#0f766e",
    description: "Everything for keeping families close: the Student wall for posts, newsletters and messages, parent contacts and email, a conference scheduler, parent volunteers, interpreters, email starters and positive calls home.",
    plugins: ["work-wall", "work-parents", "work-kit-conferences", "work-kit-volunteers", "work-kit-interpreters", "work-kit-parent-email-starters", "work-kit-conference-questions", "work-kit-positive-calls"] },
  { id: "work-pack-sped", hub: "work", teacherOnly: true, name: "Special education", tagline: "Caseload, IEPs, goals, minutes and data", icon: "ClipboardList", color: "#2563eb",
    description: "The special education set, added together: your caseload, IEP meetings, goals, service minutes, student profiles and schedules, accommodations, ABC behavior data, trial data, progress monitoring, related services and IEP meeting prep.",
    plugins: ["work-caseload", "work-meetings", "work-goals", "work-minutes", "work-profiles", "work-schedules", "work-kit-accommodations", "work-kit-abc-data", "work-kit-trial-data", "work-kit-progress-probes", "work-kit-related-services", "work-kit-iep-prep"] },
  { id: "work-pack-classroom", hub: "work", teacherOnly: true, name: "Classroom management", tagline: "Behavior, passes, jobs, rewards and routines", icon: "LayoutGrid", color: "#d97706",
    description: "Running the room, added together: behavior points and hall passes, classroom jobs, a reward menu, seating notes, student of the week, shout-outs, attention getters, de-escalation strategies and brain breaks.",
    plugins: ["work-behavior", "work-passes", "work-kit-class-jobs", "work-kit-reward-menu", "work-kit-seating-notes", "work-kit-student-of-week", "work-kit-shout-outs", "work-kit-attention-getters", "work-kit-de-escalation", "work-kit-brain-breaks"] },
  { id: "work-pack-planning", hub: "work", teacherOnly: true, name: "Planning & prep", tagline: "Lessons, prep, sub plans and the week ahead", icon: "CalendarDays", color: "#7c3aed",
    description: "Getting ready for the week, added together: lessons, prep, focus time, a lesson idea bank, sub plan essentials, a week planner, the testing calendar and your duty schedule.",
    plugins: ["work-lessons", "work-prep", "work-focus", "work-kit-lesson-ideas", "work-kit-sub-plans", "work-kit-week-planner", "work-kit-testing-schedule", "work-kit-duty-schedule"] },
  { id: "work-pack-teacher-wellness", hub: "work", teacherOnly: true, name: "Teacher wellness", tagline: "Lunch, leaving on time and something for you", icon: "Sun", color: "#16a34a",
    description: "Looking after yourself, added together: teacher encouragement and self-care ideas, and simple trackers for eating lunch sitting down, leaving on time, hours worked, planning time and doing something for you.",
    plugins: ["work-kit-teacher-encouragement", "work-kit-teacher-self-care", "work-kit-lunch-break", "work-kit-left-on-time", "work-kit-hours-worked", "work-kit-planning-time", "work-kit-self-care-teacher", "work-kit-teacher-productivity"] },
  { id: "work-pack-office", hub: "work", name: "Office & meetings", tagline: "Docs, sheets, agendas, minutes and boards", icon: "Briefcase", color: "#334155",
    description: "For the office side of work, added together: Docs and Sheets, meeting agendas and minutes, Kanban boards, a time tracker, a priority matrix and Find a Time.",
    plugins: ["work-office-doc", "work-office-sheet", "work-ai-meeting-agenda", "work-ai-meeting-summary", "work-pro-kanban", "work-pro-time-tracker", "work-pro-matrix", "work-pro-find-time"] },
  // Bundles by job (Nov 25, 2026): everything one kind of work needs, added in one tap.
  { id: "work-job-teaching", hub: "work", industry: true, name: "Teaching", tagline: "Lessons, grades, attendance and families", icon: "GraduationCap", color: "#6e5ae0",
    description: "The classroom, added together: lessons, the gradebook, attendance, behavior and hall passes, the Student wall and parents, email, sub plans, lesson ideas, a student picker, a group maker and Arise Notes for meetings.",
    plugins: ["work-lessons", "work-gradebook", "work-attendance", "work-behavior", "work-passes", "work-wall", "work-parents", "work-kit-sub-plans", "work-kit-lesson-ideas", "work-kit-student-picker", "work-kit-group-maker"] },
  { id: "work-job-business", hub: "work", industry: true, name: "Business owner", tagline: "Customers, sales, money and your team", icon: "Store", color: "#2563eb",
    description: "Running a small business, added together: clients and a leads pipeline, sales and expenses, stock, vendors, your team, tax deadlines, month-end close, invoices, a task board, Docs and Sheets and growth ideas.",
    plugins: ["work-kit-biz-clients", "work-kit-biz-leads", "work-kit-biz-sales", "work-kit-biz-expenses", "work-kit-biz-inventory", "work-kit-biz-vendors", "work-kit-biz-team", "work-kit-biz-tax-dates", "work-kit-biz-month-end", "work-kit-biz-revenue-day", "work-kit-biz-growth-ideas", "work-kit-biz-launch", "work-pro-invoice", "work-pro-kanban", "work-office-sheet", "work-office-doc"] },
  { id: "work-job-accounting", hub: "work", industry: true, name: "Accounting & bookkeeping", tagline: "Clients, returns, hours and deadlines", icon: "Calculator", color: "#0369a1",
    description: "For accountants and bookkeepers, added together: clients, billable hours, a tax return tracker, documents still needed, tax season prep, new client onboarding, filing deadlines, month-end close, mileage, invoices, a time tracker and Sheets.",
    plugins: ["work-kit-biz-clients", "work-kit-acct-billable", "work-kit-acct-returns", "work-kit-acct-docs", "work-kit-acct-tax-season", "work-kit-acct-new-client", "work-kit-biz-tax-dates", "work-kit-biz-month-end", "work-kit-biz-mileage", "work-pro-invoice", "work-pro-time-tracker", "work-office-sheet", "work-ai-email-rewrite"] },
  { id: "work-job-creator", hub: "work", industry: true, name: "Social media creator", tagline: "Content calendar, brand deals and growth", icon: "Video", color: "#db2777",
    description: "For creators and influencers, added together: a content calendar, brand deals, collabs, hashtag sets, follower and posting logs, hook and content ideas, a before-you-post checklist, expenses, invoices for sponsors and an idea generator.",
    plugins: ["work-kit-cr-content", "work-kit-cr-deals", "work-kit-cr-collabs", "work-kit-cr-hashtags", "work-kit-cr-followers", "work-kit-cr-posts-day", "work-kit-cr-hooks", "work-kit-cr-content-ideas", "work-kit-cr-post-checklist", "work-kit-biz-expenses", "work-pro-invoice", "work-ai-brainstorm"] },
  { id: "work-job-trainer", hub: "work", industry: true, name: "Personal trainer & coach", tagline: "Clients, sessions, classes and intake", icon: "Dumbbell", color: "#ea580c",
    description: "For personal trainers and fitness coaches, added together: training clients, a session log, a class schedule, new client intake, workout finishers, sales and expenses, invoices, Find a Time and growth ideas.",
    plugins: ["work-kit-pt-clients", "work-kit-pt-sessions", "work-kit-pt-classes", "work-kit-pt-intake", "work-kit-pt-workout-ideas", "work-kit-biz-sales", "work-kit-biz-expenses", "work-pro-invoice", "work-pro-find-time", "work-kit-biz-growth-ideas"] },
  { id: "work-job-realestate", hub: "work", industry: true, name: "Real estate", tagline: "Listings, buyers, showings and closings", icon: "Home", color: "#0d9488",
    description: "For agents, added together: listings, buyers, showings, contract-to-close and open house checklists, a leads pipeline, mileage, expenses, Find a Time and Docs.",
    plugins: ["work-kit-re-listings", "work-kit-re-buyers", "work-kit-re-showings", "work-kit-re-closing", "work-kit-re-open-house", "work-kit-biz-leads", "work-kit-biz-mileage", "work-kit-biz-expenses", "work-pro-find-time", "work-office-doc"] },
  { id: "work-job-healthcare", hub: "work", industry: true, name: "Health care", tagline: "Shifts, CE credits and licenses", icon: "Stethoscope", color: "#0284c7",
    description: "For nurses and health care workers, added together: a shift log, CE credits, licenses and certifications with renewal dates, a start-of-shift routine, care for the carer, hours worked and Focus.",
    plugins: ["work-kit-hc-shifts", "work-kit-hc-ce", "work-kit-hc-certs", "work-kit-hc-shift-start", "work-kit-hc-self-care", "work-kit-hours-worked", "work-focus"] },
  { id: "work-job-trades", hub: "work", industry: true, name: "Trades & contractors", tagline: "Jobs, estimates, materials and safety", icon: "Hammer", color: "#b45309",
    description: "For contractors and the trades, added together: jobs, estimates and bids, a materials list, tool inventory, mileage, a job site safety check, clients, vendors, expenses and invoices.",
    plugins: ["work-kit-tr-jobs", "work-kit-tr-estimates", "work-kit-tr-materials", "work-kit-tr-tools", "work-kit-biz-mileage", "work-kit-tr-site-safety", "work-kit-biz-clients", "work-kit-biz-vendors", "work-kit-biz-expenses", "work-pro-invoice"] },
  { id: "work-job-salon", hub: "work", industry: true, name: "Salon & barber", tagline: "Clients, services, tips and stock", icon: "Scissors", color: "#c026d3",
    description: "For stylists and barbers, added together: salon clients with formulas, your service menu, tips, products in stock, sales, expenses, a content calendar for your page and Find a Time.",
    plugins: ["work-kit-sa-clients", "work-kit-sa-services", "work-kit-sa-tips", "work-kit-biz-inventory", "work-kit-biz-sales", "work-kit-biz-expenses", "work-kit-cr-content", "work-pro-find-time"] },
  { id: "work-job-restaurant", hub: "work", industry: true, name: "Restaurant & food service", tagline: "Opening, closing, temps and orders", icon: "Utensils", color: "#ea580c",
    description: "For restaurants, cafés and food trucks, added together: opening and closing checklists, a temperature log, supplier orders, stock, your team roster, sales, vendors and daily revenue.",
    plugins: ["work-kit-fs-opening", "work-kit-fs-closing", "work-kit-fs-temps", "work-kit-fs-orders", "work-kit-biz-inventory", "work-kit-biz-team", "work-kit-biz-sales", "work-kit-biz-vendors", "work-kit-biz-revenue-day"] },
  { id: "work-job-sales", hub: "work", industry: true, name: "Sales", tagline: "Pipeline, calls, follow-ups and objections", icon: "TrendingUp", color: "#16a34a",
    description: "For sales roles, added together: a leads pipeline, calls made, objection handling, clients, mileage, an email rewriter, meeting summaries and Find a Time.",
    plugins: ["work-kit-biz-leads", "work-kit-sa-calls", "work-kit-sa-objections", "work-kit-biz-clients", "work-kit-biz-mileage", "work-ai-email-rewrite", "work-ai-meeting-summary", "work-pro-find-time"] },
  { id: "work-job-freelance", hub: "work", industry: true, name: "Freelancer & creative", tagline: "Projects, pitches, hours and invoices", icon: "Palette", color: "#6d28d9",
    description: "For freelancers, designers, writers and photographers, added together: projects, pitches, portfolio pieces, clients, billable hours, a time tracker, invoices, expenses and tax deadlines.",
    plugins: ["work-kit-fr-projects", "work-kit-fr-pitches", "work-kit-fr-portfolio", "work-kit-biz-clients", "work-kit-acct-billable", "work-pro-time-tracker", "work-pro-invoice", "work-kit-biz-expenses", "work-kit-biz-tax-dates"] },
  { id: "work-job-nonprofit", hub: "work", industry: true, name: "Nonprofit & ministry", tagline: "Donors, events, grants and fundraisers", icon: "HandHeart", color: "#e11d48",
    description: "For nonprofits and ministries, added together: donors, events, grants, fundraisers, a newsletter writer, Docs and Arise Notes for meetings.",
    plugins: ["work-kit-np-donors", "work-kit-np-events", "work-kit-grants", "work-kit-fundraisers", "work-ai-newsletter", "work-office-doc"] },
  { id: "work-job-legal", hub: "work", industry: true, name: "Legal", tagline: "Matters, deadlines and billable hours", icon: "Scale", color: "#334155",
    description: "For lawyers and paralegals, added together: matters with their next deadline, billable hours, clients, a time tracker, invoices, Docs and meeting summaries.",
    plugins: ["work-kit-lg-matters", "work-kit-acct-billable", "work-kit-biz-clients", "work-pro-time-tracker", "work-pro-invoice", "work-office-doc", "work-ai-meeting-summary"] },
  { id: "work-job-jobseeker", hub: "work", industry: true, name: "Job seeker", tagline: "Applications, interviews and your resume", icon: "BriefcaseBusiness", color: "#0ea5e9",
    description: "Finding the next job, added together: job applications, interview practice, a resume bullet writer, a cover letter writer, Docs and Find a Time.",
    plugins: ["work-kit-js-applications", "work-kit-js-interview-questions", "work-ai-resume-bullets", "work-ai-cover-letter", "work-office-doc", "work-pro-find-time"] },
  // LifeHub
  { id: "life-pack-family", hub: "life", name: "Family", tagline: "Chores, behavior, trips and who's driving", icon: "Users", color: "#6e5ae0",
    description: "Everything for running a family, added together: chores, behavior, family polls, trips, accountability, important contacts, carpool, school contacts, the kids' teachers, family dinners, dinner table questions and chore ideas by age.",
    plugins: ["life-chores", "life-behavior", "life-polls", "life-trips", "life-accountability", "life-contacts", "life-kit-carpool", "life-kit-school-contacts", "life-kit-teachers-list", "life-kit-family-dinner", "life-kit-dinner-questions", "life-kit-kid-chores"] },
  { id: "life-pack-couples", hub: "life", name: "Couples", tagline: "Dates, gifts, questions and places to go", icon: "Heart", color: "#e11d48",
    description: "For the two of you, added together: gifts and dates, relationships, a date night jar, at-home date ideas, questions for couples, travel ideas, cafés to try, shows and events, and movies you've seen.",
    plugins: ["life-datehub", "life-relationships", "life-kit-date-jar", "life-kit-home-dates", "life-kit-couple-questions", "life-kit-travel-ideas", "life-kit-coffee-shops", "life-kit-concerts", "life-kit-movies-seen"] },
  // Health & Fitness: each tracker is its own plugin, and this pack adds them all (the owner, Nov 29, 2026: name each
  // plugin, show it with the bundles and packs, not as a premium plugin).
  { id: "life-pack-fitness", hub: "life", name: "Health & Fitness", tagline: FIT_PLUGINS.slice(0, 4).map((f) => f.name).join(", ") + ` and ${FIT_PLUGINS.length - 4} more`, icon: "HeartPulse", color: "#dc2626",
    description: `Every Health & Fitness tracker, each its own plugin in your menu: ${FIT_PLUGINS.map((f) => f.name).join(", ")}. They share one set of data, so water logged in Water counts everywhere.`,
    plugins: FIT_PLUGINS.map((f) => f.id) },
  { id: "life-pack-health", hub: "life", name: "Calm & wellness", tagline: "A journal, calm, focus and goals", icon: "Sun", color: "#0d9488",
    description: "Feeling good, added together: a journal with daily inspiration, focus and routines, goals, a calm corner, calm sounds, worry time and a thought record. For workouts, food, sleep and the rest, add the Health & Fitness pack.",
    plugins: ["life-inspire", "life-focushub", "life-goals", "life-pro-calm-corner", "life-pro-sounds", "life-pro-worry", "life-ai-thought-reframe"] },
  { id: "life-pack-baby", hub: "life", name: "Baby & toddler", tagline: "Feedings, naps, diapers and firsts", icon: "Baby", color: "#0ea5e9",
    description: "The early years, added together: feedings, naps, diapers and tummy time, baby's firsts, a growth chart, new baby essentials, baby-proofing, the diaper bag, calm-down strategies and parenting tips.",
    plugins: ["life-kit-feedings", "life-kit-nap-log", "life-kit-diaper-log", "life-kit-tummy-time", "life-kit-first-words", "life-kit-growth-chart", "life-kit-new-baby", "life-kit-baby-proofing", "life-kit-toddler-bag", "life-kit-calm-down", "life-kit-parenting-tips"] },
  { id: "life-pack-school", hub: "life", name: "Kids & school", tagline: "Homework, reading, friends and activities", icon: "Backpack", color: "#ea580c",
    description: "School-age kids, added together: homework time and help, raising readers, library books, kids' journal prompts, kids' activities, friends and their parents, playdates, STEM challenges and screen-free ideas.",
    plugins: ["life-kit-homework-time", "life-kit-homework-tips", "life-kit-reading-tips", "life-kit-library-books", "life-kit-kid-journal", "life-kit-kid-activities", "life-kit-kid-friends", "life-kit-playdates", "life-kit-stem-challenges", "life-kit-screen-free"] },
  { id: "life-template-finance", hub: "life", name: "Money", tagline: "Budget, debts, savings and accounts", icon: "Wallet", color: "#16a34a",
    description: "The money side of life, added together: Money (bills, budget and more), debt payoff, credit cards, bank accounts, a savings goal planner, no-spend days, money saved, coupons, insurance policies and money tips.",
    plugins: ["life-moneyhub", "life-kit-debts", "life-kit-credit-cards", "life-kit-bank-accounts", "life-kit-savings-goal", "life-kit-no-spend", "life-kit-saved-today", "life-kit-coupons", "life-kit-insurance-policies", "life-kit-money-tips"] },
  { id: "life-template-home", hub: "life", name: "Home", tagline: "Chores, repairs, upkeep and the garden", icon: "Wrench", color: "#64748b",
    description: "Running the house, added together: Home & Car, chores, home projects, pet care, repairs, service pros, appliances, a home maintenance log, home inventory, a garden planner and cleaning hacks.",
    plugins: ["life-homehub", "life-chores", "life-projects", "life-pets", "life-kit-repairs", "life-kit-service-pros", "life-kit-appliances", "life-kit-home-maintenance-log", "life-kit-home-inventory", "life-kit-garden", "life-kit-cleaning-hacks"] },
  { id: "life-pack-organized", hub: "life", name: "Get organized", tagline: "Lists, routines, reminders and your week", icon: "ListChecks", color: "#334155",
    description: "A calmer week, added together: lists, focus and routines, goals, sticky notes, the Daily Brief, AI reminders, the news, a week planner, a Sunday reset and a morning launch pad.",
    plugins: ["life-listhub", "life-focushub", "life-goals", "life-stickies", "life-brief", "life-lifeplan", "life-news", "life-kit-week-planner", "life-kit-sunday-reset", "life-kit-morning-launch"] },
  { id: "life-pack-fun", hub: "life", name: "Family fun", tagline: "Games, jokes and things to do together", icon: "PartyPopper", color: "#c026d3",
    description: "Time together, added together: family game ideas, rainy day and free family fun, outdoor play, would you rather, jokes, riddles, road trip questions, your board game shelf and the randomizer.",
    plugins: ["life-kit-family-games", "life-kit-rainy-day", "life-kit-free-family-fun", "life-kit-outdoor-play", "life-kit-would-you-rather", "life-kit-jokes", "life-kit-riddles", "life-kit-road-trip-questions", "life-kit-board-games", "life-randomizer"] },
  { id: "life-pack-student", hub: "life", name: "Student", tagline: "Study, flashcards, grades and citations", icon: "BookOpen", color: "#2563eb",
    description: "For high school and college, added together: a study planner, flashcards, a study guide, an essay outliner, citations, a GPA calculator, a final grade calculator and a study time log.",
    plugins: ["life-pro-study-planner", "life-ai-flashcards", "life-ai-study-guide", "life-ai-essay-outline", "life-pro-citations", "life-pro-gpa", "life-pro-final-grade", "life-kit-study-log"] },
];

/** The packs this person sees in a hub. */
export function packsFor(hub: PluginHub, opts: { teacher: boolean }): HubTemplate[] {
  const all = HUB_TEMPLATES.filter((t) => t.hub === hub && (!t.teacherOnly || opts.teacher));
  return [...all.filter((t) => t.industry), ...all.filter((t) => !t.industry)];
}

/** A template's plugins, resolved and in this hub (missing or wrong-hub ids are quietly skipped). */
export function templatePlugins(t: HubTemplate, offered?: readonly Plugin[]): Plugin[] {
  const from = offered ?? pluginsFor(t.hub, { teacher: true, arise: true });
  return t.plugins.map((id) => from.find((p) => p.id === id && p.hub === t.hub)).filter((p): p is Plugin => !!p);
}

/** How many of a template's plugins are already added (same test as the App Store uses per-plugin). */
export function templateInstalledCount(t: HubTemplate, family: Pick<Family, "sections" | "layers"> & Partial<Pick<Family, "widgets">>, notesInstalled?: readonly string[]): number {
  return templatePlugins(t).filter((p) => lifeInstalled(p, family, notesInstalled)).length;
}

/** The family with every plugin in a template added (or removed) at once, each exactly as setLifePlugin
 *  would do it on its own. A template has no plugins of its own kind that aren't already "section" or
 *  "widget" targets, so this never touches notesInstalled; a future template that needs that can extend it. */
export function setLifeTemplate<F extends Pick<Family, "sections" | "layers"> & Partial<Pick<Family, "widgets" | "layout">>>(family: F, t: HubTemplate, on: boolean): F {
  return templatePlugins(t).reduce((f, p) => setLifePlugin(f, p, on), family);
}

/** How many different plugins the Plugin Store has across LifeHub and WorkHub (the same plugin in both counts
 *  once, as on the public Plugin Store page). */
export function pluginTotal(): number {
  const names = new Set<string>();
  for (const hub of ["life", "work"] as const) {
    for (const p of pluginsFor(hub, { teacher: true, arise: true })) if (!p.retired) names.add(galleryName(p.name).toLowerCase());
  }
  return names.size;
}
/** "600+": that total rounded down to the nearest 50, so it stays true. The one count the app and the website
 *  show (Dec 12, 2026, the owner: one plugin count everywhere); tests/plugin-count.test.ts keeps every page on it. */
export const PLUGIN_COUNT_LABEL = `${Math.floor(pluginTotal() / 50) * 50}+`;
