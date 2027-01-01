// Arise WorkHub: what a teacher's workspace holds, and the rules for adding to it
// in bulk (from AI, a photo, a file, pasted text or a connected calendar).
//
// The page is client/src/pages/TeacherHub.tsx. The workspace is saved as one
// JSON object per teacher (server/teacherHub.ts).

import { cleanDaily } from "./dailySettings";
import { cleanWeatherPrefs } from "./weatherPrefs";
import { cleanSports } from "./todoSports";
import { cleanIepDrafts } from "./iepWriter";
import { cleanLock } from "./privacyLock";
import { cleanBlocks, type SchoolBlock } from "./hubBlocks";
import { cleanOptionalDays } from "./hubProgress";
import { cleanPins, type Pin } from "./hubPins";
import { cleanBanner } from "./hubBanner";
import type { StepPlan } from "./meetingSteps";
import { cleanAccent } from "./hubAccent";
import { cleanHubNotify } from "./hubNotify";

/** The longest a disability can be typed. */
export const DISABILITY_MAX = 120;

export type Student = {
  id: string;
  name: string;
  grade: string;
  accommodations: string;
  iepDate: string;
  reevalDate: string;
  readingLevel: string;
  mathLevel: string;
  notes: string;
  /** "he", "she" or "they". Anything the AI writes about the student uses these; not set, it uses their name and never guesses. */
  pronouns?: string;
  /** The disabilities on the student's IEP: the first one, and a second if there is one. */
  disability1?: string;
  disability2?: string;
  /**
   * The student's own team: a role (social worker, OT, nurse, speech pathologist, gen ed teacher)
   * to the id of one of the teacher's saved contacts. See shared/hubStudentTeam.ts.
   */
  team?: Record<string, string>;
  /**
   * A supplementary student: not on the teacher's IEP caseload (a gen ed student in a push-in class, say), but
   * with a full profile and in every student list like the rest. Left out of IEP-only lists (shared/hubSupplementary.ts).
   */
  supplementary?: boolean;
  /** The cover picked for the student's card on the caseload (an index into COVERS, shared/hubStudentCards.ts). */
  cover?: number;
};

export type Meeting = { id: string; /** Things it is linked to (shared/hubLinks.ts). */ links?: import("./hubLinks").HubLink[]; student: string; type: string; date: string; /** "HH:MM", or "". */ time?: string; end?: string; room?: string; notes: string; done: boolean; /** Progress through the ten steps (shared/meetingSteps.ts). */ plan?: StepPlan;
  /** YYYY-MM-DD: the IEP (or reevaluation) deadline the meeting has to happen before (shared/meetingDeadline.ts). */
  deadline?: string;
  /** Gen ed teachers told about the meeting, and whether each needs their class covered (shared/genEdCoverage.ts). */
  coverage?: { id: string; teacher: string; email: string; needs: "" | "yes" | "no"; from: string; to: string }[];
  /** Who the coverage request goes to (a lead teacher or supervisor): a name or email. */
  coverageTo?: string };
export type Lesson = { id: string; title: string; subject: string; group: string; date: string; objective: string; materials: string };
export type Task = { id: string; /** Things it is linked to (shared/hubLinks.ts). */ links?: import("./hubLinks").HubLink[]; title: string; dueDate: string; /** Optional HH:MM local time on the due date. */ dueTime?: string; recurring: string; done: boolean; /** "high" floats a to-do up when sorting by importance. */ priority?: "high"; /** The to-do list it is on (workspace.taskLists), like LifeHub's lists. Not set means no list. */ listId?: string; /** Tucked away out of every view (Archived shows it) without being deleted. */ archived?: boolean; /** The day a repeating to-do was last checked off. */ lastDone?: string;
  /** Anything worth keeping with it: details, a phone number, a link. */
  notes?: string;
  /** The student it is an action step for (IEP student cards, shared/studentTodos.ts). */
  student?: string;
  /** Where it happens: a store, an address, a room (set while adding, Dec 12, 2026). */
  location?: string;
  /** Set when the to-do came from the Apple Reminders app (see shared/appleReminders.ts): which reminder it is. */
  appleId?: string;
  /** Set when the to-do was made from a saved email (see shared/hubEmails.ts). */
  emailId?: string;
  /** When it was checked off (a moment, not a day), so it can be offered back for a day. */
  doneAt?: string;
  /** For a repeating to-do that just moved on to its next time: where it was, so that can be undone for a day. */
  rolled?: { dueDate: string; lastDone?: string; at: string };
  /** The Tasks designs (shared/taskDesigns.ts, Dec 5, 2026): smaller steps to check off, being worked on now
   *  ("doing": the Doing column), the box it was put in (the four-box design), and its own card color. */
  steps?: { id: string; title: string; done: boolean }[];
  status?: "doing";
  quad?: "now" | "plan" | "hand" | "later";
  color?: string;
  /** People tagged on it (shared/taskTags.ts): it shows on their own Tasks too. */
  tags?: { id: number; name: string }[];
  /** Who tagged them (in a shared FamilyHub, the one whose app keeps the tags up to date). */
  taggedBy?: number;
};
export type NoteItem = { id: string; /** Things it is linked to (shared/hubLinks.ts). */ links?: import("./hubLinks").HubLink[]; /** Needs the hub passcode to open (shared/privacyLock.ts). */ locked?: boolean; /** "" for a note that is not about one student (a staff meeting, a training). */ student: string; type: string; body: string; date: string; /** Formatted version from the note editor (shared/richNote.ts); body stays the plain text. */ html?: string; /** What the note is called, if it was given a name ("Staff meeting, Oct 7"). */ title?: string;
  /** More students the note is about (a group check-in, a meeting about several students). `student` stays the first. */
  students?: string[];
  /** The card's colour on the notes board, like LifeHub's notes. */
  color?: string;
  /** Pinned notes stay at the top. */
  pinned?: boolean;
  /** When it was last changed. */
  updatedAt?: string };
export type AriseRecord = { id: string; student: string; book: string; score: string; points: string; date: string };
export type BehaviorEntry = { id: string; student: string; points: number; reason: string; date: string };
export type AttendanceEntry = { id: string; student: string; date: string; status: "Present" | "Absent" | "Tardy" | "Excused"; className: string };
export type Assignment = { id: string; title: string; category: string; points: number; date: string };
export type GradeScore = { id: string; assignmentId: string; student: string; score: number | null; missing: boolean; excused: boolean };
export type ParentLog = { id: string; student: string; guardian: string; message: string; status: string; date: string };
export type ScheduleEntry = { id: string; student: string; day: string; start: string; end: string; label: string };
/** One reading of how a student is doing on a goal. */
export type GoalPoint = { id: string; date: string; value: number; note: string };
/** An IEP goal tracked over time. `up` means a higher number is better (accuracy); `down` means lower is better (outbursts a week). */
export type Goal = { id: string; /** How often progress is checked, in days (shared/hubIep.ts). Not set means every 14 days. */ checkEvery?: number; /** Things it is linked to (shared/hubLinks.ts). */ links?: import("./hubLinks").HubLink[]; student: string; area: string; text: string; baseline: number; target: number; unit: string; direction: "up" | "down"; startDate: string; targetDate: string; points: GoalPoint[] };
/** Minutes of a service a student's IEP requires each week. */
export type ServicePlan = {
  id: string; student: string; kind: string;
  /** Minutes owed each week. With a day guide (`days`) this is the guide's total. */
  minutesPerWeek: number;
  /** The day the minutes started counting, so weeks before it are never owed. */
  since?: string;
  /** The day guide: the days this service usually happens and the minutes on each ({ Mon: 20, Tue: 20, Thu: 20 }). Other days are never expected. */
  days?: Partial<Record<string, number>>;
  /** The usual time of day ("10:00" to "10:20"), used to fill in a session logged with one tap. */
  start?: string;
  end?: string;
  /** The block (period) of the day this service usually happens in: the id of one of the teacher's blocks. */
  block?: string;
  /** The half of the block it is in ("first" or "second"), for a teacher who goes to two classes in one block. Not set means the whole block. */
  part?: string;
  /** Whose class it is: the teacher the service is pushed in to. */
  teacher?: string;
  /** The subject the minutes are for (Reading, Math…): one of MINUTE_SUBJECTS in shared/hubSubjects.ts. */
  subject?: string;
};
/** Minutes actually delivered on a day. */
export type ServiceLog = { id: string; student: string; date: string; kind: string; minutes: number; note: string; /** When the session ran ("10:00" to "10:20"), if a time was given. */ start?: string; end?: string; /** The block (period) it was given in, when that was said. Without one it goes in its plan's block. */ block?: string;
  /** The session did not happen: `minutes` is 0, and `note` says why (student absent, no school, busy with meetings). */
  notMet?: boolean;
  /** The half of the block it was given in, and whose class it was, when that was said. Without them it follows its plan. */
  part?: string;
  teacher?: string;
  /** The subject, when it was said. Without one it follows its plan's subject. */
  subject?: string;
};
export type EmailItem = { id: string; from: string; subject: string; body: string; action: string; draft: string; date: string; /** The teacher flagged it: it floats to the top. */ flagged?: boolean;
  /** For a forwarded email: when it was first sent, as written ("Thursday, October 8, 2026 9:57 AM"). */
  sent?: string;
  /** For a forwarded email: the message itself, without the forwarding notes. `body` keeps the whole email. */
  message?: string;
  /** A forwarded email not opened yet: shown as New. */
  unread?: boolean };

/** Something on the teacher's calendar. `start` and `end` are "HH:MM", or "" for an all-day event. */
export type HubEvent = {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  start: string;
  end: string;
  location: string;
  notes: string;
  /** Set when the event came from a connected calendar; those events are replaced each time it syncs. */
  calendarId?: string;
  /** Set when the event is the booked time of a meeting; the meeting owns it. */
  meetingId?: string;
  /** Students the event is about (a parent conference, a group session), so the calendar can be filtered by student. */
  students?: string[];
  /** The teacher checked it off: it happened. */
  done?: boolean;
  /** How it repeats ("Weekly", "Monthly", ...). `date` is then its first day. See shared/hubRepeat.ts. */
  repeat?: string;
  /** The last day a repeating event can fall on (YYYY-MM-DD). Left out, it goes on. */
  until?: string;
  /** For repeat "Days": the days of the week it falls on (0 Sunday … 6 Saturday). */
  days?: number[];
  /** Days taken out of a repeating event. */
  skip?: string[];
  /** Days of a repeating event that were checked off. */
  doneOn?: string[];
  /** Only on a drawn day of a repeating event, never saved: the id of the event it comes from. */
  seriesId?: string;
};

/**
 * Hides events by what they are called, because a connected calendar hands out new ids every time it is read.
 * With a `date` it hides the one on that day and time; without, every event with that name.
 */
export type HiddenRule = { id: string; title: string; date: string; start: string };

/** A calendar the teacher connected by its link (Google, Outlook, Apple or any calendar feed). */
export type HubCalendar = {
  id: string; name: string; url: string; syncedAt: string;
  /** Set when it is someone else's calendar (a social worker's, another teacher's): their name. Their events are kept apart from the teacher's own. See shared/hubOthers.ts. */
  owner?: string;
  /** Only the times are kept from it, and not what the events are: every event is called "Busy". */
  busyOnly?: boolean;
};

// The IEP guide (shared/hubGuide.ts has its checklist and rules).
/** Someone on the teacher's special education team. Every teacher keeps their own list; no names are built in. */
export type HubContact = { id: string; name: string; role: string; email: string; /** Weekly free times the teacher saved for this person (shared/availability.ts). */ free?: { day: number; start: string; end: string }[] };
/** A link the teacher uses for every IEP (a room form, a folder, a deadlines list). */
export type HubLink = { id: string; label: string; url: string };
export type GuideStep = { id: string; text: string; done: boolean; note: string };
export type GuideSection = { id: string; title: string; steps: GuideStep[] };
export type GuideKind = "IEP meeting" | "Re-evaluation";
/** One student's checklist for an IEP or re-evaluation meeting. */
export type IepGuide = {
  id: string;
  student: string;
  kind: GuideKind;
  /** YYYY-MM-DD, or "" until it is set. */
  planningDate: string;
  meetingDate: string;
  /** "HH:MM", or "". */
  meetingTime: string;
  room: string;
  parent1: string;
  parent1Phone: string;
  parent2: string;
  parent2Phone: string;
  parent1Email?: string;
  parent2Email?: string;
  /** Who is assigned to this student: a role's id to the id of one of the teacher's saved contacts. */
  team: Record<string, string>;
  sections: GuideSection[];
};

export const HUB_TABS = [
  "overview", "start", "calendar", "caseload", "goals", "minutes", "iep", "prep", "focus", "incidents", "oneonone", "profiles", "makeups", "retakes", "gradeplans", "solver", "coach", "lessons", "tasks", "notes", "journal", "arise", "behavior", "passes", "attendance", "gradebook", "wall", "parents", "schedules", "email", "screen", "wartime", "ww1", "civilwar", "koreanwar", "vietnamwar", "spinners", "quizzes", "stepquizzes", "teamchat", "checkin", "safety", "bible", "study", "sports", "weather", "reader", "admin",
  "readerStudents", "readerApprovals", "readerParents", "readerQuizzes", "readerGames", "readerPrizes", "readerLive", "readerScenes",
  "readerAdvisory", "readerCatalog",
] as const;
export type HubTab = (typeof HUB_TABS)[number];

/** The WorkHub screens every account comes with, free and never counted against the App Store's
 *  free apps: Home, Calendar, Tasks and Notes. Everything else is added from the App Store. */
export const WORK_BUILT_IN_TABS: readonly HubTab[] = ["overview", "start", "calendar", "tasks", "notes", "journal", "goals"];

/** WorkHub screens added from the App Store. Off until the teacher adds one, and each counts
 *  towards the free plan's apps (shared/todoPlan.ts), the same way a LifeHub add-on section does.
 *  The Reader's own screens and the admin console aren't here: those are decided by role and plan,
 *  not by the App Store. */
export const WORK_ADD_ON_TABS: readonly HubTab[] = [
  "caseload", "minutes", "iep", "prep", "focus", "incidents", "oneonone", "profiles", "makeups", "retakes", "gradeplans", "solver", "coach", "lessons", "arise", "behavior", "passes", "attendance",
  "gradebook", "wall", "parents", "schedules", "email", "screen", "wartime", "ww1", "civilwar", "koreanwar", "vietnamwar", "spinners", "quizzes", "stepquizzes", "teamchat", "checkin", "safety", "bible", "study", "sports", "weather",
];

/** Whether a WorkHub screen shows. The built-in four unless switched off; an App Store screen only
 *  once it has been added. An administrator sees everything, so nothing is hidden while running
 *  the site. (The Reader and admin screens are gated elsewhere, by role and plan.) */
/** Screens the owner removed (Dec 2, 2026): never shown, for admins too. Their saved data is kept, not deleted. */
// The old Email screen went once Arise Mail took its place (the owner, Dec 5, 2026: "get rid of this email plugin").
export const RETIRED_TABS: readonly HubTab[] = ["makeups", "retakes", "email"];
export const isTabOn = (tab: HubTab, visible: Partial<Record<HubTab, boolean>>, isAdmin = false): boolean => {
  if (RETIRED_TABS.includes(tab)) return false;
  // An App Store screen shows once it has been added — and always for an administrator, who needs
  // every screen to run the site. (Checking `!== false` wouldn't do for an admin: a new workspace
  // writes these as false, which is the default rather than a choice anyone made.)
  if (WORK_ADD_ON_TABS.includes(tab)) return isAdmin || visible[tab] === true;
  return visible[tab] !== false;
};

export type Workspace = {
  /** Incident reports and their check-ins (shared/hubIncidents.ts). */
  incidents?: import("./hubIncidents").Incident[];
  /** 1-on-1 meetings with students (shared/hubOneOnOne.ts). */
  oneOnOnes?: import("./hubOneOnOne").OneOnOne[];
  /** Automations: "When … then …" rules (shared/automations.ts). */
  automations?: import("./automations").AutomationSet;
  /** Makeup tests (shared/hubMakeups.ts). */
  makeups?: import("./hubMakeups").Makeup[];
  /** Grade Plans: plans for missing and failed work, and its settings (shared/gradePlans.ts). */
  gradePlans?: import("./gradePlans").GradePlan[];
  gradePlanSettings?: import("./gradePlans").GradePlanSettings;
  /** Problem Solver: problems solved lately (shared/problemSolver.ts). No photos are kept. */
  solved?: import("./problemSolver").SolvedProblem[];
  /** Coach: what was tried with each student and whether it worked, and saved lesson prep (shared/hubCoach.ts). */
  helpLogs?: import("./hubCoach").HelpLog[];
  coachPreps?: import("./hubCoach").SavedPrep[];
  version: number;
  profile: { school: string; gradeBand: string; subject: string; /** The name and reply address a teacher chose for meeting-poll emails. */ senderName?: string; replyEmail?: string; /** The teacher's position, for the weekly parent update ("math lab teacher"). */ role?: string; /** The one colour the Hub is tinted with (see shared/hubAccent.ts). */ accent?: string; /** How the big box on Home looks (see shared/hubBanner.ts). */ banner?: { color: string; image: string; size: "compact" | "normal" | "tall" } };
  visibleTabs: Record<HubTab, boolean>;
  /** Set once this workspace's tabs have been read under the App Store rules (see cleanWorkspace). */
  tabsV2?: boolean;
  /** Set once screens in use were put back after the tabsV2 step (see restoreUsedTabs). */
  tabsV3?: boolean;
  /** The order the menu's groups show in, Home aside: group ids as strings, kept loose here to
   *  avoid a circular import with shared/hubTabGroups.ts. See cleanGroupOrder there. */
  groupOrder?: string[];
  students: Student[];
  meetings: Meeting[];
  lessons: Lesson[];
  tasks: Task[];
  notes: NoteItem[];
  ariseRecords: AriseRecord[];
  behavior: BehaviorEntry[];
  attendance: AttendanceEntry[];
  assignments: Assignment[];
  gradeScores: GradeScore[];
  parentLogs: ParentLog[];
  schedules: ScheduleEntry[];
  emails: EmailItem[];
  goals: Goal[];
  services: ServicePlan[];
  serviceLogs: ServiceLog[];
  events: HubEvent[];
  calendars: HubCalendar[];
  /** Events the teacher chose not to see: on their calendar, but nothing to do with them. See shared/hubHidden.ts. */
  hiddenEvents?: HiddenRule[];
  /** The blocks (periods) of the school day that service minutes are sectioned by. Not set means Block 1 to Block 5. See shared/hubBlocks.ts. */
  minuteBlocks?: SchoolBlock[];
  /** The school days that are optional: nothing is due on them, they are only for extra minutes. Not set means Wednesday. See shared/hubProgress.ts. */
  minuteOptionalDays?: string[];
  /** Notes from IEP, reevaluation and other meetings, and push-in and pull-out classes (shared/hubIep.ts). */
  iepNotes?: import("./hubIep").IepNote[];
  /** Files kept with progress checks: scanned worksheets, probes, work samples (shared/hubIep.ts). */
  pmFiles?: import("./hubIep").PmFile[];
  /** The IEP Prep checklist: planning-period jobs that repeat, checked off day by day (shared/hubPrep.ts). */
  prepChecks?: import("./hubPrep").PrepCheck[];
  /** Set once Prep has been made its own plugin for this workspace (see normalizeWorkspace). */
  prepOwn?: boolean;
  /** The case manager lets the others at their school see their minutes, view only (see shared/hubMinutesDay.ts). */
  minutesShared?: boolean;
  /** How the teacher arranged the Hub in Customize (see shared/hubLayout.ts): the phone menu and Home. */
  layout?: import("./hubLayout").HubLayout;
  /** Which phone reminders to send, and when (see shared/hubNotify.ts). Not set means the defaults. */
  notify?: import("./hubNotify").HubNotify;
  guides: IepGuide[];
  spedContacts: HubContact[];
  guideLinks: HubLink[];
  /** Up to five pinned banners (see shared/hubPins.ts). */
  pins: Pin[];
  /** The teacher's to-do lists (Tasks), each with a colour, like LifeHub's lists. See shared/hubTasks.ts. */
  taskLists?: TaskList[];
  /** The Lesson Planner's classes (periods/blocks) and the state its standards come from. See shared/lessonPlanner.ts. */
  lessonClasses?: unknown[];
  /** Push-in class notes: what the class's teacher taught, the materials, each student, scaffolded work. Kept with the minutes. See shared/pushIn.ts. */
  pushInNotes?: unknown[];
  lessonState?: string;
  /** Passcode lock for screens and notes (shared/privacyLock.ts). */
  lock?: import("./privacyLock").PrivacyLock | null;
  /** Quizzes made from students' goals, taken on Arise Reader (shared/hubLinks.ts). */
  goalQuizzes?: import("./hubLinks").GoalQuiz[];
  /** IEPs being written in the IEP Writer, one per student meeting (shared/iepWriter). */
  iepDrafts?: import("./iepWriter").IepDraft[];
  /** The Journal (the same one LifeHub has, shared/familyHub.ts). */
  journal?: import("./familyHub").JournalEntry[];
  /** Calendars made on the Calendar screen that are not the Work calendar or a linked one. */
  extraCalendars?: import("./familyHub").FamilyCalendar[];
  /** The Work calendar and linked calendars switched off on the Calendar screen (shared/hubSwap.ts). */
  hiddenCalendars?: string[];
  /** Daily check-ins in Tasks (shared/dailyCheckins.ts): what's shown, times, hand-made ones. Not set until changed. */
  daily?: import("./dailySettings").DailySettings;
  /** Sports: teams followed and the next game's to-dos (shared/todoSports.ts). Not set until used. */
  sports?: import("./todoSports").SportsData;
  /** Weather: the town and °F/°C, as in LifeHub (shared/familyHub.ts WeatherPrefs). Not set until used. */
  weather?: import("./weatherPrefs").WeatherPrefs;
};
export type TaskList = { id: string; name: string; color: string };

export function emptyWorkspace(): Workspace {
  return {
    version: 1,
    profile: { school: "", gradeBand: "", subject: "" },
    visibleTabs: Object.fromEntries(HUB_TABS.map((tab) => [tab, !WORK_ADD_ON_TABS.includes(tab) && tab !== "start"])) as Record<HubTab, boolean>,
    tabsV2: true,
    tabsV3: true,
    groupOrder: [],
    students: [], meetings: [], lessons: [], tasks: [], notes: [], ariseRecords: [], behavior: [], attendance: [],
    assignments: [], gradeScores: [], parentLogs: [], schedules: [], emails: [], goals: [], services: [], serviceLogs: [], events: [], calendars: [],
    guides: [], spedContacts: [], guideLinks: [], pins: [],
  };
}

/** The saved lists behind each App Store screen: if any has something in it, the screen is in use. */
const TAB_DATA: Partial<Record<HubTab, readonly string[]>> = {
  caseload: ["students"], minutes: ["services", "serviceLogs", "pushInNotes"], iep: ["meetings", "guides"], retakes: ["retakes"], lessons: ["lessons", "lessonClasses"],
  arise: ["ariseRecords"], behavior: ["behavior"], attendance: ["attendance"], gradebook: ["assignments", "gradeScores"],
  parents: ["parentLogs"], schedules: ["schedules"], email: ["emails"], prep: ["prepChecks"],
};
/** Screens with something saved in them, judged from a raw saved workspace. */
export function usedTabs(raw: any): HubTab[] {
  return WORK_ADD_ON_TABS.filter((tab) => (TAB_DATA[tab] || []).some((k) => Array.isArray(raw?.[k]) && raw[k].length > 0));
}
/**
 * When the App Store screens became add-ons (Oct 12, 2026), the one-time tabsV2 step hid every one
 * of them, including screens a teacher was using: their caseload and minutes were still saved but
 * the screens were gone. This puts back, once (tabsV3), every screen that has something saved in it.
 * Screens with nothing in them stay as they are, and anything removed after this sticks.
 */
function restoreUsedTabs(raw: any, visible: Record<HubTab, boolean>): Record<HubTab, boolean> {
  if (raw.tabsV3 === true) return visible;
  const out = { ...visible };
  for (const tab of usedTabs(raw)) out[tab] = true;
  return out;
}

const LISTS = ["students", "meetings", "lessons", "tasks", "notes", "ariseRecords", "behavior", "attendance", "assignments", "gradeScores", "parentLogs", "schedules", "emails", "goals", "services", "serviceLogs", "events", "calendars", "guides", "spedContacts", "guideLinks"] as const;

/** A saved workspace made safe to use: every list is a list, even in one saved before a list existed. */
export function normalizeWorkspace(raw: any): Workspace {
  const base = emptyWorkspace();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
  const out: any = {
    ...base,
    ...raw,
    lock: cleanLock(raw.lock),
    daily: cleanDaily(raw.daily),
    sports: raw.sports ? cleanSports(raw.sports) : undefined,
    weather: raw.weather && typeof raw.weather === "object" && typeof raw.weather.place === "string" ? cleanWeatherPrefs(raw.weather) : undefined,
    profile: { ...base.profile, ...(raw.profile || {}), ...(raw.profile?.banner ? { banner: cleanBanner(raw.profile.banner) } : {}), accent: cleanAccent(raw.profile?.accent) || undefined },
    // Workspaces saved before the App Store had WorkHub screens had every tab written as `true`
    // by the old default, which would read as "already added" and leave nothing to add. Those are
    // taken back to the built-in four once, marked with tabsV2 so it happens only that once.
    // Nothing is deleted by hiding a screen: adding it back from the App Store brings it all back.
    visibleTabs: restoreUsedTabs(raw, raw.tabsV2 === true
      ? { ...base.visibleTabs, ...(raw.visibleTabs || {}), overview: true }
      : { ...base.visibleTabs, ...Object.fromEntries(Object.entries(raw.visibleTabs || {}).filter(([tab]) => !WORK_ADD_ON_TABS.includes(tab as HubTab))), overview: true }),
    tabsV2: true,
    tabsV3: true,
    // Goals became a standard screen (October 2026): switched on once for everyone, after which it
    // can be hidden like Calendar or Notes.
    goalsStd: true,
    groupOrder: Array.isArray(raw.groupOrder) ? raw.groupOrder.filter((x: unknown) => typeof x === "string") : [],
  };
  for (const key of LISTS) out[key] = Array.isArray(raw[key]) ? raw[key] : [];
  if (raw.goalsStd !== true) out.visibleTabs = { ...out.visibleTabs, goals: true };
  // Prep left IEP to be a plugin of its own (Nov 15, 2026): anyone with Prep jobs saved gets it, once.
  if (raw.prepOwn !== true && Array.isArray(raw.prepChecks) && raw.prepChecks.length) out.visibleTabs = { ...out.visibleTabs, prep: true };
  out.prepOwn = true;
  // Getting started was replaced by the walkthrough that opens the first time the app is used
  // (components/AppWalkthrough.tsx), so the screen is gone for everyone.
  out.visibleTabs = { ...out.visibleTabs, start: false };
  out.pins = cleanPins(raw.pins);
  out.iepDrafts = cleanIepDrafts(raw.iepDrafts);
  // Goal quizzes (shared/hubLinks.ts): kept as saved, with anything malformed dropped.
  out.goalQuizzes = (Array.isArray(raw.goalQuizzes) ? raw.goalQuizzes : [])
    .filter((q: any) => q && typeof q === "object" && typeof q.id === "string" && q.id && typeof q.student === "string")
    .map((q: any) => ({ id: q.id.slice(0, 40), title: String(q.title || "Goal quiz").slice(0, 160), student: q.student.slice(0, 80),
      questions: (Array.isArray(q.questions) ? q.questions : []).filter((x: any) => x && typeof x.prompt === "string" && Array.isArray(x.options) && x.options.length === 4 && Number.isInteger(x.correct) && x.correct >= 0 && x.correct < 4)
        .slice(0, 15).map((x: any) => ({ prompt: x.prompt.slice(0, 400), options: x.options.map((o: unknown) => String(o).slice(0, 200)), correct: x.correct })),
      goalIds: Array.isArray(q.goalIds) ? q.goalIds.filter((x: unknown) => typeof x === "string").slice(0, 40) : [], createdAt: String(q.createdAt || ""),
      recorded: Array.isArray(q.recorded) ? q.recorded.filter((x: unknown) => typeof x === "string").slice(-200) : [], ...(typeof q.share === "string" && /^[A-Za-z0-9]{20,40}$/.test(q.share) ? { share: q.share } : {}),
      results: (Array.isArray(q.results) ? q.results : []).filter((r: any) => r && typeof r.attemptId === "string").slice(-50)
        .map((r: any) => ({ attemptId: r.attemptId.slice(0, 40), score: Number(r.score) || 0, total: Number(r.total) || 0, completedAt: String(r.completedAt || "").slice(0, 40) })) }))
    .slice(0, 300);
  out.hiddenEvents = (Array.isArray(raw.hiddenEvents) ? raw.hiddenEvents : [])
    .filter((r: any) => r && typeof r === "object" && typeof r.id === "string" && typeof r.title === "string" && r.title.trim())
    .map((r: any): HiddenRule => ({ id: r.id, title: r.title, date: typeof r.date === "string" ? r.date : "", start: typeof r.start === "string" ? r.start : "" }))
    .slice(0, 200);
  const blocks = cleanBlocks(raw.minuteBlocks);
  if (blocks) out.minuteBlocks = blocks; else delete out.minuteBlocks;
  const optional = cleanOptionalDays(raw.minuteOptionalDays);
  if (optional) out.minuteOptionalDays = optional; else delete out.minuteOptionalDays;
  // Phone reminder choices (shared/hubNotify.ts). Not set means the defaults.
  if (raw.notify && typeof raw.notify === "object") out.notify = cleanHubNotify(raw.notify); else delete out.notify;
  if (!out.daily) delete out.daily;
  if (!out.sports) delete out.sports;
  if (!out.weather) delete out.weather;
  return out as Workspace;
}

// ─── Adding in bulk ─────────────────────────────────────────────────────────
//
// AI, a file or pasted text all end as the same thing: a set of suggested items,
// one list per place in the Hub. The teacher checks them, then they are merged in.

type TextField = { kind: "text"; label: string; max: number; required?: boolean; long?: boolean };
type DateField = { kind: "date"; label: string; required?: boolean; today?: boolean };
type TimeField = { kind: "time"; label: string };
type ChoiceField = { kind: "choice"; label: string; options: readonly string[]; fallback: string };
type NumberField = { kind: "number"; label: string; min: number; max: number; fallback: number | null };
type FlagField = { kind: "flag"; label: string };
export type HubField = TextField | DateField | TimeField | ChoiceField | NumberField | FlagField;

const text = (label: string, max: number, extra: Partial<TextField> = {}): TextField => ({ kind: "text", label, max, ...extra });
const date = (label: string, extra: Partial<DateField> = {}): DateField => ({ kind: "date", label, ...extra });
const time = (label: string): TimeField => ({ kind: "time", label });
const choice = (label: string, options: readonly string[], fallback = options[0]): ChoiceField => ({ kind: "choice", label, options, fallback });
const student = () => text("Student", 80);

export const HUB_CHOICES = {
  recurring: ["", "Daily", "Weekly", "Monthly", "Quarterly"],
  meetingType: ["Annual IEP", "Reevaluation", "Planning meeting", "Parent meeting", "Progress review", "Other"],
  lessonSubject: ["Math", "Reading", "Writing", "Push-in", "Pull-out", "Other"],
  noteType: ["Check-in", "Concern", "Meeting note", "Teacher note", "Progress note", "Staff meeting", "Team meeting", "Department meeting", "Training", "Committee", "General note"],
  attendance: ["Present", "Absent", "Tardy", "Excused"],
  category: ["Classwork", "Quiz", "Test", "Homework", "Project"],
  parentStatus: ["Sent", "Called", "Left voicemail", "Replied", "Acknowledged", "Needs follow-up"],
  day: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
} as const;

type ListSpec = {
  /** Where these go, as the teacher sees it. */
  label: string;
  tab: HubTab;
  /** Told to the AI: what belongs in this list. */
  hint: string;
  fields: Record<string, HubField>;
};

/** Every kind of thing that can be added in bulk. The order is the order the review screen shows them. */
export const HUB_IMPORT = {
  tasks: {
    label: "To-dos and reminders", tab: "tasks",
    hint: "Something the teacher has to do or remember. Use this for reminders and checklists.",
    fields: { title: text("To-do", 200, { required: true }), dueDate: date("Due"), dueTime: time("Time (optional)"), recurring: choice("Repeats", HUB_CHOICES.recurring) },
  },
  events: {
    label: "Calendar", tab: "calendar",
    hint: "Something that happens on a day, usually at a time or a place: a class, a staff meeting, a duty, a school event, a day off.",
    fields: { title: text("Event", 200, { required: true }), date: date("Date", { required: true }), start: time("Starts"), end: time("Ends"), location: text("Where", 120), notes: text("Notes", 500, { long: true }) },
  },
  meetings: {
    label: "IEP and meetings", tab: "iep",
    hint: "An IEP, reevaluation, planning, parent or progress meeting about one student. Do not also put it in events.",
    fields: { student: student(), type: choice("Kind", HUB_CHOICES.meetingType, "Other"), date: date("Date"), notes: text("Notes", 1000, { long: true }) },
  },
  goals: {
    label: "IEP goals", tab: "goals",
    hint: "An IEP or progress-monitoring goal for one student, as written in the material (an IEP, a goal page, a progress report). text is the goal in the document's own words. baseline is where the student starts and target where the goal says they will be, as numbers; unit is what they are measured in (%, words per minute, out of 10 trials…). Only goals the material actually states.",
    fields: {
      student: text("Student", 80, { required: true }), area: text("Area", 40), text: text("Goal", 600, { required: true, long: true }),
      baseline: { kind: "number", label: "Baseline", min: -100000, max: 100000, fallback: 0 }, target: { kind: "number", label: "Target", min: -100000, max: 100000, fallback: null },
      unit: text("Unit", 30), startDate: date("Start", { today: true }), targetDate: date("Target date"),
    },
  },
  notes: {
    label: "Notes", tab: "notes",
    hint: "A check-in, a concern, meeting notes or any note worth keeping. Keep the teacher's wording. Notes from a staff meeting, a team meeting or a training are not about one student: leave the student empty for those.",
    fields: { student: student(), type: choice("Kind", HUB_CHOICES.noteType, "Teacher note"), date: date("Date", { today: true }), body: text("Note", 4000, { required: true, long: true }) },
  },
  students: {
    label: "Caseload", tab: "caseload",
    hint: "A student to add to the caseload, for example a row of a class list or roster. disability1 is the student's first (primary) disability and disability2 the second, only when they are given.",
    fields: {
      name: text("Name", 80, { required: true }), grade: text("Grade", 20), readingLevel: text("Reading level", 40), mathLevel: text("Math level", 40),
      iepDate: date("IEP deadline"), reevalDate: date("Reevaluation deadline"), disability1: text("Disability 1", DISABILITY_MAX), disability2: text("Disability 2", DISABILITY_MAX), accommodations: text("Accommodations", 600, { long: true }), notes: text("Notes", 1000, { long: true }),
    },
  },
  lessons: {
    label: "Lessons", tab: "lessons",
    hint: "A lesson plan.",
    fields: { title: text("Lesson", 160, { required: true }), subject: choice("Subject", HUB_CHOICES.lessonSubject, "Other"), group: text("Group or class", 80), date: date("Date", { today: true }), objective: text("Objective", 1000, { long: true }), materials: text("Materials", 1000, { long: true }) },
  },
  schedules: {
    label: "Weekly schedules", tab: "schedules",
    hint: "A block in one student's weekly schedule that repeats every week (a class or a service on a weekday).",
    fields: { student: text("Student", 80, { required: true }), day: choice("Day", HUB_CHOICES.day), start: time("Starts"), end: time("Ends"), label: text("Class or service", 80) },
  },
  parentLogs: {
    label: "Parent contact log", tab: "parents",
    hint: "A record of a message, call or meeting with a parent or guardian.",
    fields: { student: student(), guardian: text("Parent or guardian", 80), status: choice("Status", HUB_CHOICES.parentStatus), date: date("Date", { today: true }), message: text("What was said", 3000, { required: true, long: true }) },
  },
  attendance: {
    label: "Attendance", tab: "attendance",
    hint: "One student's attendance on one day.",
    fields: { student: text("Student", 80, { required: true }), date: date("Date", { today: true }), className: text("Class or block", 60), status: choice("Status", HUB_CHOICES.attendance) },
  },
  behavior: {
    label: "Behavior points", tab: "behavior",
    hint: "Behavior points given to or taken from a student. Positive or negative whole numbers.",
    fields: { student: text("Student", 80, { required: true }), points: { kind: "number", label: "Points", min: -100, max: 100, fallback: 1 }, reason: text("Reason", 200), date: date("Date", { today: true }) },
  },
  grades: {
    label: "Gradebook", tab: "gradebook",
    hint: "One student's score on one assignment, for example a cell of a gradebook. points is what the assignment is out of.",
    fields: {
      assignment: text("Assignment", 120, { required: true }), student: text("Student", 80, { required: true }),
      score: { kind: "number", label: "Score", min: 0, max: 100000, fallback: null }, points: { kind: "number", label: "Out of", min: 0, max: 100000, fallback: 10 },
      category: choice("Category", HUB_CHOICES.category), date: date("Date", { today: true }), missing: { kind: "flag", label: "Missing" }, excused: { kind: "flag", label: "Excused" },
    },
  },
  ariseRecords: {
    label: "A.R.I.S.E. reading records", tab: "arise",
    hint: "A book or text a student read, with a quiz score or points if given.",
    fields: { student: text("Student", 80, { required: true }), book: text("Book", 160, { required: true }), score: text("Score", 20), points: text("Points", 20), date: date("Date", { today: true }) },
  },
  emails: {
    label: "Email organizer", tab: "email",
    hint: "An email the teacher pasted or photographed. Put what the teacher must do in action, and write a short, polite reply in draft.",
    fields: { from: text("From", 120), subject: text("Subject", 200), date: date("Date", { today: true }), body: text("Email", 6000, { long: true }), action: text("What I need to do", 600, { long: true }), draft: text("Reply draft", 3000, { long: true }) },
  },
} as const satisfies Record<string, ListSpec>;

export type HubImportKind = keyof typeof HUB_IMPORT;
export const HUB_IMPORT_KINDS = Object.keys(HUB_IMPORT) as HubImportKind[];
export type HubImportItem = Record<string, string | number | boolean | null>;
export type HubImportItems = Record<HubImportKind, HubImportItem[]>;

export const HUB_IMPORT_LIMITS = {
  /** Suggested items in one go. */
  items: 300,
  /** Characters of typed or pasted text, or of text read out of a file. */
  textChars: 40_000,
  /** Photos or screenshots in one go. */
  images: 4,
  /** One photo, after the page shrinks it (characters of its data URL). */
  imageChars: 2_800_000,
  /** One uploaded file, in bytes. */
  fileBytes: 8_000_000,
  /** Times a teacher can ask the AI in a day. */
  perDay: 60,
  /** Events kept from one connected calendar (the soonest ones), so the saved workspace stays small. */
  calendarEvents: 250,
  /** Connected calendars: the teacher's own, and other people's. */
  calendars: 8,
  /** A connected calendar is read again when the Hub opens, if it was last read longer ago than this. */
  calendarStaleMs: 3 * 60 * 60_000,
} as const;

export function emptyHubImport(): HubImportItems {
  return Object.fromEntries(HUB_IMPORT_KINDS.map((kind) => [kind, []])) as unknown as HubImportItems;
}

export function hubImportCount(items: HubImportItems): number {
  return HUB_IMPORT_KINDS.reduce((n, kind) => n + (items[kind]?.length || 0), 0);
}

/** "2026-10-06" for a real day written as YYYY-MM-DD (a time after it is ignored); "" for anything else. */
export function cleanDate(value: unknown): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/.exec(String(value ?? "").trim());
  if (!m) return "";
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const made = new Date(Date.UTC(y, mo - 1, d));
  const real = y >= 1990 && y <= 2100 && made.getUTCFullYear() === y && made.getUTCMonth() === mo - 1 && made.getUTCDate() === d;
  return real ? `${m[1]}-${m[2]}-${m[3]}` : "";
}

/** "14:05" from "14:05", "2:05 PM" or "2pm"; "" for anything else. */
export function cleanTime(value: unknown): string {
  const m = /^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*([ap])?\.?m?\.?$/i.exec(String(value ?? "").trim());
  if (!m || (m[2] === undefined && !m[3])) return "";
  let hour = Number(m[1]);
  const minute = Number(m[2] ?? 0);
  if (m[3]) {
    if (hour < 1 || hour > 12) return "";
    hour = (hour % 12) + (m[3].toLowerCase() === "p" ? 12 : 0);
  }
  if (hour > 23 || minute > 59) return "";
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function cleanField(field: HubField, value: unknown, today: string): string | number | boolean | null {
  switch (field.kind) {
    case "text": {
      const raw = value === null || value === undefined || typeof value === "object" ? "" : String(value);
      const tidy = field.long ? raw.replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim() : raw.replace(/\s+/g, " ").trim();
      return tidy.slice(0, field.max);
    }
    case "date":
      return cleanDate(value) || (field.today ? today : "");
    case "time":
      return cleanTime(value);
    case "choice": {
      const wanted = String(value ?? "").trim().toLowerCase();
      return field.options.find((option) => option.toLowerCase() === wanted) ?? field.fallback;
    }
    case "number": {
      const n = typeof value === "number" ? value : value === null || value === undefined || String(value).trim() === "" ? NaN : Number(String(value).replace(/[, ]/g, ""));
      return Number.isFinite(n) ? Math.max(field.min, Math.min(field.max, Math.round(n * 100) / 100)) : field.fallback;
    }
    case "flag":
      return value === true || /^(true|yes|y|1|x)$/i.test(String(value ?? "").trim());
  }
}

/**
 * Makes suggested items safe to show and save, whatever produced them: only known
 * lists and fields, real dates and times, sensible lengths, nothing without its
 * main field, and no more than the limit.
 */
export function cleanHubImport(raw: unknown, today: string): HubImportItems {
  const out = emptyHubImport();
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  let room = HUB_IMPORT_LIMITS.items;
  for (const kind of HUB_IMPORT_KINDS) {
    const list = Array.isArray(source[kind]) ? (source[kind] as unknown[]) : [];
    const fields = HUB_IMPORT[kind].fields as Record<string, HubField>;
    for (const entry of list) {
      if (room <= 0) break;
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
      const item: HubImportItem = {};
      let complete = true;
      for (const [name, field] of Object.entries(fields)) {
        item[name] = cleanField(field, (entry as Record<string, unknown>)[name], today);
        if ((field.kind === "text" || field.kind === "date") && field.required && !item[name]) complete = false;
      }
      if (!complete) continue;
      out[kind].push(item);
      room--;
    }
  }
  return out;
}

/** "3:30 PM" from "15:30". */
export function clock12(time: string): string {
  const m = /^(\d{2}):(\d{2})$/.exec(time);
  if (!m) return time;
  const hour = Number(m[1]);
  return `${hour % 12 || 12}:${m[2]} ${hour < 12 ? "AM" : "PM"}`;
}

const joined = (...parts: unknown[]) => parts.map((p) => (p === null || p === undefined || p === "" ? "" : String(p))).filter(Boolean).join(" · ");

/** "2026-12-17" → "Thu, Dec 17" (the year too when it isn't this year's). */
function dayWords(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return day;
  const thisYear = new Date().getUTCFullYear() === d.getUTCFullYear();
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", ...(thisYear ? {} : { year: "numeric" }), timeZone: "UTC" });
}

/** Two short lines that say what a suggested item is, for the review screen. */
export function describeHubItem(kind: HubImportKind, item: HubImportItem): { title: string; detail: string } {
  const s = (name: string) => String(item[name] ?? "");
  const clock = s("start") ? (s("end") ? `${clock12(s("start"))} – ${clock12(s("end"))}` : clock12(s("start"))) : "";
  switch (kind) {
    // "Due Thu, Dec 17 · 3:00 PM": a readable day, and the reminder's time shown before it's added (Dec 12, 2026: it
    // showed "Due 2026-12-17" and left the time out).
    case "tasks": return { title: s("title"), detail: joined(s("dueDate") ? `Due ${dayWords(s("dueDate"))}` : "No due date", s("dueTime") && clock12(s("dueTime")), s("recurring")) };
    case "events": return { title: s("title"), detail: joined(s("date"), clock || "All day", s("location")) };
    case "meetings": return { title: joined(s("student") || "No student yet", s("type")), detail: joined(s("date") || "No date", s("notes")) };
    case "goals": return { title: joined(s("student"), s("area") || "Goal"), detail: joined(s("text"), `${s("baseline") || 0} → ${s("target") || "?"}${s("unit") ? ` ${s("unit")}` : ""}`, s("targetDate") && `by ${s("targetDate")}`) };
    case "notes": return { title: s("body"), detail: joined(s("student") || "General", s("type"), s("date")) };
    case "students": return { title: s("name"), detail: joined(s("grade") && `Grade ${s("grade")}`, s("iepDate") && `IEP ${s("iepDate")}`, s("reevalDate") && `Reevaluation ${s("reevalDate")}`, s("disability1"), s("disability2"), s("accommodations")) };
    case "lessons": return { title: s("title"), detail: joined(s("subject"), s("group"), s("date"), s("objective")) };
    case "schedules": return { title: joined(s("student"), s("label") || "Schedule block"), detail: joined(s("day"), clock) };
    case "parentLogs": return { title: s("message"), detail: joined(s("student") || "General", s("guardian"), s("status"), s("date")) };
    case "attendance": return { title: joined(s("student"), s("status")), detail: joined(s("date"), s("className")) };
    case "behavior": return { title: joined(s("student"), `${Number(item.points) > 0 ? "+" : ""}${item.points} points`), detail: joined(s("reason"), s("date")) };
    case "grades": return { title: joined(s("student"), s("assignment")), detail: joined(item.missing ? "Missing" : item.excused ? "Excused" : item.score === null ? "No score" : `${item.score} of ${item.points}`, s("category"), s("date")) };
    case "ariseRecords": return { title: joined(s("student"), s("book")), detail: joined(s("score") && `Score ${s("score")}`, s("points") && `${s("points")} points`, s("date")) };
    case "emails": return { title: s("subject") || "Email", detail: joined(s("from"), s("action") && `To do: ${s("action")}`) };
  }
}

/** When there is no AI to ask: every line of pasted text becomes a to-do. */
export function linesToTasks(textValue: string, today: string): HubImportItems {
  const tasks = textValue.split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•▪◦·]|\[[ xX]?\]|\(?\d{1,3}[.)])\s*/, "").trim())
    .filter((line) => line.length > 1)
    .map((title) => ({ title, dueDate: "", recurring: "" }));
  return cleanHubImport({ tasks }, today);
}

const fold = (...parts: unknown[]) => parts.map((p) => String(p ?? "").trim().toLowerCase().replace(/\s+/g, " ")).join("|");

/** New rows go on top in these lists, the way the Hub's own forms add them. */
const NEWEST_FIRST = new Set<keyof Workspace>(["lessons", "notes", "ariseRecords", "behavior", "attendance", "parentLogs", "emails"]);

export type HubMergeResult = {
  workspace: Workspace;
  /** Rows added to each list. */
  added: Partial<Record<HubImportKind, number>>;
  /** Suggested items left out because the same thing is already in the Hub. */
  already: number;
  /** Students left out because the plan's caseload is full. */
  overPlan: number;
};

/**
 * Adds checked items to a workspace. Anything already there is not added twice,
 * and the caseload never grows past the plan (`seats`; null means no limit).
 */
/** Lists whose new items take the import's links. */
const LINKED_LISTS = new Set(["tasks", "notes", "meetings", "goals"]);

/**
 * Adds checked import items to the Hub. `links` (shared/hubLinks.ts), when given, go on every new
 * reminder, note, meeting and goal: what they were read from (a Drive file) and who they're about.
 */
export function mergeHubImport(workspace: Workspace, items: HubImportItems, makeId: () => string, seats: number | null, links?: import("./hubLinks").HubLink[]): HubMergeResult {
  const next: Workspace = { ...workspace };
  const added: HubMergeResult["added"] = {};
  let already = 0, overPlan = 0;

  // Each linked item also links to the caseload student it is about.
  const studentIds = new Map(workspace.students.map((x) => [fold(x.name), x.id]));
  const linksFor = (row: any) => {
    const sid = row?.student ? studentIds.get(fold(row.student)) : undefined;
    const all = [...(links || []), ...(sid ? [{ kind: "student" as const, id: sid }] : [])];
    return all.filter((l, i) => all.findIndex((x) => x.kind === l.kind && x.id === l.id) === i).slice(0, 30);
  };
  const add = <K extends keyof Workspace>(kind: HubImportKind, list: K, rows: any[], keyOf: (row: any) => string, build: (item: any) => any) => {
    const seen = new Set((workspace[list] as any[]).map(keyOf));
    const fresh: any[] = [];
    for (const item of rows) {
      const row = build(item);
      const key = keyOf(row);
      if (seen.has(key)) { already++; continue; }
      if (list === "students" && seats !== null && workspace.students.length + fresh.length >= seats) { overPlan++; continue; }
      seen.add(key);
      fresh.push({ id: makeId(), ...row, ...(links?.length && LINKED_LISTS.has(String(list)) ? { links: linksFor(row) } : {}) });
    }
    if (!fresh.length) return;
    (next as any)[list] = NEWEST_FIRST.has(list) ? [...fresh, ...(next[list] as any[])] : [...(next[list] as any[]), ...fresh];
    added[kind] = (added[kind] || 0) + fresh.length;
  };

  add("students", "students", items.students, (r) => fold(r.name), (i) => ({ ...i, ...cleanDisabilities(i.disability1, i.disability2) }));
  add("tasks", "tasks", items.tasks, (r) => fold(r.title, r.dueDate), (i) => ({ ...i, done: false }));
  add("events", "events", items.events, (r) => fold(r.title, r.date, r.start), (i) => i);
  add("meetings", "meetings", items.meetings, (r) => fold(r.student, r.type, r.date), (i) => ({ ...i, done: false }));
  add("notes", "notes", items.notes, (r) => fold(r.student, r.date, r.body), (i) => i);
  add("goals", "goals", items.goals || [], (r) => fold(r.student, r.text), (i) => {
    const baseline = Number(i.baseline) || 0, target = i.target === null || i.target === undefined || i.target === "" ? baseline : Number(i.target);
    return { student: String(i.student), area: String(i.area || "Goal"), text: String(i.text), baseline, target, unit: String(i.unit || ""), direction: target < baseline ? "down" : "up", startDate: String(i.startDate || ""), targetDate: String(i.targetDate || ""), points: [] };
  });
  add("lessons", "lessons", items.lessons, (r) => fold(r.title, r.date), (i) => i);
  add("schedules", "schedules", items.schedules, (r) => fold(r.student, r.day, r.start, r.label), (i) => i);
  add("parentLogs", "parentLogs", items.parentLogs, (r) => fold(r.student, r.date, r.message), (i) => i);
  add("attendance", "attendance", items.attendance, (r) => fold(r.student, r.date, r.className), (i) => i);
  add("behavior", "behavior", items.behavior, (r) => fold(r.student, r.date, r.reason, r.points), (i) => ({ ...i, points: Number(i.points) || 0 }));
  add("ariseRecords", "ariseRecords", items.ariseRecords, (r) => fold(r.student, r.book, r.date), (i) => i);
  add("emails", "emails", items.emails, (r) => fold(r.subject, r.from, r.date, String(r.body ?? "").slice(0, 80)), (i) => i);

  // A grade names its assignment; the assignment is made the first time it is seen.
  if (items.grades.length) {
    const assignments = [...next.assignments];
    const byTitle = new Map(assignments.map((a) => [fold(a.title), a]));
    const scored = new Set(next.gradeScores.map((g) => fold(g.assignmentId, g.student)));
    const fresh: GradeScore[] = [];
    for (const g of items.grades) {
      let assignment = byTitle.get(fold(g.assignment));
      if (!assignment) {
        assignment = { id: makeId(), title: String(g.assignment), category: String(g.category), points: Number(g.points) || 0, date: String(g.date) };
        assignments.push(assignment);
        byTitle.set(fold(assignment.title), assignment);
      }
      const key = fold(assignment.id, g.student);
      if (scored.has(key)) { already++; continue; }
      scored.add(key);
      fresh.push({ id: makeId(), assignmentId: assignment.id, student: String(g.student), score: g.score === null ? null : Number(g.score), missing: g.missing === true, excused: g.excused === true });
    }
    if (assignments.length !== next.assignments.length) next.assignments = assignments;
    if (fresh.length) { next.gradeScores = [...next.gradeScores, ...fresh]; added.grades = fresh.length; }
  }

  return { workspace: next, added, already, overPlan };
}

/** "9 to-dos and reminders, 3 calendar" style summary of what was added. */
export function describeHubAdded(result: Pick<HubMergeResult, "added" | "already" | "overPlan">): string {
  const parts = HUB_IMPORT_KINDS.filter((kind) => result.added[kind]).map((kind) => `${result.added[kind]} in ${HUB_IMPORT[kind].label}`);
  const lines = [parts.length ? `Added ${parts.join(", ")}.` : "Nothing new was added."];
  if (result.already) lines.push(`${result.already} ${result.already === 1 ? "was" : "were"} already in your Hub.`);
  if (result.overPlan) lines.push(`${result.overPlan} ${result.overPlan === 1 ? "student was" : "students were"} left out because your caseload is full.`);
  return lines.join(" ");
}

// ─── Changing a student ─────────────────────────────────────────────────────

/**
 * A student's two disabilities, tidied. A student with only one has it as disability 1,
 * and the same thing typed twice is kept once.
 */
export function cleanDisabilities(first: unknown, second: unknown): { disability1: string; disability2: string } {
  const tidy = (value: unknown) => (value === null || value === undefined || typeof value === "object" ? "" : String(value)).replace(/\s+/g, " ").trim().slice(0, DISABILITY_MAX);
  const a = tidy(first), b = tidy(second);
  if (!a) return { disability1: b, disability2: "" };
  return { disability1: a, disability2: fold(a) === fold(b) ? "" : b };
}

//
// Every other tab files its rows under a student's name, so when a name is
// corrected on the caseload those rows have to follow it.

/** The lists whose rows name a student. */
export const STUDENT_LISTS = ["meetings", "notes", "ariseRecords", "behavior", "attendance", "gradeScores", "parentLogs", "schedules", "guides", "goals", "services", "serviceLogs"] as const;

export type StudentChange =
  /** `moved` is how many rows in the other tabs now carry the new name. */
  | { ok: true; workspace: Workspace; moved: number }
  | { ok: false; message: string };

/**
 * Saves changes to a student who is already on the caseload. When the name
 * changes, the meetings, notes, grades and other rows filed under the old name
 * are filed under the new one, so nothing is left behind. Two students can't
 * end up with the same name, because their rows could not be told apart.
 */
export function updateStudent(workspace: Workspace, studentId: string, changes: Omit<Student, "id">): StudentChange {
  const current = workspace.students.find((s) => s.id === studentId);
  if (!current) return { ok: false, message: "That student is no longer on your caseload." };
  const name = String(changes.name ?? "").replace(/\s+/g, " ").trim();
  if (!name) return { ok: false, message: "A student needs a name." };
  const was = fold(current.name);
  const others = workspace.students.filter((s) => s.id !== studentId);
  const taken = fold(name) !== was ? others.find((s) => fold(s.name) === fold(name)) : undefined;
  if (taken) return { ok: false, message: `${taken.name} is already on your caseload.` };
  const next: Workspace = { ...workspace, students: workspace.students.map((s) => (s.id === studentId ? { ...s, ...changes, id: s.id, name } : s)) };
  let moved = 0;
  // If another student already shares the old name, there is no telling whose rows are whose, so they stay put.
  if (name !== current.name && was && !others.some((s) => fold(s.name) === was)) {
    for (const list of STUDENT_LISTS) {
      const rows = workspace[list] as Array<{ student: string }>;
      if (!rows.some((row) => fold(row.student) === was && row.student !== name)) continue;
      (next as any)[list] = rows.map((row) => {
        if (fold(row.student) !== was || row.student === name) return row;
        moved++;
        return { ...row, student: name };
      });
    }
  }
  return { ok: true, workspace: next, moved };
}

export type StudentAdd =
  | { ok: true; workspace: Workspace }
  | { ok: false; message: string };

/**
 * Adds a student to the caseload. The name has to be new, because the other tabs file their rows
 * under it, and the caseload never grows past the plan (`seats`; null means no limit).
 */
export function addStudent(workspace: Workspace, input: Omit<Student, "id">, makeId: () => string, seats: number | null): StudentAdd {
  const name = String(input.name ?? "").replace(/\s+/g, " ").trim();
  if (!name) return { ok: false, message: "A student needs a name." };
  const taken = workspace.students.find((s) => fold(s.name) === fold(name));
  if (taken) return { ok: false, message: `${taken.name} is already on your caseload.` };
  if (seats !== null && workspace.students.length >= seats) return { ok: false, message: `Your plan covers ${seats.toLocaleString("en-US")} students, and your caseload is full.` };
  return { ok: true, workspace: { ...workspace, students: [...workspace.students, { ...input, id: makeId(), name }] } };
}

/** Puts a calendar's fresh events in place of its old ones. Events the teacher typed in are untouched. */
export function replaceCalendarEvents(workspace: Workspace, calendar: HubCalendar, events: Omit<HubEvent, "id" | "calendarId">[], makeId: () => string): Workspace {
  const kept = workspace.events.filter((event) => event.calendarId !== calendar.id);
  // A fresh read hands every event a new id, so a check mark is carried over by what the event is.
  const key = (e: Pick<HubEvent, "title" | "date" | "start">) => `${e.title}\n${e.date}\n${e.start}`;
  const checked = new Set(workspace.events.filter((e) => e.calendarId === calendar.id && e.done).map(key));
  // From a calendar that is followed for its busy times only, nothing but the times is kept.
  const read = calendar.busyOnly ? events.map((e) => ({ ...e, title: "Busy", location: "", notes: "" })) : events;
  const fresh = read.slice(0, HUB_IMPORT_LIMITS.calendarEvents).map((event): HubEvent => ({ id: makeId(), ...event, calendarId: calendar.id, ...(checked.has(key(event)) ? { done: true } : {}) }));
  const calendars = workspace.calendars.some((c) => c.id === calendar.id)
    ? workspace.calendars.map((c) => (c.id === calendar.id ? calendar : c))
    : [...workspace.calendars, calendar];
  return { ...workspace, events: [...kept, ...fresh], calendars };
}

/** Takes a connected calendar, and every event that came from it, out of the workspace. */
export function removeCalendar(workspace: Workspace, calendarId: string): Workspace {
  return { ...workspace, calendars: workspace.calendars.filter((c) => c.id !== calendarId), events: workspace.events.filter((e) => e.calendarId !== calendarId) };
}
