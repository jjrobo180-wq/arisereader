// Online quizzes (shared/onlineQuiz.ts): the teacher's quizzes and the kids' tries, kept in the site's key-value
// store. Kids need no account: the link (arisetodo.com/q/CODE) or the code is enough, and only while the quiz is open.
//   GET    /api/quizzes                       my quizzes, with how many kids took each
//   POST   /api/quizzes                       a new quiz (gets its code)
//   PUT    /api/quizzes/:code                 change it (questions, open or closed, shuffle, show score)
//   DELETE /api/quizzes/:code
//   GET    /api/quizzes/:code/results         every kid's answers and score
//   PUT    /api/quizzes/:code/results/:id     the teacher marks a written answer right or wrong
//   GET    /api/q/:code                       a kid opens it (no answers in it)
//   POST   /api/q/:code                       a kid hands it in: graded here, never on the laptop
//   POST   /api/q/:code/check                 instant feedback: is this one answer right (settings.feedback "instant")
//   GET    /q/:code                           the short link, to the quiz page
import type { Express, RequestHandler } from "express";
import { randomUUID } from "node:crypto";
import { createAttemptLimiter, waitWords } from "./attemptLimiter";
import type { KV } from "./podcastDirectory";
import { QUIZ_LIMITS, cleanQuiz, cleanSettings, gradeQuiz, isOpenNow, isQuizCode, markAnswer, newQuizCode, questionsFor, quizForKids, sameKid, type OnlineQuiz, type QuizResult } from "../shared/onlineQuiz";

type Saved = { ownerId: number; quiz: OnlineQuiz };
const quizKey = (code: string) => `oq:quiz:${code}`;
const listKey = (userId: number) => `oq:list:${userId}`;
const resKey = (code: string) => `oq:res:${code}`;

export function registerOnlineQuizRoutes(app: Express, auth: RequestHandler, deps: { kv: KV; now?: () => number }) {
  const kv = deps.kv;
  const now = () => new Date((deps.now ?? Date.now)()).toISOString();
  const opens = createAttemptLimiter({ max: 300, windowMs: 10 * 60_000 });
  const handIns = createAttemptLimiter({ max: 80, windowMs: 10 * 60_000 });
  // A whole class hands in at once: each quiz's results are changed one at a time, so no one's try is lost.
  const chains = new Map<string, Promise<unknown>>();
  const serial = <T>(key: string, work: () => Promise<T>): Promise<T> => {
    const run = (chains.get(key) ?? Promise.resolve()).catch(() => {}).then(work);
    chains.set(key, run.finally(() => { if (chains.get(key) === run) chains.delete(key); }));
    return run;
  };
  // Quizzes made before settings existed get them here (their show-score choice carried over).
  const getQuiz = async (code: string): Promise<Saved | null> => {
    const r = await kv.get(quizKey(code));
    if (!r?.value?.quiz) return null;
    const saved = r.value as Saved;
    if (!saved.quiz.settings) saved.quiz.settings = cleanSettings({ results: saved.quiz.showScore === false ? "none" : "score" });
    return saved;
  };
  const getList = async (userId: number): Promise<string[]> => { const r = await kv.get(listKey(userId)); return Array.isArray(r?.value) ? r!.value.filter(isQuizCode) : []; };
  const getResults = async (code: string): Promise<QuizResult[]> => { const r = await kv.get(resKey(code)); return Array.isArray(r?.value) ? r!.value : []; };
  const who = (req: any, res: any): number | null => {
    const id = Number(req.user?.id);
    if (!Number.isFinite(id) || req.user?.role === "student") { res.status(403).json({ message: "Sign in with a teacher or parent account." }); return null; }
    return id;
  };
  const mine = async (req: any, res: any): Promise<{ userId: number; saved: Saved } | null> => {
    const userId = who(req, res);
    if (userId === null) return null;
    const code = String(req.params.code || "").toUpperCase();
    const saved = isQuizCode(code) ? await getQuiz(code) : null;
    if (!saved || saved.ownerId !== userId) { res.status(404).json({ message: "That quiz isn't here." }); return null; }
    return { userId, saved };
  };
  const limited = (lim: ReturnType<typeof createAttemptLimiter>, key: string, res: any) => {
    const wait = lim.retryAfter(key);
    if (wait > 0) { res.status(429).json({ message: `That's a lot at once. Try again in ${waitWords(wait)}.` }); return true; }
    lim.fail(key);
    return false;
  };
  const fail = (res: any, e: any, what: string) => { console.error(`[quizzes] ${what}:`, e?.message || e); if (!res.headersSent) res.status(500).json({ message: "That didn't work. Try again in a moment." }); };

  app.get("/api/quizzes", auth, async (req: any, res) => {
    try {
      const userId = who(req, res); if (userId === null) return;
      const codes = await getList(userId);
      const quizzes = [];
      for (const code of codes) {
        const s = await getQuiz(code);
        if (s && s.ownerId === userId) quizzes.push({ ...s.quiz, taken: (await getResults(code)).length });
      }
      res.json({ quizzes });
    } catch (e) { fail(res, e, "list"); }
  });

  app.post("/api/quizzes", auth, async (req: any, res) => {
    try {
      const userId = who(req, res); if (userId === null) return;
      const codes = await getList(userId);
      if (codes.length >= QUIZ_LIMITS.quizzes) return res.status(409).json({ message: `Up to ${QUIZ_LIMITS.quizzes} quizzes. Delete old ones first.` });
      let code = newQuizCode();
      for (let i = 0; i < 8 && (await getQuiz(code)); i++) code = newQuizCode();
      const quiz = cleanQuiz(req.body?.quiz, code, now());
      if (!quiz) return res.status(400).json({ message: "A quiz needs at least one question." });
      await kv.set(quizKey(code), { ownerId: userId, quiz } satisfies Saved);
      await kv.set(listKey(userId), [code, ...codes]);
      res.status(201).json({ quiz: { ...quiz, taken: 0 } });
    } catch (e) { fail(res, e, "new"); }
  });

  app.put("/api/quizzes/:code", auth, async (req: any, res) => {
    try {
      const m = await mine(req, res); if (!m) return;
      const quiz = cleanQuiz({ ...req.body?.quiz, createdAt: m.saved.quiz.createdAt }, m.saved.quiz.code, now());
      if (!quiz) return res.status(400).json({ message: "A quiz needs at least one question." });
      await kv.set(quizKey(quiz.code), { ownerId: m.userId, quiz } satisfies Saved);
      res.json({ quiz: { ...quiz, taken: (await getResults(quiz.code)).length } });
    } catch (e) { fail(res, e, "change"); }
  });

  app.delete("/api/quizzes/:code", auth, async (req: any, res) => {
    try {
      const m = await mine(req, res); if (!m) return;
      const code = m.saved.quiz.code;
      await kv.set(quizKey(code), null);
      await kv.set(resKey(code), []);
      await kv.set(listKey(m.userId), (await getList(m.userId)).filter((c) => c !== code));
      res.json({ ok: true });
    } catch (e) { fail(res, e, "delete"); }
  });

  app.get("/api/quizzes/:code/results", auth, async (req: any, res) => {
    try {
      const m = await mine(req, res); if (!m) return;
      res.json({ quiz: m.saved.quiz, results: await getResults(m.saved.quiz.code) });
    } catch (e) { fail(res, e, "results"); }
  });

  // The teacher reads a written answer and marks it: the kid's score counts it from then on.
  app.put("/api/quizzes/:code/results/:id", auth, async (req: any, res) => {
    try {
      const m = await mine(req, res); if (!m) return;
      const code = m.saved.quiz.code, qid = String(req.body?.question || "");
      const mark = req.body?.mark === 1 ? 1 : req.body?.mark === 0 ? 0 : null;
      if (!m.saved.quiz.questions.some((q) => q.id === qid)) return res.status(400).json({ message: "That question isn't on this quiz." });
      const out = await serial(code, async () => {
        const results = await getResults(code);
        const r = results.find((x) => x.id === String(req.params.id));
        if (!r) return null;
        r.marks[qid] = mark;
        const counted = Object.values(r.marks).filter((x) => x !== null) as (0 | 1)[];
        r.total = counted.length; r.score = counted.filter((x) => x === 1).length;
        await kv.set(resKey(code), results);
        return r;
      });
      if (!out) return res.status(404).json({ message: "That try isn't here." });
      res.json({ result: out });
    } catch (e) { fail(res, e, "mark"); }
  });

  // ── Kids ────────────────────────────────────────────────────────────────────
  app.get("/api/q/:code", async (req: any, res) => {
    try {
      if (limited(opens, String(req.ip || "?"), res)) return;
      const code = String(req.params.code || "").toUpperCase();
      const saved = isQuizCode(code) ? await getQuiz(code) : null;
      if (!saved) return res.status(404).json({ message: "There's no quiz with that code. Check it with your teacher." });
      if (!isOpenNow(saved.quiz)) return res.json({ closed: true, title: saved.quiz.title });
      res.set("Cache-Control", "no-store");
      res.json({ quiz: quizForKids(saved.quiz) });
    } catch (e) { fail(res, e, "open"); }
  });

  app.post("/api/q/:code", async (req: any, res) => {
    try {
      if (limited(handIns, String(req.ip || "?"), res)) return;
      const code = String(req.params.code || "").toUpperCase();
      const saved = isQuizCode(code) ? await getQuiz(code) : null;
      if (!saved) return res.status(404).json({ message: "There's no quiz with that code." });
      // A timed quiz handed in a little after its closing time (the timer ran out as it closed) still counts.
      if (!saved.quiz.open || (saved.quiz.settings.closesAt && Date.parse(saved.quiz.settings.closesAt) + 2 * 60_000 <= Date.now())) return res.status(409).json({ message: "This quiz is closed. Ask your teacher." });
      const name = String(req.body?.name || "").trim();
      if (!name) return res.status(400).json({ message: "Type your name first." });
      const st = saved.quiz.settings;
      const result = gradeQuiz(saved.quiz, name, req.body?.answers || {}, randomUUID(), now(), st.feedback === "instant" ? req.body?.firstTries : undefined);
      const kept = await serial(code, async () => {
        const results = await getResults(code);
        if (results.length >= QUIZ_LIMITS.results) return "full";
        if (st.attempts === "once" && results.some((r) => sameKid(r.name, result.name))) return "taken";
        await kv.set(resKey(code), [...results, result]);
        return "ok";
      });
      if (kept === "full") return res.status(409).json({ message: "This quiz is full. Tell your teacher." });
      if (kept === "taken") return res.status(409).json({ message: `${result.name} already handed this in. Only one try is allowed. Ask your teacher.` });
      const pct = result.total ? Math.round((result.score / result.total) * 100) : 0;
      const pass = st.passPct ? { pass: pct >= st.passPct, passPct: st.passPct } : {};
      if (st.results === "none") return res.json({ ok: true, message: st.doneMessage });
      if (st.results === "score") return res.json({ ok: true, score: result.score, total: result.total, ...pass, message: st.doneMessage });
      // "answers": each question right or wrong, and the right answer to the ones they missed.
      const right: Record<string, string> = {};
      for (const q of saved.quiz.questions) if (result.marks[q.id] === 0) right[q.id] = q.answer;
      res.json({ ok: true, score: result.score, total: result.total, marks: result.marks, right, ...pass, message: st.doneMessage });
    } catch (e) { fail(res, e, "hand in"); }
  });

  // Instant feedback: one answer, right or wrong. The right answer is only sent once their tries are used up, and only
  // when the teacher shows answers.
  app.post("/api/q/:code/check", async (req: any, res) => {
    try {
      if (limited(opens, String(req.ip || "?"), res)) return;
      const code = String(req.params.code || "").toUpperCase();
      const saved = isQuizCode(code) ? await getQuiz(code) : null;
      if (!saved || !isOpenNow(saved.quiz)) return res.status(404).json({ message: "This quiz is closed." });
      const st = saved.quiz.settings;
      if (st.feedback !== "instant") return res.status(400).json({ message: "This quiz shows answers at the end." });
      const q = saved.quiz.questions.find((x) => x.id === String(req.body?.id || ""));
      if (!q) return res.status(404).json({ message: "That question isn't on this quiz." });
      const mark = markAnswer(q, String(req.body?.answer ?? "").slice(0, 2000));
      const tryNo = Math.max(1, Math.round(Number(req.body?.try) || 1));
      const out = mark !== 0 || (st.tries > 0 && tryNo >= st.tries);
      res.json({ mark, done: out, ...(out && mark === 0 && st.results === "answers" ? { answer: q.answer } : {}) });
    } catch (e) { fail(res, e, "check"); }
  });

  // The short link teachers share.
  app.get("/q/:code", (req, res) => {
    const code = String(req.params.code || "").toUpperCase();
    res.redirect(302, isQuizCode(code) ? `/app#/q/${code}` : "/app#/q");
  });
}
