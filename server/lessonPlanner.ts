// Arise WorkHub's Lesson Planner: the AI helper (POST /api/teacher-hub/lessons/ai).
//
// One route, several jobs (shared/lessonPlanner.ts's AI_MODES):
//   ideas     — a handful of lesson ideas for a topic
//   build     — a full lesson plan (hook, I do / we do / you do, closure, differentiation…)
//   standards — state standards that match a topic, grade and subject
//   worksheet — a printable worksheet with its answers (the answer key is the same worksheet, answers shown)
//   slides    — a slide deck outline the page turns into a PowerPoint
//   unit      — a sequence of lessons to plan a unit ahead
//   reteach   — a reteach lesson for students who didn't get it the first time
//
// Student names are never sent: the page sends only how many students and the teacher's notes.
// Nothing is stored here; the page saves what the teacher keeps into their Hub.
import { BestAiError, askBestJson } from "./bestModel";
import { keptProblems, polishWorksheet, worksheetProblems, type PolishKind } from "../shared/worksheetQuality";
import type { Express, RequestHandler } from "express";
import { createAttemptLimiter, waitWords } from "./attemptLimiter";
import {
  AI_MODES, PLAN_FIELDS, STEP_RULE, US_STATES, asksSteps, cleanFoundStandards, cleanIdeas, cleanPlanFields, cleanSlides, cleanUnit, cleanWorksheet, type AiMode, type GenWorksheet,
} from "@shared/lessonPlanner";
import { supportWords } from "@shared/pushIn";
import { cleanStyles, type ModStyle } from "@shared/modTests";
import { BACKUPS, findBackup, perplexityKey } from "./aiProvider";
import { PageError, fetchPageText, linksFrom, pagesText } from "./pageText";
import { UploadError, readUploads } from "./uploadText";
import { pdfToText } from "./pdfText";
import { cleanReworded } from "../shared/levelWorksheets";

/** `attachments` are PDFs and photos (data URLs) the AI reads itself, e.g. an example problem page. */
export type LessonAsk = (system: string, user: string, maxTokens: number, attachments?: string[], opts?: { quick?: boolean }) => Promise<string>;

export type LessonPlannerDeps = {
  /** Arise WorkHub's plan check (server/teacherHub.ts's createHubGate). */
  gate(req: any, res: any): Promise<unknown | null>;
  ask?: LessonAsk;
  /** Worksheets, scaffolds and modified tests: OpenAI's most capable model (askBestOpenAI). Tests pass their own. */
  askBest?: LessonAsk;
  aiConfigured?: () => boolean;
  /** Reads a photo of example problems into words. Default: Groq's vision model (the site's chat AI cannot see pictures). */
  seePhoto?: (dataUrl: string) => Promise<string>;
};

export class LessonAiError extends Error {}

const PHOTO_PROMPT = `This is a photo or screenshot of example problems from a worksheet, textbook or board. Copy out EVERY problem exactly as written: all words, numbers, symbols, answer choices and directions, numbered as on the page. Write maths plainly (for example 3/4, 2^3, sqrt(49)). For any picture, graph, number line, table or shape, describe it in words with every number and label, so a teacher could redraw it. If a worked solution or answer is shown, copy it after the problem and mark it "(shown answer)". Do not solve anything yourself and do not add comments.`;

let visionModels: { at: number; ids: string[] } | null = null;
/** Groq's picture-reading models that are live right now (it retires models), best first. */
async function groqVisionModels(key: string): Promise<string[]> {
  if (process.env.GROQ_VISION_MODEL) return [process.env.GROQ_VISION_MODEL];
  if (visionModels && Date.now() - visionModels.at < 6 * 3600_000) return visionModels.ids;
  let ids: string[] = [];
  try {
    const r = await fetch("https://api.groq.com/openai/v1/models", { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15_000) });
    const body: any = r.ok ? await r.json().catch(() => null) : null;
    ids = (Array.isArray(body?.data) ? body.data : []).map((m: any) => String(m?.id || "")).filter((id: string) => /llama-4|scout|maverick|vision|[-/]vl\b|qwen.*vl/i.test(id) && !/guard|whisper|tts/i.test(id));
    const rank = (id: string) => (/maverick/i.test(id) ? 0 : /scout/i.test(id) ? 1 : 2);
    ids.sort((x, y) => rank(x) - rank(y));
  } catch { /* fall back to the known names */ }
  if (!ids.length) ids = ["meta-llama/llama-4-maverick-17b-128e-instruct", "meta-llama/llama-4-scout-17b-16e-instruct"];
  visionModels = { at: Date.now(), ids };
  return ids;
}

/** A photo read into words by Groq's vision model, with a few retries when it is busy. */
async function seePhotoWithGroq(dataUrl: string): Promise<string> {
  const found = findBackup(process.env);
  const key = process.env.GROQ_API_KEY || (found?.kind === "groq" ? found.key : "");
  if (!key) throw new LessonAiError("Photos can't be read on this site right now. Type or paste the example problem instead.");
  let lastStatus = 0;
  for (const model of await groqVisionModels(key)) {
    for (let attempt = 0; ; attempt++) {
      let r: Response;
      try {
        r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model, temperature: 0, max_tokens: 3000, messages: [{ role: "user", content: [{ type: "text", text: PHOTO_PROMPT }, { type: "image_url", image_url: { url: dataUrl } }] }] }),
          signal: AbortSignal.timeout(60_000),
        });
      } catch { throw new LessonAiError("Reading the photo took too long. Try a smaller picture, or type the example."); }
      lastStatus = r.status;
      if ((r.status === 429 || r.status >= 500) && attempt < 3) { await new Promise((ok) => setTimeout(ok, 2000 * 2 ** attempt)); continue; }
      if (!r.ok) { console.error("[lesson-planner] photo read failed:", model, r.status, (await r.text().catch(() => "")).slice(0, 200)); if (r.status === 404 || r.status === 400) { visionModels = null; break; } throw new LessonAiError("I couldn't read that photo. Try a clearer picture, or type the example."); }
      const body: any = await r.json().catch(() => null);
      const text = String(body?.choices?.[0]?.message?.content || "").trim();
      if (text.length < 10) throw new LessonAiError("I couldn't find any problems in that photo. Try a clearer picture, or type the example.");
      return text;
    }
  }
  throw new LessonAiError(`I couldn't read that photo${lastStatus ? ` (the picture reader answered ${lastStatus})` : ""}. Type or paste the example problem instead.`);
}

/** One picture read by an OpenAI-style chat endpoint that takes images; tries each model in turn.
 *  Returns "" when none of the models could read it. */
async function seePhotoAt(url: string, key: string, models: string[], dataUrl: string, label: string): Promise<string> {
  for (const model of models) {
    let r: Response;
    try {
      r = await fetch(url, {
        method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, temperature: 0, max_tokens: 3000, messages: [{ role: "user", content: [{ type: "text", text: PHOTO_PROMPT }, { type: "image_url", image_url: { url: dataUrl } }] }] }),
        signal: AbortSignal.timeout(60_000),
      });
    } catch { continue; }
    if (!r.ok) { console.error(`[lesson-planner] ${label} photo read failed:`, model, r.status, (await r.text().catch(() => "")).slice(0, 200)); continue; }
    const body: any = await r.json().catch(() => null);
    const text = String(body?.choices?.[0]?.message?.content || "").replace(/\[\d+\](?:\[\d+\])*/g, "").trim();
    if (text.length >= 10) return text;
  }
  return "";
}

/** A photo read into words: Groq first, then the site's other AI companies that can see pictures
 *  (Perplexity, then Grok), so one service retiring its picture model doesn't break uploads. */
export async function seePhotoAnyAi(dataUrl: string): Promise<string> {
  let first: unknown = null;
  try { return await seePhotoWithGroq(dataUrl); } catch (e) { first = e; }
  const pplx = await perplexityKey();
  if (pplx) {
    const models = [process.env.PERPLEXITY_VISION_MODEL, "sonar-pro", "sonar"].filter(Boolean) as string[];
    const text = await seePhotoAt("https://api.perplexity.ai/chat/completions", pplx, models, dataUrl, "Perplexity");
    if (text) return text;
  }
  const xai = BACKUPS.grok.keys.map((k) => process.env[k]?.trim()).find(Boolean) || (findBackup(process.env)?.kind === "grok" ? findBackup(process.env)!.key : "");
  if (xai) {
    const models = [process.env.XAI_VISION_MODEL, "grok-4", "grok-2-vision-1212"].filter(Boolean) as string[];
    const text = await seePhotoAt(BACKUPS.grok.url, xai, models, dataUrl, "Grok");
    if (text) return text;
  }
  throw first instanceof Error ? first : new LessonAiError("I couldn't read that photo. Type or paste the example problem instead.");
}

const limits = createAttemptLimiter({ max: 80, windowMs: 10 * 60_000 });

export const askOpenAI: LessonAsk = async (system, user, maxTokens, attachments = []) => {
  let res: Response;
  try {
    res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4.1",
        temperature: 0.6,
        max_tokens: maxTokens,
        response_format: { type: "json_object" },
        messages: [{ role: "system", content: system }, { role: "user", content: attachments.length
          ? [{ type: "text", text: user }, ...attachments.map((url, i) => url.startsWith("data:application/pdf") ? { type: "file", file: { filename: `example-${i + 1}.pdf`, file_data: url } } : { type: "image_url", image_url: { url, detail: "high" } })]
          : user }],
      }),
      signal: AbortSignal.timeout(90_000),
    });
  } catch (error: any) {
    throw new LessonAiError(error?.name === "TimeoutError" ? "That took too long. Try asking for a bit less." : "The AI could not be reached. Try again in a moment.");
  }
  if (!res.ok) {
    console.error("[lesson-planner] AI failed:", res.status, attachments.length ? `(${attachments.length} attachment(s))` : "", (await res.text().catch(() => "")).slice(0, 300));
    throw new LessonAiError(res.status === 429 ? "The AI is busy right now. Try again in a minute."
      : res.status === 413 ? "That assignment is too long for the AI in one go. Upload one or two pages at a time."
      : `The AI could not help with that right now (it answered ${res.status}). Try again in a minute.`);
  }
  const payload: any = await res.json().catch(() => null);
  if (payload?.choices?.[0]?.finish_reason === "length") throw new LessonAiError("That was too much to make at once. Ask for fewer questions or slides.");
  return String(payload?.choices?.[0]?.message?.content || "");
};

/** Worksheets, scaffolds, Modify for students and modified tests: OpenAI's most capable model (server/bestModel.ts). */
export { BEST_WORKSHEET_MODELS, bestModels } from "./bestModel";
export const askBestOpenAI: LessonAsk = async (system, user, maxTokens, attachments = [], opts = {}) => {
  const content = attachments.length
    ? [{ type: "text", text: user }, ...attachments.map((url, i) => url.startsWith("data:application/pdf") ? { type: "file", file: { filename: `example-${i + 1}.pdf`, file_data: url } } : { type: "image_url", image_url: { url, detail: "high" } })]
    : user;
  try { return await askBestJson({ system, content, maxTokens, temperature: 0.4, timeoutMs: opts.quick ? 100_000 : 90_000, label: "lesson-planner", ...(opts.quick ? { effort: "low" as const } : {}) }); }
  catch (e: any) { throw new LessonAiError(e instanceof BestAiError ? e.message : "The AI could not be reached. Try again in a moment."); }
};

const s = (v: unknown, max: number) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\u0000/g, "").trim().slice(0, max) : "");
const list = (v: unknown, max: number, each: number) => (Array.isArray(v) ? v.map((x) => s(x, each)).filter(Boolean).slice(0, max) : []);
const num = (v: unknown, lo: number, hi: number, fallback: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback; };

/** The supports asked for, as the sentences the AI is told. Only the known ones, so nothing else can ride in. */
const cleanSupportsAsked = (v: unknown): string[] => supportWords(v);

/** What the teacher sent, made safe and short. */
export function cleanAsk(body: any) {
  const lesson = body?.lesson && typeof body.lesson === "object" ? body.lesson : {};
  const state = US_STATES.includes(body?.state) ? String(body.state) : "";
  return {
    mode: (AI_MODES as readonly string[]).includes(body?.mode) ? (body.mode as AiMode) : null,
    state,
    grade: s(body?.grade, 20),
    subject: s(body?.subject, 60),
    topic: s(body?.topic, 600),
    notes: s(body?.notes, 4000),
    minutes: num(body?.minutes, 10, 240, 45),
    count: num(body?.count, 1, 40, 10),
    kind: s(body?.kind, 40),
    level: s(body?.level, 700),
    students: num(body?.students, 0, 200, 0),
    /** The supports a scaffold must have (shared/pushIn.ts): the teacher's picks, as sentences. Never a student's name. */
    supports: cleanSupportsAsked(body?.supports),
    standards: list(body?.standards, 20, 400),
    lesson: Object.fromEntries(PLAN_FIELDS.map((k) => [k, s(lesson[k], 3000)]).filter(([, v]) => v)) as Record<string, string>,
    /** What the teacher typed, in their own words (the Worksheet maker's one box, Dec 1, 2026). */
    request: s(body?.request, 2000),
    /** A modified test (mode "modtest"): what to make, and the modifications, from the known list only. */
    makeKind: ["test", "worksheet", "studyGuide"].includes(body?.makeKind) ? (body.makeKind as "test" | "worksheet" | "studyGuide") : "test",
    styles: cleanStyles(body?.styles),
    /** The students' accommodations together, without names (shared/modTests.ts accommodationsFor). */
    accommodations: list(body?.accommodations, 25, 200),
  };
}
export type CleanAsk = ReturnType<typeof cleanAsk>;

const BASE = `You are the lesson-planning assistant inside Arise WorkHub, a planner for K-12 teachers and special education teachers.
Write practical, classroom-ready material a real teacher can use tomorrow: specific, concrete, age-appropriate, with clear teacher moves and student tasks.
Build in supports for students with IEPs and English learners where it helps (chunking, visuals, sentence frames, manipulatives, extended time).
Never invent facts about a specific student. Answer with one JSON object only, in exactly the shape asked for.`;

function context(a: CleanAsk): string {
  const parts = [
    a.grade && `Grade: ${a.grade}`,
    a.subject && `Subject: ${a.subject}`,
    a.state && `State: ${a.state}`,
    a.topic && `Topic or skill: ${a.topic}`,
    `Lesson length: ${a.minutes} minutes`,
    a.standards.length && `Standards to cover:\n${a.standards.map((x) => `- ${x}`).join("\n")}`,
    Object.keys(a.lesson).length && `What the teacher has so far:\n${Object.entries(a.lesson).map(([k, v]) => `${k}: ${v}`).join("\n")}`,
    a.notes && `Teacher's notes: ${a.notes}`,
  ];
  return parts.filter(Boolean).join("\n\n");
}

const standardsRule = (state: string) => state
  ? `Use the standards ${state} actually uses, with their real codes (for example, states that use the Common Core use codes like "RL.5.2" or "5.NF.A.1"; Texas uses TEKS like "5.3(A)"; Virginia uses SOL). Write each standard as "CODE — short description". Only give codes you are confident are real; if unsure of an exact code, give the closest real one.`
  : `If no state is given, use Common Core codes for ELA and math (like "RL.5.2") and NGSS for science. Write each standard as "CODE — short description".`;

const WORKSHEET_RULES = `Worksheet rules:
- Write ALL maths in LaTeX between single $ signs so it prints as real maths: fractions as $\\frac{3}{4}$ (never 3/4), mixed numbers as $2\\frac{1}{3}$, exponents $x^2$, roots $\\sqrt{49}$, times $\\times$, divide $\\div$, $\\le$ $\\ge$, decimals and money plainly ($4.25). Stacked problems: $\\begin{array}{r} 345 \\\\ +\\,128 \\\\ \\hline \\end{array}$.
- Use "visual" whenever a picture helps. Types (all numbers are plain JSON numbers):
  {"type":"coordinate-plane","xMin":-10,"xMax":10,"yMin":-10,"yMax":10,"points":[{"x":2,"y":3,"label":"A"}],"lines":["2x+1"],"segments":[{"x1":0,"y1":0,"x2":3,"y2":4}]}
  {"type":"number-line","min":0,"max":2,"step":0.25,"denominator":4,"points":[{"x":0.75,"label":"P"}],"blankLabels":false}
  {"type":"double-number-line","topLabel":"Percent","bottomLabel":"Amount","top":["0%","25%","","75%","100%"],"bottom":["0","20","","60",""]}  ("" = a blank the student fills in)
  {"type":"bar-graph" or "line-graph","title":"","labels":["Mon","Tue"],"values":[4,7],"yLabel":"","xLabel":"","blank":false}
  {"type":"pie-chart","labels":[],"values":[]}  {"type":"picture-graph","labels":[],"values":[],"key":2,"symbol":"★"}  {"type":"tally","labels":[],"values":[]}
  {"type":"fraction-bar" or "fraction-circle","parts":8,"shaded":3,"count":1}  {"type":"array","rows":3,"cols":5}  {"type":"ten-frame","filled":7}
  {"type":"base-ten","hundreds":1,"tens":4,"ones":2}  {"type":"clock","hour":3,"minute":45,"hands":true}  {"type":"angle","degrees":65,"protractor":true}
  {"type":"shape","shape":"rectangle|square|triangle|right-triangle|circle|trapezoid|parallelogram|rectangular-prism","labels":["8 cm","5 cm"]}
  {"type":"table","headers":["x","y"],"rows":[["1","3"],["2",""]]}  {"type":"grid-paper","rows":10,"cols":10}  {"type":"money","coins":[{"kind":"quarter","count":2}]}
- When students must draw or plot (plot points, draw the bars, shade the fraction, draw the hands), give the empty "visual" (no points, "blank": true, "shaded": 0, "hands": false) and put the finished picture in "keyVisual" for the answer key.
- "kind" is one of: "choice" (give 4 "choices"), "short" (give "lines"), "work" (room to show work, give "space": "small|medium|large"), "blank" (fill in the blank: put ____ in the prompt), "truefalse", "graph" (a visual to complete), "match" (give "matches", the right-hand column).
- Every question has a correct "answer" (with $maths$ when it is maths; for written answers a model answer).
- Maths goes between $ signs in EVERY field: prompts, choices, answers, the section's "passage" and "directions", worked examples and the instructions. Never write \\frac, \\times or \\div without $ signs, and never 3/4 for a fraction.
- Never number the questions yourself ("1.", "2a.", "Question 3:"): the page numbers them. Never put teacher labels on the page ("Practice A", "Example d", "Review 1", "fading help", "harder"); a hint is written "(Hint: …)".
- Multiple choice: the choices go ONLY in "choices" (no letters, no "A."), never also in the prompt.
- Every number a question needs is written in it. When a question says to use a number line, double number line, table or graph, it has that "visual".
- Write for the student: short plain sentences, one task per question, (a)/(b) parts only when they belong together.
- Only maths goes in $ signs. Plain numbers, years, dates, times and page numbers never do ("December 2, 2026", "In 2018").
- It is printed on paper: students write, copy, circle and underline. Never "type", "paste", "click", "select" or "(type here)"; a blank to fill is ________.
- Nothing on the page is for the teacher: no "(teacher: …)", no notes about grading or materials.
- A reading passage keeps its paragraphs apart with a blank line; an article starts with its title line, then "By …". Every sentence must make sense where it is: read it through once as a student would.
- The instructions are true for the whole page (never "no right or wrong answers" when some questions have one).
- For computation practice set the section's "columns" to 2 or 3. For reading, put the passage in the section's "passage". A "wordBank" list is allowed.
- Age-appropriate wording, accurate maths, no trick questions.`;
const SUPPORTED_SHAPE = `{"title": string, "subject": string, "grade": string, "instructions": string, "spacious": true, "toolbox": {"title": string, "facts": string[], "visual": object}, "checklist": string[], "source": string, "sections": [{"heading": string, "items": [{"part": string (optional), "skill": string, "kind": string, "prompt": string, "hint": string, "steps": string[], "visual": object (optional), "choices": string[] (optional), "answerBox": string (optional), "answer": string}]}], "teacherNotes": {"summary": string, "rows": [{"n": string, "original": string, "modified": string, "answer": string}], "supports": string[], "scoring": string}}`;
const WORKSHEET_SHAPE = `{"title": string, "subject": string, "instructions": string, "large": boolean (true for grades K-2), "sections": [{"heading": string, "directions": string, "columns": number, "passage": string (optional), "wordBank": string[] (optional), "items": [{"kind": string, "prompt": string, "choices": string[] (optional), "answer": string, "lines": number (optional), "space": string (optional), "visual": object (optional), "keyVisual": object (optional), "matches": string[] (optional), "starter": string (optional)}]}]}`;

/**
 * A study guide EXPLAINS (the owner, Dec 1, 2026: "a study guide should just explain things easily for kids", not a
 * worksheet). Each skill: what it means in kid words, how to do it in a few steps, one example walked through a step
 * at a time, the mistake to watch for, and the key words. One "Try it" at most. The lines' labels are shown as
 * headings when it prints (client/src/lib/lessonExport.ts passageHtml).
 */
export const STUDY_GUIDE_RULES = `It is NOT a worksheet: it explains, so a kid can read it alone and understand everything on the test.
Write for a kid: short sentences, everyday words, real-life pictures (pizza slices, money, a water bottle). Define every math word the first time.
One section for each skill on the test, in the test's order. The section's "heading" is the skill in kid words ("Finding the whole when you know a percent"). Its "directions" is empty.
The section's "passage" has these parts, each label at the start of its own line, every line short:
What it means: one or two sentences, in kid words, with a real-life picture.
How to do it:
1. one action per step (2 to 4 steps)
Example: a short real-life problem. Then the example solved ONE small step per line: say in words what you do, then the maths in $ signs ("Change 25% to a fraction: $25\\% = \\frac{1}{4}$"). The last line says the answer in a sentence.
Watch out: the one mistake kids make most, and how to avoid it.
Key words: word = meaning; word = meaning
Then at most ONE "Try it" question in the section's "items" (with its answer), or none. No mixed review, no word bank, no score line, no long practice.`;

/** Changing the teacher's own page (asked in their words, with their page attached): keep it, change only what's asked. */
const KEEP_RULES = `Keep rules: the teacher gave you THEIR page. They want it changed, not replaced.
- Keep every reading passage and article: the same title, author, story, people, places, events and order. Copy it word for word unless they asked for easier reading; then retell the SAME text sentence by sentence in easier words, never a new story.
- Keep EVERY question and task, in the same order, with the same answer choices, and every part of the page (warm-up, sentence frames, highlight tasks). Never drop one, never add one, never merge two, unless they asked.
- Change only what they asked for (easier words, bigger spaces, fewer choices, a word bank, a different format…). Keep the page's own directions unless they asked to change them.
- Keep its title (no level, no "modified"). Questions that need an answer get one on the key; open questions get a model answer.`;

/** The teacher's words ask to change their own page (or are just "here's my worksheet"), not for new questions like it. */
export function keepsOriginal(request: string): boolean {
  const r = request.toLowerCase();
  const change = /\b(same|keep|modif|simplif|easier|adapt|accommodat|level|reword|rewrite|fix|clean|format|retype|convert|larger|bigger|font|spac|fewer|word bank|chunk|scaffold|translate|spanish|read aloud|iep|sped)\w*/.test(r);
  const fresh = /\b(new|another|more|similar|like (this|it|these|that|mine)|different|generate|extra|additional)\b/.test(r);
  return change || !fresh;
}

/** When the teacher gives an example to copy (text, pages, photos, a PDF or a link). */
const EXAMPLE_RULES = `The teacher gave you EXAMPLE problems (below). Write practice that are exact models of them:
- Find every kind of problem in the example. For each kind, write new problems with the SAME skill, structure, wording style, number of steps, difficulty and layout (same kind of picture, table or graph, same question type).
- Change the numbers, names, objects and context so no question repeats the example. Never copy an example problem word for word, and do not put the example's own answers in.
- Spread the questions across the kinds of problem in the example. Keep the example's directions style. The worked answers must be correct: solve each new problem carefully.`;

const SCAFFOLD_RULES = `Scaffolding rules:
- A scaffold lowers the barriers, never the thinking. Keep the same skill and the same standard as the lesson; make the way in easier.
- Use the lesson text the teacher gave you for the vocabulary, the examples and the method, so the work matches what was taught in class.
- Put the supports where the student needs them: the word bank above the questions, the worked example before the first question, sentence frames inside the answer lines.
- Give every question an answer for the answer key. Fade the help as the worksheet goes on.
- Write for a student who is capable but needs a way in: respectful wording, never babyish.`;

/** Rewriting the teacher's own assignment for one student's level (Modify for students). */
const MODIFY_RULES = `Rewording rules: the teacher gave you their ORIGINAL page (below): a worksheet, test, Do Now or handout. Make a simplified rewording of it for a student at the given level, cut into strips the teacher hands over one at a time. The student keeps the real page and writes their answers there; the strips only help them understand it.
- Leave OUT everything that is not part of the work: headers, dates, the class or period, "Level 3", page or lesson titles, the teacher's name, "Do Now" or icon labels, page numbers, and a table's column labels on their own.
- One strip for each thing the student reads or does, in the page's order:
  * All the directions and instructions together: ONE strip, label "Directions".
  * A claim, prompt, topic or passage the work is about: ONE strip each ("Claim", "Prompt", "Passage").
  * Each item the student responds to: ONE strip each ("Evidence 1", "Question 3", "Part B"), WITH the question they answer about it. When the page is a table where every row is answered with the same question (a column like "Would you use this evidence to support the claim? Why or why not?"), put that question at the end of EVERY row's strip.
  * A sentence starter or word bank on the page goes in the strip it belongs to.
- Reword for the level: shorter sentences and easier words; keep names, numbers, dates and facts exactly; a hard word that must stay gets a short meaning in brackets. Same meaning, same task.
- NEVER add anything that is not on the page (no answer choices, no Yes/No, no blanks or lines, no new questions, no hints) and NEVER answer anything.
- Never write a grade, a level or "modified" anywhere.`;

/** Modified tests (shared/modTests.ts): each modification the teacher can pick, as the one sentence the AI is told. */
const STYLE_RULES: Record<ModStyle, string> = {
  friendlyNumbers: "Friendlier numbers: keep each problem's skill and story, but use benchmark percents (10%, 25%, 50%, 100%) and whole numbers or simple money, so the student can do the maths with the toolbox and a calculator. Never change what the problem asks the student to do.",
  scaffolded: "Scaffolded: before the first question of each kind, put a short worked example (in the section's directions or passage); give written answers a sentence frame inside the answer; add a short hint to the hardest questions. The help fades toward the end.",
  simplified: "Simpler wording: shorter sentences and everyday words. Keep every name, number, date, fact and key term exactly; when a hard key term must stay, add its meaning in brackets right after it. Same question, same answer.",
  fewerChoices: "Fewer answer choices: each multiple-choice question has 3 choices: the correct one and the two most likely wrong ones.",
  fewerQuestions: "Fewer questions: keep about two-thirds of the questions, keeping at least one of every kind and every skill; drop the repeats first.",
  chunked: "Chunked: one idea at a time. Break each multi-step question into labelled parts (a, b, c) the student answers one by one; keep each section short with a clear heading.",
  wordBank: "Word bank: put the key terms the student needs in a word bank at the top of the section that uses them (only words, never answers given away).",
  visuals: "Visual supports: add a picture (\"visual\") wherever it helps the student understand: a number line, a table, a fraction picture, a graph, a shape with its labels.",
  largePrint: "Large print: fewer questions on each part of the page and more room to work.",
  readAloud: "Read-aloud friendly: directions short and plain, one direction per sentence, nothing that depends on how the page looks to be understood.",
  steps: STEP_RULE,
};
/**
 * A supported modified test (Dec 3, 2026). The owner's students did very well on a modified Unit 4 test made by hand
 * with Claude, and the one made here was "horrible": the worked examples crammed into one paragraph at the top, the
 * original's hard numbers kept, two columns, no steps. This is what that test did, as rules, and the page prints it
 * the same way (client/src/lib/lessonExport.ts supportedPage).
 */
const SUPPORTED_TEST_RULES = `How the modified test is built (follow it exactly, it is what works for these students):
- ONE SECTION PER PROBLEM of the original, in the original's order. "heading" is a short friendly title for the problem ("Banana Bread", "Measuring a Pen", "Store Sale"). Every problem of the original is there (unless "Fewer questions" was picked) and checks the SAME skill as the original problem. Put that skill in each item's "skill" ("percent error", "discount", "proportional relationships").
- An original problem with parts a, b, c stays ONE section with one item per part, each with "part": "a", "b", "c". Never split parts into separate problems.
- Each item: a short "prompt" in plain words (bold-worthy numbers written out, no extra story), then the supports:
  - "hint": one or two plain sentences that tie the key word to what to do ("Off means subtract. 10% means divide by 10.", "Longer means add. 50% means half.").
  - "steps": 2 to 4 fill-in frames that walk through the maths, each with ______ where the student writes ("How far off was Diego? 10 − 9 = ______ cm", "Subtract: $20 − $______ = $______"). The last step lands on the answer. Two-part problems get "Part 1" and "Part 2" steps in order.
  - "visual" when it helps the student SEE it: a "table" (ratio table with the first columns filled and blanks to finish), a "tape" bar model, or a "double-number-line". A tape is {"type":"tape","rows":[{"label":"Car","cells":["50","50"],"after":"= 100 inches"},{"label":"Truck","cells":["50","50","?"],"after":"= ______ inches"}],"note":"one short line"}; "shade" lists the boxes (0-based) to shade, like the 10% taken off. A 10-box tape shows tenths and percents.
  - Multiple choice keeps 3 "choices" (the right one and the two most likely mistakes). A written answer gets "answerBox", the label printed before the answer box ("Sale price: $", "Elena runs:", "Regular price: $"), and the answer in "answer".
- Every number a student needs is in the prompt. Every blank in the steps has one right answer, and the problem's final "answer" is right: work each one out.
- Money is written with a $ sign before the number ($20, $______); maths that needs LaTeX (fractions, x) goes between $ signs as usual.
- "toolbox": a reference box for the whole test, made from what THIS test needs: {"title": "Percent Toolbox", "facts": 4 to 8 short lines ("10% = divide by 10", "50% = half, divide by 2", "Less words: discount, sale, off, coupon → subtract", "More words: tax, markup, raise, longer → add"), "visual": a picture that helps, like a 10-box tape of 10% each}. For other subjects, the formulas, rules and key words the test uses.
- "checklist": 3 short check-yourself lines ("Did I fill in every blank?", "Did I circle an answer?", "Did I use the Toolbox?").
- "source": the original's credit line if it has one ("Adapted from IM Grade 7 Unit 4 End-of-Unit Assessment (A). CC BY Open Up Resources. Adaptations CC BY IM."), else "".
- "teacherNotes" (printed only with the answer key, for the teacher): {"summary": one or two sentences on what changed and what stayed, "rows": one per original problem part, {"n": "1", "5a"…, "original": the original problem and its answer in a few words ("$18 shirt, 20% off → $14.40"), "modified": what it is now and its supports ("$20 shirt, 10% off; steps + hint"), "answer": every blank's answer and the final answer in order ("$2; $20 − $2 = $18")}, "supports": the supports built in, as short lines, "scoring": a fair partial-credit idea (a point for each filled step and circled answer)}.
- "instructions": two short sentences ("Read each problem. Use the hint boxes and fill in the steps. Show your work in the space."), plus any tools the student may use from their accommodations (calculator, multiplication chart).
- Never put worked examples in the directions or instructions; the help goes in each problem's hint and steps.
- NEVER write "Worked example" anywhere, and never put an example before the question in "prompt": the prompt is only the problem.
- Steps are written without their own label: "How far off was Diego? 10 − 9 = ______ cm", not "Step 1: How far off…" (the page numbers them).
- Write arithmetic as plain text with the real signs (×, ÷, −, +, =, %), NEVER in LaTeX or between $ signs: "20 ÷ 10 = ______", "50% of 100". Use LaTeX only for a fraction or an equation with one ($\\frac{1}{4}$, $c = \\frac{2}{3}l$).
- Money always has its dollar sign right before the number, outside any maths: "a $20 meal", "$20 − $______ = $______". Never "20 meal", never $20$.
- Friendlier numbers: every step should come out to a whole number or whole dollars. Use 10%, 25%, 50%; rates of 1 (1 loaf, 1 lap); never divide by a decimal like 0.9: show the 10-box tape instead (9 boxes are the sale price, so 1 box is …). Keep the problem's skill and its kind of answer (an equation stays an equation, a percent stays a percent).

One problem from a modified test that worked very well with these students, to copy the style of (the original was "The discount price of a hat is $18 after a 20% discount. What is the regular price?"):
{"heading": "Store Sale", "items": [{"part": "c", "skill": "discount", "kind": "short", "prompt": "A hat is on sale for $9 (after 10% off). What was the regular price?", "hint": "The sale price is 9 of the 10 boxes (90%). The pink box is the 10% taken off. If 9 boxes = $9, then 1 box = $____.", "visual": {"type": "tape", "rows": [{"label": "Regular", "cells": ["$?","$?","$?","$?","$?","$?","$?","$?","$?","$?"], "shade": [9]}], "note": "White boxes (9 boxes) = sale price of $9. Pink box = the 10% taken off."}, "steps": ["1 box = $9 ÷ 9 = $______", "All 10 boxes = 10 × $______ = $______"], "answerBox": "Regular price: $", "answer": "10"}]}
And one with choices (the original was a pen measured 22 cm, actually 23 cm):
{"heading": "Measuring a Pen", "items": [{"skill": "percent error", "kind": "choice", "prompt": "Diego measured a pen. He said it was 9 cm long. The real length is 10 cm. What is the percent error?", "hint": "Percent error tells how far off you were, out of the real amount. Error ÷ real amount, then change it to a percent.", "steps": ["How far off was Diego? 10 − 9 = ______ cm", "Make a fraction: error ÷ real = ______ ÷ 10", "1 out of 10 parts is ______ % (look at the 10-part strip)"], "visual": {"type": "tape", "rows": [{"label": "Real", "cells": ["1 cm","1 cm","1 cm","1 cm","1 cm","1 cm","1 cm","1 cm","1 cm","1 cm"], "after": "10 cm"}, {"label": "Diego", "cells": ["1 cm","1 cm","1 cm","1 cm","1 cm","1 cm","1 cm","1 cm","1 cm"], "after": "9 cm"}]}, "choices": ["1%", "10%", "90%"], "answer": "10%"}]}`;

const MODTEST_RULES = `Modified test rules: the teacher gave you their ORIGINAL test, practice test or study guide (below), from a general-education class. You make what their students with IEPs need from it.
- Every question must be about what is on the original test: the same skills, the same content, the same vocabulary. Never add a new topic.
- Keep it respectful and age-appropriate: a capable student who needs a way in. Never babyish.
- NEVER write "modified", "IEP", "accommodation", "special education", a level or a student's name anywhere on the page. The title is the original's title.
- Every question has a correct answer for the answer key. Solve each one carefully.`;

/** The system and user messages for each job, and how long the answer may be. */
export function lessonPrompt(a: CleanAsk, example = ""): { system: string; user: string; maxTokens: number } {
  const ctx = context(a);
  const planShape = `{"title": string, "objective": string (start "Students will be able to…"), "standards": string[], "minutes": number, "hook": string, "iDo": string, "weDo": string, "youDo": string, "closure": string, "vocabulary": string, "differentiation": string, "assessment": string, "homework": string, "materials": string}`;
  switch (a.mode) {
    case "ideas":
      return { maxTokens: 1800, system: BASE, user: `${ctx}\n\nGive ${Math.min(a.count, 8)} different, engaging lesson ideas for this. Mix approaches (hands-on, game, discussion, station rotation, real-world task, technology). Return {"ideas": [{"title": string, "summary": string (2 sentences), "activity": string (the main student activity, 1-2 sentences)}]}.` };
    case "build":
      return { maxTokens: 3500, system: `${BASE}\n${standardsRule(a.state)}`, user: `${ctx}\n\nWrite a complete, detailed lesson plan. Keep anything the teacher already wrote and build on it. Time each part (e.g. "Hook (5 min): …") so the parts add up to the lesson length. In iDo, weDo and youDo write the actual teacher script, examples and problems, not just labels. In differentiation give supports for struggling students/IEPs, ELLs, and an extension for advanced students. In closure include a 1-3 question exit ticket with answers.\nReturn ${planShape}.` };
    case "reteach":
      return { maxTokens: 3500, system: `${BASE}\n${standardsRule(a.state)}`, user: `${ctx}\n\n${a.students ? `${a.students} student(s)` : "Some students"} did not master this lesson and need a reteach in a small group. Write a reteach lesson that teaches the same objective a different way (new representation, more modeling, smaller steps, more guided practice, manipulatives or visuals), with a quick check at the end to see who has it now.\nReturn ${planShape}.` };
    case "standards":
      return { maxTokens: 1600, system: `${BASE}\n${standardsRule(a.state)}`, user: `${ctx}\n\nList up to 10 ${a.state || "Common Core / national"} standards that best match this${a.grade ? ` for grade ${a.grade}` : ""}${a.subject ? ` in ${a.subject}` : ""}, best match first. Return {"standards": [{"code": string, "text": string}]}.` };
    case "worksheet": {
      // The teacher typed what they want (the Worksheet maker's one box): that's the job, word for word.
      if (a.request) {
        const keep = !!example && keepsOriginal(a.request);
        const guide = /\b(study guide|review guide|review sheet|cheat sheet|explain|explanation|notes? (for|on)|how to)\b/i.test(a.request);
        return { maxTokens: 9000, system: `${BASE}\n${WORKSHEET_RULES}${keep ? `\n${KEEP_RULES}` : ""}${guide ? `\nThey asked for a study guide. ${STUDY_GUIDE_RULES}` : ""}${asksSteps(a.request) ? `\n${STEP_RULE}` : ""}`,
          user: `The teacher asked for this, in their own words. Do exactly this, nothing more and nothing less:\n"""${a.request}"""\n\nWork out the grade, subject, kind of page, level and number of questions from what they wrote${keep ? " and from their page" : " (when they don't say, a normal classroom worksheet of about 12 questions)"}. Put the subject in "subject".${example ? `\n\n${keep ? "The teacher's page (KEEP it, changed only the way they asked):" : EXAMPLE_RULES}\n\n${example}` : ""}\nReturn ${WORKSHEET_SHAPE}.` };
      }
      const kind = a.kind || "practice worksheet";
      return { maxTokens: 7000, system: `${BASE}\n${WORKSHEET_RULES}${asksSteps(kind) ? `\n${STEP_RULE}` : ""}`, user: `${ctx}\n\nMake a printable ${kind} for this lesson with about ${Math.min(a.count, 30)} questions${a.level ? (a.level.length > 60 ? `. Level: ${a.level}.` : `, ${a.level} level`) : ""}${a.grade ? `, for grade ${a.grade}` : ""}. Group the questions into 1-4 sections (for example: warm-up, practice, word problems, show your work, challenge). Make it look and work like a real worksheet a teacher would buy: varied question types, real numbers, pictures where they help.${example ? `\n\n${EXAMPLE_RULES}\n\n${example}` : ""}\nReturn ${WORKSHEET_SHAPE}.` };
    }
    case "modify": {
      const who = a.level ? `a student who works at this level: ${a.level}` : "a student who needs it a little easier to get into (keep the original's grade level; make the wording clearer and the layout easier)";
      return { maxTokens: 5000, system: `${BASE}\n${MODIFY_RULES}`, user: `Reword the teacher's page for ${who}.${a.grade ? ` Grade: ${a.grade}.` : ""}${a.subject ? ` Subject: ${a.subject}.` : ""}\n\n${example || "(The teacher gave no page.)"}\n\nReturn {"title": string, "parts": [{"label": string, "text": string}]}.` };
    }
    case "scaffold": {
      const kind = a.kind || "practice worksheet";
      return { maxTokens: 7000, system: `${BASE}\n${WORKSHEET_RULES}\n${SCAFFOLD_RULES}`, user: `${ctx}\n\nMake a scaffolded ${kind} for students who need extra support with exactly this lesson, with about ${Math.min(a.count, 12)} questions${a.grade ? `, for grade ${a.grade}` : ""}.\nBuild in these supports:\n${(a.supports.length ? a.supports : ["a worked example first", "sentence frames", "a word bank"]).map((x) => `- ${x}`).join("\n")}\nGroup the questions into 2-4 sections that move from most help to least: watch it done, try it together with help, then a few on your own with a little help. Return ${WORKSHEET_SHAPE}.` };
    }
    case "modtest": {
      // A supported test has its help in each problem's hint and steps, never a worked example first.
      const styles = a.styles.map((x) => `- ${a.makeKind === "test" && x === "scaffolded" ? "Scaffolded: every problem gets a hint and 2 to 4 fill-in steps (no worked examples anywhere)." : STYLE_RULES[x]}`).join("\n");
      const acc = a.accommodations.length ? `\n\nThe students who get this have these accommodations (apply the ones that belong on paper):\n${a.accommodations.map((x) => `- ${x}`).join("\n")}` : "";
      const job = a.makeKind === "studyGuide"
        ? `Make a STUDY GUIDE for this test. ${STUDY_GUIDE_RULES}`
        : a.makeKind === "worksheet"
        ? `Make a PRACTICE WORKSHEET for this test with about ${Math.min(a.count, 20)} questions: new questions that are exact models of the test's (same skills, same kinds of question, new numbers, names and wording), never the test's own questions.`
        : `Make the MODIFIED VERSION of this test: every problem of the original in the same order, each checking the same skill, changed by the modifications below and built the supported way described. Keep any reading passage the questions need.`;
      const supported = a.makeKind === "test";
      return { maxTokens: supported ? 14000 : 8000, system: `${BASE}\n${WORKSHEET_RULES}\n${MODTEST_RULES}${supported ? `\n${SUPPORTED_TEST_RULES}` : ""}`,
        user: `${job}${styles ? `\n\nModifications:\n${styles}` : ""}${acc}${a.grade ? `\n\nGrade: ${a.grade}.` : ""}${a.subject ? ` Subject: ${a.subject}.` : ""}${a.topic ? `\nThe test: ${a.topic}.` : ""}${a.notes ? `\nThe teacher's notes: ${a.notes}` : ""}\n\n${example || "(No original was given.)"}${supported ? `\n\nIf the original's text above has gaps where maths was (a fraction, an equation, a blank amount), read them from the attached PDF or photos; never guess a number.` : ""}\n\nReturn ${supported ? SUPPORTED_SHAPE : WORKSHEET_SHAPE}` };
    }
    case "slides":
      return { maxTokens: 4000, system: BASE, user: `${ctx}\n\nMake a slide deck the teacher can present for this lesson, about ${Math.min(a.count, 20)} slides: a title slide, the learning objective ("I can…"), warm-up, vocabulary, teaching slides with worked examples, guided practice, independent practice directions, and an exit ticket. Keep bullets short (under 15 words each, at most 6 per slide). Put what the teacher says in notes.\nReturn {"slides": [{"title": string, "bullets": string[], "notes": string}]}.` };
    case "unit":
      return { maxTokens: 4000, system: `${BASE}\n${standardsRule(a.state)}`, user: `${ctx}\n\nPlan a unit of ${Math.min(a.count, 30)} lessons, in teaching order, that builds the skill step by step: introduce, model, practice, apply, review, and end with an assessment lesson. Each lesson gets a short title, a "Students will be able to…" objective, 1-2 standards, and a 2-3 sentence summary of what happens.\nReturn {"unit": string (unit name), "lessons": [{"title": string, "objective": string, "standards": string[], "summary": string}]}.` };
    default:
      throw new LessonAiError("Pick something for the AI to do.");
  }
}

/** The AI's answer made safe to hand back to the page. */
export function readAnswer(mode: AiMode, rawText: string): any {
  let raw: any;
  try { raw = JSON.parse(rawText); } catch { throw new LessonAiError("The AI's answer could not be read. Try again."); }
  switch (mode) {
    case "ideas": { const ideas = cleanIdeas(raw); if (!ideas.length) break; return { ideas }; }
    case "build": case "reteach": { const plan = cleanPlanFields(raw); if (!Object.keys(plan).length) break; return { plan }; }
    case "standards": return { standards: cleanFoundStandards(raw) };
    case "modify": { const reworded = cleanReworded(raw); if (!reworded) break; return { reworded }; }
    case "worksheet": case "scaffold": case "modtest": { const worksheet = cleanWorksheet(raw); if (!worksheet) break; return { worksheet }; }
    case "slides": { const slides = cleanSlides(raw?.slides); if (!slides) break; return { slides }; }
    case "unit": { const unit = cleanUnit(raw); if (!unit.lessons.length) break; return unit; }
  }
  throw new LessonAiError("The AI didn't send anything usable. Try again with a little more detail.");
}

/**
 * A worksheet checked before it's sent back (shared/worksheetQuality.ts): what the code can fix, it fixes; what it
 * can't (a number line question with no number line, a choice question with no choices), the AI is asked to fix once,
 * with the list. Then it's cleaned again. If the fix doesn't come back usable, the cleaned first one is kept.
 */
export async function checkedWorksheet(ws: GenWorksheet, prompt: { system: string; user: string; maxTokens: number }, a: Pick<CleanAsk, "makeKind" | "mode"> & { request?: string }, askAi: LessonAsk, original = ""): Promise<GenWorksheet> {
  const kind: PolishKind = a.mode === "modtest" ? a.makeKind : "worksheet";
  // A teacher's own page that was to be kept: it must still be there (shared/worksheetQuality.ts keptProblems).
  const keep = !!original && a.mode === "worksheet" && !!a.request && keepsOriginal(a.request);
  const all = (w: GenWorksheet) => [...worksheetProblems(w), ...(keep ? keptProblems(original, w, /easier|simplif|reword|level|read/i.test(a.request || "")) : [])];
  let best = polishWorksheet(ws, kind);
  const problems = all(best);
  if (!problems.length) return best;
  try {
    const fixed = cleanWorksheet(JSON.parse(await askAi(prompt.system, `${prompt.user}\n\nYou already wrote this worksheet:\n${JSON.stringify(best)}\n\nFix ONLY these problems and send the whole worksheet back in the same shape:\n${problems.map((p) => `- ${p}`).join("\n")}`, prompt.maxTokens, [])));
    if (fixed) { const again = polishWorksheet(fixed, kind); if (all(again).length < problems.length) best = again; }
  } catch (e: any) { console.error("[lesson-planner] worksheet fix:", e?.message || e); }
  return best;
}

export function registerLessonPlannerRoutes(app: Express, authMiddleware: RequestHandler, deps: LessonPlannerDeps) {
  const ask = deps.ask ?? askOpenAI;
  const askBest = deps.askBest ?? deps.ask ?? askBestOpenAI;
  const configured = deps.aiConfigured ?? (() => !!process.env.OPENAI_API_KEY);

  // Online quizzes (shared/onlineQuiz.ts) are made the same way, as a worksheet, from any hub (Dec 1, 2026): anyone
  // signed in who isn't a student. Metered like every AI use (server/routes.ts).
  const quizGate = async (req: any, res: any) => {
    if (!req.user || req.user.role === "student") { res.status(403).json({ message: "Sign in with a teacher or parent account to make a quiz." }); return null; }
    return req.user;
  };
  // A quiz is made quickly (the owner, Dec 1, 2026: "making the quiz is taking forever"): the best model thinking less,
  // and no second full pass; its answers are still checked here (shared/worksheetQuality.ts polishWorksheet).
  app.post("/api/quizzes/ai", authMiddleware, (req: any, res) => { req.body = { ...(req.body || {}), mode: "worksheet" }; return handle(quizGate, true)(req, res); });
  app.post("/api/teacher-hub/lessons/ai", authMiddleware, (req: any, res) => handle(deps.gate)(req, res));
  function handle(gate: (req: any, res: any) => Promise<unknown | null>, quick = false) { return async (req: any, res: any) => {
    const hub = await gate(req, res);
    if (!hub) return;
    if (!configured()) return res.status(503).json({ message: "The AI helper isn't set up on this site yet." });
    const a = cleanAsk(req.body);
    if (!a.mode) return res.status(400).json({ message: "Pick something for the AI to do." });
    // An example to copy (worksheet only): typed text, links, files (PDF, Word, ...) and photos.
    let example = "";
    let attachments: string[] = [];
    if (a.mode === "worksheet" || a.mode === "modify" || a.mode === "modtest") {
      try {
        const exampleText = s(req.body?.exampleText, 12_000);
        const links = linksFrom(req.body?.links);
        const up = readUploads(req.body?.files, 24_000);
        const photos: string[] = (Array.isArray(req.body?.images) ? req.body.images : []).filter((u: unknown) => typeof u === "string" && /^data:image\/(png|jpe?g|webp);base64,/.test(u) && u.length <= 4_000_000).slice(0, 6);
        // PDFs: their words are read here. A scanned PDF has none, so it needs a photo instead.
        const pdfTexts: string[] = [];
        for (const u of up.attachments.filter((x) => x.startsWith("data:application/pdf"))) {
          const words = pdfToText(Buffer.from(u.slice(u.indexOf(",") + 1), "base64"), 24_000);
          if (words.replace(/\s+/g, "").length < 40) throw new UploadError("That PDF is a scan (pictures of pages), so there are no words to read. Take a screenshot or photo of the page and upload that instead.");
          pdfTexts.push(words);
        }
        const all = [...up.attachments.filter((x) => !x.startsWith("data:application/pdf")), ...photos].slice(0, 8);
        // The site's chat AI can't see pictures, so each photo is read into words first.
        const see = deps.seePhoto ?? seePhotoAnyAi;
        const read: string[] = [];
        for (const u of all) read.push(await see(u));
        // A modified test also sends the original PDF and photos themselves (Dec 3, 2026): a PDF's maths is often drawn,
        // not typed, so its words come out with gaps (½ read as "12", "uses cups of flour") and the AI made numbers up.
        attachments = a.mode === "modtest" && a.makeKind === "test"
          ? [...up.attachments.filter((x) => x.startsWith("data:application/pdf") && x.length <= 8_000_000).slice(0, 2), ...photos.slice(0, 4)]
          : [];
        const pages = [];
        for (const l of links) pages.push(await fetchPageText(l));
        example = [
          exampleText && `EXAMPLE problems the teacher typed or pasted:\n${exampleText}`,
          up.text && `EXAMPLE from the teacher's files:\n${up.text}`,
          pdfTexts.length && `EXAMPLE from the teacher's PDF${pdfTexts.length > 1 ? "s" : ""}:\n${pdfTexts.join("\n\n")}`,
          pages.length && `EXAMPLE from a web page:\n${pagesText(pages, 12_000)}`,
          read.length && `EXAMPLE problems read from ${read.length} photo(s) the teacher uploaded:\n${read.map((t, i) => `Photo ${i + 1}:\n${t}`).join("\n\n")}`,
        ].filter(Boolean).join("\n\n").slice(0, a.mode === "modify" ? 14_000 : 20_000);
        // A modified test also reads the class teacher's documents (their study guide, notes, answer key).
        if (a.mode === "modtest") {
          const docs = readUploads(req.body?.docFiles, 12_000);
          const docPdfs = docs.attachments.filter((x) => x.startsWith("data:application/pdf")).map((u) => pdfToText(Buffer.from(u.slice(u.indexOf(",") + 1), "base64"), 8_000)).filter((t) => t.replace(/\s+/g, "").length >= 40);
          const docPhotos: string[] = (Array.isArray(req.body?.docImages) ? req.body.docImages : []).filter((u: unknown) => typeof u === "string" && /^data:image\/(png|jpe?g|webp);base64,/.test(u) && u.length <= 4_000_000).slice(0, 3);
          const docRead: string[] = [];
          for (const u of docPhotos) docRead.push(await see(u));
          const docText = [docs.text, ...docPdfs, ...docRead].filter(Boolean).join("\n\n").slice(0, 10_000);
          // The original practice test and study guide (Dec 1, 2026): either one is enough to start from.
          const extra = async (filesKey: string, imagesKey: string, max: number) => {
            const up2 = readUploads(req.body?.[filesKey], max);
            const pdfs = up2.attachments.filter((x) => x.startsWith("data:application/pdf")).map((u) => pdfToText(Buffer.from(u.slice(u.indexOf(",") + 1), "base64"), max)).filter((t) => t.replace(/\s+/g, "").length >= 40);
            const pics: string[] = (Array.isArray(req.body?.[imagesKey]) ? req.body[imagesKey] : []).filter((u: unknown) => typeof u === "string" && /^data:image\/(png|jpe?g|webp);base64,/.test(u) && u.length <= 4_000_000).slice(0, 3);
            const seen: string[] = [];
            for (const u of pics) seen.push(await see(u));
            return [up2.text, ...pdfs, ...seen].filter(Boolean).join("\n\n").slice(0, max);
          };
          const practiceText = await extra("practiceFiles", "practiceImages", 10_000);
          const guideText = await extra("guideFiles", "guideImages", 10_000);
          example = example.replace(/^EXAMPLE problems the teacher typed or pasted:/, "The ORIGINAL TEST, typed or pasted:").replace(/EXAMPLE from the teacher's (files|PDFs?):/g, "The ORIGINAL TEST:").replace(/EXAMPLE problems read from (\d+) photo\(s\) the teacher uploaded:/, "The ORIGINAL TEST, read from $1 photo(s):").replace(/EXAMPLE from a web page:/, "The ORIGINAL TEST, from a link:")
            + (practiceText ? `\n\nThe ORIGINAL PRACTICE TEST the class got:\n${practiceText}` : "")
            + (guideText ? `\n\nThe ORIGINAL STUDY GUIDE the class got:\n${guideText}` : "")
            + (docText ? `\n\nThe class teacher's own documents (notes, answer key), to match what was taught:\n${docText}` : "");
          example = example.trim().slice(0, 30_000);
        }
      } catch (e: any) {
        if (e instanceof UploadError || e instanceof PageError) return res.status(400).json({ message: e.message });
        if (e instanceof LessonAiError) return res.status(502).json({ message: e.message });
        throw e;
      }
    }
    if (a.mode === "modify" && !example) return res.status(400).json({ message: "Add the assignment first: upload it, paste it, or link it." });
    if (a.mode === "modtest" && !example.trim() && !a.notes) return res.status(400).json({ message: "Add the original test, practice test or study guide first: upload it, paste it, or link it." });
    if (!a.topic && !example && !Object.keys(a.lesson).length && !a.standards.length) return res.status(400).json({ message: "Type a topic or skill first, or add an example, so the AI knows what the worksheet is about." });
    const who = `u${req.user?.id}`;
    const wait = limits.retryAfter(who);
    if (wait > 0) { res.set("Retry-After", String(Math.ceil(wait / 1000))); return res.status(429).json({ message: `That's a lot of AI help in a short time. Try again in ${waitWords(wait)}.` }); }
    limits.fail(who);
    try {
      const prompt = lessonPrompt(a, example);
      const sheet = a.mode === "worksheet" || a.mode === "scaffold" || a.mode === "modtest";
      // Every worksheet maker, Modify for students too, uses the best model.
      const text = await (sheet || a.mode === "modify" ? askBest : ask)(prompt.system, prompt.user, quick ? Math.min(prompt.maxTokens, 6000) : prompt.maxTokens, attachments, quick ? { quick: true } : undefined);
      const out = readAnswer(a.mode, text);
      if (sheet && out.worksheet) out.worksheet = quick ? polishWorksheet(out.worksheet, "worksheet") : await checkedWorksheet(out.worksheet, prompt, a, askBest, example);
      res.json(out);
    } catch (error: any) {
      if (error instanceof LessonAiError) return res.status(502).json({ message: error.message });
      console.error("[lesson-planner] failed:", error?.message || error);
      res.status(500).json({ message: "The AI helper ran into a problem. Try again." });
    }
  }; }
}
