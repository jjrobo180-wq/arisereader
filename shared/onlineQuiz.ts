// Online quizzes (Dec 1, 2026: "make an online quiz generator to easily give to kids for them to take on their
// laptops"). A teacher (or a parent, in LifeHub and FamilyHub) types what they want or adds a worksheet; the AI makes
// it the same way as every worksheet (server/lessonPlanner.ts, OpenAI's best model, checked by
// shared/worksheetQuality.ts) and it becomes a quiz here. Kids open arisetodo.com/q/CODE (or type the code), put in
// their name, take it on their laptop, and it's graded straight away; the teacher sees every score and answer.
// No student accounts. The screens: client/src/components/OnlineQuizzes.tsx (teacher) and client/src/pages/TakeQuiz.tsx
// (students). The server: server/onlineQuizzes.ts.
import type { GenWorksheet } from "./lessonPlanner";
import { QUIZ_FONTS, QUIZ_HEADERS, isHeaderImage, isHex, type QuizFont, type QuizHeader } from "./quizDesign";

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
  /** A sentence starter the answer box begins with ("Emmett's mother was nervous because"). */
  starter?: string;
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
  /** Everything else the teacher can set (QuizSettings), Dec 1, 2026. */
  settings: QuizSettings;
  createdAt: string;
  updatedAt: string;
};
/** One kid's try. `marks`: 1 right, 0 wrong, null for a written answer the teacher reads. */
export type QuizResult = { id: string; name: string; answers: Record<string, string>; marks: Record<string, 0 | 1 | null>; score: number; total: number; submittedAt: string };

/**
 * How the quiz runs (the owner, Dec 1, 2026: "timed or not, link or QR, question amount, instant right or wrong,
 * results and so many other settings that the major quiz makers ask for").
 */
export type QuizSettings = {
  /** "steps": a short reading part on a card, then its question (like a scaffolded worksheet); "classic": one question
   *  at a time with the reading above it. */
  layout: "steps" | "classic" | "all";
  /** The quiz page's colors. */
  theme: QuizTheme;
  /** How big the words are on the kid's screen. */
  textSize: "normal" | "large" | "xl";
  /** The bar (or dots) showing how far along they are. */
  showProgress: boolean;
  /** The clock on screen when it's timed (it still hands in when time's up either way). */
  showTimer: boolean;
  /** "Ready to hand it in?" with every question to look over first, or hand in straight from the last question. */
  review: boolean;
  /** The AI voice that reads aloud (client/src/lib/aiVoice.ts). */
  voice: QuizVoice;
  /** Like Google Forms (shared/quizDesign.ts): the banner at the top (a drawn one or the teacher's own picture), the
   *  main color ("" = the theme's), the page behind ("" = the theme's), and the typeface. */
  header: QuizHeader;
  headerImage: string;
  accent: string;
  background: string;
  font: QuizFont;
  /** A time limit, in minutes; 0 = not timed. When time is up it's handed in as it is. */
  minutes: number;
  /** "instant": right or wrong after each answer; "end": nothing until it's handed in. */
  feedback: "instant" | "end";
  /** With instant feedback, how many tries each question gets (0 = until they get it). Only the first try counts. */
  tries: number;
  /** After handing in: just the score, the score and each question right or wrong with the right answers, or nothing. */
  results: "score" | "answers" | "none";
  /** Each kid gets this many of the questions, picked at random (0 = all of them). */
  count: number;
  /** Mix up the choices in each question for each kid (questions: OnlineQuiz.shuffle). */
  shuffleChoices: boolean;
  /** One try per kid (by name), or as many as they like. */
  attempts: "once" | "many";
  /** A "Read it to me" button on every reading and question. */
  readAloud: boolean;
  /** Kids can go back to earlier questions (off with instant feedback). */
  allowBack: boolean;
  /** The score that passes, as a percent (0 = no pass mark). */
  passPct: number;
  /** It closes by itself at this time (ISO), or "" to stay open until the teacher closes it. */
  closesAt: string;
  /** A message kids see when they finish. */
  doneMessage: string;
};
export const QUIZ_THEMES = ["violet", "teal", "blue", "green", "rose", "amber", "slate"] as const;
export type QuizTheme = (typeof QUIZ_THEMES)[number];
export const QUIZ_VOICES = ["hannah", "autumn", "diana", "austin", "daniel", "troy"] as const;
export type QuizVoice = (typeof QUIZ_VOICES)[number];
export const DEFAULT_SETTINGS: QuizSettings = { header: "none", headerImage: "", accent: "", background: "", font: "clean", layout: "classic", theme: "violet", textSize: "normal", showProgress: true, showTimer: true, review: true, voice: "hannah", minutes: 0, feedback: "end", tries: 1, results: "score", count: 0, shuffleChoices: false, attempts: "many", readAloud: true, allowBack: true, passPct: 0, closesAt: "", doneMessage: "" };
/** The step-by-step kind (the "Step-by-step quizzes" plugin): a reading part, then its question, right or wrong
 *  straight away with another try, read aloud. */
export const STEP_SETTINGS: QuizSettings = { ...DEFAULT_SETTINGS, layout: "steps", theme: "teal", header: "notebook", font: "readable", feedback: "instant", tries: 2, results: "answers" };
const pick = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? v as T : d);
const int = (v: unknown, lo: number, hi: number, d: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
export function cleanSettings(raw: any, base: QuizSettings = DEFAULT_SETTINGS): QuizSettings {
  const r = raw && typeof raw === "object" ? raw : {};
  const layout = pick(r.layout, ["steps", "classic", "all"] as const, base.layout);
  // Every question on one page is marked at the end (there's no "next" to wait on).
  const feedback = layout === "all" ? "end" : pick(r.feedback, ["instant", "end"] as const, base.feedback);
  const bool = (k: string, d: boolean) => (typeof r[k] === "boolean" ? r[k] : d);
  const closes = typeof r.closesAt === "string" && !Number.isNaN(Date.parse(r.closesAt)) ? new Date(r.closesAt).toISOString() : "";
  return {
    layout, theme: pick(r.theme, QUIZ_THEMES, base.theme), textSize: pick(r.textSize, ["normal", "large", "xl"] as const, base.textSize),
    showProgress: bool("showProgress", base.showProgress), showTimer: bool("showTimer", base.showTimer), review: bool("review", base.review),
    voice: pick(r.voice, QUIZ_VOICES, base.voice),
    header: r.header === "custom" ? (isHeaderImage(r.headerImage) ? "custom" : base.header === "custom" ? "none" : base.header) : pick(r.header, QUIZ_HEADERS, base.header),
    headerImage: r.header === "custom" && isHeaderImage(r.headerImage) ? r.headerImage : "",
    accent: isHex(r.accent) ? r.accent.toLowerCase() : r.accent === "" ? "" : base.accent,
    background: isHex(r.background) ? r.background.toLowerCase() : r.background === "" ? "" : base.background,
    font: pick(r.font, QUIZ_FONTS, base.font),
    minutes: int(r.minutes, 0, 300, base.minutes),
    feedback, tries: int(r.tries, 0, 5, base.tries),
    results: pick(r.results, ["score", "answers", "none"] as const, base.results),
    count: int(r.count, 0, QUIZ_LIMITS.questions, base.count),
    shuffleChoices: typeof r.shuffleChoices === "boolean" ? r.shuffleChoices : base.shuffleChoices,
    attempts: pick(r.attempts, ["once", "many"] as const, base.attempts),
    readAloud: typeof r.readAloud === "boolean" ? r.readAloud : base.readAloud,
    // Going back to change an answer already marked right or wrong would make the marks meaningless.
    allowBack: feedback === "instant" ? false : typeof r.allowBack === "boolean" ? r.allowBack : base.allowBack,
    passPct: int(r.passPct, 0, 100, base.passPct),
    closesAt: closes,
    doneMessage: str(r.doneMessage, 300),
  };
}
/** Open for kids right now: the teacher hasn't closed it and its closing time hasn't passed. */
export const isOpenNow = (q: Pick<OnlineQuiz, "open" | "settings">, now = Date.now()) => q.open && !(q.settings?.closesAt && Date.parse(q.settings.closesAt) <= now);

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
  const starter = kind === "short" ? str(raw?.starter, 200) : "";
  return { id: str(raw?.id, 40) || id, kind, prompt, ...(kind === "choice" ? { choices } : {}), answer: str(raw?.answer, QUIZ_LIMITS.answer), ...(passage ? { passage } : {}), ...(starter ? { starter } : {}) };
}
export function cleanQuiz(raw: any, code: string, now: string): OnlineQuiz | null {
  const questions = (Array.isArray(raw?.questions) ? raw.questions : []).slice(0, QUIZ_LIMITS.questions).map((q: any, i: number) => cleanQuestion(q, `q${i + 1}`)).filter(Boolean) as QuizQ[];
  if (!questions.length) return null;
  const ids = new Set<string>();
  for (const [i, q] of questions.entries()) { if (ids.has(q.id)) q.id = `q${i + 1}x`; ids.add(q.id); }
  return {
    code, title: str(raw?.title, QUIZ_LIMITS.title) || "Quiz", instructions: str(raw?.instructions, 800), questions,
    open: raw?.open !== false, shuffle: raw?.shuffle === true,
    settings: (() => { const st = cleanSettings(raw?.settings); return raw?.settings ? st : { ...st, results: raw?.showScore === false ? "none" : "score" }; })(),
    showScore: raw?.settings ? cleanSettings(raw.settings).results !== "none" : raw?.showScore !== false,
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
      questions.push({ id: `q${questions.length + 1}`, kind, prompt: it.prompt.replace(/_{3,}/g, "_____"), ...(kind === "choice" ? { choices: it.choices } : {}), answer: right, ...(passage ? { passage } : {}), ...(kind === "short" && it.starter ? { starter: it.starter } : {}) });
      // Step by step: each question keeps its own short part of the reading, so kids can look back at it.
      if (!ws.steps) passage = "";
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
export function gradeQuiz(q: OnlineQuiz, name: string, answers: Record<string, unknown>, id: string, now: string, firstTries?: Record<string, unknown>): QuizResult {
  const clean: Record<string, string> = {}, marks: Record<string, 0 | 1 | null> = {};
  let score = 0, total = 0;
  for (const question of questionsFor(q, name)) {
    // With instant feedback only the first try counts: that's the answer graded.
    const first = firstTries && typeof firstTries[question.id] === "string" ? str(firstTries[question.id], 2000) : "";
    if (first) {
      const m1 = markAnswer(question, first);
      clean[question.id] = first; marks[question.id] = m1;
      if (m1 !== null) { total++; score += m1; }
      continue;
    }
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

/** The questions one kid gets, in their order (the same every time for the same name): the teacher's order or mixed
 *  up, `count` of them when set, with the choices mixed up when asked. The server grades exactly these. */
export function questionsFor<Q extends { id: string; choices?: string[] }>(quiz: { code: string; shuffle: boolean; settings?: QuizSettings; questions: Q[] }, name: string): Q[] {
  const seed = `${quiz.code}:${String(name || "").trim().toLowerCase().replace(/\s+/g, " ")}`;
  const st = quiz.settings ?? DEFAULT_SETTINGS;
  let list = quiz.shuffle || (st.count && st.count < quiz.questions.length) ? shuffled(quiz.questions, seed) : [...quiz.questions];
  if (st.count && st.count < list.length) {
    // A random set, shown in the teacher's order unless they asked for mixing.
    const chosen = new Set(list.slice(0, st.count).map((q) => q.id));
    list = quiz.shuffle ? list.slice(0, st.count) : quiz.questions.filter((q) => chosen.has(q.id));
  }
  return st.shuffleChoices ? list.map((q) => (q.choices ? { ...q, choices: shuffled(q.choices, `${seed}:${q.id}`) } : q)) : list;
}
/** The same name, however it's typed ("  Ava  J. " = "ava j."). */
export const sameKid = (a: string, b: string) => a.trim().toLowerCase().replace(/\s+/g, " ") === b.trim().toLowerCase().replace(/\s+/g, " ");

/** How the class did: average, and each question's share right (for the teacher). */
export function classSummary(q: OnlineQuiz, results: QuizResult[]) {
  const avg = results.length ? Math.round(results.reduce((n, r) => n + (r.total ? r.score / r.total : 0), 0) / results.length * 100) : 0;
  const perQ = q.questions.map((question) => {
    const marked = results.map((r) => r.marks[question.id]).filter((m) => m !== null && m !== undefined) as (0 | 1)[];
    return { id: question.id, right: marked.filter((m) => m === 1).length, of: marked.length };
  });
  return { taken: results.length, avg, perQ };
}
