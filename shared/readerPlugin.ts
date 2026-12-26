// The Arise Reader plugin (Dec 22, 2026; the owner's pick, "The Collection": the best of five layouts in one).
// A teacher's, admin's or parent's Arise Reader inside every hub (LifeHub, FamilyHub and WorkHub, #/pro?app=reader),
// in the hub's own look: the greeting and buttons, the Reader's pages as tabs, the four counts as one strip, the
// two challenges as slim notes, "Needs you today" as a small Yes / No / Grade board, the class at a glance and the
// top readers, and the students as a table or cards. The screen is client/src/components/reader-plugin/ReaderPlugin.tsx;
// the pages behind the tabs are the Reader's own (components/teacher-hub/HubReaderTools.tsx).
//
// What is worked out from the Reader's data (counts, the board, the class list) lives here, so it is tested.

/** Who the plugin is for: staff (teachers and the admin) get the class tools, parents their children's reading. */
export type ReaderRole = "staff" | "parent" | "none";
export function readerRole(user: { role?: string | null; isAdmin?: boolean | null } | null | undefined): ReaderRole {
  if (!user) return "none";
  if (user.isAdmin || user.role === "teacher") return "staff";
  if (user.role === "parent") return "parent";
  return "none";
}

/** Every page of the Reader, as the plugin's menu: the same pages as the Reader's own (pages/TeacherReader.tsx's
 *  menu, its Admin part and every part of the admin console's Settings, Banners included), in groups.
 *  `id`: a Reader tab (components/teacher-hub/HubReaderTools.tsx), one of the Reader page's own views, an admin
 *  console section ("admin:<section>"), one part of its Overview ("adminpart:<part>") or of its Settings
 *  ("settings:<part>"). `bar`: also in the tab bar across the top. `web`: a page of the website the To Do iPhone
 *  app doesn't have (script/todoBundle.mjs), so the app leaves it off. */
export type ReaderPage = { id: string; label: string; group: ReaderGroup; bar?: boolean; web?: boolean };
export type ReaderGroup = "Class" | "School" | "Help" | "Admin console" | "Admin settings" | "Your children";

const STAFF: ReaderPage[] = [
  { id: "reader", label: "Overview", group: "Class", bar: true },
  { id: "readerStudents", label: "My Students", group: "Class", bar: true },
  { id: "readerApprovals", label: "Approvals", group: "Class", bar: true },
  { id: "readerQuizzes", label: "Quizzes & grading", group: "Class", bar: true },
  { id: "readerCatalog", label: "Book catalog", group: "Class" },
  { id: "readerLive", label: "Live quiz", group: "Class" },
  { id: "readerParents", label: "Parents", group: "Class" },
  { id: "readerAdvisory", label: "View all students", group: "Class" },
  { id: "english", label: "English learners", group: "Class" },
  { id: "readerScenes", label: "Scenes", group: "Class" },
  { id: "readerGames", label: "Game time", group: "Class" },
  { id: "readerPrizes", label: "Prizes", group: "Class" },
  { id: "paraTeam", label: "Para Team", group: "Class" },
  { id: "challenge", label: "Advisory Challenge", group: "School" },
  { id: "leaderboard", label: "Leaderboard", group: "School", bar: true },
  { id: "whatsnew", label: "What's new", group: "Help" },
  { id: "help", label: "Help & FAQ", group: "Help" },
];
/** The admin console, section by section (lib/adminSections.ts), then Settings part by part. */
const ADMIN: ReaderPage[] = [
  { id: "admin:overview", label: "Overview", group: "Admin console" },
  { id: "adminpart:attention", label: "Needs attention", group: "Admin console" },
  { id: "adminpart:actions", label: "Quick actions", group: "Admin console" },
  { id: "adminpart:leaderboard", label: "Student leaderboard", group: "Admin console" },
  { id: "admin:stats", label: "Stats", group: "Admin console" },
  { id: "admin:updates", label: "News & updates", group: "Admin console" },
  { id: "admin:todo", label: "Needs review", group: "Admin console" },
  { id: "admin:inbox", label: "Inbox", group: "Admin console" },
  { id: "admin:people", label: "People", group: "Admin console" },
  { id: "admin:library", label: "Library", group: "Admin console" },
  { id: "admin:competitions", label: "Competitions", group: "Admin console" },
  { id: "admin:releases", label: "Releases", group: "Admin console" },
  { id: "admin:builder", label: "Plugin builder", group: "Admin console" },
  { id: "admin:schools", label: "Schools & plans", group: "Admin console" },
  { id: "adminlink:progress", label: "Student progress", group: "Admin console", web: true },
  { id: "adminlink:polls", label: "Polls", group: "Admin console", web: true },
  { id: "settings:programs", label: "Arise programs", group: "Admin settings" },
  { id: "settings:alerts", label: "Notifications", group: "Admin settings" },
  { id: "settings:banners", label: "Banners", group: "Admin settings" },
  { id: "settings:family-emails", label: "Family emails", group: "Admin settings" },
  { id: "settings:club", label: "Club & play time", group: "Admin settings" },
  { id: "settings:ai", label: "AI quizzes", group: "Admin settings" },
  { id: "settings:extras", label: "Competition & extras", group: "Admin settings" },
  { id: "settings:security", label: "Proctor password", group: "Admin settings" },
];
const PARENT: ReaderPage[] = [
  { id: "reader", label: "Overview", group: "Your children", bar: true },
  { id: "children", label: "My children", group: "Your children", bar: true },
  { id: "prizes", label: "Prizes to win", group: "Your children", bar: true },
  { id: "leaderboard", label: "Leaderboard", group: "Your children", bar: true },
  { id: "whatsnew", label: "What's new", group: "Help", bar: true },
];

/** The pages one person has: a teacher's, plus the admin console for the admin; a parent's (Prizes only at a prize
 *  school, shared/prizeSchool.ts). `app`: in the To Do iPhone app, which leaves the website-only pages off. */
export function readerPages(who: { role: ReaderRole; isAdmin?: boolean; prizes?: boolean; app?: boolean }): ReaderPage[] {
  const list = who.role === "parent" ? PARENT.filter((p) => p.id !== "prizes" || who.prizes) : who.role === "staff" ? [...STAFF, ...(who.isAdmin ? ADMIN : [])] : [];
  return who.app ? list.filter((p) => !p.web) : list;
}
export const READER_GROUPS: readonly ReaderGroup[] = ["Your children", "Class", "School", "Admin console", "Admin settings", "Help"];

/** Every page id the plugin knows, for checking one remembered from an earlier visit. */
export const isReaderPage = (v: unknown, pages: readonly ReaderPage[]): v is string => typeof v === "string" && pages.some((p) => p.id === v);

/** The Reader tabs (HubReaderTools.tsx) among the pages. */
export const READER_TOOL_TABS = ["readerLive", "readerScenes", "readerStudents", "readerAdvisory", "readerApprovals", "readerParents", "readerQuizzes", "readerGames", "readerPrizes", "readerCatalog"] as const;
export const isToolTab = (id: string): id is (typeof READER_TOOL_TABS)[number] => (READER_TOOL_TABS as readonly string[]).includes(id);

/** "Conservatory Green Middle School (Denver, CO)" → "Conservatory Green MS". */
export const shortSchool = (name: string) => name.replace(/\s*\(.*\)\s*$/, "").replace(/\bMiddle School\b/, "MS").replace(/\bHigh School\b/, "HS").replace(/\bElementary School\b/, "ES").trim();

export const greeting = (hour: number) => (hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening");

/** "Ms. Chase" stays; a bare "Dana Chase" becomes "Dana". */
export function helloName(displayName: string | null | undefined): string {
  const name = String(displayName || "").trim();
  if (!name) return "";
  if (/^(mr|mrs|ms|miss|mx|dr|coach)\.?\s/i.test(name)) return name;
  return name.split(/\s+/)[0];
}

type Raw = Record<string, any>;
const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** One student in the class list. */
export type ClassStudent = { id: number; name: string; username: string; points: number; quizzes: number; passed: number };
export function cleanStudents(list: unknown): ClassStudent[] {
  if (!Array.isArray(list)) return [];
  return list.filter((s) => s && Number.isFinite(Number(s.id))).map((s: Raw) => ({
    id: Number(s.id),
    name: str(s.displayName || s.display_name || s.username) || "Student",
    username: str(s.username),
    points: Math.round(num(s.totalPoints ?? s.total_points) * 10) / 10,
    quizzes: num(s.quizzesTaken ?? s.quizzes_taken),
    passed: num(s.quizzesMastered ?? s.quizzes_mastered),
  }));
}

/** How a student is doing, for the class list: no quiz yet, an answer waiting to be graded, or on track. */
export type StudentStatus = "nudge" | "waiting" | "track";
export function studentStatus(s: ClassStudent, waitingIds: ReadonlySet<number>): StudentStatus {
  if (waitingIds.has(s.id)) return "waiting";
  if (s.quizzes === 0) return "nudge";
  return "track";
}
export const STATUS_LABEL: Record<StudentStatus, string> = { nudge: "Needs a nudge", waiting: "Answer to grade", track: "On track" };

/** The most points first, then the most quizzes passed, then by name. */
export function byPoints(list: readonly ClassStudent[]): ClassStudent[] {
  return [...list].sort((a, b) => b.points - a.points || b.passed - a.passed || a.name.localeCompare(b.name));
}

/** The class at a glance: quizzes taken and passed, the share passed and all points together. */
export function classGlance(list: readonly ClassStudent[]) {
  const quizzes = list.reduce((n, s) => n + s.quizzes, 0);
  const passed = list.reduce((n, s) => n + Math.min(s.passed, s.quizzes || s.passed), 0);
  const points = Math.round(list.reduce((n, s) => n + s.points, 0));
  const reading = list.filter((s) => s.quizzes > 0).length;
  return { students: list.length, reading, quizzes, passed, passRate: quizzes ? Math.round((passed / quizzes) * 100) : 0, points };
}

/** One card on the "Needs you today" board. `action` is what its button does. */
export type BoardCard =
  | { key: string; kind: "join"; id: number; title: string; sub: string }
  | { key: string; kind: "grade-change"; id: number; title: string; sub: string }
  | { key: string; kind: "answer"; id: number; title: string; sub: string }
  | { key: string; kind: "book"; id: number; title: string; sub: string };
export type BoardColumn = { id: "approve" | "grade" | "requests"; title: string; total: number; cards: BoardCard[]; more: number };

/** "2 days" since a date, or "today". */
export function waitingFor(iso: unknown, now = Date.now()): string {
  const t = Date.parse(str(iso));
  if (!Number.isFinite(t)) return "";
  const days = Math.floor((now - t) / 86_400_000);
  return days <= 0 ? "today" : days === 1 ? "1 day" : `${days} days`;
}

/** The board's three columns, from what the Reader's APIs return. Each column shows up to `max` cards. */
export function needsToday(raw: { joining?: unknown; gradeChanges?: unknown; answers?: unknown; answersPending?: number; books?: unknown }, max = 3): BoardColumn[] {
  const arr = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(Boolean) : []);
  const approve: BoardCard[] = [
    ...arr(raw.joining).map((s): BoardCard => ({ key: `j${s.id}`, kind: "join", id: Number(s.id), title: str(s.displayName || s.display_name || s.username) || "A student", sub: "Wants to join your class" })),
    ...arr(raw.gradeChanges).map((r): BoardCard => ({ key: `g${r.id}`, kind: "grade-change", id: Number(r.id), title: str(r.displayName || r.username) || "A student", sub: r.oldGrade ? `Grade ${str(r.oldGrade)} → ${str(r.newGrade)}` : `Asks for grade ${str(r.newGrade)}` })),
  ];
  const answers = arr(raw.answers).filter((a) => a.status !== "graded");
  const grade: BoardCard[] = answers.map((a): BoardCard => ({ key: `a${a.id}`, kind: "answer", id: Number(a.id), title: str(a.studentName) || "A student", sub: str(a.bookTitle) || "Reading response" }));
  const requests: BoardCard[] = arr(raw.books).map((b): BoardCard => ({ key: `b${b.id}`, kind: "book", id: Number(b.id), title: str(b.studentName) || "A student", sub: b.bookTitle ? `“${str(b.bookTitle)}”` : str(b.message) || "Asked for a book" }));
  const gradeTotal = Math.max(grade.length, num(raw.answersPending));
  const col = (id: BoardColumn["id"], title: string, cards: BoardCard[], total = cards.length): BoardColumn => ({ id, title, total, cards: cards.slice(0, max), more: Math.max(0, total - Math.min(max, cards.length)) });
  return [col("approve", "To approve", approve), col("grade", "To grade", grade, gradeTotal), col("requests", "Book requests", requests)];
}

/** The small line under each count. */
export function countLines(c: { students: number; reading?: number; approve: number; grade: number; books: number; oldestApprove?: string; newestBook?: string }) {
  return {
    students: c.reading === undefined ? (c.students === 1 ? "1 student" : `${c.students} students`) : `${c.reading} reading`,
    approve: c.approve ? (c.oldestApprove && c.oldestApprove !== "today" ? `oldest ${c.oldestApprove}` : "new today") : "all done",
    grade: c.grade ? `about ${Math.max(2, c.grade * 2)} min` : "all graded",
    books: c.books ? (c.newestBook === "today" ? "new today" : "waiting") : "none waiting",
  };
}

/** The class list's quick filters. */
export type RosterFilter = "all" | "nudge" | "top";
export function filterRoster(list: readonly ClassStudent[], filter: RosterFilter, waitingIds: ReadonlySet<number>, query = ""): ClassStudent[] {
  const q = query.trim().toLowerCase();
  let out = byPoints(list).filter((s) => !q || s.name.toLowerCase().includes(q) || s.username.toLowerCase().includes(q));
  if (filter === "nudge") out = out.filter((s) => studentStatus(s, waitingIds) === "nudge");
  if (filter === "top") out = out.slice(0, 10);
  return out;
}
