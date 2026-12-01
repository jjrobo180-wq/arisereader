// Arise WorkHub: Missing work & retakes (Nov 30, 2026). One assignment a student is missing or did badly on, followed
// from start to finish:
//   1. Added to the student's profile (pasted or uploaded, read by the AI, or typed): the class, teacher, block,
//      assignment, type, grade, missing or done badly, and how it was given.
//   2. Ask: an email to the class teacher, the parents and advisory cc'd: can it still be made up, by when, how to
//      get it and give it, and any notes. Copied and sent by the teacher.
//   3. The answer: can be made up (deadline, how to get it), can't, waiting, turned in, or turned in and graded.
//   4. A pull: a time from the student's own schedule (never the class the work is for), at most 2 students, on the
//      calendar and the to-do list. Afterwards: submitted, or pull again.
//   5. A last email to the parents, advisory cc'd, saying what was done, from what was tracked. Then it's final.
// The page is client/src/components/teacher-hub/HubRetakes.tsx (also on each student's profile).
import { matchStudent, parentEmailsFor, contactEmail } from "./gradePlans";
import type { HubContact, HubEvent, IepGuide, ScheduleEntry } from "./teacherHub";
import { labelParts } from "./hubSchedulePhoto";

export const WORK_TYPES = ["Summative", "Formative", "Participation", "Classwork", "Homework", "Quiz", "Test", "Project", "Lab", "Other"] as const;
export const GIVEN_WAYS = ["Paper", "Online", "Google Classroom", "Canvas", "Schoology", "In class", "Oral", "Other"] as const;
export type Problem = "missing" | "low";
export const PROBLEM_LABEL: Record<Problem, string> = { missing: "Missing", low: "Done, low grade" };

export const STAGES = ["ask", "waiting", "can", "scheduled", "done", "turned-in", "graded", "no", "final"] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABEL: Record<Stage, string> = {
  ask: "Ask the teacher", waiting: "Waiting on the teacher", can: "Can be made up", scheduled: "Pull scheduled", done: "Done in a pull",
  "turned-in": "Turned in, not graded yet", graded: "Turned in and graded", no: "Can't be made up", final: "Finished",
};
/** Where each stage sits on the way: ask → answer → pull → finish. */
export const STEP_OF: Record<Stage, 0 | 1 | 2 | 3> = { ask: 0, waiting: 1, can: 2, scheduled: 2, done: 3, "turned-in": 3, graded: 3, no: 3, final: 3 };
export const STEPS = ["Ask", "Answer", "Pull", "Finish"] as const;

export type RetakeItem = {
  id: string;
  student: string;
  course: string;
  teacher: string;
  block: string;
  assignment: string;
  type: string;
  grade: string;
  problem: Problem;
  /** How it was given (paper, online, Google Classroom…). */
  given: string;
  notes: string;
  stage: Stage;
  /** When the teacher was emailed. */
  askedOn?: string;
  /** The teacher's answer: the last day to make it up, how to get it and give it, and their notes. */
  deadline?: string;
  access?: string;
  answer?: string;
  /** Turned in and graded: the new grade and where to see it. */
  newGrade?: string;
  closedOn?: string;
  createdAt: string;
  updatedAt: string;
};
export type PullOutcome = "" | "submitted" | "more" | "absent" | "skipped";
export const OUTCOME_LABEL: Record<Exclude<PullOutcome, "">, string> = { submitted: "Submitted", more: "Worked on it, needs more time", absent: "Student absent", skipped: "Didn't get to it" };
export type Pull = {
  id: string;
  date: string;
  start: string;
  end: string;
  /** The class the students come out of ("Advisory"), and where they go. */
  during: string;
  where: string;
  items: { itemId: string; outcome: PullOutcome; note: string }[];
  notes: string;
  eventId?: string;
  taskId?: string;
  /** Students whose parents got the last email. */
  updated: string[];
  createdAt: string;
};
/** Emails the teacher typed in, kept for next time: class teachers by name, and each student's parents and advisory. */
export type RetakeContacts = { teachers: Record<string, string>; students: Record<string, { parents?: string; advisory?: string }> };

export const MAX_PER_PULL = 2;

// ─── Reading what's saved ───────────────────────────────────────────────────

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const str = (v: unknown, max: number) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\u0000/g, "").replace(/\r/g, "").trim().slice(0, max) : "");
const day = (v: unknown) => (DAY.test(String(v)) ? String(v) : "");
const clock = (v: unknown) => (CLOCK.test(String(v)) ? String(v) : "");
export const nameKey = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

/** A row as read or typed: made safe, with "missing" worked out from the grade when it wasn't said. */
export function cleanRow(raw: any): Omit<RetakeItem, "id" | "stage" | "createdAt" | "updatedAt" | "notes"> & { notes?: string } | null {
  const assignment = str(raw?.assignment, 160);
  if (!assignment) return null;
  const grade = str(raw?.grade ?? raw?.score, 30);
  const typeRaw = str(raw?.type, 40);
  const type = WORK_TYPES.find((t) => t.toLowerCase() === typeRaw.toLowerCase()) ?? (typeRaw || "");
  const missing = raw?.problem === "missing" || (raw?.problem !== "low" && /^(m|mi|msg|missing|nhi|not turned in|incomplete|inc|z|-|—)?$/i.test(grade) && !/\d/.test(grade));
  return {
    student: str(raw?.student, 80), course: str(raw?.course ?? raw?.subject ?? raw?.class, 80), teacher: str(raw?.teacher, 80), block: str(raw?.block ?? raw?.period, 40),
    assignment, type, grade, problem: missing ? "missing" : "low", given: str(raw?.given, 60), ...(str(raw?.notes, 600) ? { notes: str(raw?.notes, 600) } : {}),
  };
}

export function cleanRetakes(raw: unknown): RetakeItem[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set<string>();
  const out: RetakeItem[] = [];
  for (const x of raw.slice(0, 3000) as any[]) {
    const id = str(x?.id, 60), row = cleanRow(x);
    if (!id || ids.has(id) || !row || !row.student) continue;
    ids.add(id);
    const stage = (STAGES as readonly string[]).includes(x.stage) ? x.stage as Stage : "ask";
    out.push({
      id, ...row, notes: str(x.notes, 2000), stage,
      ...(day(x.askedOn) ? { askedOn: day(x.askedOn) } : {}), ...(day(x.deadline) ? { deadline: day(x.deadline) } : {}),
      ...(str(x.access, 1000) ? { access: str(x.access, 1000) } : {}), ...(str(x.answer, 2000) ? { answer: str(x.answer, 2000) } : {}),
      ...(str(x.newGrade, 30) ? { newGrade: str(x.newGrade, 30) } : {}), ...(day(x.closedOn) ? { closedOn: day(x.closedOn) } : {}),
      createdAt: str(x.createdAt, 40), updatedAt: str(x.updatedAt, 40),
    });
  }
  return out;
}
export function cleanPulls(raw: unknown): Pull[] {
  if (!Array.isArray(raw)) return [];
  const out: Pull[] = [];
  for (const x of raw.slice(0, 2000) as any[]) {
    const id = str(x?.id, 60);
    if (!id || !day(x.date) || out.some((p) => p.id === id)) continue;
    const items = (Array.isArray(x.items) ? x.items : []).map((i: any) => ({ itemId: str(i?.itemId, 60), outcome: (["submitted", "more", "absent", "skipped"].includes(i?.outcome) ? i.outcome : "") as PullOutcome, note: str(i?.note, 1000) })).filter((i: { itemId: string }) => i.itemId).slice(0, 12);
    out.push({ id, date: day(x.date), start: clock(x.start), end: clock(x.end), during: str(x.during, 120), where: str(x.where, 120), items, notes: str(x.notes, 2000),
      ...(str(x.eventId, 60) ? { eventId: str(x.eventId, 60) } : {}), ...(str(x.taskId, 60) ? { taskId: str(x.taskId, 60) } : {}),
      updated: (Array.isArray(x.updated) ? x.updated : []).map((s: unknown) => str(s, 80)).filter(Boolean).slice(0, 4), createdAt: str(x.createdAt, 40) });
  }
  return out;
}
export function cleanContacts(raw: any): RetakeContacts {
  const teachers: Record<string, string> = {}, students: RetakeContacts["students"] = {};
  for (const [k, v] of Object.entries(raw?.teachers && typeof raw.teachers === "object" ? raw.teachers : {}).slice(0, 400)) if (nameKey(k) && str(v, 200)) teachers[nameKey(k)] = str(v, 200);
  for (const [k, v] of Object.entries(raw?.students && typeof raw.students === "object" ? raw.students : {}).slice(0, 400)) {
    const p = str((v as any)?.parents, 400), a = str((v as any)?.advisory, 200);
    if (nameKey(k) && (p || a)) students[nameKey(k)] = { ...(p ? { parents: p } : {}), ...(a ? { advisory: a } : {}) };
  }
  return { teachers, students };
}

// ─── Filling in from the student's schedule ─────────────────────────────────

const courseKey = (s: string) => nameKey(s).replace(/\b(7th|8th|6th|grade|honors|period|per)\b/g, "").replace(/\s+/g, " ").trim();
/** The student's blocks for a class, found by its name ("Math" finds "Math 7"). */
export function classBlocks(schedules: ScheduleEntry[], student: string, course: string): ScheduleEntry[] {
  const k = courseKey(course);
  if (!k) return [];
  return schedules.filter((s) => nameKey(s.student) === nameKey(student) && (() => { const c = courseKey(labelParts(s.label).main); return !!c && (c === k || c.startsWith(k) || k.startsWith(c)); })());
}
/** The block (period) and teacher of a class, from the student's uploaded schedule, when the row doesn't say. */
export function fillFromSchedule<T extends { student: string; course: string; teacher: string; block: string }>(row: T, schedules: ScheduleEntry[]): T {
  const hit = classBlocks(schedules, row.student, row.course)[0];
  if (!hit) return row;
  const rest = labelParts(hit.label).rest.split(" · ");
  const per = rest.find((x) => /^(per\b|alt\s*\d|advisory$|l\/r$|block\b)/i.test(x)) ?? "";
  const teacher = rest.find((x) => /,/.test(x) || /^(mr|mrs|ms|dr|mx)\.?\s/i.test(x)) ?? "";
  return { ...row, block: row.block || per, teacher: row.teacher || teacher };
}
/** "Isaac, Kennedy" is "Kennedy Isaac". */
export const personName = (n: string) => (/^[^,]+,\s*[^,]+$/.test(n.trim()) ? n.split(",").map((x) => x.trim()).reverse().join(" ") : n.trim());
/** The student's advisory teacher, from their schedule ("Advisory · Ross, Sandra · Rm 213"). */
export function advisoryOf(schedules: ScheduleEntry[], student: string): string {
  const b = schedules.find((s) => nameKey(s.student) === nameKey(student) && /^(advisory|homeroom|advisement)/i.test(labelParts(s.label).main));
  if (!b) return "";
  return labelParts(b.label).rest.split(" · ").find((x) => /,/.test(x) || /^(mr|mrs|ms|dr|mx)\.?\s/i.test(x)) ?? "";
}

// ─── Who gets the emails ────────────────────────────────────────────────────

export type EmailWho = { teacherEmail: (teacher: string) => string; parents: (student: string) => { names: string; emails: string[] }; advisory: (student: string) => { name: string; email: string } };
export function emailWho(contacts: RetakeContacts, spedContacts: HubContact[], guides: IepGuide[], schedules: ScheduleEntry[]): EmailWho {
  const split = (s: string) => s.split(/[\s,;]+/).map((x) => x.trim()).filter((x) => /@/.test(x));
  return {
    teacherEmail: (t) => contacts.teachers[nameKey(t)] || contacts.teachers[nameKey(personName(t))] || contactEmail(personName(t), spedContacts) || "",
    parents: (st) => { const saved = contacts.students[nameKey(st)]?.parents; const g = parentEmailsFor(st, guides); return { names: g.names, emails: saved ? split(saved) : g.emails }; },
    advisory: (st) => { const name = advisoryOf(schedules, st); return { name: personName(name), email: contacts.students[nameKey(st)]?.advisory || (name ? contactEmail(personName(name), spedContacts) : "") }; },
  };
}

export type Email = { to: string[]; cc: string[]; subject: string; body: string };
const first = (n: string) => n.trim().split(/\s+/)[0] || n;
const niceDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
const shortDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export const clock12 = (t: string) => { const m = CLOCK.exec(t || ""); if (!m) return ""; const h = Number(t.slice(0, 2)); return `${h % 12 || 12}:${t.slice(3)} ${h < 12 ? "AM" : "PM"}`; };
/** "Paper" is "on paper", "Online" is "online", "Google Classroom" is "on Google Classroom". */
export function givenWords(g: string): string {
  const t = g.trim(), l = t.toLowerCase();
  if (l === "paper" || l === "on paper") return "on paper";
  if (l === "online" || l === "in class" || l === "orally") return l;
  if (l === "oral") return "orally";
  return /^(in|on|by|through|via)\b/i.test(t) ? t : `on ${t}`;
}

// ─── How the emails sound ───────────────────────────────────────────────────
// Written the way a teacher writes to a colleague (Dec 1, 2026, the owner's own example): no introducing yourself (they
// know you), no "I'm reaching out", no numbered questionnaire. Four tones to pick from; "warm" is the owner's own.
export type EmailTone = "warm" | "professional" | "casual" | "short";
export const EMAIL_TONES: { id: EmailTone; label: string }[] = [
  { id: "warm", label: "Warm" }, { id: "professional", label: "Professional" }, { id: "casual", label: "Casual" }, { id: "short", label: "Short" },
];
export const cleanTone = (v: unknown): EmailTone => (EMAIL_TONES.some((t) => t.id === v) ? v as EmailTone : "warm");

/** How to greet a teacher: as written when it has a title ("Ms. Ken"), else their first name ("Isaac, Kennedy" is
 *  "Kennedy"); the full name when it's professional. */
export function teacherHello(t: string, tone: EmailTone): string {
  const n = personName(t);
  if (!n) return "";
  if (/^(mr|mrs|ms|miss|dr|mx|coach|sr|sra)\.?\s/i.test(n)) return n;
  return tone === "professional" ? n : first(n);
}
const mk = (missing: boolean[]) => (missing.every(Boolean) ? "make up" : missing.some(Boolean) ? "make up or retake" : "retake");
/** One line about a piece of work, in the owner's style: "U4 L1 – Classwork: missing". */
const workLine = (i: RetakeItem, tone: EmailTone) =>
  `• ${i.assignment}${i.type ? ` – ${i.type}` : ""}: ${i.problem === "missing" ? "missing" : i.grade ? `grade ${i.grade}` : "low grade"}${tone === "professional" && i.given ? ` (given ${givenWords(i.given)})` : ""}`;
/** "the Unit 4 Quiz" / "these". */
const what = (items: RetakeItem[]) => (items.length === 1 ? `the ${items[0].assignment}` : "these");

/** The ask: to the class teacher (parents and advisory cc'd), about one student's work in their class. */
export function askEmail(student: string, items: RetakeItem[], who: EmailWho, sender: string, tone: EmailTone = "warm"): Email {
  const f = first(student), t = items[0]?.teacher || "", course = items[0]?.course || "", block = items[0]?.block || "";
  const adv = who.advisory(student), parents = who.parents(student);
  const one = items.length === 1, it = one ? "it" : "them", verb = mk(items.map((i) => i.problem === "missing"));
  const improve = one && items[0].problem !== "missing" ? " to improve the grade" : "";
  const hello = teacherHello(t, tone);
  const list = one ? [] : ["", ...items.map((i) => workLine(i, tone)), ""];
  const sign = (bye: string) => ["", bye, sender || ""];
  let body: string[];
  if (tone === "professional") body = [
    `Hello${hello ? ` ${hello}` : ""},`, "",
    one ? `I'm following up regarding ${f}'s ${items[0].assignment}${course ? ` in ${course}` : ""}${block ? ` (${block})` : ""}, ${items[0].problem === "missing" ? "which is currently missing" : `where ${f} currently has ${items[0].grade ? `a ${items[0].grade}` : "a low grade"}`}.`
      : `I'm following up regarding ${f}'s work${course ? ` in ${course}` : ""}${block ? ` (${block})` : ""}:`,
    ...(one ? [""] : list),
    `Would ${f} be able to ${verb} ${one ? "it" : "these assignments"}? If so, please let me know when ${one ? "it needs" : "they need"} to be completed by, how we can access ${it}, and how you would like ${it} administered, including any accommodations.`,
    ...sign("Thank you for your time,")];
  else if (tone === "casual") body = [
    `Hey${hello ? ` ${hello}` : ""}!`, "",
    one ? `Quick question: any chance ${f} could ${verb} the ${items[0].assignment}${improve}? If so, just let me know how to get it and when it's due, and I'll work on it with ${f}.`
      : `Quick question about a few of ${f}'s assignments${course ? ` in ${course}` : ""}:`,
    ...list,
    ...(one ? [] : [`Could ${f} ${verb} these? If so, just let me know how to get them and when they're due, and I'll work on them with ${f}.`]),
    ...sign("Thanks!")];
  else if (tone === "short") body = [
    `Hi${hello ? ` ${hello}` : ""},`, "",
    one ? `Could ${f} ${verb} the ${items[0].assignment}${improve}? If so, how can we access it, and when is it due?` : `Could ${f} ${verb} these?`,
    ...list, ...(one ? [] : ["If so, how can we access them, and when are they due?"]),
    ...sign("Thanks,")];
  else body = [
    `Hi${hello ? ` ${hello}` : ""},`, "",
    one ? `I wanted to ask if it would be possible for ${f} to ${verb} the ${items[0].assignment}${improve}. If so, could you please let us know how we can access it and what the process would be for completing ${improve ? "the retake" : "it"}?`
      : `I wanted to ask about a few of ${f}'s assignments${course ? ` in ${course}` : ""}:`,
    ...list,
    ...(one ? [] : [`Would it be possible for ${f} to ${verb} these? If so, could you please let us know how we can access them and what the process would be for completing them?`]),
    "", `Any notes on when ${one ? "it needs" : "they need"} to be done by or how you'd like ${it} given would be helpful too.`,
    ...sign("Thank you,")];
  return {
    to: [who.teacherEmail(t)].filter(Boolean),
    cc: [...parents.emails, adv.email].filter(Boolean),
    subject: one ? `${f}: ${items[0].assignment}${course ? ` (${course})` : ""}` : `${f}: ${course ? `${course} ` : ""}assignments`,
    body: body.join("\n").replace(/\n{3,}/g, "\n\n").trim(),
  };
}

/** What happened to one piece of work in a pull, as a parent or teacher would want to read it. */
function outcomeWords(i: RetakeItem, o: PullOutcome, f: string, tone: EmailTone, toTeacher = false): string {
  const paper = /paper/i.test(i.given), where = i.given ? ` ${givenWords(i.given)}` : "";
  const t = toTeacher ? teacherHello(i.teacher, tone) : "";
  if (o === "submitted") return paper ? `Completed on paper. ${f} will turn it in${t ? ` to ${t}` : ""} today.` : tone === "professional" ? `Completed and submitted${where}.` : `Completed${where}.`;
  if (o === "more") return tone === "professional" ? "In progress; we will continue during the next session." : "Started; we'll finish it next time.";
  if (o === "skipped") return tone === "professional" ? "Not started yet; we will work on it next session." : "We didn't get to this one yet; it's next.";
  if (o === "absent") return `${f} was absent, so we'll do this another day.`;
  return "Worked on it.";
}

/** The update after a pull: to the parents (advisory cc'd, and the class teachers when asked), saying what was done.
 *  With `ask`, it also asks each cc'd teacher about the student's other open work, the way the owner does:
 *  "Ms. Ken: I also wanted to ask if it would be possible for Ari to retake the Unit 4 Quiz…". */
export function updateEmail(student: string, pull: Pull, items: RetakeItem[], who: EmailWho, sender: string, ccTeachers = false, tone: EmailTone = "warm", ask = false): Email {
  const f = first(student), parents = who.parents(student), adv = who.advisory(student);
  const mine = pull.items.filter((p) => items.some((i) => i.id === p.itemId && nameKey(i.student) === nameKey(student)));
  const itemOf = (id: string) => items.find((i) => i.id === id)!;
  const lines = mine.map((p) => { const i = itemOf(p.itemId); return `• ${i.assignment}${i.type ? ` – ${i.type}` : ""}: ${outcomeWords(i, p.outcome, f, tone, ccTeachers || ask)}${p.note ? ` ${p.note}` : ""}`; });
  const again = mine.some((p) => p.outcome !== "submitted");
  const allDone = mine.length > 0 && mine.every((p) => p.outcome === "submitted");
  const absent = mine.length > 0 && mine.every((p) => p.outcome === "absent");
  // The student's other open work, by teacher, to ask about in the same email.
  const open = ask ? items.filter((i) => nameKey(i.student) === nameKey(student) && !mine.some((p) => p.itemId === i.id) && (i.stage === "ask" || i.stage === "waiting")) : [];
  const byTeacher = new Map<string, RetakeItem[]>();
  for (const i of open) byTeacher.set(i.teacher, [...(byTeacher.get(i.teacher) ?? []), i]);
  const asks = [...byTeacher].map(([t, its]) => {
    const verb = mk(its.map((i) => i.problem === "missing")), one = its.length === 1;
    const name = teacherHello(t, tone) || "Also";
    return tone === "short" ? `${name}: could ${f} ${verb} ${what(its)}${one ? "" : ` (${its.map((i) => i.assignment).join(", ")})`}? If so, how can we access ${one ? "it" : "them"}?`
      : `${name}: I also wanted to ask if it would be possible for ${f} to ${verb} ${one ? `the ${its[0].assignment}` : `the ${its.map((i) => i.assignment).join(" and the ")}`}${one && its[0].problem !== "missing" ? " to improve the grade" : ""}. If so, could you please let us know how we can access ${one ? "it" : "them"} and what the process would be for completing ${one ? (its[0].problem !== "missing" ? "the retake" : "it") : "them"}?`;
  });
  const teacherEmails = [...new Set([...(ccTeachers ? mine.map((p) => who.teacherEmail(itemOf(p.itemId).teacher)) : []), ...open.map((i) => who.teacherEmail(i.teacher))].filter(Boolean))];
  const when = pull.date ? weekdayName(pull.date) : "";
  const hi = tone === "professional" ? `Hello${parents.names ? ` ${parents.names}` : ""},` : tone === "casual" ? `Hi${parents.names ? ` ${parents.names}` : ""}!` : `Hi${parents.names ? ` ${parents.names}` : ""},`;
  let opening: string, closing: string, bye: string;
  if (absent) {
    opening = `${f} was absent on ${when || "the day we planned"}, so we weren't able to meet${tone === "short" ? "." : ". I'll find another time and keep you posted."}`;
    closing = ""; bye = tone === "casual" ? "Thanks!" : "Thank you,";
  } else if (tone === "professional") {
    opening = `I worked with ${f} on ${niceDay(pull.date)}${pull.start ? ` from ${clock12(pull.start)}${pull.end ? ` to ${clock12(pull.end)}` : ""}` : ""}${pull.during ? `, during ${pull.during}` : ""}. Here is a summary of what we worked on:`;
    closing = allDone ? "Everything we planned is now complete." : again ? `I will continue working with ${f} on the remaining work and will keep you updated.` : "";
    bye = "Please let me know if you have any questions.\n\nBest regards,";
  } else if (tone === "casual") {
    opening = `Just a quick update: ${f} and I met${when ? ` on ${when}` : ""} and worked on ${mine.length === 1 ? "this" : "these"}:`;
    closing = allDone ? `Great work, ${f}!` : again ? "We'll pick up the rest next time." : "";
    bye = "Thanks!";
  } else if (tone === "short") {
    opening = `Update from ${when ? `${when}'s` : "our"} session with ${f}:`;
    closing = again ? "We'll finish the rest next time." : ""; bye = "Thanks,";
  } else {
    opening = `During tutoring${when ? ` on ${when}` : ""}, ${f} and I worked on${allDone ? " and completed" : ""} the following ${mine.length === 1 ? "assignment" : "assignments"}:`;
    closing = allDone ? "" : again ? "We'll keep working on what's left, and I'll keep you posted." : ""; bye = "Thank you,";
  }
  return {
    to: parents.emails,
    cc: [adv.email, ...teacherEmails].filter(Boolean),
    subject: allDone ? `${f}'s makeup work${asks.length ? " and a retake question" : ""}` : `Update on ${f}'s makeup work`,
    body: [hi, "", opening, ...(absent ? [] : ["", ...lines]), ...(pull.notes ? ["", pull.notes] : []), ...(closing ? ["", closing] : []), ...asks.flatMap((a) => ["", a]), "", bye, sender || ""]
      .join("\n").replace(/\n{3,}/g, "\n\n").trim(),
  };
}
export const emailText = (e: Email) => [`To: ${e.to.join(", ")}`, e.cc.length ? `Cc: ${e.cc.join(", ")}` : "", `Subject: ${e.subject}`, "", e.body].filter((x, i) => x || i > 2).join("\n");
export const mailtoOf = (e: Email) => `mailto:${e.to.map(encodeURIComponent).join(",")}?${[e.cc.length ? `cc=${e.cc.map(encodeURIComponent).join(",")}` : "", `subject=${encodeURIComponent(e.subject)}`, `body=${encodeURIComponent(e.body)}`].filter(Boolean).join("&")}`;

// ─── Pulls ──────────────────────────────────────────────────────────────────

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const addDays = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const weekdayName = (d: string) => WEEK[new Date(`${d}T12:00:00Z`).getUTCDay()];

/** How good a class is to pull a student out of: nothing scheduled first, then advisory, support, electives; core classes last. */
export function pullScore(course: string): number {
  const c = course.toLowerCase();
  if (/^(no scheduled course|free|open|study hall|unscheduled)/.test(c)) return 0;
  if (/advisory|homeroom|advisement|flex|wIN\b|what i need|enrichment/i.test(c)) return 1;
  if (/lab|sdi|support|resource|intervention|case management|skills|tutor/.test(c)) return 2;
  if (/music|band|choir|orchestra|art|drama|theat|pe\b|physical|gym|health|elective|tech|computer|spanish|french|language/.test(c)) return 3;
  if (/lunch|recess|passing/.test(c)) return 9;
  return 5;
}
export type PullSlot = { date: string; start: string; end: string; during: string; score: number; note: string };
/**
 * Times to pull one or two students: their own scheduled blocks on school days from `from` up to the deadline (or
 * two weeks), never during a class the work is for, both students free from the same kind of class at the same time,
 * not over the teacher's calendar or another pull. Best first: nothing scheduled, advisory, support, electives.
 */
export function suggestPulls(opts: { students: string[]; courses: string[]; schedules: ScheduleEntry[]; events: HubEvent[]; pulls: Pull[]; from: string; nowTime?: string; until?: string; max?: number }): PullSlot[] {
  const { students, schedules, events, pulls, from } = opts;
  if (!students.length || students.length > MAX_PER_PULL) return [];
  const until = opts.until && opts.until >= from ? opts.until : addDays(from, 14);
  const avoid = new Set(opts.courses.map(courseKey).filter(Boolean));
  const out: PullSlot[] = [];
  for (let d = from; d <= until && out.length < 200; d = addDays(d, 1)) {
    const wd = weekdayName(d);
    if (wd === "Saturday" || wd === "Sunday") continue;
    const blocksOf = (st: string) => schedules.filter((s) => nameKey(s.student) === nameKey(st) && s.day === wd && CLOCK.test(s.start) && CLOCK.test(s.end) && s.end > s.start);
    const a = blocksOf(students[0]);
    for (const x of a) {
      const cx = labelParts(x.label).main;
      if ([...avoid].some((k) => { const c = courseKey(cx); return c === k || c.startsWith(k) || k.startsWith(c); })) continue;
      let start = x.start, end = x.end, score = pullScore(cx), during = cx;
      if (students[1]) {
        const y = blocksOf(students[1]).find((b) => b.start < end && start < b.end && toMin(b.end < end ? b.end : end) - toMin(b.start > start ? b.start : start) >= 20);
        if (!y) continue;
        const cy = labelParts(y.label).main;
        if ([...avoid].some((k) => { const c = courseKey(cy); return c === k || c.startsWith(k) || k.startsWith(c); })) continue;
        start = y.start > start ? y.start : start; end = y.end < end ? y.end : end;
        score = Math.max(score, pullScore(cy)) + (cy.toLowerCase() === cx.toLowerCase() ? 0 : 0.5);
        during = cy.toLowerCase() === cx.toLowerCase() ? cx : `${cx} / ${cy}`;
      }
      if (score >= 9) continue;
      if (d === from && opts.nowTime && start <= opts.nowTime) continue;
      const busy = events.some((e) => e.date === d && e.start && e.end && e.start < end && start < e.end) || pulls.some((p) => p.date === d && p.start < end && start < p.end);
      if (busy) continue;
      out.push({ date: d, start, end, during, score, note: score === 0 ? "Nothing scheduled" : score <= 1 ? "Advisory time" : score <= 2 ? "Support time" : score <= 3 ? "Elective" : "Core class" });
    }
  }
  return out.sort((p, q) => p.score - q.score || p.date.localeCompare(q.date) || p.start.localeCompare(q.start)).slice(0, opts.max ?? 8)
    .sort((p, q) => p.date.localeCompare(q.date) || p.start.localeCompare(q.start));
}
export const slotWords = (s: { date: string; start: string; end: string }) => `${shortDay(s.date)} · ${clock12(s.start)}${s.end ? `–${clock12(s.end)}` : ""}`;

/** The items after a pull's outcomes are recorded: submitted is done; anything else needs another pull. */
export function applyOutcomes(items: RetakeItem[], pull: Pull, now: string): RetakeItem[] {
  return items.map((i) => {
    const p = pull.items.find((x) => x.itemId === i.id);
    if (!p || !p.outcome) return i;
    return { ...i, stage: p.outcome === "submitted" ? "done" : "can", updatedAt: now };
  });
}
/** Pull students named in a list of items (at most two). */
export const pullStudents = (items: RetakeItem[]) => [...new Set(items.map((i) => i.student))];

/** What a pull's to-do and calendar event say. */
export const pullTitle = (items: RetakeItem[]) => `Pull ${pullStudents(items).map(first).join(" & ")}: ${[...new Set(items.map((i) => i.assignment))].slice(0, 3).join(", ")}`.slice(0, 160);

/** The student a pasted row is for: the one this was added from, or the name in the row matched to the roster. */
export const rowStudent = (raw: string, roster: string[], only?: string) => only || matchStudent(raw, roster) || raw;
