// Arise Quizzes → Forms & surveys (Dec 2, 2026): a form anyone fills in from a private link, with no account, and the
// answers come back to the person who made it. The Academic Recovery Advisory referral (shared/recoveryReferrals.ts) was
// the first one; this lets a teacher or parent make others like it: referrals, sign-ups, check-ins, feedback.
// The server is server/hubForms.ts; the builder is client/src/components/HubForms.tsx; the page people fill in is
// client/src/pages/FillForm.tsx (/f/<token>).

export type FormQuestionKind = "short" | "long" | "choice" | "checks" | "date";
export type FormOption = { label: string; detail: string };
export type FormQuestion = { id: string; kind: FormQuestionKind; label: string; hint: string; required: boolean; options: FormOption[] };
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
};

export const FORM_KIND_LABEL: Record<FormQuestionKind, string> = {
  short: "Short answer", long: "Paragraph", choice: "Pick one", checks: "Pick any", date: "Date",
};
export const FORM_LIMITS = { forms: 40, questions: 30, options: 12, title: 120, intro: 2000, label: 200, hint: 300, option: 120, detail: 240, short: 300, long: 3000, responses: 500 } as const;
export const FORM_TOKEN = /^[a-f0-9]{32}$/;

const line = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const para = (v: unknown, max: number) => String(v ?? "").replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
const isKind = (k: unknown): k is FormQuestionKind => typeof k === "string" && k in FORM_KIND_LABEL;
const hasOptions = (k: FormQuestionKind) => k === "choice" || k === "checks";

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
  return { id, kind, label, hint: line(raw?.hint, FORM_LIMITS.hint), required: !!raw?.required, options };
}

/** The parts of a form its maker edits, cleaned. Questions with no label, or a pick question with fewer than 2 choices, are dropped. */
export function cleanFormDraft(raw: any): Pick<HubForm, "title" | "intro" | "questions" | "open" | "sortBy"> {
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
  const sortBy = questions.some((q) => q.id === raw?.sortBy && q.kind === "choice") ? String(raw.sortBy) : "";
  return { title: line(raw?.title, FORM_LIMITS.title) || "Untitled form", intro: para(raw?.intro, FORM_LIMITS.intro), questions, open: raw?.open !== false, sortBy };
}

/** Answers from the public page, checked against the form. Returns the cleaned answers, or the first problem. */
export function cleanAnswers(form: Pick<HubForm, "questions">, raw: any): { answers: Record<string, FormAnswer> } | { error: string } {
  const answers: Record<string, FormAnswer> = {};
  for (const q of form.questions) {
    const v = raw?.[q.id];
    let a: FormAnswer = "";
    if (q.kind === "checks") a = (Array.isArray(v) ? v : []).map((x) => line(x, FORM_LIMITS.option)).filter((x) => q.options.some((o) => o.label === x));
    else if (q.kind === "choice") a = q.options.some((o) => o.label === v) ? String(v) : "";
    else if (q.kind === "date") a = /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? "")) ? String(v) : "";
    else a = q.kind === "long" ? para(v, FORM_LIMITS.long) : line(v, FORM_LIMITS.short);
    const empty = Array.isArray(a) ? !a.length : !a;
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
