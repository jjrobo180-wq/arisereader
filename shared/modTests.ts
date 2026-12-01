// Arise WorkHub: Modified tests (IEP → Modified tests).
//
// A teacher who pushes in to a class marks the class's upcoming test in Minutes (a class's page: "Mark a test"), and
// the test shows up here with that class and its students. Here they keep the original test and the class teacher's
// documents (study guide, notes, answer key), and make, with AI, what their students need from it: a modified copy of
// the test (scaffolded, simpler wording, fewer choices, fewer questions, chunked, visual supports, large print…), a
// practice worksheet and a study guide. Each one opens in the worksheet studio to check, change, and print with its
// answer key (client/src/components/teacher-hub/HubModTests.tsx).
//
// Everything is kept in the teacher's Hub workspace, in `workspace.modTests`. Uploaded files live in the Hub's Drive
// storage; a test holds only where they are.
import { cleanWorksheet, type GenWorksheet } from "./lessonPlanner";

/** What can be made from a test. */
export type ModKind = "test" | "worksheet" | "studyGuide";
export const MOD_KINDS: { id: ModKind; label: string; blurb: string }[] = [
  { id: "test", label: "Modified test", blurb: "The same test, with the changes you pick" },
  { id: "studyGuide", label: "Study guide", blurb: "What to know, a worked example and practice for each skill" },
  { id: "worksheet", label: "Practice worksheet", blurb: "New practice like the test's questions" },
];

/** The kinds of modification. Each is told to the AI as one sentence (server/lessonPlanner.ts), never anything else. */
export type ModStyle = "scaffolded" | "simplified" | "fewerChoices" | "fewerQuestions" | "chunked" | "visuals" | "wordBank" | "largePrint" | "readAloud";
export const MOD_STYLES: { id: ModStyle; label: string; blurb: string }[] = [
  { id: "scaffolded", label: "Scaffolded", blurb: "Worked example, sentence frames, hints that fade" },
  { id: "simplified", label: "Simpler wording", blurb: "Shorter sentences, easier words, same task" },
  { id: "fewerChoices", label: "Fewer answer choices", blurb: "3 choices instead of 4 or more" },
  { id: "fewerQuestions", label: "Fewer questions", blurb: "About two-thirds, every skill still there" },
  { id: "chunked", label: "Chunked", blurb: "Steps broken into parts, one idea at a time" },
  { id: "wordBank", label: "Word bank", blurb: "Key words listed at the top" },
  { id: "visuals", label: "Visual supports", blurb: "Pictures, number lines and tables where they help" },
  { id: "largePrint", label: "Large print", blurb: "Bigger type and more space" },
  { id: "readAloud", label: "Read-aloud friendly", blurb: "Plain directions, easy to read to a student" },
];
/** What's picked to start with: the usual set for a modified test. */
export const DEFAULT_STYLES: ModStyle[] = ["scaffolded", "simplified", "fewerChoices", "wordBank"];

/** A file kept with a test: the original test, or one of the class teacher's documents. */
export type ModFile = { id: string; role: "original" | "doc"; name: string; path?: string; url?: string; size?: number; contentType?: string; addedAt: string };

/** One thing made from the test. */
export type ModMade = { id: string; kind: ModKind; styles: ModStyle[]; worksheet: GenWorksheet; createdAt: string };

export type ModTest = {
  id: string;
  /** The Minutes class it's for (shared/hubClassMinutes.ts's ClassGroup key), and how it was named when marked. */
  classKey: string;
  classTitle: string;
  /** The day of the test, "YYYY-MM-DD". */
  date: string;
  /** "Unit 4 Test". */
  title: string;
  subject: string;
  /** Whose class: the general-education teacher. */
  teacher: string;
  /** The students who get modified copies (the class's students to start with). */
  students: string[];
  /** What's on it and anything the AI should know (the skills, the class teacher's notes). */
  notes: string;
  /** The test typed or pasted in, when there's no file. */
  text: string;
  files: ModFile[];
  made: ModMade[];
  /** Given: the test day is done and the copies were handed out. */
  given?: boolean;
  createdAt: string;
  updatedAt: string;
};

export const MOD_LIMITS = { tests: 300, files: 12, made: 12, title: 120, notes: 3000, text: 12_000, students: 60, bytes: 2_500_000 } as const;

const str = (v: unknown, max: number) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\u0000/g, "").slice(0, max) : "");
const line = (v: unknown, max: number) => str(v, max).replace(/\s+/g, " ").trim();
const day = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
export const cleanStyles = (v: unknown): ModStyle[] => (Array.isArray(v) ? MOD_STYLES.map((s) => s.id).filter((id) => v.includes(id)) : []);
const cleanKind = (v: unknown): ModKind => (MOD_KINDS.some((k) => k.id === v) ? v as ModKind : "test");

function cleanFile(raw: any): ModFile | null {
  const id = line(raw?.id, 60), name = line(raw?.name, 160);
  const path = line(raw?.path, 400), url = /^https?:\/\//i.test(String(raw?.url ?? "")) ? line(raw.url, 1000) : "";
  if (!id || !name || (!path && !url)) return null;
  return { id, role: raw?.role === "doc" ? "doc" : "original", name, ...(path ? { path } : {}), ...(url ? { url } : {}),
    ...(Number(raw?.size) > 0 ? { size: Math.round(Number(raw.size)) } : {}), ...(line(raw?.contentType, 120) ? { contentType: line(raw.contentType, 120) } : {}), addedAt: line(raw?.addedAt, 40) };
}
function cleanMade(raw: any): ModMade | null {
  const id = line(raw?.id, 60), worksheet = cleanWorksheet(raw?.worksheet);
  if (!id || !worksheet) return null;
  return { id, kind: cleanKind(raw?.kind), styles: cleanStyles(raw?.styles), worksheet, createdAt: line(raw?.createdAt, 40) };
}

/** The saved tests, made safe; newest-changed first is not assumed (see sortTests). */
export function cleanModTests(raw: unknown): ModTest[] {
  if (!Array.isArray(raw)) return [];
  const out: ModTest[] = [], ids = new Set<string>();
  for (const x of raw.slice(0, MOD_LIMITS.tests) as any[]) {
    const id = line(x?.id, 60), date = day(x?.date);
    if (!id || ids.has(id) || !date) continue;
    ids.add(id);
    const files = (Array.isArray(x.files) ? x.files : []).map(cleanFile).filter(Boolean).slice(0, MOD_LIMITS.files) as ModFile[];
    const made = (Array.isArray(x.made) ? x.made : []).map(cleanMade).filter(Boolean).slice(0, MOD_LIMITS.made) as ModMade[];
    out.push({
      id, classKey: line(x.classKey, 200), classTitle: line(x.classTitle, 160), date, title: line(x.title, MOD_LIMITS.title) || "Test",
      subject: line(x.subject, 60), teacher: line(x.teacher, 80),
      students: [...new Set((Array.isArray(x.students) ? x.students : []).map((s: unknown) => line(s, 80)).filter(Boolean))].slice(0, MOD_LIMITS.students) as string[],
      notes: str(x.notes, MOD_LIMITS.notes).trim(), text: str(x.text, MOD_LIMITS.text).trim(), files, made,
      ...(x.given === true ? { given: true } : {}), createdAt: line(x.createdAt, 40), updatedAt: line(x.updatedAt, 40),
    });
  }
  return out;
}

/** A new test for a class, with its students. */
export function newModTest(o: { id: string; classKey: string; classTitle: string; date: string; title: string; subject?: string; teacher?: string; students: string[]; now: string }): ModTest {
  return { id: o.id, classKey: o.classKey, classTitle: o.classTitle, date: o.date, title: line(o.title, MOD_LIMITS.title) || "Test", subject: line(o.subject, 60), teacher: line(o.teacher, 80),
    students: [...new Set(o.students.map((s) => line(s, 80)).filter(Boolean))].slice(0, MOD_LIMITS.students), notes: "", text: "", files: [], made: [], createdAt: o.now, updatedAt: o.now };
}

/** Coming up (today and later, soonest first), then the ones already past (latest first). */
export function sortTests(tests: ModTest[], today: string): { upcoming: ModTest[]; past: ModTest[] } {
  const upcoming = tests.filter((t) => t.date >= today && !t.given).sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  const past = tests.filter((t) => t.date < today || t.given).sort((a, b) => b.date.localeCompare(a.date));
  return { upcoming, past };
}

/** A class's tests coming up. */
export const classTests = (tests: ModTest[], classKey: string, today: string) => sortTests(tests.filter((t) => t.classKey === classKey), today).upcoming;

/** Days from today to the test (0 is today). */
export const daysUntil = (date: string, today: string) => Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);

/** How ready a test is: what's still to do before it's given. */
export function readiness(t: ModTest): { word: string; ready: boolean } {
  if (t.given) return { word: "Given", ready: true };
  const hasOriginal = t.files.some((f) => f.role === "original") || !!t.text.trim();
  const hasTest = t.made.some((m) => m.kind === "test");
  if (hasTest) return { word: "Modified copy ready", ready: true };
  if (hasOriginal) return { word: "Original added, make the copy", ready: false };
  return { word: "Add the original test", ready: false };
}

/** The tile badge on the IEP folder: the next test, or how many are coming up. */
export function testsBadge(tests: ModTest[], today: string): { text: string; hot: boolean } {
  const { upcoming } = sortTests(tests, today);
  if (!upcoming.length) return { text: "None coming up", hot: false };
  const soon = upcoming.filter((t) => daysUntil(t.date, today) <= 3 && !readiness(t).ready);
  if (soon.length) return { text: `${soon.length} to modify soon`, hot: true };
  return { text: `${upcoming.length} coming up`, hot: false };
}

/** About how big the tests are, saved (made worksheets are most of it). All of them together stay under MOD_LIMITS.bytes. */
export const testsBytes = (tests: ModTest[]) => JSON.stringify(tests).length;

/** The students' accommodations, together and without names, for the AI (a modified test follows them). */
export function accommodationsFor(students: { name: string; accommodations?: string }[], names: string[]): string[] {
  const want = new Set(names.map((n) => n.trim().toLowerCase()));
  const all = students.filter((s) => want.has(s.name.trim().toLowerCase())).flatMap((s) => String(s.accommodations ?? "").split(/\r?\n|;|•/).map((x) => x.replace(/^\s*[-*]\s*/, "").trim()).filter(Boolean));
  return all.filter((a, i) => all.findIndex((b) => b.toLowerCase() === a.toLowerCase()) === i).slice(0, 25);
}

/** A name for what was made: "Unit 4 Test (modified)" on the teacher's list, never on the student's page. */
export function madeName(t: ModTest, m: ModMade): string {
  const kind = MOD_KINDS.find((k) => k.id === m.kind)?.label ?? "Copy";
  const styles = m.styles.map((s) => MOD_STYLES.find((x) => x.id === s)?.label).filter(Boolean);
  return `${kind}${styles.length ? ` · ${styles.slice(0, 3).join(", ")}${styles.length > 3 ? ` +${styles.length - 3}` : ""}` : ""}`;
}
