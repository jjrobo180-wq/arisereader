// Arise WorkHub: tabs that belong together share one place in the menu (goals and minutes, tasks and notes...). Inside, a row of buttons switches
// between them. The tabs themselves (and "Customize tabs") are unchanged, so a link to
// "tasks" still opens Tasks, now inside "Tasks & Notes".
import { plainName } from "./plainNames";
import { isTabOn, type HubTab } from "./teacherHub";

export type HubGroupId =
  | "home" | "start" | "arise" | "records" | "admin" | "calendar" | "schedules" | "iep" | "prep" | "focus" | "incidents" | "oneonone" | "profiles" | "makeups" | "retakes" | "gradeplans" | "solver" | "coach" | "goals"
  | "tasks" | "notes" | "journal" | "lessons" | "gradebook" | "behavior" | "passes" | "attendance" | "wall" | "parents" | "email" | "screen" | "wartime" | "ww1" | "civilwar" | "koreanwar" | "vietnamwar" | "spinners" | "quizzes" | "stepquizzes" | "teamchat" | "checkin" | "safety" | "bible" | "study" | "sports" | "weather";

export const HUB_GROUPS: readonly { id: HubGroupId; label: string; tabs: readonly HubTab[] }[] = [
  { id: "home", label: "Home", tabs: ["overview"] },
  // Arise Reader has its own page now (/reader, client/src/pages/AriseReader.tsx), so this is
  // a way out of the hub rather than a group of tabs: tapping it leaves for that page. One tab is
  // kept so the item still shows, and can be hidden in Customize like any other.
  { id: "arise", label: "Arise Reader", tabs: ["reader"] },
  // Reading records is a WorkHub screen (the class's reading at a glance), not one of the Reader's
  // own, so it stayed behind when the Reader left — and needed its own item rather than vanishing.
  { id: "records", label: "Reading records", tabs: ["arise"] },
  // The admin console used to sit inside the Reader group. It is not a Reader screen, and with the
  // Reader gone it would have had nowhere to live, so it stands on its own (admins only).
  { id: "admin", label: "Admin console", tabs: ["admin"] },
  // Everything else stands on its own, so the menu names the screen you are going to.
  { id: "calendar", label: "Calendar", tabs: ["calendar"] },
  { id: "schedules", label: "Student schedules", tabs: ["schedules"] },
  // IEP is one place in the menu: meetings, notes, accommodations and progress on its own page, with the
  // Caseload and Minutes screens opened from inside it (they used to be separate menu items).
  { id: "iep", label: "Case Manager", tabs: ["iep", "caseload", "minutes"] },
  // Prep: the planning-period checklist of jobs that repeat. Its own plugin, not part of IEP.
  { id: "prep", label: "Prep", tabs: ["prep"] },
  // Focus: focus blocks with breaks; in the iPhone app each shows in the Dynamic Island.
  { id: "focus", label: "Focus", tabs: ["focus"] },
  // Incident reports: what happened with a student, and the check-ins that follow (shared/hubIncidents.ts).
  { id: "incidents", label: "Incident reports", tabs: ["incidents"] },
  // 1-on-1 meetings with students (shared/hubOneOnOne.ts), and a shortcut to every student's profile.
  { id: "oneonone", label: "1-on-1 meetings", tabs: ["oneonone"] },
  { id: "profiles", label: "Student profiles", tabs: ["profiles"] },
  // Makeup tests (shared/hubMakeups.ts): replaced the Plugin Kit list of the same name.
  { id: "makeups", label: "Makeup tests", tabs: ["makeups"] },
  // Missing work & retakes (shared/hubRetakes.ts): each missing or low assignment from the first email to done.
  { id: "retakes", label: "Missing work & retakes", tabs: ["retakes"] },
  // Grade Plans (shared/gradePlans.ts): plans for missing and failed work, with emails and a retake time.
  { id: "gradeplans", label: "Missing and Make up Work Plans", tabs: ["gradeplans"] },
  // Problem Solver (shared/problemSolver.ts): snap a problem, get checked steps and the answer.
  { id: "solver", label: "Problem Solver", tabs: ["solver"] },
  { id: "coach", label: "Coach", tabs: ["coach"] },
  { id: "goals", label: "Goals", tabs: ["goals"] },
  { id: "tasks", label: "Tasks", tabs: ["tasks"] },
  { id: "notes", label: "Notes", tabs: ["notes"] },
  { id: "journal", label: "Journal", tabs: ["journal"] },
  { id: "lessons", label: "Lesson Planning", tabs: ["lessons"] },
  { id: "gradebook", label: "Gradebook", tabs: ["gradebook"] },
  { id: "behavior", label: "Student Behavior", tabs: ["behavior"] },
  // Hall passes and the Student wall (posts, messages and family links) are their own plugins, shared
  // with families and staff the same way as Behavior, Attendance and Gradebook (server/classRecords.ts).
  { id: "passes", label: "Hall passes", tabs: ["passes"] },
  { id: "attendance", label: "Attendance", tabs: ["attendance"] },
  { id: "wall", label: "Student wall", tabs: ["wall"] },
  { id: "parents", label: "Parents", tabs: ["parents"] },
  { id: "email", label: "Email", tabs: ["email"] },
  // Arise Screen: movies and shows with trailers as a swipe feed (shared/screenFeed.ts), the same plugin as in LifeHub.
  { id: "screen", label: "Arise Movies", tabs: ["screen"] },
  // Wartime: World War II on the same day it happened (shared/wartime.ts), the same plugin as in LifeHub.
  { id: "wartime", label: "Wartime", tabs: ["wartime"] },
  // The other History plugins (shared/warList.ts), the same as in LifeHub and FamilyHub, each its own item.
  { id: "ww1", label: "World War I, Day by Day", tabs: ["ww1"] },
  { id: "civilwar", label: "The Civil War, Day by Day", tabs: ["civilwar"] },
  { id: "koreanwar", label: "The Korean War, Day by Day", tabs: ["koreanwar"] },
  { id: "vietnamwar", label: "The Vietnam War, Day by Day", tabs: ["vietnamwar"] },
  // Fidget Spinners: the same ten spinners as in LifeHub.
  { id: "spinners", label: "Fidget Spinners", tabs: ["spinners"] },
  // Online quizzes (shared/onlineQuiz.ts): kids take them on their laptops; the same in LifeHub and FamilyHub.
  { id: "quizzes", label: "Arise Quizzes", tabs: ["quizzes"] },
  // The step-by-step kind (a reading part, then its question), to try beside Online quizzes and keep one.
  { id: "stepquizzes", label: "Step-by-step quizzes", tabs: ["stepquizzes"] },
  // Arise Chat (shared/teamChat.ts): Teams-style chat; the same plugin in LifeHub and FamilyHub.
  { id: "teamchat", label: "Arise Messenger", tabs: ["teamchat"] },
  // Daily Check-in: the 60-second check-in card, added from the Plugin Store (off until then).
  { id: "checkin", label: "Daily Check-in", tabs: ["checkin"] },
  // Family Safety (shared/familySafety.ts): the same plugin as in FamilyHub and LifeHub.
  { id: "safety", label: "Family Safety", tabs: ["safety"] },
  // Sports (shared/todoSports.ts): the same plugin as in LifeHub and FamilyHub.
  { id: "sports", label: "Sports", tabs: ["sports"] },
  // Weather (Dec 16, 2026): the same plugin as in LifeHub and FamilyHub.
  { id: "weather", label: "Weather", tabs: ["weather"] },
  // Study (shared/study.ts): Quizlet-style sets, flashcards, Learn and Match; the same plugin as in LifeHub and FamilyHub.
  { id: "study", label: "Study", tabs: ["study"] },
  // Bible (shared/bibleDaily.ts): the same plugin as in LifeHub and FamilyHub.
  { id: "bible", label: "Bible", tabs: ["bible"] },
  // A guide to everything in WorkHub (components/GettingStarted.tsx). Removable like any screen;
  // cleanGroupOrder puts it at the top of the menu the first time it appears.
  { id: "start", label: "Getting started", tabs: ["start"] },
];
// Plugins go by the same plain names as in the Plugin Store and the other hubs (shared/plainNames.ts).
for (const g of HUB_GROUPS) (g as { label: string }).label = plainName(g.label);
/** What a tab is called on the row of buttons inside its group. */
export const SUB_LABELS: Partial<Record<HubTab, string>> = {
  start: "Getting started", calendar: "Calendar", schedules: "Student schedules",
  iep: "Case Manager", caseload: "Caseload", minutes: "Minutes", prep: "Prep", focus: "Focus", incidents: "Incident reports", oneonone: "1-on-1 meetings", profiles: "Student profiles", makeups: "Makeup tests", gradeplans: "Missing and Make up Work Plans", solver: "Problem Solver", coach: "Coach",
  goals: "Goals",
  tasks: "Tasks", notes: "Notes", journal: "Journal",
  lessons: "Lesson Planning", gradebook: "Gradebook",
  behavior: "Student Behavior", passes: "Hall passes", attendance: "Attendance", wall: "Student wall",
  parents: "Parents", email: "Email", screen: "Arise Movies", wartime: "Wartime", ww1: "World War I, Day by Day", civilwar: "The Civil War, Day by Day", koreanwar: "The Korean War, Day by Day", vietnamwar: "The Vietnam War, Day by Day", safety: "Family Safety", bible: "Bible", study: "Study", sports: "Sports", weather: "Weather",
  reader: "Overview", readerLive: "Live quiz", readerScenes: "Scenes", readerStudents: "My Students", readerAdvisory: "View all students", readerApprovals: "Approvals", readerParents: "Parents", readerQuizzes: "Quizzes & grading",
  readerGames: "Game time", readerPrizes: "Prizes", readerCatalog: "Book catalog", arise: "Reading records", admin: "Admin console",
};
for (const [k, v] of Object.entries(SUB_LABELS)) if (v) SUB_LABELS[k as HubTab] = plainName(v);

/** A group's name when only one of its tabs shows. */
const ALONE: Partial<Record<HubTab, string>> = { iep: "Case Manager", caseload: "Case Manager", minutes: "Case Manager", schedules: "Schedules" };

export function groupOf(tab: HubTab) {
  return HUB_GROUPS.find((g) => g.tabs.includes(tab)) ?? HUB_GROUPS[0];
}

/** A saved `groupOrder` (everything but Home, which always stays first) made safe to use: every
 *  reorderable group appears exactly once, keeping the saved order where valid and appending
 *  anything missing (a new group, or one dropped from a stale save) at the end. */
const REORDERABLE: readonly HubGroupId[] = HUB_GROUPS.filter((g) => g.id !== "home").map((g) => g.id);
export function cleanGroupOrder(v: unknown): HubGroupId[] {
  const saved = Array.isArray(v) ? v.filter((id): id is HubGroupId => REORDERABLE.includes(id as HubGroupId)) : [];
  const seen = new Set(saved);
  // Getting started goes to the top the first time it appears; anything else new goes last.
  const missing = REORDERABLE.filter((id) => !seen.has(id));
  return [...missing.filter((id) => id === "start"), ...saved, ...missing.filter((id) => id !== "start")];
}

/** Home and the Reader's teacher tools always show; the admin console only when the page says so (admins). */
export const ALWAYS_SHOWN: readonly HubTab[] = ["overview", "reader", "readerLive", "readerScenes", "readerStudents", "readerAdvisory", "readerApprovals", "readerParents", "readerQuizzes", "readerGames", "readerPrizes", "readerCatalog"];
const shown = (visible: Partial<Record<HubTab, boolean>>, tab: HubTab, isAdmin = false) =>
  ALWAYS_SHOWN.includes(tab) || (tab === "admin" ? visible.admin === true : isTabOn(tab, visible, isAdmin));

/** The tabs of a group the teacher has not hidden. */
export function groupTabs(groupId: HubGroupId, visible: Partial<Record<HubTab, boolean>>, isAdmin = false): HubTab[] {
  const g = HUB_GROUPS.find((x) => x.id === groupId);
  return g ? g.tabs.filter((t) => shown(visible, t, isAdmin)) : [];
}

/** The groups in the menu: those with at least one tab showing, in the teacher's chosen order
 *  (Home always first, whatever order is passed). */
export function visibleGroups(visible: Partial<Record<HubTab, boolean>>, order?: readonly string[], isAdmin = false) {
  // Always through cleanGroupOrder, so a new Getting started lands right under Home even with no saved order.
  const ids = ["home", ...cleanGroupOrder(order ?? [])];
  return ids
    .map((id) => HUB_GROUPS.find((g) => g.id === id))
    // Arise Reader came off every hub's menu (the owner, Dec 6, 2026): it is its own app (/reader), not a hub plugin.
    .filter((g): g is (typeof HUB_GROUPS)[number] => !!g && g.id !== "arise" && groupTabs(g.id, visible, isAdmin).length > 0);
}

/** Where tapping a group goes: the tab used last in it, if it still shows, else its first tab. */
export function openGroup(groupId: HubGroupId, visible: Partial<Record<HubTab, boolean>>, last: Partial<Record<HubGroupId, HubTab>>, isAdmin = false): HubTab {
  // Admins can see every WorkHub app without installing it. Match the
  // visibility rule that built their menu; otherwise clicking a visible admin
  // app silently falls back to Home when its saved visible flag is false.
  const tabs = groupTabs(groupId, visible, isAdmin);
  const remembered = last[groupId];
  return remembered && tabs.includes(remembered) ? remembered : tabs[0] ?? "overview";
}

/** The group's name in the menu when only some of its tabs show ("Tasks" rather than "Tasks & Notes"). */
export function groupLabel(groupId: HubGroupId, visible: Partial<Record<HubTab, boolean>>): string {
  const g = HUB_GROUPS.find((x) => x.id === groupId);
  if (!g) return "";
  const tabs = groupTabs(groupId, visible);
  return tabs.length === 1 && g.tabs.length > 1 ? ALONE[tabs[0]] ?? SUB_LABELS[tabs[0]] ?? g.label : g.label;
}
