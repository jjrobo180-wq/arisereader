// Arise Classroom (Dec 3, 2026): the Canvas-style student work portal. Shared rules, then the server end to end.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanCode, courseGrade, gradebookCsv, letterOf, newCourse, rubricMax, rubricScore, selfJoin, starterRubric, studentOp, studentView, teacherOp, workStatus, type Course } from "../shared/classPortal";
import { memoryPortalStore, registerClassPortalRoutes } from "../server/classPortal";

const NOW = "2026-12-03T17:00:00.000Z";
const LATER = "2026-12-10T17:00:00.000Z";
let n = 0;
const codes = () => ["AAAAAA", "BBBBBB", "CCCCCC", "DDDDDD", "EEEEEE"][n++ % 5];
const must = (r: any) => { assert.ok(r.ok, r.message); return r; };

function course(): Course {
  n = 0;
  let c = newCourse(1, "Ms. Kay", { name: "Science 7", section: "Period 2" }, NOW, "CLASS7");
  c = must(teacherOp(c, { op: "addStudents", names: "Ana Diaz\nBo Lee, Cy Park" }, NOW, codes)).course;
  return c;
}

test("a course: students get their own codes, assignments are cleaned, nothing unpublished shows to students", () => {
  let c = course();
  assert.deepEqual(c.students.map((s) => [s.name, s.code]), [["Ana Diaz", "AAAAAA"], ["Bo Lee", "BBBBBB"], ["Cy Park", "CCCCCC"]]);
  assert.equal(teacherOp(c, { op: "addStudents", names: ["ana diaz"] }, NOW, codes).ok && (teacherOp(c, { op: "addStudents", names: ["ana diaz"] }, NOW, codes) as any).made.length, 0, "no duplicate names");
  const r = must(teacherOp(c, { op: "saveAssignment", assignment: { title: "  Lab report ", points: "20", due: "2026-12-05T23:59:00Z", kinds: ["text", "file", "nope"], rubric: { criteria: [{ title: "Claim", ratings: [{ label: "Clear", points: 10 }, { label: "Unclear", points: 4 }] }, { title: "", ratings: [] }] } } }, NOW));
  c = r.course;
  const a = c.assignments[0];
  assert.equal(a.title, "Lab report");
  assert.deepEqual(a.kinds, ["text", "file"]);
  assert.equal(a.rubric!.criteria.length, 1);
  assert.equal(a.published, false);
  assert.equal(studentView(c, c.students[0].id, NOW)!.assignments.length, 0, "drafts are hidden");
  c = must(teacherOp(c, { op: "saveAssignment", assignment: { id: a.id, published: true } }, NOW)).course;
  assert.equal(c.assignments[0].title, "Lab report", "a partial save keeps the rest");
  const v = studentView(c, c.students[0].id, NOW)!;
  assert.equal(v.assignments[0].status, "open");
  assert.ok(!JSON.stringify(v).includes("BBBBBB"), "no one else's code");
});

test("rubrics add up, starter rubrics scale to the points, letters follow the usual scale", () => {
  const r = starterRubric(["Ideas", "Evidence"], 10);
  assert.equal(rubricMax(r), 20);
  assert.equal(rubricScore(r, { [r.criteria[0].id]: r.criteria[0].ratings[1].id }), 7.5);
  assert.equal(rubricScore(r, {}), null);
  assert.deepEqual([letterOf(95), letterOf(90), letterOf(85), letterOf(59.9), letterOf(null)], ["A", "A-", "B", "F", ""]);
  assert.equal(cleanCode(" ab-c 7dx "), "ABC7DX");
});

test("turning work in, late, missing, graded, excused: the statuses and the grade", () => {
  let c = course();
  const [ana, bo, cy] = c.students;
  c = must(teacherOp(c, { op: "saveAssignment", assignment: { title: "HW 1", points: 10, due: "2026-12-05T23:59:00Z", kinds: ["text"], published: true } }, NOW)).course;
  c = must(teacherOp(c, { op: "saveAssignment", assignment: { title: "Worksheet", points: 10, due: "2026-12-05T23:59:00Z", kinds: ["paper"], published: true } }, NOW)).course;
  const [hw, paper] = c.assignments;
  assert.equal(studentOp(c, ana.id, { op: "submit", assignmentId: hw.id, text: "" }, NOW).ok, false, "something to turn in");
  assert.equal(studentOp(c, ana.id, { op: "submit", assignmentId: paper.id, text: "x" }, NOW).ok, false, "paper ones aren't turned in online");
  c = must(studentOp(c, ana.id, { op: "submit", assignmentId: hw.id, text: "My answer" }, NOW)).course;
  c = must(studentOp(c, bo.id, { op: "submit", assignmentId: hw.id, text: "Late one" }, LATER)).course;
  assert.equal(workStatus(hw, c.submissions[hw.id][ana.id], LATER), "submitted");
  assert.equal(workStatus(hw, c.submissions[hw.id][bo.id], LATER), "late");
  assert.equal(workStatus(hw, undefined, LATER), "missing", "past due, nothing in");
  assert.equal(workStatus(paper, undefined, LATER), "due", "paper work isn't 'missing' on its own");
  // No late work: refused after the due date.
  const strict = must(teacherOp(c, { op: "saveAssignment", assignment: { id: hw.id, allowLate: false } }, NOW)).course;
  assert.equal(studentOp(strict, cy.id, { op: "submit", assignmentId: hw.id, text: "x" }, LATER).ok, false);

  c = must(teacherOp(c, { op: "grade", assignmentId: hw.id, studentId: ana.id, score: 9, comment: "Nice work" }, LATER)).course;
  c = must(teacherOp(c, { op: "grade", assignmentId: paper.id, studentId: ana.id, score: 5 }, LATER)).course;
  c = must(teacherOp(c, { op: "grade", assignmentId: hw.id, studentId: bo.id, excused: true }, LATER)).course;
  assert.equal(studentOp(c, ana.id, { op: "submit", assignmentId: hw.id, text: "again" }, LATER).ok, false, "graded work stays");
  const anaG = courseGrade(c, ana.id, LATER);
  assert.deepEqual([anaG.earned, anaG.possible, anaG.percent, anaG.letter], [14, 20, 70, "C-"]);
  assert.equal(courseGrade(c, bo.id, LATER).percent, null, "excused and ungraded don't count");
  assert.equal(courseGrade(c, cy.id, LATER).percent, null, "missing doesn't count…");
  c.missingZero = true;
  assert.equal(courseGrade(c, cy.id, LATER).percent, 0, "…unless missing counts as zero");
  const v = studentView(c, ana.id, LATER)!;
  assert.equal(v.assignments.find((a) => a.id === hw.id)!.submission.comments[0].body, "Nice work");
  const csv = gradebookCsv(c, LATER).split("\n");
  assert.equal(csv[0], "Student,HW 1 (10),Worksheet (10),Total %,Grade");
  assert.equal(csv[1], "Ana Diaz,9,5,70,C-");
  assert.equal(csv[2], "Bo Lee,EX,,,");
  assert.equal(csv[3], "Cy Park,MISSING,,0,F");
});

test("grading with a rubric fills in the score; weighted groups", () => {
  let c = course();
  const ana = c.students[0];
  const rubric = starterRubric(["Ideas", "Evidence"], 5);
  c = must(teacherOp(c, { op: "settings", weighted: true, groups: [{ id: "hwhw", name: "Homework", weight: 20 }, { id: "test", name: "Tests", weight: 80 }] }, NOW)).course;
  c = must(teacherOp(c, { op: "saveAssignment", assignment: { title: "Essay", points: 10, groupId: "test", rubric, published: true } }, NOW)).course;
  c = must(teacherOp(c, { op: "saveAssignment", assignment: { title: "HW", points: 10, groupId: "hwhw", published: true } }, NOW)).course;
  const [essay, hw] = c.assignments;
  const r = essay.rubric!;
  c = must(teacherOp(c, { op: "grade", assignmentId: essay.id, studentId: ana.id, rubric: { [r.criteria[0].id]: r.criteria[0].ratings[0].id, [r.criteria[1].id]: r.criteria[1].ratings[2].id, bogus: "x" } }, NOW)).course;
  assert.equal(c.submissions[essay.id][ana.id].score, 7.5, "5 + 2.5 from the rubric");
  c = must(teacherOp(c, { op: "grade", assignmentId: hw.id, studentId: ana.id, score: 10 }, NOW)).course;
  // Tests 75% × 80 + Homework 100% × 20 = 80%.
  assert.equal(courseGrade(c, ana.id, NOW).percent, 80);
  assert.equal(teacherOp(c, { op: "settings", groups: [] }, NOW).ok, false, "at least one group");
});

test("discussions: post first, replies, closing, and only your own posts can be taken back", () => {
  let c = course();
  const [ana, bo] = c.students;
  c = must(teacherOp(c, { op: "saveDiscussion", title: "Is Pluto a planet?", prompt: "Explain.", mustPostFirst: true }, NOW)).course;
  const d = c.discussions[0];
  c = must(teacherOp(c, { op: "post", discussionId: d.id, body: "Start here" }, NOW)).course;
  c = must(studentOp(c, ana.id, { op: "post", discussionId: d.id, body: "Yes, because…" }, NOW)).course;
  const anaPost = c.discussions[0].posts.find((p) => p.author === ana.id)!;
  let bv = studentView(c, bo.id, NOW)!.discussions[0];
  assert.equal(bv.hidden, true);
  assert.deepEqual(bv.posts.map((p) => p.author), ["teacher"], "others' posts wait until Bo posts");
  assert.equal(studentOp(c, bo.id, { op: "post", discussionId: d.id, body: "I agree", parent: anaPost.id }, NOW).ok, false, "reply needs your own post first");
  c = must(studentOp(c, bo.id, { op: "post", discussionId: d.id, body: "No" }, NOW)).course;
  c = must(studentOp(c, bo.id, { op: "post", discussionId: d.id, body: "Good point", parent: anaPost.id }, NOW)).course;
  bv = studentView(c, bo.id, NOW)!.discussions[0];
  assert.equal(bv.posts.length, 4);
  assert.equal(studentOp(c, bo.id, { op: "deletePost", discussionId: d.id, postId: anaPost.id }, NOW).ok, false, "not yours");
  assert.equal(studentOp(c, ana.id, { op: "deletePost", discussionId: d.id, postId: anaPost.id }, NOW).ok, false, "someone replied");
  c = must(teacherOp(c, { op: "saveDiscussion", discussionId: d.id, locked: true }, NOW)).course;
  assert.equal(studentOp(c, ana.id, { op: "post", discussionId: d.id, body: "More" }, NOW).ok, false, "closed");
  c = must(teacherOp(c, { op: "deletePost", discussionId: d.id, postId: anaPost.id }, NOW)).course;
  assert.equal(c.discussions[0].posts.length, 2, "a deleted post takes its replies with it");
});

test("joining by name only when the teacher allows it", () => {
  let c = course();
  assert.equal(selfJoin(c, "Dee Ray", NOW).ok, false);
  c.selfJoin = true;
  const r = must(selfJoin(c, "Dee Ray", NOW, () => "DDDDDD"));
  assert.equal(r.made[0].code, "DDDDDD");
  assert.equal(selfJoin(r.course, "dee ray", NOW).ok, false, "names already in the class can't join again");
});

// ─── The server ───

function miniApp() {
  const routes: { method: string; re: RegExp; keys: string[]; handlers: any[] }[] = [];
  const add = (method: string) => (path: string, ...handlers: any[]) => {
    const keys: string[] = [];
    routes.push({ method, keys, handlers, re: new RegExp(`^${path.replace(/:([a-zA-Z]+)/g, (_, k) => { keys.push(k); return "([^/]+)"; })}$`) });
  };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), delete: add("DELETE") };
  app.handle = async (method: string, path: string, headers: Record<string, string>, body: unknown) => {
    const route = routes.find((r) => r.method === method && r.re.test(path));
    if (!route) return { status: 404, body: null, headers: {} as Record<string, string> };
    const m = route.re.exec(path)!;
    const req: any = { method, headers, body, params: Object.fromEntries(route.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])), ip: "203.0.113.9", user: headers["x-user"] ? { id: Number(headers["x-user"]), role: headers["x-role"] || "teacher" } : undefined };
    const out = { status: 200, body: null as any, headers: {} as Record<string, string> };
    let done!: () => void; const ended = new Promise<void>((ok) => { done = ok; });
    const res: any = {
      headersSent: false,
      status(n: number) { out.status = n; return res; },
      set(k: string, v: string) { out.headers[k.toLowerCase()] = v; return res; },
      json(v: unknown) { out.body = JSON.parse(JSON.stringify(v)); res.headersSent = true; done(); return res; },
      send(v: unknown) { out.body = v; res.headersSent = true; done(); return res; },
    };
    const run = async (i: number): Promise<void> => { if (i < route.handlers.length && !res.headersSent) await route.handlers[i](req, res, () => run(i + 1)); };
    await run(0);
    await Promise.race([ended, new Promise((ok) => setTimeout(ok, 50))]);
    return out;
  };
  return app;
}

function server() {
  const app = miniApp();
  const auth = (req: any, res: any, next: () => void) => (req.user ? next() : res.status(401).json({ message: "Sign in" }));
  let t = Date.parse(NOW);
  registerClassPortalRoutes(app, auth as any, () => ((_q: any, _s: any, next: () => void) => next()) as any, { store: memoryPortalStore(), nameOf: async () => "Ms. Kay", now: () => new Date(t) });
  const call = async (method: string, path: string, body?: unknown, h: Record<string, string> = {}) => {
    const r = await app.handle(method, path, h, body ?? {});
    return { status: r.status, body: r.body as any, headers: r.headers };
  };
  const teacher = { "x-user": "1" };
  return { call, teacher, later: () => { t = Date.parse(LATER); } };
}

test("the server: a course, students signing in with codes, turning in a file, grading, privacy", async () => {
  const s = server();
  const made = await s.call("POST", "/api/classroom/courses", { name: "Science 7", section: "P2" }, s.teacher);
  assert.equal(made.status, 200);
  const c = made.body.course;
  assert.match(c.code, /^[A-Z2-9]{6}$/);
  assert.equal((await s.call("POST", "/api/classroom/courses", { name: "x" }, { "x-user": "9", "x-role": "student" })).status, 403, "students can't make courses");
  const roster = await s.call("POST", `/api/classroom/courses/${c.id}/op`, { op: "addStudents", names: ["Ana Diaz", "Bo Lee"] }, s.teacher);
  const [ana, bo] = roster.body.course.students;
  const asg = await s.call("POST", `/api/classroom/courses/${c.id}/op`, { op: "saveAssignment", assignment: { title: "Lab", points: 10, kinds: ["file", "text"], published: true } }, s.teacher);
  const aid = asg.body.made.id;
  // Someone else's course is not theirs.
  assert.equal((await s.call("GET", `/api/classroom/courses/${c.id}`, undefined, { "x-user": "2" })).status, 404);

  // Ana signs in.
  assert.equal((await s.call("POST", "/api/class/join", { code: c.code, studentCode: "ZZZZZZ" })).status, 401);
  const join = await s.call("POST", "/api/class/join", { code: c.code.toLowerCase(), studentCode: ana.code });
  assert.equal(join.status, 200);
  const key = { "x-class-key": join.body.key };
  assert.equal(join.body.view.me.name, "Ana Diaz");
  assert.equal(join.body.view.assignments[0].title, "Lab");
  // A file, then turned in with it.
  const up = await s.call("POST", "/api/class/files", Buffer.from("%PDF-1.4"), { ...key, "content-type": "application/pdf", "x-file-name": "lab.pdf" });
  assert.equal(up.status, 200, JSON.stringify(up.body));
  assert.equal((await s.call("POST", "/api/class/files", Buffer.from("MZ"), { ...key, "content-type": "application/x-msdownload" })).status, 400, "only ordinary files");
  const sub = await s.call("POST", "/api/class/op", { op: "submit", assignmentId: aid, files: [up.body.file], text: "See attached" }, key);
  assert.equal(sub.status, 200, JSON.stringify(sub.body));
  assert.equal(sub.body.view.assignments[0].status, "submitted");
  // Ana can open her own file; Bo can't.
  assert.equal((await s.call("GET", `/api/class/files/${up.body.file.id}`, undefined, key)).status, 200);
  const boKey = { "x-class-key": `${c.code}.${bo.code}` };
  assert.equal((await s.call("GET", `/api/class/files/${up.body.file.id}`, undefined, boKey)).status, 404);
  assert.equal((await s.call("GET", `/api/classroom/courses/${c.id}/files/${up.body.file.id}`, undefined, s.teacher)).status, 200, "the teacher can");
  // Bo sees nothing of Ana's work.
  const boView = await s.call("GET", "/api/class/me", undefined, boKey);
  assert.equal(boView.body.view.assignments[0].status, "open");
  assert.ok(!JSON.stringify(boView.body).includes("See attached"));
  // The teacher grades; Ana sees it.
  await s.call("POST", `/api/classroom/courses/${c.id}/op`, { op: "grade", assignmentId: aid, studentId: ana.id, score: 8, comment: "Good" }, s.teacher);
  const after = await s.call("GET", "/api/class/me", undefined, key);
  assert.equal(after.body.view.assignments[0].submission.score, 8);
  assert.equal(after.body.view.grade.percent, 80);
  // The list shows what needs grading.
  const list = await s.call("GET", "/api/classroom/courses", undefined, s.teacher);
  assert.equal(list.body.courses[0].toGrade, 0);
  // Deleting the course ends its codes.
  assert.equal((await s.call("DELETE", `/api/classroom/courses/${c.id}`, undefined, s.teacher)).status, 200);
  assert.equal((await s.call("GET", "/api/class/me", undefined, key)).status, 401);
});

test("guessing codes is slowed down", async () => {
  const s = server();
  let last = 0;
  for (let i = 0; i < 45; i++) last = (await s.call("POST", "/api/class/join", { code: "QQQQQQ", studentCode: "QQQQQQ" })).status;
  assert.equal(last, 429);
});

test("Arise Classroom is in every hub's Plugin Store and opens inside the hub; students have their own page", async () => {
  const { officeAppPlugin } = await import("../shared/pluginStore");
  for (const hub of ["work", "life"] as const) {
    const p = officeAppPlugin(hub, `${hub}-classroom`);
    assert.ok(p, hub);
    assert.equal(p!.target.kind === "officeApp" ? p!.target.href : "", "#/pro?app=classroom");
  }
  const pro = readFileSync(new URL("../client/src/pages/ProApps.tsx", import.meta.url), "utf8");
  assert.match(pro, /if \(id === "classroom"\) return/);
  const app = readFileSync(new URL("../client/src/App.tsx", import.meta.url), "utf8");
  assert.match(app, /<Route path="\/class">/);
});

test("quizzes in Classroom: they grade themselves, answers stay hidden, written answers wait for the teacher, retakes", async () => {
  const { quizScore } = await import("../shared/classPortal");
  let c = course();
  const [ana, bo] = c.students;
  const questions = [
    { id: "q1", kind: "choice", prompt: "2 + 2?", choices: ["3", "4", "5"], answer: "4" },
    { id: "q2", kind: "truefalse", prompt: "The sun is a star.", answer: "True" },
    { id: "q3", kind: "number", prompt: "Half of 9?", answer: "4.5" },
    { id: "q4", kind: "short", prompt: "Why do leaves fall?", answer: "Trees save water in winter by dropping them" },
  ];
  assert.equal(teacherOp(c, { op: "saveAssignment", assignment: { title: "Q", kinds: ["quiz"], quiz: { questions: [] }, published: true } }, NOW).ok, false, "a posted quiz needs questions");
  c = must(teacherOp(c, { op: "saveAssignment", assignment: { title: "Check-in quiz", points: 20, kinds: ["quiz", "text"], quiz: { questions: questions.slice(0, 3), attempts: 2, shuffle: true }, published: true } }, NOW)).course;
  const a = c.assignments[0];
  assert.deepEqual(a.kinds, ["quiz"]);
  // The student never gets the answers before turning it in.
  let v = studentView(c, ana.id, NOW)!.assignments[0];
  assert.ok(v.quiz!.questions.every((q) => q.answer === ""));
  assert.equal(studentOp(c, ana.id, { op: "submit", assignmentId: a.id, answers: {} }, NOW).ok, false, "start first");
  c = must(studentOp(c, ana.id, { op: "startQuiz", assignmentId: a.id }, NOW)).course;
  c = must(studentOp(c, ana.id, { op: "submit", assignmentId: a.id, answers: { q1: "4", q2: "False", q3: "4 1/2" } }, NOW)).course;
  let s = c.submissions[a.id][ana.id];
  assert.deepEqual(s.quiz!.marks, { q1: 1, q2: 0, q3: 1 });
  assert.equal(s.score, 13.33, "2 of 3 right of 20 points");
  assert.equal(workStatus(a, s, NOW), "graded");
  v = studentView(c, ana.id, NOW)!.assignments[0];
  assert.equal(v.quiz!.questions.find((q) => q.id === "q2")!.answer, "True", "answers show after turning it in");
  assert.ok(studentView(c, bo.id, NOW)!.assignments[0].quiz!.questions.every((q) => q.answer === ""), "but not to anyone else");
  assert.equal(studentOp(c, ana.id, { op: "unsubmit", assignmentId: a.id }, NOW).ok, false);
  // A second try: the old score stays until the new one is in; then no more tries.
  c = must(studentOp(c, ana.id, { op: "startQuiz", assignmentId: a.id }, NOW)).course;
  assert.equal(c.submissions[a.id][ana.id].score, 13.33);
  c = must(studentOp(c, ana.id, { op: "submit", assignmentId: a.id, answers: { q1: "4", q2: "True", q3: "4.5" } }, NOW)).course;
  assert.equal(c.submissions[a.id][ana.id].score, 20);
  assert.equal(studentOp(c, ana.id, { op: "startQuiz", assignmentId: a.id }, NOW).ok, false, "two tries only");
  // A written answer waits for the teacher.
  c = must(teacherOp(c, { op: "saveAssignment", assignment: { id: a.id, quiz: { questions, attempts: 1, showAnswers: "score" } } }, NOW)).course;
  c = must(studentOp(c, bo.id, { op: "startQuiz", assignmentId: a.id }, NOW)).course;
  c = must(studentOp(c, bo.id, { op: "submit", assignmentId: a.id, answers: { q1: "4", q2: "True", q3: "4.5", q4: "Because it gets cold and trees save water" } }, NOW)).course;
  s = c.submissions[a.id][bo.id];
  assert.equal(s.score, null);
  assert.equal(workStatus(a, s, NOW), "submitted", "waits in To grade");
  assert.deepEqual(studentView(c, bo.id, NOW)!.assignments[0].submission.quiz!.marks, {}, "score-only quizzes don't show right and wrong");
  c = must(teacherOp(c, { op: "markQuiz", assignmentId: a.id, studentId: bo.id, questionId: "q4", mark: 1 }, NOW)).course;
  assert.equal(c.submissions[a.id][bo.id].score, 20);
  assert.equal(quizScore({ points: 10, quiz: { questions: [{ id: "x", kind: "short", prompt: "p", answer: "a" }], shuffle: false, minutes: 0, attempts: 1, showAnswers: "after" } }, { x: 0 }), 0);
});

test("the quiz builder uses the Arise Quizzes AI maker and its quizzes; students take it in the portal", () => {
  const b = readFileSync(new URL("../client/src/components/classroom/QuizBuilder.tsx", import.meta.url), "utf8");
  assert.match(b, /fetch\(`\$\{API_BASE\}\/api\/quizzes\/ai`/);
  assert.match(b, /quizFromWorksheet\(d\.worksheet\)/);
  assert.match(b, /Bring in from Arise Quizzes/);
  const app = readFileSync(new URL("../client/src/components/classroom/ClassroomApp.tsx", import.meta.url), "utf8");
  assert.match(app, /<QuizBuilder value=\{quiz\}/);
  assert.match(app, /op: "markQuiz"/);
  const page = readFileSync(new URL("../client/src/pages/StudentClass.tsx", import.meta.url), "utf8");
  assert.match(page, /\{a\.quiz \? <QuizPanel a=\{a\} run=\{run\} \/>/);
  assert.match(page, /op: "startQuiz"/);
});
