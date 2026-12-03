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
  assert.match(readFileSync("client/src/pages/TeacherHub.tsx", "utf8"), /tab === "quizzes" && <><HubRecovery say=\{[^}]*\} \/><OnlineQuizzes token=\{token\} \/><\/>}/);
  assert.match(readFileSync("client/src/components/family-hub/Members.tsx", "utf8"), /quizzes: \{ label: "Arise Quizzes"/);
  const app = readFileSync("client/src/App.tsx", "utf8");
  assert.match(app, /<Route path="\/q\/:code">\{\(p: any\) => <TakeQuizPage code=\{p\.code\} \/>\}<\/Route>/);
  assert.match(readFileSync("server/lessonPlanner.ts", "utf8"), /app\.post\("\/api\/quizzes\/ai"/);
  assert.match(readFileSync("server/routes.ts", "utf8"), /"\/api\/quizzes\/ai",[^\]]*\], authMiddleware, plans\.aiMeter/);
  assert.match(readFileSync("server/routes.ts", "utf8"), /registerOnlineQuizRoutes\(app, authMiddleware/);
  assert.match(readFileSync("client/src/components/OnlineQuizzes.tsx", "utf8"), /\/api\/quizzes\/ai/);
});

// ── Settings, step by step, every generator (Dec 1, 2026) ────────────────────────────────────────────────────────
test("every quiz setting is kept, cleaned and given to old quizzes too", async () => {
  const { cleanQuiz, cleanSettings, DEFAULT_SETTINGS, STEP_SETTINGS, isOpenNow } = await import("../shared/onlineQuiz");
  const q = cleanQuiz({ title: "T", questions: [{ kind: "choice", prompt: "a?", choices: ["x", "y"], answer: "x" }], settings: { layout: "steps", minutes: 999, feedback: "instant", tries: 9, results: "answers", count: 3, shuffleChoices: true, attempts: "once", readAloud: false, allowBack: true, passPct: 70, closesAt: "2026-12-02T15:00:00Z", doneMessage: "Show me!" } }, "ABCDEF", "now")!;
  assert.equal(q.settings.minutes, 300);
  assert.equal(q.settings.tries, 5);
  assert.equal(q.settings.allowBack, false, "no going back once answers are marked straight away");
  assert.equal(q.settings.attempts, "once");
  assert.equal(q.settings.passPct, 70);
  assert.equal(q.settings.doneMessage, "Show me!");
  // A quiz saved before settings: its show-score choice carries over.
  const old = cleanQuiz({ title: "T", showScore: false, questions: [{ kind: "short", prompt: "a?", answer: "b" }] }, "ABCDEF", "now")!;
  assert.equal(old.settings.results, "none");
  assert.deepEqual(cleanSettings({}), DEFAULT_SETTINGS);
  assert.equal(STEP_SETTINGS.layout, "steps");
  assert.equal(STEP_SETTINGS.feedback, "instant");
  // Closes by itself.
  assert.equal(isOpenNow(q, Date.parse("2026-12-02T14:59:00Z")), true);
  assert.equal(isOpenNow(q, Date.parse("2026-12-02T15:00:01Z")), false);
});

test("each kid gets their own set of questions, the same every time, and is graded on exactly those", async () => {
  const { cleanQuiz, questionsFor, gradeQuiz } = await import("../shared/onlineQuiz");
  const questions = Array.from({ length: 10 }, (_, i) => ({ kind: "choice", prompt: `Q${i}?`, choices: ["a", "b", "c"], answer: "a" }));
  const q = cleanQuiz({ title: "T", questions, settings: { count: 4, shuffleChoices: true } }, "QQQQQQ", "now")!;
  const ava = questionsFor(q, "Ava J"), again = questionsFor(q, "  ava   j ");
  assert.equal(ava.length, 4);
  assert.deepEqual(ava.map((x) => x.id), again.map((x) => x.id), "the same set back after a refresh, however the name is typed");
  assert.deepEqual(ava.map((x) => x.id), q.questions.filter((x) => ava.some((y) => y.id === x.id)).map((x) => x.id), "in the teacher's order when not mixed");
  const r = gradeQuiz(q, "Ava J", Object.fromEntries(ava.map((x) => [x.id, "a"])), "r1", "now");
  assert.equal(r.total, 4);
  assert.equal(r.score, 4);
  // Instant feedback: only the first try counts.
  const q2 = cleanQuiz({ title: "T", questions: questions.slice(0, 2), settings: { feedback: "instant", tries: 2 } }, "WWWWWW", "now")!;
  const r2 = gradeQuiz(q2, "Bo", { q1: "a", q2: "a" }, "r2", "now", { q1: "b", q2: "a" });
  assert.equal(r2.score, 1);
  assert.equal(r2.answers.q1, "b");
});

test("step by step: the AI is told, the page prints in boxes with sentence starters, and the quiz keeps each part's reading", async () => {
  const { asksSteps, cleanWorksheet, STEP_RULE } = await import("../shared/lessonPlanner");
  assert.equal(asksSteps("do a paragraph then ask a question and so on"), true);
  assert.equal(asksSteps("step-by-step reading (a short part, then its question)"), true);
  assert.equal(asksSteps("12 fraction problems"), false);
  const lp = await import("../server/lessonPlanner");
  assert.ok(lp.lessonPrompt(lp.cleanAsk({ mode: "worksheet", request: "Emmett Till article, make it step by step", topic: "x" }), "").system.includes(STEP_RULE));
  assert.ok(!lp.lessonPrompt(lp.cleanAsk({ mode: "worksheet", request: "fractions", topic: "x" }), "").system.includes(STEP_RULE));
  assert.ok(lp.lessonPrompt(lp.cleanAsk({ mode: "modtest", styles: ["steps"], topic: "x" }), "the test").user.includes(STEP_RULE));
  const ws = cleanWorksheet({ title: "E", steps: true, sections: [{ heading: "Part 1", passage: "Para one.", items: [{ kind: "short", prompt: "Why?", answer: "Because", starter: "He was nervous because ___" }, { kind: "choice", prompt: "Which?", choices: ["a", "b"], answer: "a" }] }] })!;
  assert.equal(ws.steps, true);
  assert.equal(ws.sections[0].items[0].starter, "He was nervous because");
  const { quizFromWorksheet } = await import("../shared/onlineQuiz");
  const quiz = quizFromWorksheet(ws);
  assert.equal(quiz.questions[0].starter, "He was nervous because");
  assert.equal(quiz.questions[1].passage, "Para one.", "the second question of a part still shows its reading");
  const print = readFileSync("client/src/lib/lessonExport.ts", "utf8");
  assert.match(print, /if \(ws\.steps && \(s\.passage/);
  assert.match(print, /class="line starter"/);
  const { MOD_STYLES } = await import("../shared/modTests");
  assert.ok(MOD_STYLES.some((x) => x.id === "steps"));
});

test("every generator can make an online quiz, with settings, a QR code, and two plugins to compare", async () => {
  const studio = readFileSync("client/src/components/teacher-hub/HubWorksheet.tsx", "utf8");
  assert.match(studio, /<MakeQuizButton token=\{token\} worksheet=\{ws\} \/>/, "the worksheet viewer every generator uses");
  assert.match(readFileSync("client/src/components/teacher-hub/HubModTests.tsx", "utf8"), /<MakeQuizButton token=\{token\} worksheet=\{m\.worksheet\} \/>/);
  assert.match(readFileSync("client/src/components/teacher-hub/HubLessonParts.tsx", "utf8"), /<MakeQuizButton token=\{token\} worksheet=\{m\.worksheet!\} \/>/);
  const screen = readFileSync("client/src/components/OnlineQuizzes.tsx", "utf8");
  for (const k of ['data-testid="quiz-settings"', 'data-testid="quiz-qr"', 'data-testid="quiz-qr-screen"', "Time limit", "Tries on each question", "How many each kid gets", "Mix up the answer choices", "Pass mark", "Closes by itself", "Message when they finish"]) assert.ok(screen.includes(k), k);
  const kid = readFileSync("client/src/pages/TakeQuiz.tsx", "utf8");
  for (const k of ['data-testid="take-timer"', 'data-testid="take-check"', 'data-testid="take-read-aloud"', "questionsFor(quiz, name)", "firstTries"]) assert.ok(kid.includes(k), k);
  const { pluginsFor } = await import("../shared/pluginStore");
  for (const hub of ["work", "life"] as const) {
    const all = pluginsFor(hub, { teacher: true, arise: true } as any);
    assert.ok(all.some((p) => p.id === `${hub}-quizzes`) && all.some((p) => p.id === `${hub}-stepquizzes`), hub);
  }
  assert.match(readFileSync("client/src/pages/TeacherHub.tsx", "utf8"), /tab === "stepquizzes" && <OnlineQuizzes token=\{token\} variant="steps" \/>/);
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /shown === "stepquizzes" \? <OnlineQuizzes token=\{token\} variant="steps" \/>/);
});

test("the server: right or wrong straight away (the answer only after the last try), one try per kid, and what shows at the end", async () => {
  const routes: Record<string, any> = {};
  const app: any = { get: (p: string, ...h: any[]) => { routes[`GET ${p}`] = h.at(-1); }, post: (p: string, ...h: any[]) => { routes[`POST ${p}`] = h.at(-1); }, put: (p: string, ...h: any[]) => { routes[`PUT ${p}`] = h.at(-1); }, delete: (p: string, ...h: any[]) => { routes[`DELETE ${p}`] = h.at(-1); } };
  registerOnlineQuizRoutes(app, (_r: any, _s: any, n: any) => n(), { kv: memoryKV() });
  const call = async (key: string, req: any) => {
    let code = 200, body: any;
    const res: any = { status(c: number) { code = c; return res; }, json(b: any) { body = b; return res; }, set() { return res; }, redirect() {} };
    await routes[key]({ ip: req.ip ?? "2.2.2.2", params: req.params ?? {}, body: req.body ?? {}, user: req.user }, res);
    return { code, body };
  };
  const made = await call("POST /api/quizzes", { user: { id: 9, role: "teacher" }, body: { quiz: { title: "E", questions: [{ kind: "choice", prompt: "Why?", choices: ["right", "wrong"], answer: "right" }], settings: { feedback: "instant", tries: 2, results: "answers", attempts: "once", passPct: 80, doneMessage: "Raise your hand" } } } });
  const code = made.body.quiz.code;
  const c1 = await call("POST /api/q/:code/check", { params: { code }, body: { id: "q1", answer: "wrong", try: 1 } });
  assert.deepEqual(c1.body, { mark: 0, done: false }, "no answer while they still have a try");
  const c2 = await call("POST /api/q/:code/check", { params: { code }, body: { id: "q1", answer: "wrong", try: 2 } });
  assert.equal(c2.body.answer, "right");
  const hand = await call("POST /api/q/:code", { params: { code }, body: { name: "Ava", answers: { q1: "right" }, firstTries: { q1: "wrong" } } });
  assert.equal(hand.body.score, 0, "the first try is what counts");
  assert.equal(hand.body.right.q1, "right");
  assert.equal(hand.body.pass, false);
  assert.equal(hand.body.message, "Raise your hand");
  const again = await call("POST /api/q/:code", { params: { code }, body: { name: " ava ", answers: { q1: "right" } } });
  assert.equal(again.code, 409, "one try per kid");
});

test("making a quiz is quick: the best model thinking less, one pass, and progress on screen", async () => {
  const { modelParams } = await import("../server/bestModel");
  assert.equal((modelParams("gpt-6.2-astra", 6000, 0.4, "low") as any).reasoning_effort, "low");
  assert.equal((modelParams("gpt-6.2-astra", 6000, 0.4) as any).reasoning_effort, "medium", "every other worksheet maker is unchanged");
  const { registerLessonPlannerRoutes } = await import("../server/lessonPlanner");
  const routes: Record<string, any> = {};
  const app: any = { post: (p: string, ...h: any[]) => { routes[p] = h.at(-1); }, get() {} };
  const calls: any[] = [];
  const answer = JSON.stringify({ title: "Q", instructions: "", sections: [{ heading: "A", items: [{ kind: "choice", prompt: "2+2?", choices: ["4", "5"], answer: "4" }] }] });
  registerLessonPlannerRoutes(app, (_r: any, _s: any, n: any) => n(), { gate: async () => ({}), askBest: async (_s: string, _u: string, max: number, _a?: string[], o?: any) => { calls.push({ max, o }); return answer; }, aiConfigured: () => true } as any);
  let body: any;
  const res: any = { status() { return res; }, json(b: any) { body = b; return res; }, set() { return res; } };
  await routes["/api/quizzes/ai"]({ user: { id: 1, role: "teacher" }, body: { request: "addition", topic: "addition", count: 10 } }, res);
  assert.equal(calls.length, 1, "one pass, no second fix-up call");
  assert.equal(calls[0].o?.quick, true);
  assert.ok(calls[0].max <= 6000);
  assert.ok(body.worksheet);
  assert.match(readFileSync("client/src/components/OnlineQuizzes.tsx", "utf8"), /data-testid="quiz-making"/);
});

test("every setting is a dropdown, when making a quiz and after: layout, colors, text size, timer, questions, types and more", async () => {
  const { cleanSettings } = await import("../shared/onlineQuiz");
  const all = cleanSettings({ layout: "all", feedback: "instant", theme: "rose", textSize: "xl", showProgress: false, showTimer: false, review: false, voice: "daniel" });
  assert.equal(all.feedback, "end", "every question on one page is marked at the end");
  assert.deepEqual([all.theme, all.textSize, all.showProgress, all.showTimer, all.review, all.voice], ["rose", "xl", false, false, false, "daniel"]);
  assert.equal(cleanSettings({ theme: "neon", voice: "robot" }).theme, "violet");
  const screen = readFileSync("client/src/components/OnlineQuizzes.tsx", "utf8");
  for (const id of ["design-layout", "design-color", "set-minutes", "set-feedback", "set-tries", "set-count", "set-attempts", "set-results", "make-count", "make-difficulty", "make-grade", "make-choices", "make-reading", "make-language", "make-types"]) assert.ok(screen.includes(`"${id}"`), id);
  assert.match(screen, /<QuizSettingsPanel value=\{settings\} shuffle=\{shuffle\}/, "every setting is there before the quiz is made");
  const kid = readFileSync("client/src/pages/TakeQuiz.tsx", "utf8");
  assert.match(kid, /sayAI\(/, "read aloud in the app's AI voice");
  assert.doesNotMatch(kid, /speechSynthesis/, "never the phone's robot voice");
  for (const k of ["if (all) return shell", "ZOOM[st.textSize]", "st.showProgress", "st.showTimer", "lastQ && !st.review"]) assert.ok(kid.includes(k), k);
});

test("design it like Google Forms: a banner (drawn or your own picture), a color, the page behind, a typeface, a layout, with the kid's screen beside it", async () => {
  const { cleanSettings, DEFAULT_SETTINGS, STEP_SETTINGS } = await import("../shared/onlineQuiz");
  const { headerUrl, headerSvg, isHeaderImage, quizColors, QUIZ_HEADERS, HEADER_LABEL } = await import("../shared/quizDesign");
  const d = cleanSettings({ header: "waves", accent: "#AA0000", background: "#ffffff", font: "chalk" });
  assert.deepEqual([d.header, d.accent, d.background, d.font], ["waves", "#aa0000", "#ffffff", "chalk"]);
  const bad = cleanSettings({ header: "custom", headerImage: "javascript:alert(1)", accent: "red; x", background: "url(x)", font: "comic" } as any);
  assert.deepEqual([bad.header, bad.headerImage, bad.accent, bad.background, bad.font], ["none", "", "", "", "clean"], "only a real picture, real colors and our own typefaces");
  const pic = "data:image/jpeg;base64," + "A".repeat(1000);
  assert.ok(isHeaderImage(pic));
  assert.ok(!isHeaderImage("data:image/svg+xml;base64,AAAA"), "no SVG uploads (they can carry script)");
  assert.equal(cleanSettings({ header: "custom", headerImage: pic }).headerImage, pic);
  assert.equal(DEFAULT_SETTINGS.header, "none");
  assert.notEqual(STEP_SETTINGS.header, "none", "step-by-step starts with a picture");
  for (const h of QUIZ_HEADERS) if (h !== "none" && h !== "custom") {
    assert.ok(HEADER_LABEL[h], h);
    assert.match(headerSvg(h, "#0f766e"), /^<svg[^>]*viewBox="0 0 1600 400"/, h);
    assert.ok(!/<script|on\w+=/i.test(headerSvg(h, "#0f766e")), h);
    assert.match(headerUrl(h, "#0f766e")!, /^data:image\/svg\+xml/);
  }
  assert.equal(headerUrl("none", "#000"), "");
  assert.equal(headerUrl("custom", "#000", pic), pic);
  const c = quizColors({ theme: "violet", accent: "#0369a1", background: "#0f172a" });
  assert.equal(c.accent, "#0369a1");
  assert.equal(c.ground, "#0f172a", "the teacher's page color");
  const screen = readFileSync("client/src/components/OnlineQuizzes.tsx", "utf8");
  for (const id of ["quiz-design", "design-headers", "design-upload", "design-color", "design-background", "design-font", "design-layout", "quiz-preview", "quiz-tab-${id}", "quizzes-hero"]) assert.ok(screen.includes(id), id);
  assert.match(screen, /\["design", "Design"\]/, "a Design tab on every quiz");
  assert.match(screen, /<QuizDesignPanel value=\{settings\}/, "and when making one");
  assert.match(screen, /toDataURL\("image\/jpeg"/, "your own picture is shrunk to a small JPEG");
  const kid = readFileSync("client/src/pages/TakeQuiz.tsx", "utf8");
  for (const k of ["take-banner", "FONT_INFO[st.font]", "quizColors(st)"]) assert.ok(kid.includes(k), k);
});

test("the Online quizzes banner keeps white words on its dark picture in every hub look (Dec 1, 2026)", () => {
  const src = readFileSync(new URL("../client/src/components/OnlineQuizzes.tsx", import.meta.url), "utf8");
  const hero = src.slice(src.indexOf('data-testid="quizzes-hero"') - 200, src.indexOf('data-testid="quiz-new"'));
  assert.match(hero, /data-on-photo/);
  assert.match(hero, /<h2[^>]*style=\{\{ color: "#fff" \}\}/);
  // The shade behind the words stays dark all the way across (it used to fade to nothing).
  assert.doesNotMatch(hero, /rgba\(0,0,0,0\) 100%/);
  const css = readFileSync(new URL("../client/src/index.css", import.meta.url), "utf8");
  assert.match(css, /html body \[data-on-photo\] h2[^{]*\{ color: #ffffff !important; \}/);
});

test("Arise Quizzes and Arise Messenger: their names, their marks in every hub's menu, and Premium in the gallery (Dec 1, 2026)", async () => {
  const { PLUGINS, pluginTier, pluginShelf } = await import("../shared/pluginStore");
  for (const id of ["work-quizzes", "life-quizzes", "work-teamchat", "life-teamchat"]) {
    const p = PLUGINS.find((x) => x.id === id)!;
    assert.equal(p.name, /quizzes/.test(id) ? "Arise Quizzes" : "Arise Messenger", id);
    assert.equal(pluginTier(p), "premium", id);
    assert.equal(pluginShelf(p), "Super apps", id);
  }
  assert.equal(pluginTier(PLUGINS.find((x) => x.id === "work-stepquizzes")!), "mini");
  const work = readFileSync("client/src/pages/TeacherHub.tsx", "utf8"), life = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  assert.match(work, /quizzes: <QuizzesMark className="h-5 w-5" \/>, teamchat: <MessengerMark className="h-5 w-5" \/>/);
  assert.match(life, /quizzes: QuizzesMark, stepquizzes: QuizNav, teamchat: MessengerMark,/);
  assert.match(readFileSync("client/src/components/family-hub/Members.tsx", "utf8"), /teamchat: \{ label: "Arise Messenger"/);
  assert.match(readFileSync("shared/hubTabGroups.ts", "utf8"), /\{ id: "quizzes", label: "Arise Quizzes", tabs/);
});
