// WorkHub IEP → Modified tests: a test marked from a class in Minutes, with its students, the original test and the
// class teacher's documents, and modified copies, study guides and practice made with AI and printed.
// Run with: npx tsx --test tests/mod-tests.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEFAULT_STYLES, MOD_LIMITS, accommodationsFor, classTests, cleanModTests, cleanStyles, daysUntil, madeName, newModTest, readiness, sortTests, testsBadge,
} from "../shared/modTests";
import { cleanAsk, lessonPrompt, readAnswer } from "../server/lessonPlanner";
import { AI_MODES } from "../shared/lessonPlanner";

const today = "2026-12-01";
const ws = { title: "Unit 4 Test", instructions: "Answer each question.", sections: [{ heading: "Part A", items: [{ prompt: "1/4 + 2/4 = ?", answer: "3/4" }] }] };
const base = (o: Partial<Parameters<typeof newModTest>[0]> = {}) => newModTest({ id: "t1", classKey: "b2||ms. lee", classTitle: "Block 2 · Ms. Lee", date: "2026-12-04", title: "Unit 4 Test", teacher: "Ms. Lee", students: ["Jordan Avery", "Riley Chen", "Jordan Avery", " "], now: "2026-12-01T10:00:00Z", ...o });

test("a new test keeps the class's students once each, and saved tests are cleaned safely", () => {
  const t = base();
  assert.deepEqual(t.students, ["Jordan Avery", "Riley Chen"]);
  assert.equal(t.title, "Unit 4 Test");
  const saved = cleanModTests([
    { ...t, files: [{ id: "f1", role: "doc", name: "guide.pdf", path: "u/guide.pdf" }, { id: "f2", name: "no place" }, { id: "f3", name: "link", url: "javascript:alert(1)" }],
      made: [{ id: "m1", kind: "studyGuide", styles: ["scaffolded", "hack"], worksheet: ws, createdAt: "x" }, { id: "m2", kind: "test", worksheet: { nope: 1 } }] },
    { ...t }, // same id twice: kept once
    { id: "t2", date: "next week", title: "Bad day" }, // no real day: dropped
    "junk", null,
  ]);
  assert.equal(saved.length, 1);
  assert.deepEqual(saved[0].files.map((f) => `${f.role}:${f.name}`), ["doc:guide.pdf"]);
  assert.equal(saved[0].made.length, 1);
  assert.deepEqual(saved[0].made[0].styles, ["scaffolded"]);
  assert.deepEqual(cleanModTests("nope"), []);
  assert.deepEqual(cleanStyles(["largePrint", "scaffolded", "evil"]), ["scaffolded", "largePrint"]);
  assert.ok(DEFAULT_STYLES.includes("scaffolded"));
});

test("upcoming soonest first, past and given ones apart; a class's tests; how ready each is; the IEP tile", () => {
  const a = base({ id: "a", date: "2026-12-04", title: "Unit 4" });
  const b = base({ id: "b", date: "2026-12-02", title: "Quiz 3", classKey: "other" });
  const c = { ...base({ id: "c", date: "2026-12-10" }), given: true };
  const d = base({ id: "d", date: "2026-11-20" });
  const { upcoming, past } = sortTests([a, b, c, d], today);
  assert.deepEqual(upcoming.map((t) => t.id), ["b", "a"]);
  assert.deepEqual(past.map((t) => t.id), ["c", "d"]);
  assert.deepEqual(classTests([a, b, c, d], "b2||ms. lee", today).map((t) => t.id), ["a"]);
  assert.equal(daysUntil("2026-12-04", today), 3);
  assert.equal(readiness(a).word, "Add the original test");
  assert.equal(readiness({ ...a, text: "1. What is 1/2 + 1/4?" }).word, "Original added, make the copy");
  const done = { ...a, made: [{ id: "m", kind: "test" as const, styles: [], worksheet: ws, createdAt: "" }] };
  assert.equal(readiness(done).ready, true);
  assert.deepEqual(testsBadge([a, b], today), { text: "2 to modify soon", hot: true });
  assert.deepEqual(testsBadge([done], today), { text: "1 coming up", hot: false });
  assert.deepEqual(testsBadge([], today), { text: "None coming up", hot: false });
  assert.equal(madeName(done, { ...done.made[0], styles: ["scaffolded", "simplified", "wordBank", "largePrint"] }), "Modified test · Scaffolded, Simpler wording, Word bank +1");
});

test("the AI gets the students' accommodations, together, but never their names", () => {
  const students = [
    { name: "Jordan Avery", accommodations: "Extended time\n- Read aloud for directions\nCalculator" },
    { name: "Riley Chen", accommodations: "extended time; Word bank" },
    { name: "Sam Ortiz", accommodations: "Braille" },
  ];
  const acc = accommodationsFor(students, ["jordan avery", "Riley Chen"]);
  assert.deepEqual(acc, ["Extended time", "Read aloud for directions", "Calculator", "Word bank"]);
  assert.ok(!acc.join(" ").includes("Jordan") && !acc.join(" ").includes("Braille"));
});

test("the AI is asked for the modified test, study guide or practice, with only the picked modifications", () => {
  assert.ok(AI_MODES.includes("modtest" as any));
  const a = cleanAsk({ mode: "modtest", makeKind: "test", styles: ["fewerChoices", "simplified", "rm -rf"], accommodations: ["Extended time", "Calculator"], topic: "Unit 4 Test", subject: "Math" });
  assert.deepEqual(a.styles, ["simplified", "fewerChoices"]);
  const p = lessonPrompt(a, "The ORIGINAL TEST:\n1. Which equals 2/3? a) 4/6 b) 3/4 c) 2/6 d) 5/6");
  assert.match(p.user, /MODIFIED VERSION/);
  assert.match(p.user, /Calculator/);
  assert.match(p.user, /ORIGINAL TEST/);
  assert.match(p.system, /never/i);
  assert.ok(!/rm -rf/.test(p.user));
  const guide = lessonPrompt(cleanAsk({ mode: "modtest", makeKind: "studyGuide", topic: "Unit 4" }), "x");
  assert.match(guide.user, /STUDY GUIDE/);
  const practice = lessonPrompt(cleanAsk({ mode: "modtest", makeKind: "worksheet", topic: "Unit 4" }), "x");
  assert.match(practice.user, /PRACTICE WORKSHEET/);
  assert.ok(readAnswer("modtest" as any, JSON.stringify(ws)).worksheet.sections.length === 1);
});

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("Minutes → a class → Mark a test, and it opens in IEP → Modified tests", () => {
  const board = read("client/src/components/teacher-hub/HubClassBoard.tsx");
  assert.match(board, /<ClassTests /);
  assert.match(board, /data-testid="class-test-add"/);
  assert.match(board, /openModTests\(t\.id\)/);
  assert.match(board, /data-testid="board-class-test"/);
  const iep = read("client/src/components/teacher-hub/HubIep.tsx");
  assert.match(iep, /key: "tests", label: "Modified tests"/);
  assert.match(iep, /addEventListener\(OPEN_MOD_TESTS/);
  assert.match(iep, /tab === "tests" && <ModTestsPage/);
  assert.match(iep, /tests: testsBadge\(/);
  const page = read("client/src/components/teacher-hub/HubModTests.tsx");
  // The original test, practice test and study guide each have their own upload (Dec 1, 2026), and other documents too.
  assert.ok(page.includes("data-testid={`modtest-upload-${role}`}") && page.includes(`fileTools(r.id)`) && page.includes(`fileTools("doc")`));
  for (const id of ["modtest-make-go", "modtest-made-print", "modtest-given"]) assert.ok(page.includes(id), id);
  // Uploaded files live in Drive storage; names never go to the AI (only accommodations do).
  assert.match(page, /\/api\/lifehub\/drive\/upload/);
  assert.match(page, /accommodations,/);
  assert.ok(!/students: t\.students/.test(page.slice(page.indexOf("askLessonAi(token"), page.indexOf("askLessonAi(token") + 800)));
  assert.match(page, /MOD_LIMITS\.bytes/);
  assert.ok(MOD_LIMITS.bytes < 6_000_000, "fits in the 6 MB workspace");
  // The workspace assistant leaves the tests alone.
  assert.match(read("shared/workAssistant.ts"), /"modTests"/);
});
