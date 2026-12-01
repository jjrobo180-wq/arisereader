// Online quizzes (Dec 1, 2026: "make an online quiz generator to easily give to kids for them to take on their
// laptops"). A teacher (or a parent, in LifeHub and FamilyHub) types what they want or adds a worksheet; the AI makes
// it the same way as every worksheet (server/lessonPlanner.ts, OpenAI's best model, checked by
// shared/worksheetQuality.ts) and it becomes a quiz here. Kids open arisetodo.com/q/CODE (or type the code), put in
// their name, take it on their laptop, and it's graded straight away; the teacher sees every score and answer.
// No student accounts. The screens: client/src/components/OnlineQuizzes.tsx (teacher) and client/src/pages/TakeQuiz.tsx
// (students). The server: server/onlineQuizzes.ts.
import type { GenWorksheet } from "./lessonPlanner";

export type QuizKind = "choice" | "truefalse" | "number" | "short";
export type QuizQ = {
  id: string;
  kind: QuizKind;
  /** Maths between $ signs, as on worksheets. */
  prompt: string;
  choices?: string[];
  /** The right answer: the choice's text, "True"/"False", a number, or a model answer for a written one. */
  answer: string;
  /** A reading passage shown above this question (the first question of its section). */
  passage?: string;
};
export type OnlineQuiz = {
  code: string;
  title: string;
  instructions: string;
  questions: QuizQ[];
  /** Kids can take it. Closed: the link says it's closed. */
  open: boolean;
  /** Questions and choices in a different order for each kid. */
  shuffle: boolean;
  /** Kids see their score (and which they got right) when they finish. */
  showScore: boolean;
  createdAt: string;
  updatedAt: string;
};
/** One kid's try. `marks`: 1 right, 0 wrong, null for a written answer the teacher reads. */
export type QuizResult = { id: string; name: string; answers: Record<string, string>; marks: Record<string, 0 | 1 | null>; score: number; total: number; submittedAt: string };

export const QUIZ_LIMITS = { questions: 40, prompt: 1500, choice: 300, answer: 800, passage: 6000, title: 120, name: 40, results: 400, quizzes: 200 } as const;
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const isQuizCode = (c: unknown): c is string => typeof c === "string" && /^[A-HJ-NP-Z2-9]{6}$/.test(c);
export function newQuizCode(rand: () => number = Math.random): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += CODE_CHARS[Math.floor(rand() * CODE_CHARS.length) % CODE_CHARS.length];
  return s;
}

const str = (v: unknown, max: number) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\u0000/g, "").trim().slice(0, max) : "");
const KINDS: QuizKind[] = ["choice", "truefalse", "number", "short"];

export function cleanQuestion(raw: any, id: string): QuizQ | null {
  const prompt = str(raw?.prompt, QUIZ_LIMITS.prompt);
  if (!prompt) return null;
  let kind: QuizKind = KINDS.includes(raw?.kind) ? raw.kind : "short";
  const choices = (Array.isArray(raw?.choices) ? raw.choices : []).map((c: unknown) => str(c, QUIZ_LIMITS.choice)).filter(Boolean).slice(0, 6);
  if (kind === "choice" && choices.length < 2) kind = "short";
  const passage = str(raw?.passage, QUIZ_LIMITS.passage);
  return { id: str(raw?.id, 40) || id, kind, prompt, ...(kind === "choice" ? { choices } : {}), answer: str(raw?.answer, QUIZ_LIMITS.answer), ...(passage ? { passage } : {}) };
}
export function cleanQuiz(raw: any, code: string, now: string): OnlineQuiz | null {
  const questions = (Array.isArray(raw?.questions) ? raw.questions : []).slice(0, QUIZ_LIMITS.questions).map((q: any, i: number) => cleanQuestion(q, `q${i + 1}`)).filter(Boolean) as QuizQ[];
  if (!questions.length) return null;
  const ids = new Set<string>();
  for (const [i, q] of questions.entries()) { if (ids.has(q.id)) q.id = `q${i + 1}x`; ids.add(q.id); }
  return {
    code, title: str(raw?.title, QUIZ_LIMITS.title) || "Quiz", instructions: str(raw?.instructions, 800), questions,
    open: raw?.open !== false, shuffle: raw?.shuffle === true, showScore: raw?.showScore !== false,
    createdAt: str(raw?.createdAt, 40) || now, updatedAt: now,
  };
}

/** The quiz as kids get it: no answers. */
export function quizForKids(q: OnlineQuiz): Omit<OnlineQuiz, "questions"> & { questions: Omit<QuizQ, "answer">[] } {
  return { ...q, questions: q.questions.map(({ answer: _a, ...rest }) => rest) };
}

// ── From a worksheet ──────────────────────────────────────────────────────────

const isNumberAnswer = (a: string) => /^\s*\$?\s*-?[\d,]*\.?\d+\s*(%|\\%)?\s*\$?\s*$|^\s*\$?\s*-?\d+\s*\\?d?frac\{\d+\}\{\d+\}\s*\$?\s*$|^\s*\$?\s*-?\\?d?frac\{\d+\}\{\d+\}\s*\$?\s*$|^\s*-?\d+\s*\/\s*\d+\s*$/.test(a);

/** A worksheet the AI made, as a quiz: choices stay choices, true/false stays, a number answer is typed, the rest written. */
export function quizFromWorksheet(ws: GenWorksheet): { title: string; instructions: string; questions: QuizQ[] } {
  const questions: QuizQ[] = [];
  for (const s of ws.sections) {
    let passage = s.passage || "";
    for (const it of s.items) {
      // Things to draw on (a graph to finish, matching lines) don't work on a laptop quiz.
      if (it.kind === "graph" || it.kind === "match") continue;
      const answer = String(it.answer || "").trim();
      const kind: QuizKind = it.kind === "choice" && it.choices?.length ? "choice" : it.kind === "truefalse" ? "truefalse" : isNumberAnswer(answer) ? "number" : "short";
      let right = answer;
      if (kind === "choice") {
        const letter = /^([A-F])(?:[.)]|\s|$)/.exec(answer)?.[1];
        const byText = it.choices!.find((c) => norm(c) === norm(answer));
        right = byText ?? (letter ? it.choices![letter.charCodeAt(0) - 65] ?? answer : answer);
      }
      if (kind === "truefalse") right = /^t/i.test(answer) ? "True" : "False";
      questions.push({ id: `q${questions.length + 1}`, kind, prompt: it.prompt.replace(/_{3,}/g, "_____"), ...(kind === "choice" ? { choices: it.choices } : {}), answer: right, ...(passage ? { passage } : {}) });
      passage = "";
      if (questions.length >= QUIZ_LIMITS.questions) break;
    }
  }
  return { title: ws.title, instructions: ws.instructions, questions };
}

// ── Grading ──────────────────────────────────────────────────────────────────

const norm = (t: string) => String(t || "").replace(/\$/g, "").replace(/\\[a-z]+/g, " ").replace(/[^a-z0-9.%/ -]+/gi, " ").replace(/\s+/g, " ").trim().toLowerCase();
/** A number as typed or written: "12", "1,200", "3/4", "2 1/3", "$\frac{3}{4}$", "60%". */
export function readNumber(t: string): number | null {
  const s = String(t || "").replace(/\$/g, "").replace(/,/g, "").replace(/\\d?frac\{(\d+)\}\{(\d+)\}/g, "$1/$2").replace(/\\%|%/g, "").trim();
  let m = /^(-?\d+)\s+(\d+)\s*\/\s*(\d+)$/.exec(s);
  if (m && Number(m[3])) return Number(m[1]) + Math.sign(Number(m[1]) || 1) * Number(m[2]) / Number(m[3]);
  m = /^(-?\d*\.?\d+)\s*\/\s*(\d*\.?\d+)$/.exec(s);
  if (m && Number(m[2])) return Number(m[1]) / Number(m[2]);
  m = /^(-?\d*\.?\d+)\s*[a-z ]*$/i.exec(s);
  return m ? Number(m[1]) : null;
}

/** Right (1), wrong (0), or a written answer the teacher reads (null). */
export function markAnswer(q: QuizQ, given: string): 0 | 1 | null {
  const g = String(given ?? "").trim();
  if (!g) return 0;
  switch (q.kind) {
    case "choice": return norm(g) === norm(q.answer) ? 1 : 0;
    case "truefalse": return (/^t/i.test(g) ? "true" : "false") === norm(q.answer) ? 1 : 0;
    case "number": {
      const a = readNumber(q.answer), b = readNumber(g);
      if (a === null || b === null) return norm(g) === norm(q.answer) ? 1 : 0;
      return Math.abs(a - b) <= Math.max(0.011, Math.abs(a) * 0.001) ? 1 : 0;
    }
    case "short": {
      // A one- or two-word answer can be checked; a sentence is for the teacher to read.
      if (norm(q.answer).split(" ").length > 3) return norm(g) === norm(q.answer) ? 1 : null;
      return norm(g) === norm(q.answer) || norm(g).replace(/^(the|a|an) /, "") === norm(q.answer).replace(/^(the|a|an) /, "") ? 1 : 0;
    }
  }
}

/** One kid's answers, graded. Written answers the teacher reads don't count toward the score until they do. */
export function gradeQuiz(q: OnlineQuiz, name: string, answers: Record<string, unknown>, id: string, now: string): QuizResult {
  const clean: Record<string, string> = {}, marks: Record<string, 0 | 1 | null> = {};
  let score = 0, total = 0;
  for (const question of q.questions) {
    const a = str(answers?.[question.id], 2000);
    clean[question.id] = a;
    const m = markAnswer(question, a);
    marks[question.id] = m;
    if (m !== null) { total++; score += m; }
  }
  return { id, name: str(name, QUIZ_LIMITS.name).replace(/\s+/g, " ") || "Student", answers: clean, marks, score, total, submittedAt: now };
}

/** A different order for each kid (the same kid gets the same order back): questions, and the choices in each. */
export function shuffled<T>(list: T[], seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; const j = h % (i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** How the class did: average, and each question's share right (for the teacher). */
export function classSummary(q: OnlineQuiz, results: QuizResult[]) {
  const avg = results.length ? Math.round(results.reduce((n, r) => n + (r.total ? r.score / r.total : 0), 0) / results.length * 100) : 0;
  const perQ = q.questions.map((question) => {
    const marked = results.map((r) => r.marks[question.id]).filter((m) => m !== null && m !== undefined) as (0 | 1)[];
    return { id: question.id, right: marked.filter((m) => m === 1).length, of: marked.length };
  });
  return { taken: results.length, avg, perQ };
}
