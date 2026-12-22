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

/** The tabs across the top, in order. "reader" is the plugin's own Overview; the rest are the Reader's pages.
 *  `more`: shown under "More" so the bar stays on one line. */
export const READER_PLUGIN_TABS = [
  { id: "reader", label: "Overview" },
  { id: "readerStudents", label: "Students" },
  { id: "readerApprovals", label: "Approvals" },
  { id: "readerQuizzes", label: "Grading" },
  { id: "readerParents", label: "Parents" },
  { id: "readerCatalog", label: "Book catalog", more: true },
  { id: "readerLive", label: "Live quiz", more: true },
  { id: "readerAdvisory", label: "View all students", more: true },
  { id: "readerScenes", label: "Scenes", more: true },
  { id: "readerGames", label: "Game time", more: true },
  { id: "readerPrizes", label: "Prizes", more: true },
] as const;
export type ReaderPluginTab = (typeof READER_PLUGIN_TABS)[number]["id"];
export const isReaderPluginTab = (v: unknown): v is ReaderPluginTab => READER_PLUGIN_TABS.some((t) => t.id === v);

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
