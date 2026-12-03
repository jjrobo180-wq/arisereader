import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { advisoryOf, applyOutcomes, askEmail, cleanContacts, cleanPulls, cleanRetakes, cleanRow, emailWho, fillFromSchedule, mailtoOf, personName, suggestPulls, updateEmail, type Pull, type RetakeItem } from "../shared/hubRetakes";

const D = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const sched = (student: string) => D.flatMap((day) => [
  { id: `${student}a${day}`, student, day, start: "09:00", end: "09:30", label: "Advisory · Ross, Sandra · Rm 213" },
  { id: `${student}m${day}`, student, day, start: "09:30", end: "11:00", label: "Math 7 · Isaac, Kennedy · Rm 213 · Per 1" },
  { id: `${student}e${day}`, student, day, start: "11:05", end: "12:00", label: "English 7 · Kast, Marissa · Rm 217 · Per 2" },
  { id: `${student}l${day}`, student, day, start: "12:00", end: "12:35", label: "Lunch" },
  { id: `${student}s${day}`, student, day, start: "14:40", end: "15:30", label: "Academic Lab: SDI · Adams, Terence · Rm 206 · Per 5" },
]);
const schedules = [...sched("Amani Quintana"), ...sched("Diego Bautista")];
const item = (over: Partial<RetakeItem> = {}): RetakeItem => ({ id: "i1", student: "Amani Quintana", course: "Math 7", teacher: "Isaac, Kennedy", block: "Per 1", assignment: "Unit 3 Test", type: "Summative", grade: "42%", problem: "low", given: "Paper", notes: "", stage: "ask", createdAt: "", updatedAt: "", ...over });

test("rows read cleanly: missing is worked out from the grade, and the block and teacher come from the schedule", () => {
  assert.equal(cleanRow({ assignment: "Fractions HW", grade: "M" })!.problem, "missing");
  assert.equal(cleanRow({ assignment: "Unit test", grade: "42%" })!.problem, "low");
  assert.equal(cleanRow({ assignment: "Quiz", grade: "0", problem: "missing" })!.problem, "missing");
  assert.equal(cleanRow({ assignment: "" }), null);
  const r = fillFromSchedule({ student: "Amani Quintana", course: "Math", teacher: "", block: "" }, schedules);
  assert.deepEqual([r.block, r.teacher], ["Per 1", "Isaac, Kennedy"]);
  assert.equal(advisoryOf(schedules, "Amani Quintana"), "Ross, Sandra");
  assert.equal(personName("Isaac, Kennedy"), "Kennedy Isaac");
});

test("the ask email goes to the teacher, cc's parents and advisory, and sounds like a teacher wrote it", () => {
  const who = emailWho(cleanContacts({ teachers: { "Isaac, Kennedy": "kisaac@school.org" }, students: { "Amani Quintana": { parents: "mom@x.com, dad@x.com", advisory: "sross@school.org" } } }), [], [], schedules);
  const e = askEmail("Amani Quintana", [item(), item({ id: "i2", assignment: "Fractions HW", type: "Homework", grade: "M", problem: "missing", given: "Google Classroom" })], who, "Mr. Robinson");
  assert.deepEqual(e.to, ["kisaac@school.org"]);
  assert.deepEqual(e.cc, ["mom@x.com", "dad@x.com", "sross@school.org"]);
  assert.match(e.subject, /^Amani: Math 7 assignments$/);
  assert.match(e.body, /^Hi Kennedy,/, "a colleague's first name, not the whole name");
  assert.match(e.body, /• Unit 3 Test – Summative: grade 42%/);
  assert.match(e.body, /• Fractions HW – Homework: missing/);
  assert.match(e.body, /Would it be possible for Amani to make up or retake these\? If so, could you please let us know how we can access them/);
  // The owner's rule (Dec 1, 2026): no introducing yourself, no "reaching out", no numbered questionnaire.
  assert.doesNotMatch(e.body, /reaching out|I'm the|My name is|^1\./m);
  assert.match(e.body, /Mr\. Robinson$/);
  // The owner's own example, word for word where it can be.
  const one = askEmail("Ari Lopez", [item({ student: "Ari Lopez", teacher: "Ms. Ken", assignment: "Unit 4 Quiz", course: "Math 8" })], who, "J");
  assert.match(one.body, /^Hi Ms\. Ken,\n\nI wanted to ask if it would be possible for Ari to retake the Unit 4 Quiz to improve the grade\. If so, could you please let us know how we can access it and what the process would be for completing the retake\?/);
  // Other tones.
  assert.match(askEmail("Amani Quintana", [item()], who, "J", "professional").body, /^Hello Kennedy Isaac,\n\nI'm following up regarding Amani's Unit 3 Test in Math 7 \(Per 1\), where Amani currently has a 42%/);
  assert.match(askEmail("Amani Quintana", [item()], who, "J", "casual").body, /^Hey Kennedy!\n\nQuick question: any chance Amani could retake the Unit 3 Test/);
  assert.match(askEmail("Amani Quintana", [item()], who, "J", "short").body, /^Hi Kennedy,\n\nCould Amani retake the Unit 3 Test to improve the grade\? If so, how can we access it, and when is it due\?/);
  assert.match(mailtoOf(e), /^mailto:kisaac%40school\.org\?cc=mom%40x\.com,dad%40x\.com,sross%40school\.org&subject=/);
});

test("pull times come from the student's own schedule: never the class the work is for, best times first, both students free", () => {
  const one = suggestPulls({ students: ["Amani Quintana"], courses: ["Math 7"], schedules, events: [], pulls: [], from: "2026-11-30", until: "2026-12-01" });
  assert.ok(one.length > 0);
  assert.ok(one.every((s) => !/Math/.test(s.during)), "never during math");
  assert.ok(one.every((s) => !/Lunch/.test(s.during)), "never lunch");
  assert.equal(one.find((s) => s.during === "Advisory")?.note, "Advisory time");
  const two = suggestPulls({ students: ["Amani Quintana", "Diego Bautista"], courses: ["Math 7"], schedules, events: [{ id: "e", title: "IEP", date: "2026-11-30", start: "09:00", end: "09:30", location: "", notes: "" }], pulls: [], from: "2026-11-30", until: "2026-11-30" });
  assert.ok(!two.some((s) => s.start === "09:00"), "not over the teacher's own calendar");
  assert.deepEqual(suggestPulls({ students: ["A", "B", "C"], courses: [], schedules, events: [], pulls: [], from: "2026-11-30" }), [], "never more than two students");
});

test("after a pull: submitted is done, anything else needs another pull; the parent email says what happened", () => {
  const items = [item(), item({ id: "i2", assignment: "Fractions HW", problem: "missing" })];
  const pull: Pull = cleanPulls([{ id: "p1", date: "2026-12-01", start: "09:00", end: "09:30", during: "Advisory", where: "Rm 206", items: [{ itemId: "i1", outcome: "submitted", note: "Got 85%" }, { itemId: "i2", outcome: "more", note: "" }], notes: "", updated: [], createdAt: "" }])[0];
  const after = applyOutcomes(items, pull, "now");
  assert.deepEqual(after.map((i) => i.stage), ["done", "can"]);
  const who = emailWho(cleanContacts({ students: { "Amani Quintana": { parents: "mom@x.com", advisory: "sross@school.org" } } }), [], [], schedules);
  const e = updateEmail("Amani Quintana", pull, items, who, "Mr. Robinson");
  assert.deepEqual([e.to, e.cc], [["mom@x.com"], ["sross@school.org"]]);
  assert.match(e.body, /During tutoring on Tuesday, Amani and I worked on the following assignments:/);
  assert.match(e.body, /• Unit 3 Test – Summative: Completed on paper\. Amani will turn it in today\. Got 85%/);
  assert.match(e.body, /• Fractions HW – Summative: Started; we'll finish it next time\./);
  assert.match(e.body, /We'll keep working on what's left/);
  assert.match(updateEmail("Amani Quintana", pull, items, who, "J", false, "professional").body, /on Tuesday, December 1 from 9:00 AM to 9:30 AM, during Advisory/);
  // Asking the teacher about other open work in the same email: "Ms. Ken: I also wanted to ask…", teacher cc'd.
  const open = [...items, item({ id: "i3", assignment: "Unit 4 Quiz", teacher: "Ms. Ken" })];
  const w2 = emailWho(cleanContacts({ teachers: { "Ms. Ken": "ken@x.com" }, students: { "Amani Quintana": { parents: "mom@x.com" } } }), [], [], schedules);
  const asked = updateEmail("Amani Quintana", pull, open, w2, "J", false, "warm", true);
  assert.match(asked.body, /Ms\. Ken: I also wanted to ask if it would be possible for Amani to retake the Unit 4 Quiz to improve the grade\./);
  assert.ok(asked.cc.includes("ken@x.com"));
  assert.equal(cleanRetakes([{ id: "x", student: "Amani", assignment: "A", stage: "bogus" }])[0].stage, "ask");
});

test("the AI reader turns pasted missing work into rows (one student), and wiring is in place", async () => {
  const { registerGradePlanRoutes } = await import("../server/gradePlans");
  const routes: Record<string, Function> = {};
  const app: any = { post: (path: string, ...h: Function[]) => { routes[path] = h[h.length - 1]; } };
  let asked = "";
  registerGradePlanRoutes(app, ((_q: any, _s: any, n: any) => n()) as any, { gate: async () => ({}), ask: async (_sys: string, user: string) => { asked = user; return JSON.stringify({ rows: [{ student: "Amani", course: "Math 7", teacher: "Isaac, Kennedy", block: "Per 1", assignment: "Unit 3 Test", type: "summative", grade: "42%", problem: "low", given: "Paper" }, { assignment: "" }] }); } });
  let out: any = null, status = 200;
  const res: any = { status(c: number) { status = c; return res; }, json(b: any) { out = b; return res; }, set() { return res; } };
  await routes["/api/teacher-hub/grade-plans/ai"]({ user: { id: 9 }, body: { mode: "retakes", student: "Amani Quintana", text: "Math 7 Unit 3 Test 42% paper" } }, res);
  assert.equal(status, 200);
  assert.match(asked, /ONE student\. Use the name "Amani"/);
  assert.equal(out.rows.length, 1);
  assert.equal(out.rows[0].type, "Summative");
  const { readFileSync } = await import("node:fs");
  // Missing work & retakes was removed from the menu and the store (Dec 2, 2026): its screen stays for saved data only.
  assert.match(readFileSync("client/src/pages/TeacherHub.tsx", "utf8"), /tab === "retakes" && <><HubRetakes /);
  assert.doesNotMatch(readFileSync("client/src/components/teacher-hub/HubStudentProfile.tsx", "utf8"), /<HubRetakes /);
  assert.match(readFileSync("shared/pluginStore.ts", "utf8"), /RETIRED_IDS = new Set<string>\([^\n]*"work-retakes"/);
});

test("the email writer has tones to pick from and can ask teachers about other work in the update", () => {
  const ui = readFileSync("client/src/components/teacher-hub/HubRetakes.tsx", "utf8");
  assert.match(ui, /EMAIL_TONES\.map\(\(t\) => <button key=\{t\.id\} type="button" role="radio"/);
  assert.match(ui, /make=\{\(tone\) => askEmail\(mail\.student, group, who, sender, tone\)\}/);
  assert.match(ui, /make=\{\(tone, also\) => updateEmail\(student, pull, items, who, sender, false, tone, also\)\}/);
  assert.match(ui, /alsoLabel: `Also ask /);
});
