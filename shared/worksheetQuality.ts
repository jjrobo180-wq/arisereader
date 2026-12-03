// Worksheet quality (Dec 1, 2026). A study guide made in IEP → Modified tests came out unreadable: math printed as code
// ($\frac{12}{4}=3$), questions numbered twice ("1. 1. Jada…", "7. 3. Which…"), answer choices printed twice, teacher
// words on the student's page ("Practice C (fading help)", "Example d"), a number line question with no number line,
// and a score line on a study guide. Every worksheet the AI makes now goes through these checks before anyone sees it,
// and every worksheet is cleaned again when it's shown or printed, so older ones print clean too.
//   polishWorksheet: fixes what can be fixed for certain, the same way every time (and does nothing to a clean one).
//   worksheetProblems: what still needs the AI (server/lessonPlanner.ts asks it once more, with this list).
//   checkPercentAnswers: works out "What is 25% of 80?"-style questions and corrects a wrong answer on the key.
import type { GenWorksheet, WorksheetItem, WorksheetSection } from "./lessonPlanner";

export type PolishKind = "test" | "worksheet" | "studyGuide";

/** A dollar sign that is money, kept as \$ so it's never read as the start of maths (shared with lessonExport). */
export const MONEY = "\uE024";
const hideMoney = (t: string) => String(t || "").replace(/\\\$/g, MONEY);
const showMoney = (t: string) => t.replace(/\uE024/g, () => "\\$");

/**
 * Arithmetic the AI wrapped in maths ("$10\% = $", "$6 \div 3 = $______", "$100 \times 50\%$") becomes plain text with
 * the real signs (10% =, 6 ÷ 3 =, 100 × 50%), for a supported test (Dec 3, 2026: the page showed "$10\% = $" and
 * "$$6 ÷ 3 ="). Real maths (a fraction, a root, a power) stays maths. A bare amount in a money problem ("a $20$ meal")
 * becomes money (\$20).
 */
const MONEY_WORDS = /\$|\b(price|cost|costs|pay|pays|paid|meal|sold|sell|sells|commission|earns?|dollars?|wage|per hour|raise|coupon|tax|sale|discount|markup|spend|spent|bill)\b/i;
export function flattenSimpleMath(text: string, money = MONEY_WORDS.test(text)): string {
  const t = hideMoney(text);
  const out = t.replace(/\$\$([^$]+)\$\$|\$([^$\n]*)\$/g, (m, display: string | undefined, inline: string | undefined) => {
    const inner = (display ?? inline ?? "");
    if (/\\(?:d?t?frac|sqrt|sum|int|overline|begin)|\^|_\{/.test(inner)) return m;
    let plain = inner.replace(/\\left\s*\||\\right\s*\||\\vert|\\lvert|\\rvert/g, "|").replace(/\\text\{([^{}]*)\}|\\mathrm\{([^{}]*)\}/g, (_x, a, b) => a ?? b ?? "")
      .replace(/\\times/g, "×").replace(/\\div/g, "÷").replace(/\\cdot/g, "·").replace(/\\%/g, "%").replace(/\\pm/g, "±").replace(/\\le(q)?\b/g, "≤").replace(/\\ge(q)?\b/g, "≥").replace(/\\ne(q)?\b/g, "≠")
      .replace(/\\[,;!: ]/g, " ").replace(/\\\$/g, MONEY).replace(/\\(?:left|right)/g, "");
    if (/\\[a-zA-Z]/.test(plain)) return m;
    plain = plain.replace(/\s*([×÷=+±≤≥≠])\s*/g, " $1 ").replace(/\s{2,}/g, " ");
    const bare = plain.trim();
    if (money && /^\d[\d,]*(\.\d{1,2})?$/.test(bare)) return `${MONEY}${bare}`;
    // Keep the space the maths sat in ("$20 - $______" is "20 - ______").
    return inline !== undefined && /\s$/.test(inner) ? `${bare} ` : bare;
  });
  // A percent sign left escaped outside the maths ("______\%") is just a percent sign.
  return showMoney(out.split(/(\$[^$\n]*\$)/g).map((p, i) => (i % 2 ? p : p.replace(/\\%/g, "%"))).join("")).replace(/[ \t]{2,}/g, " ");
}

/** "Step 1: Find …" and "Part 2: …" in a step frame: the page numbers the steps already. */
export const stripStepLabel = (t: string) => String(t || "").replace(/^\s*(?:step|part)\s*\d+\s*[:.)\-–]\s*/i, "");

/** The parts of a text outside $…$, changed by `fn`; the maths is left as it is. Money (\$) is never maths. */
function outsideMath(text: string, fn: (plain: string) => string): string {
  return showMoney(hideMoney(text).split(/(\$\$[^$]+\$\$|\$[^$\n]+\$)/g).map((p, i) => (i % 2 ? p : fn(p))).join(""));
}

/**
 * Money written with a plain $ ("costs $18", "a $20 meal", "$20 − $2 = $______") becomes \$, so the page prints the
 * dollar sign instead of reading "$18 … $" as maths and losing both (Dec 3, 2026: "the regular price is 18"). A $ is
 * money when a number follows it and either no $ closes it, or what it would close holds words, ends in a space or a
 * sign, or runs into another amount ("$20 − $2"). Real maths like $0.8x$ or $x - 0.10x$ is left alone.
 */
export function protectMoney(text: string): string {
  const t = hideMoney(text);
  let out = "";
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c !== "$") { out += c; continue; }
    if (t[i + 1] === "$") { const end = t.indexOf("$$", i + 2); if (end > 0) { out += t.slice(i, end + 2); i = end + 1; continue; } }
    const j = t.indexOf("$", i + 1);
    const span = j > 0 ? t.slice(i + 1, j) : "";
    const startsAmount = /^\d/.test(t.slice(i + 1)) || /^_{2,}/.test(t.slice(i + 1));
    const money = startsAmount && !/\\[a-zA-Z%]/.test(span) && (j < 0 || span.includes("\n") || /[A-Za-z]{3,}/.test(span.replace(/\\[a-zA-Z]+/g, "")) || /[\s+\-−=×÷*/,]$/.test(span) || /^\d/.test(t.slice(j + 1)) || /^_{2,}/.test(t.slice(i + 1)));
    if (money) { out += MONEY; continue; }
    if (j > 0) { out += t.slice(i, j + 1); i = j; continue; }
    out += c;
  }
  return showMoney(out);
}

/** LaTeX written without its $ signs ("\frac{1}{2} cup", "3\times10=30") gets them, so it prints as maths. */
export function wrapBareLatex(text: string): string {
  return outsideMath(text, (plain) => plain.replace(/(?:[0-9.()+\-= ]*\\(?:d?frac\{[^{}]*\}\{[^{}]*\}|times|div|cdot|le|ge|ne|sqrt\{[^{}]*\}|pi)(?![a-zA-Z])[0-9.()+\-= ]*)+/g, (m) => {
    const lead = m.match(/^\s*/)?.[0] ?? "", tail = m.match(/\s*$/)?.[0] ?? "";
    const core = m.trim();
    return core ? `${lead}$${core}$${tail}` : m;
  }));
}

/** Plain fractions in maths ("3/4 cup", "2 1/3") as real stacked fractions. Dates (11/30/2026) and links are left alone. */
export function fractionsToMath(text: string): string {
  return outsideMath(text, (plain) => plain
    .replace(/(^|[^\d/.:])(\d{1,3}) (\d{1,2})\/(\d{1,2})(?![\d/])/g, (_m, pre, w, a, b) => `${pre}$${w}\\frac{${a}}{${b}}$`)
    .replace(/(^|[^\d/.:\w])(\d{1,3})\/(\d{1,3})(?![\d/])/g, (_m, pre, a, b) => `${pre}$\\frac{${a}}{${b}}$`));
}

/** A plain number, year or percent the AI put in maths ("December $2$, $2026$", "In $2018$") is just text again. */
export const unwrapPlainNumbers = (text: string) => String(text || "").replace(/(?<!\\)\$(\d[\d,]*(?:\.\d+)?\s*(?:\\?%)?)\$/g, (_m, n: string) => n.replace(/\\%/g, "%"));

/**
 * Words for a screen, on a paper worksheet (Dec 1, 2026: "(type here)", "Paste a sentence", "Highlight one choice"):
 * a blank to write on, copy, circle. And a note meant for the teacher ("(teacher: students may use highlighters)")
 * comes off the student's page.
 */
export function paperWords(text: string): string {
  return String(text || "")
    .replace(/\s*\((?:teacher|teachers|note to (?:the )?teacher|for (?:the )?teacher)\s*[:\-][^)]*\)/gi, "")
    .replace(/\((?:type|paste|write|enter|insert)\b[^)]*\bhere\)/gi, "__________")
    .replace(/\[(?:type|paste|write|enter|insert)\b[^\]]*\bhere\]/gi, "__________")
    .replace(/\b(Highlight|Click|Select|Tap)\s+(one|the|your|an?)\s+(choice|answer|option)\b/gi, (_m, _v, a, b) => `Circle ${a} ${b}`)
    .replace(/\bPaste\b/g, "Copy").replace(/\bpaste\b/g, "copy")
    .replace(/\bType\s+your\b/g, "Write your").replace(/\btype\s+your\b/g, "write your")
    .replace(/[ \t]{2,}/g, " ").trim();
}

/** "1. ", "2a. ", "(3) ", "Q4: " at the start of a question: the page numbers every question itself. */
const LEADING_NUMBER = /^\s*(?:(?:Q(?:uestion)?\s*)?\(?\d{1,2}[a-z]?[.):]|\(?[a-h][.)](?=\s+[A-Z$]))\s+/;
/** Labels meant for the teacher, not the student: "Practice A:", "Practice C (fading help):", "Review 2.", "Example d:". */
const TEACHER_LABEL = /^\s*(?:Practice|Review|Example|Problem|Exercise|Try it|Mixed review)\s*(?:[A-Z]|\d{1,2})?\s*(?:\(([^)]*)\))?\s*[:.\-–]\s*/i;
/** Words that tell the teacher how help fades, never for the student. */
const TEACHER_WORDS = /\s*\((?:fading help|less help|no help|harder|challenge|extension|scaffolded?|independent)\)\s*/gi;

/** A question's text, tidied: no number of its own, no teacher label (a hint in it is kept as a hint). */
export function cleanPrompt(prompt: string): string {
  let p = String(prompt || "");
  for (let i = 0; i < 3; i++) {
    const before = p;
    p = p.replace(LEADING_NUMBER, "");
    p = p.replace(TEACHER_LABEL, (_m, inside: string | undefined) => {
      const hint = (inside || "").split(/[,;]/).map((x) => x.trim()).find((x) => /^hint\b/i.test(x));
      return hint ? `(${hint.replace(/^hint\s*[:\-]?\s*/i, "Hint: ")}) ` : "";
    });
    if (p === before) break;
  }
  return p.replace(TEACHER_WORDS, " ").replace(/\s{2,}/g, " ").trim();
}

/** "A. 6x + 4" → "6x + 4": the page puts the letters on. */
export const cleanChoice = (c: string) => String(c || "").replace(/^\s*\(?[A-Fa-f][.):]\s+/, "").trim();

/** Choices written into the question ("…? A. 6x+4 B. 6x+12 C. … D. …", or one per line): where they start, and them. */
export function choicesInPrompt(prompt: string): { at: number; choices: string[] } | null {
  const re = /(?:^|\s|\n)\(?A[.)]\s+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(prompt))) {
    const rest = prompt.slice(m.index);
    const parts = rest.split(/(?:^|\s|\n)\(?([A-F])[.)]\s+/).slice(1);
    const letters: string[] = [], texts: string[] = [];
    for (let i = 0; i + 1 < parts.length; i += 2) { letters.push(parts[i]); texts.push(parts[i + 1].trim()); }
    if (letters.length >= 3 && letters.every((l, i) => l === "ABCDEF"[i])) return { at: m.index, choices: texts.map((t) => t.replace(/\s*\(?(?:choose|pick|circle)[^)]*\)?\.?$/i, "").trim()).filter(Boolean) };
  }
  return null;
}
/** The question with its written-in choices (and "Choose A–D" / "choose from:") taken out. */
function stripChoices(prompt: string, at: number): string {
  let p = prompt.slice(0, at);
  p = p.replace(/\s*\((?:choose|pick|circle)[^)]*\)\s*\.?\s*$/i, "");
  p = p.replace(/\s*(?:,?\s*(?:and|then)\s+)?(?:choose|pick|circle)\b[^.?!]*[:.]?\s*$/i, "");
  p = p.replace(/\s*(?:and|then)\s*$/i, "").trim();
  return /[A-Za-z0-9)$]$/.test(p) ? `${p}.` : p;
}

const isMathy = (ws: GenWorksheet) => /math|algebra|geometry|calculus|statistics|arithmetic/i.test(`${ws.subject || ""} ${ws.title}`) || ws.sections.some((s) => s.items.some((it) => /\$[^$]+\$/.test(it.prompt)));

function polishItem(it: WorksheetItem, mathy: boolean, supported = false): WorksheetItem {
  // A supported test is read by students who need it plain: arithmetic as text, money as money (flattenSimpleMath).
  const money = supported && MONEY_WORDS.test([it.prompt, it.hint, ...(it.steps || []), it.answerBox, it.answer].join(" "));
  const flat = (t: string) => (supported ? flattenSimpleMath(protectMoney(t), money) : t);
  const fix = (t: string) => unwrapPlainNumbers(mathy ? fractionsToMath(wrapBareLatex(protectMoney(flat(t)))) : wrapBareLatex(protectMoney(flat(t))));
  let prompt = fix(paperWords(cleanPrompt(it.prompt)));
  let choices = it.choices?.map((c) => fix(cleanChoice(c))).filter(Boolean);
  let kind = it.kind;
  const written = choicesInPrompt(prompt);
  if (written) {
    // Choices both in the question and as bubbles: keep the bubbles. Only in the question: they become the bubbles.
    if (!choices?.length && written.choices.length >= 3) { choices = written.choices.map((c) => fix(cleanChoice(c))); kind = "choice"; }
    prompt = stripChoices(prompt, written.at) || prompt;
  }
  const out: WorksheetItem = { ...it, prompt, answer: fix(it.answer) };
  if (it.hint) out.hint = fix(it.hint);
  if (it.steps) out.steps = it.steps.map((x) => fix(stripStepLabel(x)));
  if (supported && out.choices) out.choices = out.choices.map((c) => fix(c));
  if (it.answerBox) out.answerBox = protectMoney(it.answerBox);
  if (choices?.length) out.choices = choices; else delete out.choices;
  if (kind) out.kind = kind;
  // Lines and a big work box on the same question was a page of empty space: work box plus a short answer line.
  if (out.space && out.lines && out.lines > 2 && (out.kind === "work" || out.kind === "short" || !out.kind)) out.lines = 2;
  if (out.kind === "choice" && out.lines) delete out.lines;
  // A one-line answer with the blank already in the sentence: the blank is where it's written.
  if (out.kind === "short" && (out.lines || 0) <= 1 && /_{5,}/.test(out.prompt) && !out.space) { out.kind = "blank"; delete out.lines; }
  // Writing (not maths) gets lines to write on, not a box labeled "Show your work".
  if (!mathy && (out.kind === "work" || out.space) && out.kind !== "choice" && !out.visual) {
    const lines = Math.max(out.lines || 0, out.space === "large" ? 8 : out.space === "small" ? 3 : 5);
    delete out.space;
    out.kind = "short"; out.lines = lines;
  }
  return out;
}

function polishSection(s: WorksheetSection, mathy: boolean, supported = false): WorksheetSection {
  const fix = (t: string) => unwrapPlainNumbers(paperWords(mathy ? fractionsToMath(wrapBareLatex(protectMoney(t))) : wrapBareLatex(protectMoney(t))));
  const out: WorksheetSection = { ...s, heading: s.heading.replace(TEACHER_WORDS, " ").replace(/\s{2,}/g, " ").trim(), items: s.items.map((it) => polishItem(it, mathy, supported)) };
  if (s.directions) out.directions = fix(s.directions.replace(TEACHER_WORDS, " ").trim());
  if (s.passage) out.passage = unwrapPlainNumbers(mathy ? fractionsToMath(wrapBareLatex(protectMoney(s.passage))) : wrapBareLatex(protectMoney(s.passage)));
  return out;
}

/**
 * A worksheet cleaned so it reads like a real one: maths as maths everywhere, one number per question, no teacher
 * labels, choices once, no score line on a study guide or practice. Running it twice changes nothing.
 */
export function polishWorksheet(ws: GenWorksheet, kind?: PolishKind): GenWorksheet {
  const mathy = isMathy(ws);
  const out: GenWorksheet = { ...ws, title: unwrapPlainNumbers(ws.title).replace(/\$/g, ""), sections: ws.sections.map((s) => polishSection(s, mathy, !!ws.spacious)) };
  if (ws.instructions) {
    let inst = unwrapPlainNumbers(paperWords(mathy ? fractionsToMath(wrapBareLatex(protectMoney(ws.instructions))) : wrapBareLatex(protectMoney(ws.instructions))));
    // "There are no right or wrong answers" on a page with questions that have one isn't true.
    if (out.sections.some((x) => x.items.some((it) => it.kind === "choice" || it.kind === "truefalse"))) inst = inst.replace(/\s*There (?:are|is) no right or wrong answers?\.?/i, "").trim();
    out.instructions = inst;
  }
  if (ws.toolbox) out.toolbox = { ...ws.toolbox, facts: ws.toolbox.facts.map((f) => unwrapPlainNumbers(wrapBareLatex(protectMoney(ws.spacious ? flattenSimpleMath(protectMoney(f), false) : f)))) };
  if (ws.teacherNotes) {
    const m = (t: string) => unwrapPlainNumbers(wrapBareLatex(protectMoney(ws.spacious ? flattenSimpleMath(protectMoney(t)) : t)));
    const tn = ws.teacherNotes;
    out.teacherNotes = { ...tn, rows: tn.rows.map((r) => ({ ...r, original: m(r.original), modified: m(r.modified), answer: m(r.answer) })),
      ...(tn.summary ? { summary: m(tn.summary) } : {}), ...(tn.supports ? { supports: tn.supports.map(m) } : {}), ...(tn.scoring ? { scoring: m(tn.scoring) } : {}) };
  }
  if (kind === "studyGuide" || kind === "worksheet") out.score = false;
  return checkPercentAnswers(out).ws;
}

/** What only the AI can fix: each as a plain sentence it's told. Empty when the worksheet is ready. */
export function worksheetProblems(ws: GenWorksheet): string[] {
  const out: string[] = [];
  let n = 0;
  for (const s of ws.sections) for (const it of s.items) {
    n++;
    const p = it.prompt;
    if (/number line/i.test(p) && !it.visual) out.push(`Question ${n} asks about a number line but has no "visual". Add the picture: a "double-number-line" visual when it compares two amounts (percent and amount), otherwise a "number-line", with "" for each mark the student fills in, and the finished one in "keyVisual".`);
    if (/\b(table|graph|coordinate plane|bar graph|grid)\b/i.test(p) && /\b(use|complete|fill|plot|draw|read)\b/i.test(p) && !it.visual) out.push(`Question ${n} asks the student to use a table or graph that isn't there. Add the "visual".`);
    if (it.kind === "choice" && (!it.choices || it.choices.length < 2)) out.push(`Question ${n} is multiple choice but has no "choices". Put the choices in "choices" (not in the prompt).`);
    if (!String(it.answer || "").trim()) out.push(`Question ${n} has no "answer" for the answer key.`);
    if (/\\(?:frac|times|div|sqrt)/.test(p.replace(/\$[^$]*\$/g, ""))) out.push(`Question ${n} has maths outside $ signs. Every bit of maths goes between $ signs.`);
    if (/\(\s*\)|_{3,}\s*(?:cup|cups|ounces|inches)/i.test(p) && /\bneeds\b|\buses\b/i.test(p) && !/\$/.test(p)) out.push(`Question ${n} is missing its numbers. Write the numbers into the question.`);
  }
  // A supported test: the help goes in the hint and steps, never as a worked example glued to the question.
  if (ws.spacious) {
    let k = 0;
    for (const s of ws.sections) for (const it of s.items) {
      k++;
      if (/\bworked example\b|\bexample\s*:/i.test(it.prompt)) out.push(`Question ${k} has a worked example in its prompt. Take it out: the prompt is only the problem; the help goes in "hint" and "steps".`);
      if (!it.hint && !it.steps?.length) out.push(`Question ${k} has no "hint" and no "steps". Give it a hint and 2 to 4 fill-in steps.`);
    }
  }
  const seen = new Map<string, number>();
  n = 0;
  for (const s of ws.sections) for (const it of s.items) { n++; const k = it.prompt.replace(/\s+/g, " ").trim().toLowerCase(); if (k.length > 20 && seen.has(k)) out.push(`Question ${n} repeats question ${seen.get(k)}. Write a different one.`); else seen.set(k, n); }
  return out.slice(0, 20);
}

// ── Answers that can be worked out ────────────────────────────────────────────

const plainNum = (t: string) => {
  const m = String(t).replace(/\$|\\,|,/g, "").match(/-?\d+(?:\.\d+)?/g);
  return m ? Number(m[m.length - 1]) : NaN;
};
const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.011, Math.abs(b) * 0.002);
const nice = (x: number) => (Number.isInteger(x) ? String(x) : String(Math.round(x * 100) / 100));

/** The one number a percent question's answer must be, when the question is one of the plain kinds. */
export function percentAnswer(prompt: string): number | null {
  const p = prompt.replace(/\$/g, "").replace(/,/g, "");
  let m = /what\s+is\s+(\d+(?:\.\d+)?)\s*(?:%|\\%|percent)\s+of\s+(\d+(?:\.\d+)?)/i.exec(p);
  if (m) return (Number(m[1]) / 100) * Number(m[2]);
  m = /(\d+(?:\.\d+)?)\s+is\s+(\d+(?:\.\d+)?)\s*(?:%|\\%|percent)\s+of\s+what(?:\s+number)?/i.exec(p);
  if (m && Number(m[2]) > 0) return Number(m[1]) / (Number(m[2]) / 100);
  m = /(\d+(?:\.\d+)?)\s+is\s+what\s+(?:percent|percentage)\s+of\s+(\d+(?:\.\d+)?)/i.exec(p);
  if (m && Number(m[2]) > 0) return (Number(m[1]) / Number(m[2])) * 100;
  return null;
}

/** Percent questions with a wrong number on the key get the right one (the steps the AI wrote stay, the result is fixed). */
export function checkPercentAnswers(ws: GenWorksheet): { ws: GenWorksheet; fixed: number } {
  let fixed = 0;
  const sections = ws.sections.map((s) => ({ ...s, items: s.items.map((it) => {
    if (it.kind === "choice") return it;
    const want = percentAnswer(it.prompt);
    if (want === null || !Number.isFinite(want)) return it;
    const got = plainNum(it.answer);
    if (Number.isFinite(got) && near(got, want)) return it;
    fixed++;
    const isPct = /what\s+(?:percent|percentage)/i.test(it.prompt);
    return { ...it, answer: `${nice(want)}${isPct ? "%" : ""}` };
  }) }));
  return { ws: fixed ? { ...ws, sections } : ws, fixed };
}

// ── A teacher's page that was to be kept ─────────────────────────────────────
// Dec 1, 2026: a teacher uploaded their worksheet to have it changed, and got a whole new story, with questions and
// the article left out. When the page is to be kept, these checks say what's missing, and the AI puts it back.

const normWords = (t: string) => t.toLowerCase().replace(/\$[^$]*\$/g, " ").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
/** The questions on the original: its numbers ("1.", "2)", "Question 3"), counted once each. */
export function originalQuestionCount(text: string): number {
  const nums = new Set<number>();
  for (const m of String(text).matchAll(/(?:^|\n)\s*(?:Question\s+)?(\d{1,2})[.)]\s+\S/gi)) nums.add(Number(m[1]));
  // Numbered 1, 2, 3…: the count is how far the run goes.
  let n = 0;
  while (nums.has(n + 1)) n++;
  return n;
}
/** The names in the original (people and places that come up at least twice): a retelling keeps them. */
function namesIn(text: string): string[] {
  const counts = new Map<string, number>();
  const skip = new Set(["The", "A", "An", "In", "On", "At", "And", "But", "Then", "When", "What", "Who", "Why", "How", "Read", "Write", "Use", "Answer", "Question", "Directions", "Name", "Date", "Class", "I", "It", "They", "He", "She", "We", "You", "This", "That", "Highlight", "Circle", "Copy"]);
  for (const m of String(text).matchAll(/\b([A-Z][a-z]{2,})\b/g)) if (!skip.has(m[1])) counts.set(m[1], (counts.get(m[1]) || 0) + 1);
  return [...counts.entries()].filter(([, n]) => n >= 2).map(([w]) => w).slice(0, 20);
}

/** What's missing from a kept page: questions, the passage, the people and places in it. Empty when it's all there. */
export function keptProblems(original: string, ws: GenWorksheet, easierReading = false): string[] {
  const out: string[] = [];
  const items = ws.sections.reduce((n, s) => n + s.items.length, 0);
  const want = originalQuestionCount(original);
  if (want >= 2 && items < want) out.push(`The teacher's page has ${want} numbered questions and yours has ${items}. Put back every question from their page, in the same order. Do not drop or merge any.`);
  const made = normWords(ws.sections.map((s) => [s.passage || "", s.directions || "", ...s.items.map((it) => it.prompt)].join(" ")).join(" "));
  const names = namesIn(original);
  if (names.length >= 2) {
    const kept = names.filter((n) => made.includes(n.toLowerCase()));
    if (kept.length / names.length < 0.7) out.push(`You changed the reading. Keep the teacher's own passage and article: the same people and places (${names.slice(0, 8).join(", ")}), the same events, in the same order. Never write a new story.`);
  }
  if (!easierReading) {
    const sentences = String(original).split(/(?<=[.!?]["”']?)\s+/).map(normWords).filter((x) => x.split(" ").length >= 9);
    if (sentences.length >= 5) {
      const found = sentences.filter((x) => made.includes(x.split(" ").slice(0, 7).join(" "))).length;
      if (found / sentences.length < 0.5) out.push("You rewrote the teacher's reading. Copy their passage and article word for word; only change what they asked.");
    }
  }
  return out;
}
