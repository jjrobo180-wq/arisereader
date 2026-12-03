// Arise WorkHub: the Lesson Planner (the "Lessons" screen).
//
// A teacher sets up the classes (periods/blocks) they teach, each with its own roster, and plans
// lessons for each one as far ahead as they like. A lesson holds a full plan (objective, hook,
// I do / we do / you do, closure, differentiation…), the state standards it covers, its files
// (worksheets, PowerPoints, answer keys — uploaded, linked, or made with AI), and how each student
// did once it was taught, so the ones who need a reteach can be found again.
//
// Everything is kept in the teacher's one Hub workspace (server/teacherHub.ts): lessons stay in
// `workspace.lessons` (older lessons, made before this, still open), classes in `workspace.lessonClasses`.

import type { Lesson } from "./teacherHub";
import { cleanVisual, type WsVisual } from "./worksheetVisuals";

/** Cleaned as you type: the start is trimmed but a space (or new line) just typed at the end stays, or the next word could never be typed. */
const typedEnd = (s: string) => s.replace(/^\s+/, "").replace(/ {2,}$/, "");

// ─── Kinds ──────────────────────────────────────────────────────────────────

export const LESSON_STATUSES = ["idea", "draft", "ready", "taught", "partial"] as const;
export type LessonStatus = (typeof LESSON_STATUSES)[number];
export const STATUS_LABEL: Record<LessonStatus, string> = { idea: "Idea", draft: "Draft", ready: "Ready to teach", taught: "Taught", partial: "Didn't finish" };
/** Why a lesson was taught but not finished (Nov 30, 2026: "in case I couldn't finish, a fire drill…"). */
export const UNFINISHED_REASONS = ["Ran out of time", "Fire drill", "Lockdown or emergency", "Assembly", "Schedule change", "Students needed more time", "I was out (sub)", "Other"] as const;

/** How a student did on a lesson. */
export const CHECKS = ["mastered", "good", "reteach", "absent"] as const;
export type LessonCheck = (typeof CHECKS)[number];
export const CHECK_LABEL: Record<LessonCheck, string> = { mastered: "Mastered", good: "Did good", reteach: "Needs reteach", absent: "Absent" };

/** How much a student joined in: answered, raised a hand, worked with others. Shared by lessons and push-in notes. */
export const PARTICIPATION = ["great", "some", "little"] as const;
export type Participation = (typeof PARTICIPATION)[number];
export const PARTICIPATION_LABEL: Record<Participation, string> = { great: "Great", some: "Some", little: "Little" };

/** How a student behaved. Shared by lessons and push-in notes. */
export const BEHAVIOR_MARKS = ["great", "ok", "rough"] as const;
export type BehaviorMark = (typeof BEHAVIOR_MARKS)[number];
export const BEHAVIOR_LABEL: Record<BehaviorMark, string> = { great: "Great", ok: "OK", rough: "Needs work" };

/** A participation or behavior mark made safe: a known one, or undefined. */
export const cleanParticipation = (v: unknown): Participation | undefined => ((PARTICIPATION as readonly unknown[]).includes(v) ? (v as Participation) : undefined);
export const cleanBehaviorMark = (v: unknown): BehaviorMark | undefined => ((BEHAVIOR_MARKS as readonly unknown[]).includes(v) ? (v as BehaviorMark) : undefined);

export type StudentMark = { status?: LessonCheck; /** A score as typed ("8/10", "85%"). */ score?: string; note?: string; participation?: Participation; behavior?: BehaviorMark };

export const MATERIAL_KINDS = ["worksheet", "slides", "answerKey", "other"] as const;
export type MaterialKind = (typeof MATERIAL_KINDS)[number];
export const MATERIAL_LABEL: Record<MaterialKind, string> = { worksheet: "Worksheets", slides: "PowerPoints & slides", answerKey: "Answer keys", other: "Other files" };

/** How a question is answered on paper. */
export type ItemKind = "choice" | "short" | "work" | "blank" | "truefalse" | "graph" | "match";
export type WorksheetItem = {
  /** The question. Maths goes between $ signs in LaTeX: $\frac{3}{4}+\frac{1}{8}$, $2\frac{1}{3}$, $x^2$. */
  prompt: string;
  kind?: ItemKind;
  choices?: string[];
  /** The answer (or a model answer), shown only on the answer key. Can hold $maths$ too. */
  answer: string;
  /** Lines to leave for writing. */
  lines?: number;
  /** Room to show work: none, small, medium or large. */
  space?: "small" | "medium" | "large";
  /** A picture with the question: a graph, number line, fraction bar, clock, shape… (shared/worksheetVisuals.ts). */
  visual?: WsVisual;
  /** The same picture as it should look when answered, for the answer key (points plotted, bars drawn). */
  keyVisual?: WsVisual;
  /** For matching: the right-hand column, in the order shown. */
  matches?: string[];
  /** A sentence starter printed on the first writing line ("Emmett's mother was nervous because"). */
  starter?: string;
  // ── A supported test item (Dec 3, 2026: the modified test the owner's students did so well on). ──
  /** The problem's short name in its header bar ("Banana Bread"), and the skill it checks ("percent error"). */
  title?: string;
  skill?: string;
  /** Part of a numbered problem: "a", "b", "c". Parts after the first share the problem's number. */
  part?: string;
  /** A hint in a yellow HINT box under the question. */
  hint?: string;
  /** Step-by-step frames with blanks (______) to fill: "How far off was Diego? 10 − 9 = ______ cm". */
  steps?: string[];
  /** The answer goes in a box with this label ("Sale price: $", "Elena runs:"). */
  answerBox?: string;
};
export type WorksheetSection = { heading: string; directions?: string; items: WorksheetItem[];
  /** A reading passage the questions are about. */
  passage?: string;
  /** Lay the problems out in 1 to 4 columns (handy for computation practice). */
  columns?: number;
  /** A word bank shown above the questions. */
  wordBank?: string[];
};
/** A worksheet made with AI. Its answer key is the same worksheet shown with the answers. */
export type GenWorksheet = { title: string; instructions: string; sections: WorksheetSection[];
  /** Bigger print for young students. */
  large?: boolean;
  /** Print a score line in the header. */
  score?: boolean;
  grade?: string;
  subject?: string;
  /** Step by step (Dec 1, 2026): each section is a short reading part in its own box with its questions right under it,
   *  like a scaffolded worksheet, instead of all the reading and then all the questions. */
  steps?: boolean;
  // ── A supported test (Dec 3, 2026) ──
  /** Room to breathe: each problem in its own block with a header bar, one or two problems to a page. */
  spacious?: boolean;
  /** A reference box on the first page ("Percent Toolbox"): short facts, each one line, and a picture if it helps. */
  toolbox?: { title: string; facts: string[]; visual?: WsVisual };
  /** A "Check yourself" line at the end ("Did I fill in every blank?"). */
  checklist?: string[];
  /** The original's credit line, printed small at the foot of every page ("Adapted from …. CC BY …"). */
  source?: string;
  /** For the teacher, printed only with the answer key: what changed on each problem and why. */
  teacherNotes?: { summary?: string; rows: { n: string; original: string; modified: string; answer: string }[]; supports?: string[]; scoring?: string };
};
/**
 * The step-by-step format (the owner, Dec 1, 2026: "get rid of the excess fat of the article, do a paragraph then ask a
 * question and so on, instead of the whole article and then all the questions at the end"). The AI is told this;
 * the page prints each part in its own box (client/src/lib/lessonExport.ts) and it can become a step-by-step quiz.
 */
export const STEP_RULE = `Step by step: cut the reading down to what matters (drop extra detail, keep every key fact, name and date) and into short parts of 3 to 6 sentences. Each part is its own section: "heading" is a short title for that part, "passage" is the part, and its 1 or 2 questions come right after it, about that part only. Never all the reading first and all the questions at the end. A written answer gets a sentence starter in "starter" (for example "Emmett's mother was nervous because"). Easy, clear wording; end with one or two questions about the whole reading.`;
/** Asked for step by step, in the teacher's own words or a picked option. */
export const asksSteps = (t: string) => /\bstep[- ]by[- ]step\b|\bparagraph then (ask )?a question\b|\bchunk(ed)? (the )?(reading|article|passage)\b/i.test(t);
export type GenSlide = { title: string; bullets: string[]; notes?: string };

/** One file in a lesson's slots: uploaded (kept in the Hub's Drive storage), a link, or made with AI. */
export type LessonMaterial = {
  id: string;
  kind: MaterialKind;
  name: string;
  /** Uploaded: where it is kept (the Drive bucket), its size and type. */
  path?: string;
  size?: number;
  contentType?: string;
  /** A link (Google Slides, Canva, a website). */
  url?: string;
  /** Written right in the lesson: words only, no file or link (directions, a reading passage, a list). */
  text?: string;
  /** Made with AI. */
  worksheet?: GenWorksheet;
  slides?: GenSlide[];
  addedAt?: string;
  /** A worksheet and its answer key share this, so editing one updates the other. */
  pair?: string;
};

/** The full plan: every part of a lesson a teacher fills in. All are optional so older lessons still open. */
export type LessonPlan = Lesson & {
  classId?: string;
  unit?: string;
  /** A short overview of what happens (filled in when a unit is planned ahead with AI). */
  summary?: string;
  status?: LessonStatus;
  /** How long it runs, in minutes. */
  minutes?: number;
  standards?: string[];
  hook?: string;
  iDo?: string;
  weDo?: string;
  youDo?: string;
  closure?: string;
  vocabulary?: string;
  differentiation?: string;
  assessment?: string;
  homework?: string;
  reflection?: string;
  /** Taught but not finished (status "partial"): why, and where the class stopped. */
  stopWhy?: string;
  stopAt?: string;
  files?: LessonMaterial[];
  /** How each student did: their name to a mark. */
  marks?: Record<string, StudentMark>;
  /** A reteach lesson: the lesson it reteaches. */
  reteachOf?: string;
  /** Students this lesson is for (a reteach group). Empty means the whole class. */
  forStudents?: string[];
};

export const CLASS_COLORS = ["teal", "sky", "violet", "rose", "amber", "emerald", "indigo", "orange", "slate"] as const;
export type ClassColor = (typeof CLASS_COLORS)[number];

/** A class the teacher teaches: a period or block, with its own roster. */
export type LessonClass = {
  id: string;
  name: string;
  /** The block (period) of the day: one of the teacher's blocks' ids, or "". */
  block: string;
  subject: string;
  grade: string;
  color: ClassColor;
  /** The days it meets ("Mon".."Fri"). Empty means every school day. */
  days: string[];
  room: string;
  /** Who teaches it (the class's teacher, for a push-in or co-taught class). */
  teacher?: string;
  students: string[];
  /** A/B day schools: the class meets on A days or on B days (the school's A/B calendar, abDayOf), not set weekdays. */
  rotation?: "A" | "B";
  /** Days it doesn't meet even though it normally would ("class does not meet this day"). */
  off?: string[];
  /** The school's A/B calendar, attached while planning (withCalendar). Never saved with the class. */
  cal?: AbCalendar | null;
};

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"] as const;

export const LIMITS = {
  classes: 30,
  rosterPerClass: 80,
  lessons: 3000,
  filesPerLesson: 30,
  standardsPerLesson: 20,
  text: 6000,
  short: 200,
  worksheetSections: 8,
  worksheetItems: 40,
  slides: 30,
} as const;

export const US_STATES = [
  "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware", "District of Columbia", "Florida", "Georgia",
  "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine", "Maryland", "Massachusetts", "Michigan",
  "Minnesota", "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey", "New Mexico", "New York",
  "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Oregon", "Pennsylvania", "Rhode Island", "South Carolina", "South Dakota",
  "Tennessee", "Texas", "Utah", "Vermont", "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming",
] as const;

export const LESSON_SUBJECTS = ["Reading", "ELA", "Writing", "Math", "Science", "Social Studies", "Push-in", "Pull-out", "Social skills", "Life skills", "Other"] as const;
export const GRADES = ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;

// ─── Cleaning what was saved ────────────────────────────────────────────────

const str = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/\u0000/g, "").slice(0, max) : typeof v === "number" ? String(v).slice(0, max) : "");
const line = (v: unknown, max: number): string => str(v, max).replace(/\s+$/, (m) => (/^ $/.test(m) ? " " : "")).replace(/(\S)\s+(?=\S)/g, "$1 ").replace(/^\s+/, "");
const day = (v: unknown): string => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T => (options.includes(v as T) ? (v as T) : fallback);
const strings = (v: unknown, max: number, each: number): string[] => {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const x of v) {
    const s = line(x, each);
    if (!s || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    out.push(s);
    if (out.length >= max) break;
  }
  return out;
};

export function cleanClass(raw: any): LessonClass | null {
  if (!raw || typeof raw !== "object") return null;
  const id = line(raw.id, 60), name = line(raw.name, 80);
  if (!id || !name) return null;
  return {
    id, name,
    block: line(raw.block, 40),
    subject: line(raw.subject, 60),
    grade: line(raw.grade, 20),
    color: oneOf(raw.color, CLASS_COLORS, "teal"),
    days: strings(raw.days, 5, 3).filter((d) => (WEEKDAYS as readonly string[]).includes(d)),
    room: line(raw.room, 40),
    teacher: line(raw.teacher, 80),
    students: strings(raw.students, LIMITS.rosterPerClass, 80),
    ...(raw.rotation === "A" || raw.rotation === "B" ? { rotation: raw.rotation } : {}),
    ...(Array.isArray(raw.off) && raw.off.some((d: unknown) => day(d)) ? { off: Array.from(new Set<string>(raw.off.map((d: unknown) => day(d)).filter(Boolean))).sort().slice(-400) } : {}),
  };
}

export function cleanClasses(raw: unknown): LessonClass[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: LessonClass[] = [];
  for (const r of raw) {
    const c = cleanClass(r);
    if (!c || seen.has(c.id)) continue;
    seen.add(c.id);
    out.push(c);
    if (out.length >= LIMITS.classes) break;
  }
  return out;
}

export function cleanWorksheet(raw: any): GenWorksheet | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const KINDS: ItemKind[] = ["choice", "short", "work", "blank", "truefalse", "graph", "match"];
  const sections: WorksheetSection[] = [];
  for (const s of Array.isArray(raw.sections) ? raw.sections : []) {
    if (!s || typeof s !== "object") continue;
    const items: WorksheetItem[] = [];
    for (const it of Array.isArray(s.items) ? s.items : []) {
      if (!it || typeof it !== "object") continue;
      const prompt = typedEnd(str(it.prompt, 1500));
      const visual = cleanVisual(it.visual);
      if (!prompt && !visual) continue;
      const choices = strings(it.choices, 6, 300);
      const lines = Math.max(0, Math.min(12, Math.round(Number(it.lines) || 0)));
      const kind = KINDS.includes(it.kind) ? it.kind as ItemKind : choices.length >= 2 ? "choice" : undefined;
      const keyVisual = cleanVisual(it.keyVisual);
      const matches = strings(it.matches, 12, 200);
      const space = ["small", "medium", "large"].includes(it.space) ? it.space : undefined;
      const starter = line(it.starter, 200).replace(/[_\s.…]+$/, "");
      const title = line(it.title, 60), skill = line(it.skill, 60), part = /^[a-h]$/i.test(String(it.part || "").trim()) ? String(it.part).trim().toLowerCase() : "";
      const hint = typedEnd(str(it.hint, 400)), steps = strings(it.steps, 6, 240), answerBox = line(it.answerBox, 60);
      items.push({ prompt, answer: typedEnd(str(it.answer, 1500)), ...(starter ? { starter } : {}),
        ...(title ? { title } : {}), ...(skill ? { skill } : {}), ...(part ? { part } : {}), ...(hint ? { hint } : {}), ...(steps.length ? { steps } : {}), ...(answerBox ? { answerBox } : {}), ...(kind ? { kind } : {}), ...(choices.length >= 2 ? { choices } : {}), ...(lines ? { lines } : {}), ...(space ? { space } : {}), ...(visual ? { visual } : {}), ...(keyVisual ? { keyVisual } : {}), ...(matches.length ? { matches } : {}) });
      if (items.length >= LIMITS.worksheetItems) break;
    }
    if (!items.length) continue;
    const passage = typedEnd(str(s.passage, 6000));
    const wordBank = strings(s.wordBank, 30, 60);
    const columns = Math.max(1, Math.min(4, Math.round(Number(s.columns) || 1)));
    sections.push({ heading: line(s.heading, 160) || `Part ${sections.length + 1}`, ...(line(s.directions, 600) ? { directions: line(s.directions, 600) } : {}), items,
      ...(passage ? { passage } : {}), ...(wordBank.length ? { wordBank } : {}), ...(columns > 1 ? { columns } : {}) });
    if (sections.length >= LIMITS.worksheetSections) break;
  }
  if (!sections.length) return undefined;
  return { title: line(raw.title, 160) || "Worksheet", instructions: typedEnd(str(raw.instructions, 800)), sections,
    ...(raw.large ? { large: true } : {}), ...(raw.steps === true ? { steps: true } : {}), ...(raw.spacious === true ? { spacious: true } : {}),
    ...cleanSupportedParts(raw), ...(raw.score === false ? { score: false } : {}), ...(line(raw.grade, 20) ? { grade: line(raw.grade, 20) } : {}), ...(line(raw.subject, 60) ? { subject: line(raw.subject, 60) } : {}) };
}

/** A supported test's toolbox, checklist, credit line and teacher notes, made safe. */
function cleanSupportedParts(raw: any): Pick<GenWorksheet, "toolbox" | "checklist" | "source" | "teacherNotes"> {
  const out: Pick<GenWorksheet, "toolbox" | "checklist" | "source" | "teacherNotes"> = {};
  const tb = raw?.toolbox;
  if (tb && typeof tb === "object") {
    const facts = strings(tb.facts, 10, 160), visual = cleanVisual(tb.visual);
    if (facts.length) out.toolbox = { title: line(tb.title, 60) || "Toolbox", facts, ...(visual ? { visual } : {}) };
  }
  const checklist = strings(raw?.checklist, 5, 80);
  if (checklist.length) out.checklist = checklist;
  const source = line(raw?.source, 240);
  if (source) out.source = source;
  const tn = raw?.teacherNotes;
  if (tn && typeof tn === "object") {
    const rows = (Array.isArray(tn.rows) ? tn.rows : []).slice(0, 40).map((x: any) => ({ n: line(x?.n, 8), original: line(x?.original, 240), modified: line(x?.modified, 240), answer: line(x?.answer, 300) })).filter((x: any) => x.original || x.modified || x.answer);
    const supports = strings(tn.supports, 10, 240);
    const summary = typedEnd(str(tn.summary, 600)), scoring = typedEnd(str(tn.scoring, 400));
    if (rows.length || supports.length || summary) out.teacherNotes = { rows, ...(summary ? { summary } : {}), ...(supports.length ? { supports } : {}), ...(scoring ? { scoring } : {}) };
  }
  return out;
}

export function cleanSlides(raw: unknown): GenSlide[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: GenSlide[] = [];
  for (const s of raw) {
    if (!s || typeof s !== "object") continue;
    const title = line((s as any).title, 160);
    const bullets = strings((s as any).bullets, 8, 300);
    if (!title && !bullets.length) continue;
    const notes = typedEnd(str((s as any).notes, 1500));
    out.push({ title: title || `Slide ${out.length + 1}`, bullets, ...(notes ? { notes } : {}) });
    if (out.length >= LIMITS.slides) break;
  }
  return out.length ? out : undefined;
}

export function cleanMaterial(raw: any): LessonMaterial | null {
  if (!raw || typeof raw !== "object") return null;
  const id = line(raw.id, 60);
  if (!id) return null;
  const kind = oneOf(raw.kind, MATERIAL_KINDS, "other");
  const path = line(raw.path, 300);
  const url = /^https?:\/\//i.test(String(raw.url || "")) ? line(raw.url, 1000) : "";
  const worksheet = cleanWorksheet(raw.worksheet);
  const slides = cleanSlides(raw.slides);
  const text = typedEnd(str(raw.text, LIMITS.text));
  if (!path && !url && !worksheet && !slides && !text) return null;
  const size = Number(raw.size);
  return {
    id, kind, name: line(raw.name, 160) || MATERIAL_LABEL[kind],
    ...(path ? { path, size: Number.isFinite(size) && size > 0 ? Math.floor(size) : 0, contentType: line(raw.contentType, 100) || "application/octet-stream" } : {}),
    ...(url ? { url } : {}),
    ...(text ? { text } : {}),
    ...(worksheet ? { worksheet } : {}),
    ...(slides ? { slides } : {}),
    ...(line(raw.addedAt, 40) ? { addedAt: line(raw.addedAt, 40) } : {}),
    ...(line(raw.pair, 60) ? { pair: line(raw.pair, 60) } : {}),
  };
}

function cleanMarks(raw: unknown): Record<string, StudentMark> {
  const out: Record<string, StudentMark> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  let n = 0;
  for (const [name, m] of Object.entries(raw as Record<string, any>)) {
    const who = line(name, 80);
    if (!who || !m || typeof m !== "object") continue;
    const mark: StudentMark = {};
    if ((CHECKS as readonly string[]).includes(m.status)) mark.status = m.status;
    if (line(m.score, 20)) mark.score = line(m.score, 20);
    if (typedEnd(str(m.note, 500))) mark.note = typedEnd(str(m.note, 500));
    const participation = cleanParticipation(m.participation), behavior = cleanBehaviorMark(m.behavior);
    if (participation) mark.participation = participation;
    if (behavior) mark.behavior = behavior;
    if (!mark.status && !mark.score && !mark.note && !mark.participation && !mark.behavior) continue;
    out[who] = mark;
    if (++n >= LIMITS.rosterPerClass * 2) break;
  }
  return out;
}

/** A saved lesson made safe to use. Older lessons (title, subject, group, date, objective, materials) come through as they were. */
export function cleanLesson(raw: any): LessonPlan | null {
  if (!raw || typeof raw !== "object") return null;
  const id = line(raw.id, 60);
  if (!id) return null;
  const long = (k: string) => str(raw[k], LIMITS.text);
  const files: LessonMaterial[] = [];
  for (const f of Array.isArray(raw.files) ? raw.files : []) {
    const m = cleanMaterial(f);
    if (m && !files.some((x) => x.id === m.id)) files.push(m);
    if (files.length >= LIMITS.filesPerLesson) break;
  }
  const minutes = Math.round(Number(raw.minutes));
  const out: LessonPlan = {
    id,
    title: line(raw.title, 160) || "Untitled lesson",
    subject: line(raw.subject, 60),
    group: line(raw.group, 80),
    date: day(raw.date),
    objective: long("objective"),
    materials: long("materials"),
    status: oneOf(raw.status, LESSON_STATUSES, "draft"),
    standards: strings(raw.standards, LIMITS.standardsPerLesson, 400),
    files,
    marks: cleanMarks(raw.marks),
  };
  if (line(raw.classId, 60)) out.classId = line(raw.classId, 60);
  if (line(raw.unit, 120)) out.unit = line(raw.unit, 120);
  if (Number.isFinite(minutes) && minutes > 0) out.minutes = Math.min(minutes, 600);
  for (const k of ["summary", "hook", "iDo", "weDo", "youDo", "closure", "vocabulary", "differentiation", "assessment", "homework", "reflection"] as const) {
    const v = long(k);
    if (v.trim()) out[k] = v;
  }
  if (line(raw.reteachOf, 60)) out.reteachOf = line(raw.reteachOf, 60);
  if (line(raw.stopWhy, 80)) out.stopWhy = line(raw.stopWhy, 80);
  if (str(raw.stopAt, 600).trim()) out.stopAt = str(raw.stopAt, 600).trim();
  const forStudents = strings(raw.forStudents, LIMITS.rosterPerClass, 80);
  if (forStudents.length) out.forStudents = forStudents;
  return out;
}

export function cleanLessons(raw: unknown): LessonPlan[] {
  if (!Array.isArray(raw)) return [];
  const out: LessonPlan[] = [];
  const seen = new Set<string>();
  for (const r of raw) {
    const l = cleanLesson(r);
    if (!l || seen.has(l.id)) continue;
    seen.add(l.id);
    out.push(l);
    if (out.length >= LIMITS.lessons) break;
  }
  return out;
}

// ─── Dates ──────────────────────────────────────────────────────────────────

const utc = (d: string) => new Date(`${d}T12:00:00Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);
export const addDays = (d: string, n: number): string => { const x = utc(d); x.setUTCDate(x.getUTCDate() + n); return iso(x); };
/** "Mon".."Sun" for a day. */
export const weekdayOf = (d: string): string => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][utc(d).getUTCDay()];
/** The Monday of the week a day is in. */
export const mondayOf = (d: string): string => { const dow = utc(d).getUTCDay(); return addDays(d, dow === 0 ? -6 : 1 - dow); };
/** Monday to Friday of the week a day is in. */
export const schoolWeek = (d: string): string[] => { const m = mondayOf(d); return [0, 1, 2, 3, 4].map((i) => addDays(m, i)); };
/** Every day shown on a month calendar (Mon-start weeks, school days only), the month being the one `d` is in. */
export function monthWeeks(d: string): string[][] {
  const first = `${d.slice(0, 7)}-01`;
  const weeks: string[][] = [];
  let monday = mondayOf(first);
  while (true) {
    const week = schoolWeek(monday);
    if (week[0].slice(0, 7) > d.slice(0, 7)) break;
    if (week.some((x) => x.slice(0, 7) === d.slice(0, 7))) weeks.push(week);
    monday = addDays(monday, 7);
    if (weeks.length > 6) break;
  }
  return weeks;
}
export const addMonths = (d: string, n: number): string => {
  const x = utc(`${d.slice(0, 7)}-01`);
  x.setUTCMonth(x.getUTCMonth() + n);
  return iso(x);
};

// ─── A/B days ───────────────────────────────────────────────────────────────
// Schools that alternate A and B days (Nov 30, 2026: "some weeks start with B and some with A, so there are no set
// days"): the days alternate A, B, A, B over school days, skipping weekends and days with no school. The teacher says
// what one day is (the anchor), and can set any day to A, B or no school; the days after follow from there.

export type AbType = "A" | "B" | "off";
export type AbCalendar = { on: boolean; anchor: string; anchorDay: "A" | "B"; set: Record<string, AbType> };
export function cleanAbCalendar(raw: any): AbCalendar | null {
  if (!raw || typeof raw !== "object" || !day(raw.anchor)) return null;
  const set: Record<string, AbType> = {};
  for (const [k, v] of Object.entries(raw.set && typeof raw.set === "object" ? raw.set : {}).slice(-500)) if (day(k) && (v === "A" || v === "B" || v === "off")) set[day(k)] = v;
  return { on: raw.on !== false, anchor: day(raw.anchor), anchorDay: raw.anchorDay === "B" ? "B" : "A", set };
}
const weekend = (d: string) => { const w = weekdayOf(d); return w === "Sat" || w === "Sun"; };
const flip = (t: "A" | "B", n: number): "A" | "B" => (n % 2 ? (t === "A" ? "B" : "A") : t);
/** What a day is on the A/B calendar: "A", "B", "off" (no school), or null (a weekend, or no A/B calendar). */
export function abDayOf(cal: AbCalendar | null | undefined, d: string): AbType | null {
  if (!cal?.on || !d || weekend(d)) return null;
  if (cal.set[d]) return cal.set[d];
  const marks: [string, "A" | "B"][] = [[cal.anchor, cal.anchorDay], ...Object.entries(cal.set).filter((e): e is [string, "A" | "B"] => e[1] !== "off")];
  const before = marks.filter(([x]) => x <= d).sort((a, b) => b[0].localeCompare(a[0]))[0];
  const school = (x: string) => !weekend(x) && cal.set[x] !== "off";
  if (before) {
    let n = 0;
    for (let x = addDays(before[0], 1), guard = 0; x <= d && guard < 800; x = addDays(x, 1), guard++) if (school(x)) n++;
    return flip(before[1], n);
  }
  const after = marks.sort((a, b) => a[0].localeCompare(b[0]))[0];
  let n = 0;
  for (let x = d, guard = 0; x < after[0] && guard < 800; x = addDays(x, 1), guard++) if (school(x)) n++;
  return flip(after[1], n);
}
/** The A/B calendar after the teacher sets one day: A, B, no school, or back to following the days before it. */
export function setAbDay(cal: AbCalendar, d: string, to: AbType | null): AbCalendar {
  const set = { ...cal.set };
  if (to) set[d] = to; else delete set[d];
  return { ...cal, set };
}
/** Classes with the school's A/B calendar attached, so meetsOn and nextMeetings know A and B days. */
export const withCalendar = (classes: LessonClass[], cal: AbCalendar | null): LessonClass[] => (cal ? classes.map((c) => ({ ...c, cal })) : classes);

/** Does a class meet on this day? */
export const meetsOn = (c: Partial<Pick<LessonClass, "days" | "rotation" | "off" | "cal">>, d: string): boolean => {
  const w = weekdayOf(d);
  if (w === "Sat" || w === "Sun") return false;
  if (c.off?.includes(d)) return false;
  const t = abDayOf(c.cal, d);
  if (t === "off") return false;
  if (c.rotation && t) return t === c.rotation;
  const days = c.days ?? [];
  return !days.length || days.includes(w);
};

/** The next `count` days a class meets, starting on `from` (included), skipping days in `skip`. */
export function nextMeetings(c: Partial<Pick<LessonClass, "days" | "rotation" | "off" | "cal">>, from: string, count: number, skip: Set<string> = new Set()): string[] {
  const out: string[] = [];
  let d = from;
  for (let guard = 0; out.length < count && guard < 800; guard++) {
    if (meetsOn(c, d) && !skip.has(d)) out.push(d);
    d = addDays(d, 1);
  }
  return out;
}

// ─── Reading the plan ───────────────────────────────────────────────────────

/** The class a lesson belongs to, matched by id, or by its older free-typed group name. */
export function classOf(lesson: Pick<LessonPlan, "classId" | "group">, classes: LessonClass[]): LessonClass | undefined {
  if (lesson.classId) { const c = classes.find((x) => x.id === lesson.classId); if (c) return c; }
  const g = (lesson.group || "").trim().toLowerCase();
  return g ? classes.find((x) => x.name.trim().toLowerCase() === g) : undefined;
}

/** The roster for a lesson: its reteach group, else its class's students. */
export const rosterOf = (lesson: LessonPlan, classes: LessonClass[]): string[] =>
  lesson.forStudents?.length ? lesson.forStudents : classOf(lesson, classes)?.students ?? Object.keys(lesson.marks || {});

/** Rename a student: in the class roster and on every lesson of that class (their marks and reteach groups go
 *  with them), or, for a lesson with its own list, on that lesson. A name already taken merges into it. */
export function renameStudent(classes: LessonClass[], lessons: LessonPlan[], lessonId: string, from: string, to: string): { classes: LessonClass[]; lessons: LessonPlan[] } {
  const name = to.replace(/\s+/g, " ").trim().slice(0, 80);
  if (!name || name === from) return { classes, lessons };
  const lesson = lessons.find((l) => l.id === lessonId);
  const cls = lesson && !lesson.forStudents?.length ? classOf(lesson, classes) : undefined;
  const swap = (list?: string[]) => (list ? [...new Set(list.map((n) => (n === from ? name : n)))] : list);
  const touch = (l: LessonPlan) => (l.id === lessonId || (cls && classOf(l, classes)?.id === cls.id));
  return {
    classes: cls ? classes.map((c) => (c.id === cls.id ? { ...c, students: swap(c.students)! } : c)) : classes,
    lessons: lessons.map((l) => {
      if (!touch(l) && !l.forStudents?.includes(from)) return l;
      const marks = l.marks?.[from] ? Object.fromEntries(Object.entries(l.marks).map(([k, v]) => [k === from ? name : k, k === from && l.marks?.[name] ? { ...v, ...l.marks[name] } : v])) : l.marks;
      return { ...l, ...(marks ? { marks } : {}), ...(l.forStudents ? { forStudents: swap(l.forStudents) } : {}) };
    }),
  };
}
/** Take a student off: off the class (and its lessons' marks) or, for a lesson with its own list, off that lesson. */
export function removeStudent(classes: LessonClass[], lessons: LessonPlan[], lessonId: string, name: string): { classes: LessonClass[]; lessons: LessonPlan[] } {
  const lesson = lessons.find((l) => l.id === lessonId);
  const own = !!lesson?.forStudents?.length;
  const cls = lesson && !own ? classOf(lesson, classes) : undefined;
  const drop = (l: LessonPlan): LessonPlan => {
    const marks = l.marks && name in l.marks ? Object.fromEntries(Object.entries(l.marks).filter(([k]) => k !== name)) : l.marks;
    return { ...l, ...(marks ? { marks } : {}), ...(l.forStudents ? { forStudents: l.forStudents.filter((n) => n !== name) } : {}) };
  };
  return {
    classes: cls ? classes.map((c) => (c.id === cls.id ? { ...c, students: c.students.filter((n) => n !== name) } : c)) : classes,
    lessons: lessons.map((l) => (l.id === lessonId || (cls && classOf(l, classes)?.id === cls.id && !l.forStudents?.length) ? drop(l) : l)),
  };
}

/** How many parts of the plan are filled in, out of how many — shown as a little progress ring. */
export function planFullness(l: LessonPlan): { done: number; of: number } {
  const parts = [l.objective, l.hook, l.iDo, l.weDo, l.youDo, l.closure, l.assessment, l.differentiation, l.materials || (l.files?.length ? "x" : ""), l.standards?.length ? "x" : ""];
  return { done: parts.filter((p) => (p || "").trim()).length, of: parts.length };
}

export type StudentRecord = {
  name: string;
  counts: Record<LessonCheck, number>;
  /** Lessons where they need a reteach and no reteach lesson for them has been taught since. */
  openReteach: { lessonId: string; title: string; date: string; standards: string[]; note?: string }[];
  /** Recent marks, newest first. */
  history: { lessonId: string; title: string; date: string; mark: StudentMark }[];
};

/**
 * Every student's record across a class's lessons (or all lessons when classId is ""):
 * how often they mastered, did good, needed a reteach or were absent, and which reteaches are still open.
 * A reteach is closed once a later lesson reteaching it marks the student mastered or did good.
 */
export function studentRecords(lessons: LessonPlan[], classes: LessonClass[], classId: string): StudentRecord[] {
  const scoped = lessons.filter((l) => !classId || classOf(l, classes)?.id === classId);
  const names = new Set<string>();
  if (classId) for (const n of classes.find((c) => c.id === classId)?.students ?? []) names.add(n);
  else for (const c of classes) for (const n of c.students) names.add(n);
  for (const l of scoped) for (const n of Object.keys(l.marks || {})) names.add(n);
  const closed = new Set<string>();
  for (const l of scoped) {
    if (!l.reteachOf) continue;
    for (const [n, m] of Object.entries(l.marks || {})) if (m.status === "mastered" || m.status === "good") closed.add(`${l.reteachOf}|${n}`);
  }
  const byDate = [...scoped].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  return [...names].sort((a, b) => a.localeCompare(b)).map((name) => {
    const counts: Record<LessonCheck, number> = { mastered: 0, good: 0, reteach: 0, absent: 0 };
    const history: StudentRecord["history"] = [];
    const openReteach: StudentRecord["openReteach"] = [];
    for (const l of byDate) {
      const mark = l.marks?.[name];
      if (!mark) continue;
      if (mark.status) counts[mark.status]++;
      history.push({ lessonId: l.id, title: l.title, date: l.date, mark });
      if (mark.status === "reteach" && !closed.has(`${l.id}|${name}`)) openReteach.push({ lessonId: l.id, title: l.title, date: l.date, standards: l.standards || [], ...(mark.note ? { note: mark.note } : {}) });
    }
    return { name, counts, openReteach, history };
  });
}

/** The students who still need a reteach of one lesson. */
export function needsReteach(lesson: LessonPlan, lessons: LessonPlan[]): string[] {
  const closed = new Set<string>();
  for (const l of lessons) if (l.reteachOf === lesson.id) for (const [n, m] of Object.entries(l.marks || {})) if (m.status === "mastered" || m.status === "good") closed.add(n);
  return Object.entries(lesson.marks || {}).filter(([n, m]) => m.status === "reteach" && !closed.has(n)).map(([n]) => n);
}

/** A copy of a lesson for another day (or class), without the student marks or reflection. */
export function copyLesson(l: LessonPlan, id: string, changes: Partial<LessonPlan> = {}): LessonPlan {
  const { marks: _m, reflection: _r, stopWhy: _w, stopAt: _a, ...rest } = l;
  // A lesson that wasn't finished, copied to the next class: it picks up where the class stopped.
  const pickUp = l.status === "partial" ? `Pick up where we stopped${l.stopWhy ? ` (${l.stopWhy.toLowerCase()})` : ""}${l.stopAt ? `: ${l.stopAt}` : "."}` : "";
  return { ...rest, id, status: l.status === "taught" || l.status === "partial" ? "ready" : l.status, marks: {}, files: (l.files || []).map((f) => ({ ...f })),
    ...(pickUp ? { summary: [pickUp, l.summary || ""].filter(Boolean).join("\n\n") } : {}), ...changes };
}

/**
 * Moves every lesson of a class on or after `from` later by `by` meeting days (a snow day, an assembly).
 * Lessons keep their order and land only on days the class meets.
 */
export function bumpLessons(lessons: LessonPlan[], classes: LessonClass[], classId: string, from: string, by: number): LessonPlan[] {
  const c = classes.find((x) => x.id === classId);
  if (!c || !by) return lessons;
  const moving = lessons.filter((l) => classOf(l, classes)?.id === classId && l.date && l.date >= from).sort((a, b) => a.date.localeCompare(b.date));
  if (!moving.length) return lessons;
  const span = nextMeetings(c, from, moving.length + Math.abs(by) + 200);
  const index = (d: string) => span.indexOf(d);
  const moved = new Map<string, string>();
  for (const l of moving) {
    let i = index(l.date);
    if (i < 0) i = span.findIndex((d) => d >= l.date);
    const j = Math.max(0, i + by);
    if (j < span.length) moved.set(l.id, span[j]);
  }
  return lessons.map((l) => (moved.has(l.id) ? { ...l, date: moved.get(l.id)! } : l));
}

// ─── What the AI answers ────────────────────────────────────────────────────

/** "modtest": a modified test, study guide or practice made from a teacher's original test (shared/modTests.ts). */
export const AI_MODES = ["ideas", "build", "standards", "worksheet", "slides", "unit", "reteach", "scaffold", "modify", "modtest"] as const;
export type AiMode = (typeof AI_MODES)[number];

export type LessonIdea = { title: string; summary: string; activity: string };
export type FoundStandard = { code: string; text: string };
export type UnitLesson = { title: string; objective: string; standards: string[]; summary: string };

/** The plan parts the AI may fill in on "build" and "reteach". */
export const PLAN_FIELDS = ["title", "objective", "hook", "iDo", "weDo", "youDo", "closure", "vocabulary", "differentiation", "assessment", "homework", "materials"] as const;
export type PlanFields = Partial<Record<(typeof PLAN_FIELDS)[number], string>> & { standards?: string[]; minutes?: number };

export const PLAN_LABEL: Record<(typeof PLAN_FIELDS)[number], string> = {
  title: "Title", objective: "Objective (students will be able to…)", hook: "Warm-up / hook", iDo: "I do (teach and model)", weDo: "We do (guided practice)",
  youDo: "You do (independent practice)", closure: "Closure / exit ticket", vocabulary: "Key vocabulary", differentiation: "Differentiation & accommodations",
  assessment: "Assessment / checking for understanding", homework: "Homework / extension", materials: "Materials & prep",
};

export function cleanPlanFields(raw: any): PlanFields {
  const out: PlanFields = {};
  if (!raw || typeof raw !== "object") return out;
  for (const k of PLAN_FIELDS) {
    const v = raw[k];
    const text = Array.isArray(v) ? v.map((x) => `• ${line(x, 600)}`).filter((x) => x.length > 2).join("\n") : typedEnd(str(v, LIMITS.text));
    if (text) out[k] = k === "title" ? line(text, 160) : text;
  }
  const standards = strings(raw.standards, LIMITS.standardsPerLesson, 400);
  if (standards.length) out.standards = standards;
  const minutes = Math.round(Number(raw.minutes));
  if (Number.isFinite(minutes) && minutes > 0 && minutes <= 600) out.minutes = minutes;
  return out;
}

export function cleanIdeas(raw: any): LessonIdea[] {
  const list = Array.isArray(raw?.ideas) ? raw.ideas : [];
  return list.map((i: any) => ({ title: line(i?.title, 160), summary: typedEnd(str(i?.summary, 800)), activity: typedEnd(str(i?.activity, 800)) }))
    .filter((i: LessonIdea) => i.title).slice(0, 8);
}

export function cleanFoundStandards(raw: any): FoundStandard[] {
  const list = Array.isArray(raw?.standards) ? raw.standards : [];
  const seen = new Set<string>();
  const out: FoundStandard[] = [];
  for (const s of list) {
    const code = line(s?.code, 60), text = line(s?.text, 600);
    if (!code || !text || seen.has(code.toLowerCase())) continue;
    seen.add(code.toLowerCase());
    out.push({ code, text });
    if (out.length >= 15) break;
  }
  return out;
}

export function cleanUnit(raw: any): { unit: string; lessons: UnitLesson[] } {
  const lessons = (Array.isArray(raw?.lessons) ? raw.lessons : []).map((l: any) => ({
    title: line(l?.title, 160), objective: typedEnd(str(l?.objective, 1000)), standards: strings(l?.standards, 6, 400), summary: typedEnd(str(l?.summary, 1500)),
  })).filter((l: UnitLesson) => l.title).slice(0, 40);
  return { unit: line(raw?.unit, 120), lessons };
}

/** How a standard is shown and saved: "CODE — text", or just what was typed. */
export const standardLine = (s: FoundStandard): string => `${s.code} — ${s.text}`;
/** The code part of a saved standard ("RL.5.2"), for a chip. */
export const standardCode = (s: string): string => {
  // "CCSS.Math.Content.7.NS.A.1 — Apply…" → "7.NS.A.1": the part a teacher reads, short enough for a card.
  const code = (s.includes(" — ") ? s.split(" — ")[0] : s).trim().replace(/^CCSS\.(Math\.Content|ELA-Literacy|Math\.Practice)\./i, "");
  return code.length > 18 ? `${code.slice(0, 16)}…` : code;
};
