// Arise Classroom (Dec 3, 2026): a Canvas-style student work portal. A teacher (or a parent homeschooling) makes a
// course, adds students, and posts assignments with rubrics, announcements and discussions; students sign in with the
// class code and their own code (no account, no email), turn work in, see their grades, rubric scores and feedback, and
// post in discussions. The teacher grades in a SpeedGrader and sees everything in a gradebook.
//
// Everything that changes a course goes through teacherOp or studentOp: pure functions, the same rules on the server
// (server/classPortal.ts) and in the tests. The server keeps one JSON file per course and applies ops one at a time.

import { QUIZ_LIMITS, cleanQuestion, markAnswer, questionsFor, type QuizQ } from "./onlineQuiz";

export const PORTAL_LIMITS = {
  courses: 40, students: 200, assignments: 300, announcements: 200, discussions: 120, posts: 600, criteria: 12, ratings: 6,
  title: 140, text: 20_000, comment: 4_000, name: 80, files: 6, fileBytes: 15 * 1024 * 1024, link: 600,
} as const;

export type SubmissionKind = "text" | "link" | "file" | "paper" | "quiz";
export const SUBMISSION_KINDS: { id: SubmissionKind; label: string; blurb: string }[] = [
  { id: "quiz", label: "Online quiz", blurb: "Students take it here and it grades itself" },
  { id: "text", label: "Typed answer", blurb: "Students type or paste their work" },
  { id: "file", label: "File upload", blurb: "Photos, PDFs, documents" },
  { id: "link", label: "Link", blurb: "A Google Doc, slides, a video…" },
  { id: "paper", label: "On paper / in class", blurb: "Nothing to turn in online; you just grade it" },
];

export type RubricRating = { id: string; label: string; points: number; description: string };
export type RubricCriterion = { id: string; title: string; description: string; ratings: RubricRating[] };
export type Rubric = { criteria: RubricCriterion[] };

export type FileRef = { id: string; name: string; type: string; size: number };

/** An assignment that is a quiz (Dec 3, 2026): the same questions and grading as Arise Quizzes (shared/onlineQuiz.ts),
 *  taken inside the portal, scored into the gradebook. Each question is worth the same share of the points. */
export type ClassQuiz = {
  questions: QuizQ[];
  /** Questions and choices in a different order for each student. */
  shuffle: boolean;
  /** A time limit in minutes (0 for none). */
  minutes: number;
  /** How many times a student can take it (0 for no limit). The last try counts. */
  attempts: number;
  /** After turning it in: "after" shows right and wrong and the right answers; "score" only the score. */
  showAnswers: "after" | "score";
};

export type Assignment = {
  id: string; title: string; instructions: string; groupId: string; points: number;
  /** ISO date-time it's due ("" for no due date). */
  due: string;
  kinds: SubmissionKind[];
  rubric: Rubric | null;
  published: boolean;
  allowLate: boolean;
  attachments: FileRef[];
  /** When it's a quiz (kinds is ["quiz"]). */
  quiz: ClassQuiz | null;
  createdAt: string;
};

export type Group = { id: string; name: string; weight: number };
export type Announcement = { id: string; title: string; body: string; at: string; pinned: boolean };
export type Post = { id: string; author: string; name: string; body: string; at: string; parent: string };
export type Discussion = { id: string; title: string; prompt: string; at: string; locked: boolean; mustPostFirst: boolean; posts: Post[] };

export type Comment = { by: "teacher" | "student"; name: string; body: string; at: string };
export type Submission = {
  text: string; link: string; files: FileRef[];
  submittedAt: string; attempts: number;
  /** Points ("" while ungraded). */
  score: number | null;
  /** Rubric: the rating chosen in each criterion. */
  rubric: Record<string, string>;
  comments: Comment[];
  gradedAt: string;
  excused: boolean;
  /** The teacher marked it missing (or took the mark off with false). */
  missing: boolean | null;
  /** A quiz's answers and marks (1 right, 0 wrong, null for a written answer the teacher reads), when it started, and
   *  how many times it has been taken. */
  quiz?: { answers: Record<string, string>; marks: Record<string, 0 | 1 | null>; startedAt: string; tries: number };
};

export type Student = { id: string; name: string; code: string; addedAt: string; lastSeen: string };

export type Course = {
  id: string; ownerId: number; teacherName: string; name: string; section: string; color: string; code: string;
  createdAt: string; updatedAt: string;
  /** Students may join with the class code and their name (they get their own code then). */
  selfJoin: boolean;
  /** Assignment groups count by weight (Homework 20%, Tests 50%…) instead of by points. */
  weighted: boolean;
  /** Work past due that was never turned in counts as zero in the grade. */
  missingZero: boolean;
  groups: Group[];
  students: Student[];
  assignments: Assignment[];
  announcements: Announcement[];
  discussions: Discussion[];
  /** By assignment id, then student id. */
  submissions: Record<string, Record<string, Submission>>;
};

export const COURSE_COLORS = ["#4f46e5", "#0d9488", "#db2777", "#d97706", "#2563eb", "#16a34a", "#9333ea", "#dc2626", "#0891b2", "#475569"];
const CODE_ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const portalId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export function newCode(len = 6, rnd: () => number = Math.random): string {
  let out = "";
  for (let i = 0; i < len; i++) out += CODE_ABC[Math.floor(rnd() * CODE_ABC.length)];
  return out;
}
export const isCode = (v: unknown) => typeof v === "string" && /^[A-Z2-9]{6}$/.test(v);
/** What a person typed as a code, cleaned: letters and digits, upper case, look-alikes (O/0, I/1) dropped as the codes never use them. */
export const cleanCode = (v: unknown) => String(v ?? "").toUpperCase().replace(/[^A-Z2-9]/g, "").slice(0, 6);

const str = (v: unknown, max: number) => (typeof v === "string" ? v : v == null ? "" : String(v)).replace(/\u0000/g, "").trim().slice(0, max);
const num = (v: unknown, lo: number, hi: number, dflt: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n * 100) / 100)) : dflt; };
const isoOr = (v: unknown) => { const s = str(v, 40); return s && !Number.isNaN(Date.parse(s)) ? new Date(s).toISOString() : ""; };
const okLink = (v: unknown) => { const s = str(v, PORTAL_LIMITS.link); return /^https?:\/\/[^\s]+$/i.test(s) ? s : ""; };
const okId = (v: unknown) => (typeof v === "string" && /^[a-z0-9]{4,24}$/.test(v) ? v : "");

export function newCourse(ownerId: number, teacherName: string, b: { name?: unknown; section?: unknown; color?: unknown }, now: string, code: string): Course {
  const color = COURSE_COLORS.includes(String(b.color)) ? String(b.color) : COURSE_COLORS[0];
  return {
    id: portalId(), ownerId, teacherName: str(teacherName, PORTAL_LIMITS.name) || "Your teacher", name: str(b.name, PORTAL_LIMITS.title) || "My class", section: str(b.section, 60),
    color, code, createdAt: now, updatedAt: now, selfJoin: false, weighted: false, missingZero: false,
    groups: [{ id: portalId(), name: "Assignments", weight: 100 }], students: [], assignments: [], announcements: [], discussions: [], submissions: {},
  };
}

export function cleanRubric(raw: unknown): Rubric | null {
  const r = raw as any;
  if (!r || !Array.isArray(r.criteria)) return null;
  const criteria: RubricCriterion[] = r.criteria.slice(0, PORTAL_LIMITS.criteria).map((c: any) => ({
    id: okId(c?.id) || portalId(), title: str(c?.title, 120), description: str(c?.description, 600),
    ratings: (Array.isArray(c?.ratings) ? c.ratings : []).slice(0, PORTAL_LIMITS.ratings).map((x: any) => ({ id: okId(x?.id) || portalId(), label: str(x?.label, 60), points: num(x?.points, 0, 1000, 0), description: str(x?.description, 400) }))
      .sort((a: RubricRating, b: RubricRating) => b.points - a.points),
  })).filter((c: RubricCriterion) => c.title && c.ratings.length);
  return criteria.length ? { criteria } : null;
}
/** The most a rubric can give: the top rating of each criterion. */
export const rubricMax = (r: Rubric | null) => (r ? r.criteria.reduce((n, c) => n + Math.max(0, ...c.ratings.map((x) => x.points)), 0) : 0);
/** The points the chosen ratings add up to (null if nothing is chosen). */
export function rubricScore(r: Rubric | null, chosen: Record<string, string>): number | null {
  if (!r) return null;
  let total = 0, any = false;
  for (const c of r.criteria) { const pick = c.ratings.find((x) => x.id === chosen[c.id]); if (pick) { total += pick.points; any = true; } }
  return any ? Math.round(total * 100) / 100 : null;
}
/** A ready rubric to start from: each criterion with Excellent / Proficient / Developing / Beginning. */
export function starterRubric(titles: string[], top = 4): Rubric {
  const steps: [string, number][] = [["Excellent", 1], ["Proficient", 0.75], ["Developing", 0.5], ["Beginning", 0.25]];
  return { criteria: titles.map((t) => ({ id: portalId(), title: t, description: "", ratings: steps.map(([label, f]) => ({ id: portalId(), label, points: Math.round(top * f * 100) / 100, description: "" })) })) };
}

export function cleanClassQuiz(raw: any): ClassQuiz {
  const questions = (Array.isArray(raw?.questions) ? raw.questions : []).slice(0, QUIZ_LIMITS.questions).map((q: any, i: number) => cleanQuestion(q, `q${i + 1}`)).filter(Boolean) as QuizQ[];
  const ids = new Set<string>();
  for (const [i, q] of questions.entries()) { if (ids.has(q.id)) q.id = `q${i + 1}x${i}`; ids.add(q.id); }
  return { questions, shuffle: !!raw?.shuffle, minutes: num(raw?.minutes, 0, 240, 0), attempts: Math.round(num(raw?.attempts, 0, 10, 1)), showAnswers: raw?.showAnswers === "score" ? "score" : "after" };
}
/** A quiz's score: each question the same share of the points. Null while a written answer waits for the teacher. */
export function quizScore(a: Pick<Assignment, "points" | "quiz">, marks: Record<string, 0 | 1 | null>): number | null {
  const qs = a.quiz?.questions ?? [];
  if (!qs.length) return 0;
  if (qs.some((q) => marks[q.id] === null)) return null;
  const right = qs.filter((q) => marks[q.id] === 1).length;
  return Math.round((right / qs.length) * a.points * 100) / 100;
}

export function cleanAssignment(raw: any, groups: Group[], prev?: Assignment, now = new Date().toISOString()): Assignment {
  let kinds = (Array.isArray(raw?.kinds) ? raw.kinds : prev?.kinds ?? ["text"]).filter((k: unknown): k is SubmissionKind => SUBMISSION_KINDS.some((s) => s.id === k));
  // A quiz is taken in the portal: nothing else is turned in with it.
  if (kinds.includes("quiz")) kinds = ["quiz"];
  const rubric = raw?.rubric === undefined ? prev?.rubric ?? null : cleanRubric(raw.rubric);
  const pts = raw?.points === undefined ? prev?.points ?? 10 : num(raw.points, 0, 10_000, 10);
  return {
    id: prev?.id ?? portalId(),
    title: str(raw?.title ?? prev?.title, PORTAL_LIMITS.title) || "Untitled assignment",
    instructions: str(raw?.instructions ?? prev?.instructions, PORTAL_LIMITS.text),
    groupId: groups.some((g) => g.id === raw?.groupId) ? raw.groupId : prev && groups.some((g) => g.id === prev.groupId) ? prev.groupId : groups[0]?.id ?? "",
    points: pts,
    due: raw?.due === undefined ? prev?.due ?? "" : isoOr(raw.due),
    kinds: kinds.length ? [...new Set(kinds)] : ["paper"],
    rubric,
    published: raw?.published === undefined ? prev?.published ?? false : !!raw.published,
    allowLate: raw?.allowLate === undefined ? prev?.allowLate ?? true : !!raw.allowLate,
    attachments: raw?.attachments === undefined ? prev?.attachments ?? [] : cleanFiles(raw.attachments),
    quiz: kinds.includes("quiz") ? cleanClassQuiz(raw?.quiz === undefined ? prev?.quiz : raw.quiz) : null,
    createdAt: prev?.createdAt ?? now,
  };
}
export const cleanFiles = (raw: unknown): FileRef[] => (Array.isArray(raw) ? raw : []).slice(0, PORTAL_LIMITS.files)
  .map((f: any) => ({ id: okId(f?.id), name: str(f?.name, 120) || "file", type: str(f?.type, 100), size: num(f?.size, 0, PORTAL_LIMITS.fileBytes, 0) })).filter((f) => f.id);

const blankSub = (): Submission => ({ text: "", link: "", files: [], submittedAt: "", attempts: 0, score: null, rubric: {}, comments: [], gradedAt: "", excused: false, missing: null });
export const subOf = (c: Course, aid: string, sid: string): Submission => c.submissions[aid]?.[sid] ?? blankSub();

// ─── Where each piece of work stands ───

export type WorkStatus = "graded" | "excused" | "submitted" | "late" | "missing" | "due" | "open";
export const STATUS_LABEL: Record<WorkStatus, string> = { graded: "Graded", excused: "Excused", submitted: "Turned in", late: "Turned in late", missing: "Missing", due: "Not turned in", open: "To do" };

export function workStatus(a: Assignment, s: Submission | undefined, now: string): WorkStatus {
  const sub = s ?? blankSub();
  if (sub.excused) return "excused";
  if (sub.score !== null) return "graded";
  const turnedIn = !!sub.submittedAt;
  const late = turnedIn && !!a.due && sub.submittedAt > a.due;
  if (turnedIn) return late ? "late" : "submitted";
  if (sub.missing === true) return "missing";
  if (a.due && now > a.due) return sub.missing === false || a.kinds.every((k) => k === "paper") ? "due" : "missing";
  return "open";
}
export const isLate = (a: Assignment, s: Submission | undefined) => !!s?.submittedAt && !!a.due && s.submittedAt > a.due;
/** Waiting for the teacher: turned in and not yet graded. */
export const needsGrading = (a: Assignment, s: Submission | undefined) => !!s?.submittedAt && s.score === null && !s.excused;

// ─── Grades ───

export const LETTERS: [number, string][] = [[93, "A"], [90, "A-"], [87, "B+"], [83, "B"], [80, "B-"], [77, "C+"], [73, "C"], [70, "C-"], [67, "D+"], [60, "D"], [0, "F"]];
export const letterOf = (pct: number | null) => (pct === null ? "" : LETTERS.find(([min]) => pct >= min)![1]);

/** A student's course grade: by points, or by group weight when the course is weighted. Ungraded work doesn't count;
 *  missing work counts as zero only if the course says so. Excused work never counts. */
export function courseGrade(c: Course, sid: string, now: string): { percent: number | null; earned: number; possible: number; letter: string; byGroup: Record<string, number | null> } {
  const byGroupPts: Record<string, { e: number; p: number }> = {};
  let earned = 0, possible = 0;
  for (const a of c.assignments) {
    if (!a.published || a.points <= 0) continue;
    const s = c.submissions[a.id]?.[sid];
    const st = workStatus(a, s, now);
    let got: number | null = null;
    if (st === "graded") got = s!.score!;
    else if (st === "missing" && c.missingZero) got = 0;
    if (got === null) continue;
    earned += got; possible += a.points;
    const g = (byGroupPts[a.groupId] ??= { e: 0, p: 0 }); g.e += got; g.p += a.points;
  }
  const byGroup: Record<string, number | null> = {};
  for (const g of c.groups) { const x = byGroupPts[g.id]; byGroup[g.id] = x && x.p > 0 ? Math.round((x.e / x.p) * 1000) / 10 : null; }
  let percent: number | null;
  if (c.weighted) {
    const used = c.groups.filter((g) => byGroup[g.id] !== null && g.weight > 0);
    const w = used.reduce((n, g) => n + g.weight, 0);
    percent = w ? Math.round((used.reduce((n, g) => n + (byGroup[g.id]! * g.weight), 0) / w) * 10) / 10 : null;
  } else percent = possible > 0 ? Math.round((earned / possible) * 1000) / 10 : null;
  return { percent, earned: Math.round(earned * 100) / 100, possible, letter: letterOf(percent), byGroup };
}

/** The gradebook as CSV: a row per student, a column per published assignment, then the total. */
export function gradebookCsv(c: Course, now: string): string {
  const cols = c.assignments.filter((a) => a.published);
  const q = (v: unknown) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ["Student", ...cols.map((a) => `${a.title} (${a.points})`), "Total %", "Grade"];
  const rows = c.students.map((st) => {
    const g = courseGrade(c, st.id, now);
    return [st.name, ...cols.map((a) => { const s = c.submissions[a.id]?.[st.id]; const w = workStatus(a, s, now); return w === "graded" ? s!.score : w === "excused" ? "EX" : w === "missing" ? "MISSING" : ""; }), g.percent ?? "", g.letter];
  });
  return [head, ...rows].map((r) => r.map(q).join(",")).join("\n");
}

// ─── What a student sees ───

export type StudentView = {
  course: { id: string; name: string; section: string; color: string; teacherName: string; code: string; weighted: boolean };
  me: { id: string; name: string; code: string };
  groups: Group[];
  assignments: (Assignment & { status: WorkStatus; submission: Submission })[];
  announcements: Announcement[];
  discussions: (Discussion & { hidden: boolean })[];
  grade: ReturnType<typeof courseGrade>;
};
export function studentView(c: Course, sid: string, now: string): StudentView | null {
  const me = c.students.find((s) => s.id === sid);
  if (!me) return null;
  return {
    course: { id: c.id, name: c.name, section: c.section, color: c.color, teacherName: c.teacherName, code: c.code, weighted: c.weighted },
    me: { id: me.id, name: me.name, code: me.code },
    groups: c.groups,
    assignments: c.assignments.filter((a) => a.published).map((a) => { const s = subOf(c, a.id, sid); return { ...a, quiz: quizForStudent(a, s, sid), submission: a.quiz && a.quiz.showAnswers === "score" && s.quiz ? { ...s, quiz: { ...s.quiz, marks: {} } } : s, status: workStatus(a, s, now) }; })
      .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999")),
    announcements: [...c.announcements].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at.localeCompare(a.at)),
    // "Post before you see others' posts": until they've posted, only the teacher's posts show.
    discussions: c.discussions.map((d) => {
      const posted = d.posts.some((p) => p.author === sid && !p.parent);
      const hidden = d.mustPostFirst && !posted;
      return { ...d, hidden, posts: hidden ? d.posts.filter((p) => p.author === "teacher") : d.posts };
    }),
    grade: courseGrade(c, sid, now),
  };
}

/** A quiz as a student gets it: in their own order, the answers left out until they've turned it in (and only if the
 *  teacher shows them). */
export function quizForStudent(a: Assignment, s: Submission, sid: string): ClassQuiz | null {
  if (!a.quiz) return null;
  const reveal = a.quiz.showAnswers === "after" && !!s.submittedAt;
  const order = questionsFor({ code: a.id, shuffle: a.quiz.shuffle, questions: a.quiz.questions }, sid);
  return { ...a.quiz, questions: order.map((q) => (reveal ? q : ({ ...q, answer: "" }))) };
}

// ─── Changes ───

export type OpResult = { ok: true; course: Course; made?: unknown } | { ok: false; status: number; message: string };
const fail = (status: number, message: string): OpResult => ({ ok: false, status, message });
const ok = (course: Course, now: string, made?: unknown): OpResult => ({ ok: true, course: { ...course, updatedAt: now }, made });

/** Every change a teacher can make to their course. */
export function teacherOp(c0: Course, op: any, now: string, makeCode: () => string = () => newCode()): OpResult {
  const c: Course = structuredClone(c0);
  const kind = String(op?.op || "");
  const findA = () => c.assignments.find((a) => a.id === op.assignmentId);
  const findD = () => c.discussions.find((d) => d.id === op.discussionId);
  switch (kind) {
    case "settings": {
      if (op.name !== undefined) c.name = str(op.name, PORTAL_LIMITS.title) || c.name;
      if (op.section !== undefined) c.section = str(op.section, 60);
      if (op.color !== undefined && COURSE_COLORS.includes(op.color)) c.color = op.color;
      if (op.selfJoin !== undefined) c.selfJoin = !!op.selfJoin;
      if (op.weighted !== undefined) c.weighted = !!op.weighted;
      if (op.missingZero !== undefined) c.missingZero = !!op.missingZero;
      if (Array.isArray(op.groups)) {
        const groups = op.groups.slice(0, 20).map((g: any) => ({ id: okId(g?.id) || portalId(), name: str(g?.name, 60) || "Group", weight: num(g?.weight, 0, 100, 0) }));
        if (!groups.length) return fail(400, "Keep at least one assignment group.");
        c.groups = groups;
        for (const a of c.assignments) if (!groups.some((g: Group) => g.id === a.groupId)) a.groupId = groups[0].id;
      }
      return ok(c, now);
    }
    case "addStudents": {
      const names: string[] = (Array.isArray(op.names) ? op.names : String(op.names ?? "").split(/\n|,|;/)).map((n: unknown) => str(n, PORTAL_LIMITS.name)).filter(Boolean);
      if (!names.length) return fail(400, "Type at least one name.");
      if (c.students.length + names.length > PORTAL_LIMITS.students) return fail(400, `A course holds up to ${PORTAL_LIMITS.students} students.`);
      const taken = new Set(c.students.map((s) => s.code));
      const made: Student[] = [];
      for (const name of names) {
        if (c.students.some((s) => s.name.toLowerCase() === name.toLowerCase())) continue;
        let code = makeCode(); while (taken.has(code)) code = makeCode(); taken.add(code);
        const s = { id: portalId(), name, code, addedAt: now, lastSeen: "" };
        c.students.push(s); made.push(s);
      }
      c.students.sort((a, b) => a.name.localeCompare(b.name));
      return ok(c, now, made);
    }
    case "renameStudent": { const s = c.students.find((x) => x.id === op.studentId); if (!s) return fail(404, "That student isn't in this course."); s.name = str(op.name, PORTAL_LIMITS.name) || s.name; return ok(c, now); }
    case "newStudentCode": {
      const s = c.students.find((x) => x.id === op.studentId); if (!s) return fail(404, "That student isn't in this course.");
      let code = makeCode(); while (c.students.some((x) => x.code === code)) code = makeCode(); s.code = code; return ok(c, now, code);
    }
    case "removeStudent": {
      if (!c.students.some((x) => x.id === op.studentId)) return fail(404, "That student isn't in this course.");
      c.students = c.students.filter((x) => x.id !== op.studentId);
      for (const a of Object.keys(c.submissions)) delete c.submissions[a][op.studentId];
      return ok(c, now);
    }
    case "saveAssignment": {
      const prev = op.assignment?.id ? c.assignments.find((a) => a.id === op.assignment.id) : undefined;
      if (op.assignment?.id && !prev) return fail(404, "That assignment is gone.");
      if (!prev && c.assignments.length >= PORTAL_LIMITS.assignments) return fail(400, "This course has the most assignments it can hold.");
      const a = cleanAssignment(op.assignment, c.groups, prev, now);
      if (a.quiz && a.published && !a.quiz.questions.length) return fail(400, "Add at least one question before posting the quiz.");
      if (prev) c.assignments = c.assignments.map((x) => (x.id === a.id ? a : x)); else c.assignments.push(a);
      return ok(c, now, a);
    }
    case "deleteAssignment": { if (!findA()) return fail(404, "That assignment is gone."); c.assignments = c.assignments.filter((a) => a.id !== op.assignmentId); delete c.submissions[op.assignmentId]; return ok(c, now); }
    case "grade": {
      const a = findA(); if (!a) return fail(404, "That assignment is gone.");
      if (!c.students.some((s) => s.id === op.studentId)) return fail(404, "That student isn't in this course.");
      const s = { ...subOf(c, a.id, op.studentId) };
      if (op.rubric !== undefined && a.rubric) {
        const chosen: Record<string, string> = {};
        for (const cr of a.rubric.criteria) { const pick = op.rubric?.[cr.id]; if (cr.ratings.some((r) => r.id === pick)) chosen[cr.id] = pick; }
        s.rubric = chosen;
      }
      if (op.score !== undefined) s.score = op.score === null || op.score === "" ? null : num(op.score, 0, 100_000, 0);
      else if (op.rubric !== undefined && a.rubric) s.score = rubricScore(a.rubric, s.rubric);
      if (op.excused !== undefined) s.excused = !!op.excused;
      if (op.missing !== undefined) s.missing = op.missing === null ? null : !!op.missing;
      const note = str(op.comment, PORTAL_LIMITS.comment);
      if (note) s.comments = [...s.comments, { by: "teacher", name: c.teacherName, body: note, at: now }];
      s.gradedAt = s.score !== null || s.excused ? now : "";
      (c.submissions[a.id] ??= {})[op.studentId] = s;
      return ok(c, now, s);
    }
    case "markQuiz": {
      // The teacher reads a written answer (or changes a mark) and the score follows.
      const a = findA(); if (!a?.quiz) return fail(404, "That quiz is gone.");
      const s = c.submissions[a.id]?.[op.studentId];
      if (!s?.quiz || !a.quiz.questions.some((q) => q.id === op.questionId)) return fail(404, "That answer isn't here.");
      s.quiz = { ...s.quiz, marks: { ...s.quiz.marks, [op.questionId]: op.mark === 1 ? 1 : op.mark === 0 ? 0 : null } };
      s.score = quizScore(a, s.quiz.marks);
      s.gradedAt = s.score !== null ? now : "";
      return ok(c, now, s);
    }
    case "announce": {
      if (c.announcements.length >= PORTAL_LIMITS.announcements) c.announcements.shift();
      const n: Announcement = { id: portalId(), title: str(op.title, PORTAL_LIMITS.title) || "Announcement", body: str(op.body, PORTAL_LIMITS.text), at: now, pinned: !!op.pinned };
      if (!n.body && !op.title) return fail(400, "Write something to announce.");
      c.announcements.push(n); return ok(c, now, n);
    }
    case "editAnnouncement": { const n = c.announcements.find((x) => x.id === op.announcementId); if (!n) return fail(404, "That announcement is gone."); if (op.title !== undefined) n.title = str(op.title, PORTAL_LIMITS.title) || n.title; if (op.body !== undefined) n.body = str(op.body, PORTAL_LIMITS.text); if (op.pinned !== undefined) n.pinned = !!op.pinned; return ok(c, now); }
    case "deleteAnnouncement": c.announcements = c.announcements.filter((x) => x.id !== op.announcementId); return ok(c, now);
    case "saveDiscussion": {
      const prev = op.discussionId ? findD() : undefined;
      if (op.discussionId && !prev) return fail(404, "That discussion is gone.");
      if (!prev && c.discussions.length >= PORTAL_LIMITS.discussions) return fail(400, "This course has the most discussions it can hold.");
      const d: Discussion = prev ?? { id: portalId(), title: "", prompt: "", at: now, locked: false, mustPostFirst: false, posts: [] };
      if (op.title !== undefined) d.title = str(op.title, PORTAL_LIMITS.title);
      if (op.prompt !== undefined) d.prompt = str(op.prompt, PORTAL_LIMITS.text);
      if (op.locked !== undefined) d.locked = !!op.locked;
      if (op.mustPostFirst !== undefined) d.mustPostFirst = !!op.mustPostFirst;
      if (!d.title) return fail(400, "Give the discussion a title.");
      if (!prev) c.discussions.push(d);
      return ok(c, now, d);
    }
    case "deleteDiscussion": c.discussions = c.discussions.filter((d) => d.id !== op.discussionId); return ok(c, now);
    case "post": return addPost(c, findD(), "teacher", c.teacherName, op, now);
    case "deletePost": {
      const d = findD(); if (!d) return fail(404, "That discussion is gone.");
      const gone = new Set([op.postId]);
      for (const p of d.posts) if (gone.has(p.parent)) gone.add(p.id);
      d.posts = d.posts.filter((p) => !gone.has(p.id));
      return ok(c, now);
    }
    default: return fail(400, "Arise Classroom doesn't know that change.");
  }
}

function addPost(c: Course, d: Discussion | undefined, author: string, name: string, op: any, now: string): OpResult {
  if (!d) return fail(404, "That discussion is gone.");
  if (d.locked && author !== "teacher") return fail(409, "This discussion is closed.");
  const body = str(op.body, PORTAL_LIMITS.comment);
  if (!body) return fail(400, "Write something first.");
  if (d.posts.length >= PORTAL_LIMITS.posts) return fail(400, "This discussion is full.");
  const parent = op.parent && d.posts.some((p) => p.id === op.parent) ? String(op.parent) : "";
  const p: Post = { id: portalId(), author, name, body, at: now, parent };
  d.posts.push(p);
  return ok(c, now, p);
}

/** Every change a student can make: turn work in, take it back before it's graded, comment, post. */
export function studentOp(c0: Course, sid: string, op: any, now: string): OpResult {
  const c: Course = structuredClone(c0);
  const me = c.students.find((s) => s.id === sid);
  if (!me) return fail(403, "You're not in this course any more.");
  const kind = String(op?.op || "");
  const a = c.assignments.find((x) => x.id === op?.assignmentId && x.published);
  switch (kind) {
    case "startQuiz": {
      if (!a?.quiz) return fail(404, "That quiz isn't open.");
      const s = { ...subOf(c, a.id, sid) };
      const tries = s.quiz?.tries ?? 0;
      if (a.quiz.attempts && tries >= a.quiz.attempts) return fail(409, a.quiz.attempts === 1 ? "You've taken this quiz." : `You've taken this quiz ${tries} times, the most allowed.`);
      if (a.due && now > a.due && !a.allowLate) return fail(409, "This quiz was due, and your teacher isn't taking late work for it.");
      // The clock starts once: opening it again in the same try doesn't reset it.
      if (!s.quiz || s.submittedAt) s.quiz = { answers: {}, marks: {}, startedAt: now, tries };
      // Taking it again: the last score stays in the gradebook until the new try is turned in.
      if (s.submittedAt) s.submittedAt = "";
      (c.submissions[a.id] ??= {})[sid] = s;
      return ok(c, now, s);
    }
    case "submit": {
      if (!a) return fail(404, "That assignment isn't open.");
      if (a.quiz) {
        const s = { ...subOf(c, a.id, sid) };
        if (!s.quiz?.startedAt) return fail(409, "Start the quiz first.");
        if (s.submittedAt) return fail(409, "You've turned this quiz in.");
        const answers: Record<string, string> = {}, marks: Record<string, 0 | 1 | null> = {};
        for (const q of a.quiz.questions) { answers[q.id] = str(op.answers?.[q.id], 2000); marks[q.id] = markAnswer(q, answers[q.id]); }
        s.quiz = { ...s.quiz, answers, marks, tries: s.quiz.tries + 1 };
        s.submittedAt = now; s.attempts = s.quiz.tries; s.missing = null; s.excused = false;
        s.score = quizScore(a, marks); s.gradedAt = s.score !== null ? now : "";
        (c.submissions[a.id] ??= {})[sid] = s;
        return ok(c, now, s);
      }
      if (a.kinds.every((k) => k === "paper")) return fail(400, "This one is turned in on paper or in class.");
      const s = { ...subOf(c, a.id, sid) };
      if (s.score !== null) return fail(409, "This is already graded. Ask your teacher if you want to turn in something new.");
      if (s.excused) return fail(409, "You're excused from this one.");
      if (a.due && now > a.due && !a.allowLate) return fail(409, "This was due, and your teacher isn't taking late work for it.");
      const text = a.kinds.includes("text") ? str(op.text, PORTAL_LIMITS.text) : "";
      const link = a.kinds.includes("link") ? okLink(op.link) : "";
      if (a.kinds.includes("link") && op.link && !link) return fail(400, "That link doesn't look right. It should start with https://");
      const files = a.kinds.includes("file") ? cleanFiles(op.files) : [];
      if (!text && !link && !files.length) return fail(400, "Add your work before turning it in.");
      Object.assign(s, { text, link, files, submittedAt: now, attempts: s.attempts + 1, missing: null });
      const note = str(op.comment, PORTAL_LIMITS.comment);
      if (note) s.comments = [...s.comments, { by: "student", name: me.name, body: note, at: now }];
      (c.submissions[a.id] ??= {})[sid] = s;
      return ok(c, now, s);
    }
    case "unsubmit": {
      if (!a) return fail(404, "That assignment isn't open.");
      if (a.quiz) return fail(409, "A quiz can't be taken back.");
      const s = c.submissions[a.id]?.[sid];
      if (!s?.submittedAt) return fail(409, "Nothing is turned in.");
      if (s.score !== null) return fail(409, "It's graded already.");
      c.submissions[a.id][sid] = { ...s, submittedAt: "" };
      return ok(c, now);
    }
    case "comment": {
      if (!a) return fail(404, "That assignment isn't open.");
      const body = str(op.body, PORTAL_LIMITS.comment); if (!body) return fail(400, "Write something first.");
      const s = { ...subOf(c, a.id, sid) }; s.comments = [...s.comments, { by: "student", name: me.name, body, at: now }];
      (c.submissions[a.id] ??= {})[sid] = s;
      return ok(c, now);
    }
    case "post": {
      const d = c.discussions.find((x) => x.id === op.discussionId);
      // A reply in a "post first" discussion needs their own post first.
      if (d?.mustPostFirst && op.parent && !d.posts.some((p) => p.author === sid && !p.parent)) return fail(409, "Post your own answer first, then you can reply to others.");
      return addPost(c, d, sid, me.name, op, now);
    }
    case "deletePost": {
      const d = c.discussions.find((x) => x.id === op.discussionId); if (!d) return fail(404, "That discussion is gone.");
      const p = d.posts.find((x) => x.id === op.postId); if (!p || p.author !== sid) return fail(403, "You can only take back your own posts.");
      if (d.posts.some((x) => x.parent === p.id)) return fail(409, "Someone replied to this, so it stays.");
      d.posts = d.posts.filter((x) => x.id !== p.id);
      return ok(c, now);
    }
    default: return fail(400, "That isn't something you can do here.");
  }
}

/** A student joining by the class code with their name, when the teacher allows it. */
export function selfJoin(c: Course, name: unknown, now: string, makeCode: () => string = () => newCode()): OpResult {
  if (!c.selfJoin) return fail(403, "Ask your teacher for your own code to sign in.");
  const n = str(name, PORTAL_LIMITS.name);
  if (n.length < 2) return fail(400, "Type your first and last name.");
  if (c.students.some((s) => s.name.toLowerCase() === n.toLowerCase())) return fail(409, "Someone with that name is already in this class. Ask your teacher for your code.");
  return teacherOp(c, { op: "addStudents", names: [n] }, now, makeCode);
}

/** A course's summary for the teacher's list. */
export function courseSummary(c: Course, now: string) {
  let toGrade = 0;
  for (const a of c.assignments) for (const s of c.students) if (needsGrading(a, c.submissions[a.id]?.[s.id])) toGrade++;
  const next = c.assignments.filter((a) => a.published && a.due && a.due >= now).sort((a, b) => a.due.localeCompare(b.due))[0];
  return { id: c.id, name: c.name, section: c.section, color: c.color, code: c.code, students: c.students.length, assignments: c.assignments.length, toGrade, next: next ? { title: next.title, due: next.due } : null, updatedAt: c.updatedAt };
}
