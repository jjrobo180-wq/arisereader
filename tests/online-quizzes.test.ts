// Dec 1, 2026: an online quiz maker kids take on their laptops, in every hub.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classSummary, cleanQuiz, gradeQuiz, isQuizCode, markAnswer, newQuizCode, quizForKids, quizFromWorksheet, readNumber, shuffled } from "../shared/onlineQuiz";
import { registerOnlineQuizRoutes } from "../server/onlineQuizzes";
import { memoryKV } from "../server/podcastDirectory";

const ws: any = { title: "Fractions", instructions: "Answer each one.", sections: [
  { heading: "Read", passage: "Mina has a pie.", items: [
    { kind: "choice", prompt: "Which is equal to $\\frac{1}{2}$?", choices: ["$\\frac{2}{4}$", "$\\frac{1}{3}$", "$\\frac{3}{4}$", "$\\frac{2}{3}$"], answer: "A" },
    { kind: "truefalse", prompt: "$\\frac{1}{2} > \\frac{1}{3}$", answer: "true" },
    { kind: "short", prompt: "What is $\\frac{1}{4} + \\frac{1}{4}$?", answer: "$\\frac{1}{2}$" },
    { kind: "short", prompt: "Who has the pie?", answer: "Mina" },
    { kind: "short", prompt: "Explain how you know.", answer: "Because both halves are the same size as each other." },
    { kind: "graph", prompt: "Shade the bar.", answer: "x" },
  ] }] };

test("a worksheet becomes a quiz a laptop can grade", () => {
  const q = quizFromWorksheet(ws);
  assert.deepEqual(q.questions.map((x) => x.kind), ["choice", "truefalse", "number", "short", "short"], "nothing to draw on a laptop");
  assert.equal(q.questions[0].answer, "$\\frac{2}{4}$", "a letter answer becomes the choice's text");
  assert.equal(q.questions[0].passage, "Mina has a pie.", "the reading goes with the first question");
  assert.equal(q.questions[1].passage, undefined);
  assert.equal(q.questions[1].answer, "True");
});

test("grading: choices, true or false, numbers written any way, short answers, and sentences for the teacher", () => {
  const q = cleanQuiz(quizFromWorksheet(ws), "ABC234", "now")!;
  const [c, tf, num, word, sentence] = q.questions;
  assert.equal(markAnswer(c, "$\\frac{2}{4}$"), 1);
  assert.equal(markAnswer(c, "$\\frac{1}{3}$"), 0);
  assert.equal(markAnswer(tf, "True"), 1);
  for (const typed of ["1/2", "0.5", " .5 ", "2/4"]) assert.equal(markAnswer(num, typed), 1, typed);
  assert.equal(markAnswer(num, "1/3"), 0);
  assert.equal(markAnswer(word, "mina"), 1);
  assert.equal(markAnswer(word, ""), 0);
  assert.equal(markAnswer(sentence, "they are the same"), null, "the teacher reads a sentence");
  assert.equal(readNumber("2 1/3"), 2 + 1 / 3);
  assert.equal(readNumber("60%"), 60);
  assert.equal(readNumber("1,200"), 1200);
  const r = gradeQuiz(q, "  Ava   Lee ", { q1: "$\\frac{2}{4}$", q2: "False", q3: "0.5", q4: "Mina", q5: "same size" }, "r1", "now");
  assert.equal(r.name, "Ava Lee");
  assert.deepEqual([r.score, r.total], [3, 4]);
  assert.ok(!JSON.stringify(quizForKids(q)).includes('"answer"'), "kids never get the answers");
  assert.ok(isQuizCode(newQuizCode()) && !isQuizCode("abc") && !isQuizCode("OOO111"));
  assert.deepEqual(shuffled([1, 2, 3, 4, 5], "x"), shuffled([1, 2, 3, 4, 5], "x"), "the same kid gets the same order back");
  assert.equal(classSummary(q, [r]).avg, 75);
});

test("a teacher makes a quiz, a class takes it, the teacher sees and marks the results", async () => {
  const routes: Record<string, any> = {};
  const app: any = {};
  for (const m of ["get", "post", "put", "delete"]) app[m] = (path: string, ...fns: any[]) => { routes[`${m.toUpperCase()} ${path}`] = fns[fns.length - 1]; };
  registerOnlineQuizRoutes(app, (_r: any, _s: any, n: any) => n(), { kv: memoryKV() });
  const call = async (key: string, req: any) => {
    let code = 200, body: any, loc = "";
    const res: any = { status(c: number) { code = c; return res; }, json(b: any) { body = b; return res; }, set() { return res; }, redirect(c: number, l: string) { code = c; loc = l; } };
    await routes[key]({ ip: req.ip ?? "1.1.1.1", params: req.params ?? {}, body: req.body ?? {}, user: req.user }, res);
    return { code, body, loc };
  };
  const teacher = { id: 7, role: "teacher" };
  const made = await call("POST /api/quizzes", { user: teacher, body: { quiz: quizFromWorksheet(ws) } });
  assert.equal(made.code, 201);
  const code = made.body.quiz.code;
  assert.equal((await call("POST /api/quizzes", { user: { id: 9, role: "student" }, body: { quiz: quizFromWorksheet(ws) } })).code, 403, "students can't make quizzes");
  const kid = await call("GET /api/q/:code", { params: { code } });
  assert.equal(kid.body.quiz.questions.length, 5);
  assert.ok(!JSON.stringify(kid.body).includes('"answer"'));
  assert.equal((await call("POST /api/q/:code", { params: { code }, body: { name: "", answers: {} } })).code, 400, "a name first");
  const handIns = await Promise.all(["Ava", "Ben", "Cy"].map((name, i) => call("POST /api/q/:code", { ip: `2.2.2.${i}`, params: { code }, body: { name, answers: { q1: "$\\frac{2}{4}$", q3: i === 0 ? "1/2" : "1/3", q5: "same" } } })));
  assert.deepEqual(handIns.map((h) => h.body.score), [2, 1, 1]);
  const res = await call("GET /api/quizzes/:code/results", { user: teacher, params: { code } });
  assert.equal(res.body.results.length, 3, "a class handing in at once: no one's lost");
  assert.equal((await call("GET /api/quizzes/:code/results", { user: { id: 8, role: "teacher" }, params: { code } })).code, 404, "only the teacher's own");
  const marked = await call("PUT /api/quizzes/:code/results/:id", { user: teacher, params: { code, id: res.body.results[0].id }, body: { question: "q5", mark: 1 } });
  assert.deepEqual([marked.body.result.score, marked.body.result.total], [3, 5]);
  await call("PUT /api/quizzes/:code", { user: teacher, params: { code }, body: { quiz: { ...made.body.quiz, open: false } } });
  assert.equal((await call("GET /api/q/:code", { params: { code } })).body.closed, true);
  assert.equal((await call("POST /api/q/:code", { params: { code }, body: { name: "Late", answers: {} } })).code, 409, "closed: no more hand-ins");
  assert.equal((await call("GET /q/:code", { params: { code: code.toLowerCase() } })).loc, `/app#/q/${code}`);
  assert.equal((await call("GET /api/quizzes", { user: teacher })).body.quizzes[0].taken, 3);
});

test("in every hub, made by the worksheet AI, and the kids' page has no sign-in", () => {
  for (const f of ["shared/familyHub.ts", "shared/teacherHub.ts", "shared/hubTabGroups.ts", "shared/paraApps.ts"]) assert.match(readFileSync(f, "utf8"), /"quizzes"/, f);
  const store = readFileSync("shared/pluginStore.ts", "utf8");
  assert.match(store, /id: "work-quizzes", hub: "work"[^\n]*target: tab\("quizzes"\)/);
  assert.match(store, /id: "life-quizzes", hub: "life"[^\n]*target: section\("quizzes"\)/);
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /shown === "quizzes" \? <OnlineQuizzes token=\{token\} \/>/);
  assert.match(readFileSync("client/src/pages/TeacherHub.tsx", "utf8"), /tab === "quizzes" && <OnlineQuizzes token=\{token\} \/>/);
  assert.match(readFileSync("client/src/components/family-hub/Members.tsx", "utf8"), /quizzes: \{ label: "Online quizzes"/);
  const app = readFileSync("client/src/App.tsx", "utf8");
  assert.match(app, /<Route path="\/q\/:code">\{\(p: any\) => <TakeQuizPage code=\{p\.code\} \/>\}<\/Route>/);
  assert.match(readFileSync("server/lessonPlanner.ts", "utf8"), /app\.post\("\/api\/quizzes\/ai"/);
  assert.match(readFileSync("server/routes.ts", "utf8"), /"\/api\/quizzes\/ai",[^\]]*\], authMiddleware, plans\.aiMeter/);
  assert.match(readFileSync("server/routes.ts", "utf8"), /registerOnlineQuizRoutes\(app, authMiddleware/);
  assert.match(readFileSync("client/src/components/OnlineQuizzes.tsx", "utf8"), /\/api\/quizzes\/ai/);
});
