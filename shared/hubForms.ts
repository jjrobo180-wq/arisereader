// Arise Quizzes → Forms & surveys (Dec 2, 2026): a form anyone fills in from a private link, with no account, and the
// answers come back to the person who made it. The Academic Recovery Advisory referral (shared/recoveryReferrals.ts) was
// the first one; this lets a teacher or parent make others like it: referrals, sign-ups, check-ins, feedback.
// The server is server/hubForms.ts; the builder is client/src/components/HubForms.tsx; the page people fill in is
// client/src/pages/FillForm.tsx (/f/<token>).

// Arise Forms (Dec 20, 2026, client/src/components/forms/FormsApp.tsx) is the full forms app on the same forms: more
// kinds of question (dropdown, rating, 0–10 scale, number, email, phone, yes/no, a text block), logic that jumps to
// another question or the end from an answer, a look, one question at a time, a thank-you screen, a closing date, a
// limit and a notification for each answer (form.settings). Arise Quizzes' builder keeps its five kinds, and saving
// there keeps a form's settings.
export type FormQuestionKind = "short" | "long" | "choice" | "checks" | "date" | "dropdown" | "rating" | "scale" | "number" | "email" | "phone" | "yesno" | "statement";
export type FormOption = { label: string; detail: string };
/** A jump: when the answer is `when`, go to question `to` (or "end"). */
export type FormJump = { when: string; to: string };
export type FormQuestion = {
  id: string; kind: FormQuestionKind; label: string; hint: string; required: boolean; options: FormOption[];
  /** The 0–10 scale's words at each end. */
  low?: string; high?: string;
  /** Logic: jumps from a pick-one, dropdown or yes/no answer, and where to go after this question otherwise ("" = the next one, "end"). */
  jumps?: FormJump[]; next?: string;
};
export type FormTheme = "violet" | "ocean" | "forest" | "sunset" | "rose" | "midnight" | "paper" | "mono";
export type FormSettings = {
  theme: FormTheme;
  /** "one": one question at a time, like Typeform. "all": every question on one page. */
  mode: "one" | "all";
  thanksTitle: string; thanksText: string;
  /** Stops taking answers after this day (YYYY-MM-DD), or "". */
  closesOn: string;
  /** Stops after this many answers (0: no limit). */
  limit: number;
  /** A notification to the maker for each answer. */
  notify: boolean;
  button: string;
};
export type FormAnswer = string | string[];
export type FormResponse = { id: string; at: string; answers: Record<string, FormAnswer>; status: "new" | "done" };
export type HubForm = {
  id: string;
  token: string;
  title: string;
  /** What people read at the top. Blank lines make paragraphs. */
  intro: string;
  questions: FormQuestion[];
  /** Whether the link takes answers right now. */
  open: boolean;
  /** A pick-one question to sort and filter answers by (e.g. how much a student needs help, highest first). */
  sortBy: string;
  createdAt: string;
  responses: FormResponse[];
  settings?: FormSettings;
};

/** The kinds Arise Quizzes' builder offers. */
export const FORM_KIND_LABEL: Partial<Record<FormQuestionKind, string>> = {
  short: "Short answer", long: "Paragraph", choice: "Pick one", checks: "Pick any", date: "Date",
};
/** Every kind, for Arise Forms. */
export const ALL_KIND_LABEL: Record<FormQuestionKind, string> = {
  short: "Short answer", long: "Paragraph", choice: "Multiple choice", checks: "Checkboxes", dropdown: "Dropdown", yesno: "Yes or no",
  rating: "Star rating", scale: "Scale 0–10", number: "Number", email: "Email", phone: "Phone", date: "Date", statement: "Text block",
};
export const FORM_THEMES: Record<FormTheme, { name: string; bg: string; card: string; text: string; sub: string; accent: string; onAccent: string; font: string }> = {
  violet: { name: "Violet", bg: "#f4f1fb", card: "#ffffff", text: "#1d1533", sub: "#5b5475", accent: "#6d28d9", onAccent: "#ffffff", font: "inherit" },
  ocean: { name: "Ocean", bg: "#e8f4fb", card: "#ffffff", text: "#0c2a3d", sub: "#45627a", accent: "#0369a1", onAccent: "#ffffff", font: "inherit" },
  forest: { name: "Forest", bg: "#eef5ee", card: "#ffffff", text: "#14301c", sub: "#4c6a54", accent: "#15803d", onAccent: "#ffffff", font: "inherit" },
  sunset: { name: "Sunset", bg: "#fff3e8", card: "#ffffff", text: "#3b1c0a", sub: "#7a5236", accent: "#c2410c", onAccent: "#ffffff", font: "inherit" },
  rose: { name: "Rose", bg: "#fdf0f4", card: "#ffffff", text: "#3a0f20", sub: "#7d4a5d", accent: "#be185d", onAccent: "#ffffff", font: "inherit" },
  midnight: { name: "Midnight", bg: "#0f1629", card: "#18213a", text: "#eef2ff", sub: "#aab4d4", accent: "#818cf8", onAccent: "#0f1629", font: "inherit" },
  paper: { name: "Paper", bg: "#f6f1e7", card: "#fffdf8", text: "#2b2418", sub: "#6b604c", accent: "#7c5c2e", onAccent: "#ffffff", font: "Georgia, 'Times New Roman', serif" },
  mono: { name: "Black & white", bg: "#ffffff", card: "#ffffff", text: "#111111", sub: "#555555", accent: "#111111", onAccent: "#ffffff", font: "inherit" },
};
export const defaultSettings = (): FormSettings => ({ theme: "violet", mode: "all", thanksTitle: "Thank you!", thanksText: "Your answers were sent.", closesOn: "", limit: 0, notify: false, button: "Send" });
export const FORM_LIMITS = { forms: 40, questions: 30, options: 12, title: 120, intro: 2000, label: 200, hint: 300, option: 120, detail: 240, short: 300, long: 3000, responses: 500 } as const;
export const FORM_TOKEN = /^[a-f0-9]{32}$/;

const line = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const para = (v: unknown, max: number) => String(v ?? "").replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
const isKind = (k: unknown): k is FormQuestionKind => typeof k === "string" && k in ALL_KIND_LABEL;
export const hasOptions = (k: FormQuestionKind) => k === "choice" || k === "checks" || k === "dropdown";
/** Kinds whose answer can make the form jump. */
export const canJump = (k: FormQuestionKind) => k === "choice" || k === "dropdown" || k === "yesno";
const JUMP_TO = /^(end|[a-zA-Z0-9_-]{1,24})$/;

export function cleanQuestion(raw: any, i: number): FormQuestion | null {
  const kind: FormQuestionKind = isKind(raw?.kind) ? raw.kind : "short";
  const label = line(raw?.label, FORM_LIMITS.label);
  if (!label) return null;
  const options = hasOptions(kind)
    ? (Array.isArray(raw?.options) ? raw.options : []).map((o: any) => ({ label: line(typeof o === "string" ? o : o?.label, FORM_LIMITS.option), detail: line(o?.detail, FORM_LIMITS.detail) }))
      .filter((o: FormOption) => o.label).slice(0, FORM_LIMITS.options)
    : [];
  if (hasOptions(kind) && options.length < 2) return null;
  const id = line(raw?.id, 24).replace(/[^a-zA-Z0-9_-]/g, "") || `q${i + 1}`;
  const out: FormQuestion = { id, kind, label, hint: line(raw?.hint, FORM_LIMITS.hint), required: kind === "statement" ? false : !!raw?.required, options };
  if (kind === "scale") { out.low = line(raw?.low, 60); out.high = line(raw?.high, 60); }
  const whens = kind === "yesno" ? ["Yes", "No"] : options.map((o) => o.label);
  const jumps = canJump(kind) ? (Array.isArray(raw?.jumps) ? raw.jumps : []).map((j: any) => ({ when: line(j?.when, FORM_LIMITS.option), to: line(j?.to, 24) }))
    .filter((j: FormJump) => whens.includes(j.when) && JUMP_TO.test(j.to)).slice(0, FORM_LIMITS.options) : [];
  if (jumps.length) out.jumps = jumps;
  const next = line(raw?.next, 24);
  if (next && JUMP_TO.test(next)) out.next = next;
  return out;
}

export function cleanSettings(raw: any): FormSettings {
  const d = defaultSettings();
  if (!raw || typeof raw !== "object") return d;
  return {
    theme: raw.theme in FORM_THEMES ? raw.theme : d.theme, mode: raw.mode === "one" ? "one" : "all",
    thanksTitle: line(raw.thanksTitle, 120) || d.thanksTitle, thanksText: para(raw.thanksText, 1000),
    closesOn: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.closesOn ?? "")) ? String(raw.closesOn) : "",
    limit: Math.max(0, Math.min(FORM_LIMITS.responses, Math.floor(Number(raw.limit) || 0))), notify: !!raw.notify, button: line(raw.button, 30) || d.button,
  };
}

/** The questions someone sees, in order, given their answers so far: jumps followed, the end where logic says. */
export function formPath(questions: FormQuestion[], answers: Record<string, FormAnswer>): FormQuestion[] {
  const at = new Map(questions.map((q, i) => [q.id, i]));
  const out: FormQuestion[] = []; const seen = new Set<string>();
  let i = 0;
  while (i >= 0 && i < questions.length && !seen.has(questions[i].id)) {
    const q = questions[i]; out.push(q); seen.add(q.id);
    const a = answers[q.id];
    const jump = typeof a === "string" ? q.jumps?.find((j) => j.when === a) : undefined;
    const to = jump?.to ?? q.next ?? "";
    if (to === "end") break;
    // A jump only goes forward, so a form can't loop.
    const t = to ? at.get(to) : undefined;
    i = t !== undefined && t > i ? t : i + 1;
  }
  return out;
}

/** Why the form isn't taking answers, or "". */
export function formClosed(form: Pick<HubForm, "open" | "settings" | "responses">, today: string): string {
  if (!form.open) return "This form isn't taking answers right now.";
  const s = cleanSettings(form.settings);
  if (s.closesOn && today > s.closesOn) return "This form closed. Thanks for your interest.";
  if (s.limit && form.responses.length >= s.limit) return "This form has all the answers it needs. Thanks!";
  return "";
}

/** The parts of a form its maker edits, cleaned. Questions with no label, or a pick question with fewer than 2 choices, are dropped. */
export function cleanFormDraft(raw: any): Pick<HubForm, "title" | "intro" | "questions" | "open" | "sortBy"> & { settings?: FormSettings } {
  const seen = new Set<string>();
  const questions: FormQuestion[] = [];
  for (const [i, q] of (Array.isArray(raw?.questions) ? raw.questions : []).entries()) {
    const c = cleanQuestion(q, i);
    if (!c) continue;
    while (seen.has(c.id)) c.id = `${c.id}x`;
    seen.add(c.id);
    questions.push(c);
    if (questions.length >= FORM_LIMITS.questions) break;
  }
  const sortBy = questions.some((q) => q.id === raw?.sortBy && (q.kind === "choice" || q.kind === "dropdown")) ? String(raw.sortBy) : "";
  // A jump to a question that's gone goes nowhere.
  for (const q of questions) {
    if (q.jumps) { q.jumps = q.jumps.filter((j) => j.to === "end" || seen.has(j.to)); if (!q.jumps.length) delete q.jumps; }
    if (q.next && q.next !== "end" && !seen.has(q.next)) delete q.next;
  }
  return { title: line(raw?.title, FORM_LIMITS.title) || "Untitled form", intro: para(raw?.intro, FORM_LIMITS.intro), questions, open: raw?.open !== false, sortBy, ...(raw?.settings ? { settings: cleanSettings(raw.settings) } : {}) };
}

/** Answers from the public page, checked against the form. Returns the cleaned answers, or the first problem. */
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
/** One answer, checked against its question: "" when it isn't a real answer. */
export function cleanOneAnswer(q: FormQuestion, v: unknown): FormAnswer {
  if (q.kind === "checks") return (Array.isArray(v) ? v : []).map((x) => line(x, FORM_LIMITS.option)).filter((x) => q.options.some((o) => o.label === x));
  if (q.kind === "choice" || q.kind === "dropdown") return q.options.some((o) => o.label === v) ? String(v) : "";
  if (q.kind === "yesno") return v === "Yes" || v === "No" ? v : "";
  if (q.kind === "date") return /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? "")) ? String(v) : "";
  if (q.kind === "rating") { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 5 ? String(n) : ""; }
  if (q.kind === "scale") { const n = Number(v); return v !== "" && v != null && Number.isInteger(n) && n >= 0 && n <= 10 ? String(n) : ""; }
  if (q.kind === "number") { const t = line(v, 30).replace(/,/g, ""); return t && Number.isFinite(Number(t)) ? t : ""; }
  if (q.kind === "email") { const t = line(v, 254).toLowerCase(); return EMAIL.test(t) ? t : ""; }
  if (q.kind === "phone") { const t = line(v, 40); return t.replace(/\D/g, "").length >= 7 ? t : ""; }
  if (q.kind === "statement") return "";
  return q.kind === "long" ? para(v, FORM_LIMITS.long) : line(v, FORM_LIMITS.short);
}
const WRONG: Partial<Record<FormQuestionKind, string>> = { email: "Please check the email address for", phone: "Please check the phone number for", number: "Please type a number for" };

export function cleanAnswers(form: Pick<HubForm, "questions">, raw: any): { answers: Record<string, FormAnswer> } | { error: string } {
  const answers: Record<string, FormAnswer> = {};
  // Only the questions this person was shown count: logic may have skipped some.
  const rawAnswers: Record<string, FormAnswer> = {};
  for (const q of form.questions) { const a = cleanOneAnswer(q, raw?.[q.id]); if (Array.isArray(a) ? a.length : a) rawAnswers[q.id] = a; }
  for (const q of formPath(form.questions, rawAnswers)) {
    if (q.kind === "statement") continue;
    const v = raw?.[q.id];
    const a = cleanOneAnswer(q, v);
    const empty = Array.isArray(a) ? !a.length : !a;
    const typed = typeof v === "string" && v.trim() !== "";
    if (empty && typed && WRONG[q.kind]) return { error: `${WRONG[q.kind]}: ${q.label}` };
    if (q.required && empty) return { error: `Please answer: ${q.label}` };
    if (!empty) answers[q.id] = a;
  }
  if (!Object.keys(answers).length) return { error: "Please answer at least one question." };
  return { answers };
}

/** Where a pick-one answer sits in its question's list (0 = first). Used to sort by it: the first choice first. */
const rank = (form: HubForm, r: FormResponse) => {
  const q = form.questions.find((x) => x.id === form.sortBy);
  const i = q ? q.options.findIndex((o) => o.label === r.answers[q.id]) : -1;
  return i < 0 ? 999 : i;
};
/** Answers to show: open ones before done; by the sort question's order when it has one, else newest first. */
export function sortResponses(form: HubForm): FormResponse[] {
  return [...form.responses].sort((a, b) => Number(a.status === "done") - Number(b.status === "done")
    || (form.sortBy ? rank(form, a) - rank(form, b) || a.at.localeCompare(b.at) : b.at.localeCompare(a.at)));
}

export const answerText = (a: FormAnswer | undefined) => (Array.isArray(a) ? a.join(", ") : a ?? "");

const csvCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
/** The answers as spreadsheet text (comma separated, quoted), one row per person. */
export function responsesCsv(form: HubForm): string {
  const head = ["Sent", "Status", ...form.questions.map((q) => q.label)];
  return [head, ...sortResponses(form).map((r) => [r.at, r.status === "done" ? "Done" : "New", ...form.questions.map((q) => answerText(r.answers[q.id]))])]
    .map((row) => row.map(csvCell).join(",")).join("\n");
}

/** Starting points in the builder. Each is only a start: every question can be changed. */
export type FormTemplate = { id: string; name: string; blurb: string; draft: Pick<HubForm, "title" | "intro" | "questions" | "open" | "sortBy"> };
const q = (id: string, kind: FormQuestionKind, label: string, o: Partial<FormQuestion> = {}): FormQuestion => ({ id, kind, label, hint: "", required: false, options: [], ...o });
const opts = (...xs: (string | [string, string])[]): FormOption[] => xs.map((x) => (Array.isArray(x) ? { label: x[0], detail: x[1] } : { label: x, detail: "" }));

export const FORM_TEMPLATES: FormTemplate[] = [
  { id: "blank", name: "Blank form", blurb: "Start from nothing and add your own questions.", draft: { title: "", intro: "", questions: [q("q1", "short", "Your name", { required: true })], open: true, sortBy: "" } },
  {
    id: "referral", name: "Student referral", blurb: "Like the Academic Recovery Advisory form: teachers recommend students and rate how much they need it.",
    draft: {
      title: "Student referral", sortBy: "need", open: true,
      intro: "Thank you for recommending a student. I will do my best to accommodate every student, and I will schedule them by need, starting with the highest.",
      questions: [
        q("teacher", "short", "Your name", { required: true }),
        q("student", "short", "Student's full name", { required: true }),
        q("grade", "short", "Grade level"),
        q("work", "long", "Your class and the missing work", { required: true, hint: "Example: Period 3 Science, Lab 4 and Unit 2 quiz." }),
        q("need", "choice", "How much does this student need it?", { required: true, options: opts(["3: Highest need", "The majority of the student's grades are failing."], ["2: Moderate need", "Failing one or two classes, or many missing assignments."], ["1: Some need", "Passing, with a few missing assignments."]) }),
        q("notes", "long", "Anything else I should know?"),
      ],
    },
  },
  {
    id: "signup", name: "Sign-up", blurb: "People pick a time or a slot and leave their contact details.",
    draft: { title: "Sign-up", intro: "Pick what works for you. I'll confirm by email.", sortBy: "", open: true, questions: [
      q("name", "short", "Your name", { required: true }), q("email", "short", "Email or phone", { required: true }),
      q("when", "choice", "Which works for you?", { required: true, options: opts("Monday", "Tuesday", "Wednesday", "Thursday", "Friday") }), q("notes", "long", "Anything else?"),
    ] },
  },
  {
    id: "feedback", name: "Feedback survey", blurb: "A quick rating plus what went well and what to change.",
    draft: { title: "Feedback", intro: "Your answers help make this better. It takes a minute.", sortBy: "", open: true, questions: [
      q("rate", "choice", "How did it go?", { required: true, options: opts("Great", "Good", "Okay", "Not good") }),
      q("well", "long", "What went well?"), q("change", "long", "What should change?"),
    ] },
  },
  {
    id: "checkin", name: "Student check-in", blurb: "How students feel today and whether they need help.",
    draft: { title: "Daily check-in", intro: "Answer honestly. Only your teacher sees this.", sortBy: "help", open: true, questions: [
      q("name", "short", "Your name", { required: true }),
      q("feel", "choice", "How are you feeling today?", { required: true, options: opts("Great", "Okay", "Not great", "Bad") }),
      q("help", "choice", "Do you need help with anything?", { required: true, options: opts("Yes, please talk to me today", "Maybe later", "No, I'm good") }),
      q("more", "long", "Anything you want me to know?"),
    ] },
  },
];

// ─── Arise Forms: results and starting points ───────────────────────────────
export type QuestionStats =
  | { kind: "counts"; total: number; counts: { label: string; count: number }[] }
  | { kind: "numbers"; total: number; average: number; min: number; max: number; counts: { label: string; count: number }[]; nps?: number }
  | { kind: "text"; total: number; recent: string[] };

/** A summary of one question's answers: counts for choices, the average for ratings, scales and numbers (and the Net
 *  Promoter Score for a 0–10 scale), the latest words for text. */
export function questionStats(form: Pick<HubForm, "responses">, q: FormQuestion): QuestionStats {
  const got = form.responses.map((r) => r.answers[q.id]).filter((a) => (Array.isArray(a) ? a.length : !!a)) as FormAnswer[];
  if (q.kind === "choice" || q.kind === "checks" || q.kind === "dropdown" || q.kind === "yesno") {
    const labels = q.kind === "yesno" ? ["Yes", "No"] : q.options.map((o) => o.label);
    const counts = labels.map((label) => ({ label, count: got.filter((a) => (Array.isArray(a) ? a.includes(label) : a === label)).length }));
    return { kind: "counts", total: got.length, counts };
  }
  if (q.kind === "rating" || q.kind === "scale" || q.kind === "number") {
    const nums = got.map((a) => Number(a)).filter(Number.isFinite);
    const average = nums.length ? Math.round((nums.reduce((t, n) => t + n, 0) / nums.length) * 10) / 10 : 0;
    const range = q.kind === "rating" ? [1, 2, 3, 4, 5] : q.kind === "scale" ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] : [];
    const out: QuestionStats = { kind: "numbers", total: nums.length, average, min: nums.length ? Math.min(...nums) : 0, max: nums.length ? Math.max(...nums) : 0, counts: range.map((n) => ({ label: String(n), count: nums.filter((x) => x === n).length })) };
    if (q.kind === "scale" && nums.length) out.nps = Math.round(((nums.filter((n) => n >= 9).length - nums.filter((n) => n <= 6).length) / nums.length) * 100);
    return out;
  }
  return { kind: "text", total: got.length, recent: [...got].reverse().slice(0, 20).map((a) => answerText(a)) };
}

/** Answers per day for the last `days` days (oldest first). */
export function responsesByDay(form: Pick<HubForm, "responses">, days = 14, today = new Date().toISOString().slice(0, 10)): { day: string; count: number }[] {
  const out: { day: string; count: number }[] = [];
  const d0 = new Date(`${today}T12:00:00Z`);
  for (let i = days - 1; i >= 0; i--) { const d = new Date(d0); d.setUTCDate(d.getUTCDate() - i); out.push({ day: d.toISOString().slice(0, 10), count: 0 }); }
  const at = new Map(out.map((x) => [x.day, x]));
  for (const r of form.responses) { const x = at.get(r.at.slice(0, 10)); if (x) x.count++; }
  return out;
}

const pq = (id: string, kind: FormQuestionKind, label: string, o: Partial<FormQuestion> = {}): FormQuestion => ({ id, kind, label, hint: "", required: false, options: [], ...o });
const set = (o: Partial<FormSettings>): FormSettings => ({ ...defaultSettings(), mode: "one", notify: true, ...o });
/** Arise Forms' starting points (Arise Quizzes keeps FORM_TEMPLATES). */
export const FORMS_APP_TEMPLATES: (FormTemplate & { draft: FormTemplate["draft"] & { settings: FormSettings } })[] = [
  { id: "blank", name: "Blank form", blurb: "Start from nothing.", draft: { title: "", intro: "", sortBy: "", open: true, settings: set({}), questions: [pq("q1", "short", "What's your name?", { required: true })] } },
  { id: "contact", name: "Contact form", blurb: "Name, email and a message, for a website or a flyer.", draft: { title: "Get in touch", intro: "Send a message and I'll get back to you.", sortBy: "", open: true, settings: set({ theme: "ocean", thanksText: "Thanks! I'll reply soon." }), questions: [
    pq("name", "short", "What's your name?", { required: true }), pq("email", "email", "Your email", { required: true }), pq("phone", "phone", "Phone (optional)"),
    pq("topic", "dropdown", "What's it about?", { options: opts("A question", "Booking", "Feedback", "Something else") }), pq("message", "long", "Your message", { required: true }),
  ] } },
  { id: "rsvp", name: "Event RSVP", blurb: "Who's coming, how many, and food needs.", draft: { title: "You're invited!", intro: "Please let us know if you can make it.", sortBy: "", open: true, settings: set({ theme: "rose", thanksTitle: "Got it!", thanksText: "Thanks for letting us know." }), questions: [
    pq("name", "short", "Your name", { required: true }), pq("coming", "yesno", "Can you come?", { required: true, jumps: [{ when: "No", to: "note" }] }),
    pq("guests", "number", "How many people, including you?", { required: true }), pq("food", "checks", "Any food needs?", { options: opts("Vegetarian", "Vegan", "Gluten-free", "Nut allergy", "None") }),
    pq("note", "long", "A note for the host"),
  ] } },
  { id: "nps", name: "Customer feedback", blurb: "A 0–10 score (Net Promoter Score) and why.", draft: { title: "How did we do?", intro: "Two quick questions. Thank you!", sortBy: "", open: true, settings: set({ theme: "forest" }), questions: [
    pq("score", "scale", "How likely are you to recommend us to a friend?", { required: true, low: "Not likely", high: "Very likely" }),
    pq("stars", "rating", "How would you rate your last visit?"), pq("why", "long", "What's the main reason for your score?"), pq("email", "email", "Your email, if you'd like a reply"),
  ] } },
  { id: "order", name: "Order form", blurb: "What they want, how many, and how to reach them.", draft: { title: "Place an order", intro: "Pick what you'd like. We'll confirm by email.", sortBy: "", open: true, settings: set({ theme: "sunset", thanksText: "Thanks for your order! We'll be in touch to confirm." }), questions: [
    pq("item", "choice", "What would you like?", { required: true, options: opts("Small box", "Medium box", "Large box") }), pq("qty", "number", "How many?", { required: true }),
    pq("pickup", "choice", "Pickup or delivery?", { required: true, options: opts("Pickup", "Delivery"), jumps: [{ when: "Pickup", to: "name" }] }), pq("address", "long", "Delivery address", { required: true }),
    pq("name", "short", "Your name", { required: true }), pq("email", "email", "Your email", { required: true }), pq("phone", "phone", "Phone"),
  ] } },
  { id: "apply", name: "Application", blurb: "Jobs, volunteers or a program: details and why them.", draft: { title: "Apply", intro: "Thanks for your interest. This takes about 5 minutes.", sortBy: "", open: true, settings: set({ theme: "midnight" }), questions: [
    pq("name", "short", "Full name", { required: true }), pq("email", "email", "Email", { required: true }), pq("phone", "phone", "Phone", { required: true }),
    pq("role", "dropdown", "Which role?", { required: true, options: opts("Volunteer", "Part-time", "Full-time") }), pq("start", "date", "When could you start?"),
    pq("why", "long", "Why are you a good fit?", { required: true }), pq("link", "short", "A link to your résumé or portfolio (optional)"),
  ] } },
  { id: "class-feedback", name: "Class feedback", blurb: "Students rate the unit and say what helped.", draft: { title: "Unit feedback", intro: "Your honest answers help me teach better. No names needed.", sortBy: "", open: true, settings: set({ theme: "violet" }), questions: [
    pq("stars", "rating", "How much did you enjoy this unit?", { required: true }), pq("clear", "scale", "How well do you understand it now?", { required: true, low: "Lost", high: "I could teach it" }),
    pq("helped", "checks", "What helped you learn?", { options: opts("Notes", "Videos", "Group work", "Practice problems", "Games") }), pq("change", "long", "One thing I should change"),
  ] } },
  { id: "signup-sheet", name: "Volunteer sign-up", blurb: "People pick a slot and leave their details.", draft: { title: "Volunteer sign-up", intro: "Thank you for helping out! Pick what works for you.", sortBy: "slot", open: true, settings: set({ theme: "paper" }), questions: [
    pq("name", "short", "Your name", { required: true }), pq("email", "email", "Email", { required: true }),
    pq("slot", "choice", "Which slot?", { required: true, options: opts("Setup (8–10am)", "Morning (10am–12pm)", "Afternoon (12–2pm)", "Cleanup (2–4pm)") }), pq("notes", "long", "Anything else?"),
  ] } },
];
