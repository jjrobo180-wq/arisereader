// The Tasks designs (the owner, Dec 5, 2026), the only ways Tasks looks, in every hub and sub-hub, on a computer, an
// iPad and a phone (components/teacher-hub/TaskDesigns*.tsx), picked from Customize on the Tasks page. This file is
// what they work out, so it can be tested on its own: words typed into the add row that mean a day, a time or
// "important"; the parts of a day; the four boxes; the week; to-dos by list; steps; Doing; and the order Focus goes
// through.
import { addDays, dueState } from "./hubDates";
import type { Task } from "./teacherHub";

/** The Tasks designs (the owner, Dec 5, 2026: these fourteen, the older looks and Quiet bells taken away, and each
 *  named for what it shows). Simple list comes first and is where every account starts. */
export const TASK_DESIGNS = [
  "quietList", "ring", "finderLists", "lilacBoard", "nightAgenda",
  "quietDay", "matrix", "table", "week", "caseload",
  "split", "focus", "compact", "cards",
] as const;
export type TaskDesign = (typeof TASK_DESIGNS)[number];
export type DesignTheme = "quiet" | "finder" | "ipad" | "lilac" | "night";
/** Where every account starts, in every hub (and where a design that was taken away goes). */
export const DEFAULT_TASK_DESIGN: TaskDesign = "quietList";

export const TASK_DESIGN_INFO: Record<TaskDesign, { n: number; name: string; blurb: string; theme: DesignTheme }> = {
  quietList: { n: 1, name: "Simple list", blurb: "Your to-dos in groups, with an add row that understands dates", theme: "quiet" },
  ring: { n: 2, name: "Today's progress", blurb: "A ring of how much of today is done; swipe to finish", theme: "quiet" },
  finderLists: { n: 3, name: "Lists overview", blurb: "Counts on top, then each of your lists", theme: "finder" },
  lilacBoard: { n: 4, name: "To do, Doing, Done", blurb: "Three columns of cards to drag across", theme: "lilac" },
  nightAgenda: { n: 5, name: "Day timeline", blurb: "The week across the top, today hour by hour", theme: "quiet" },
  quietDay: { n: 6, name: "Morning, afternoon, evening", blurb: "Today split into the parts of the day", theme: "quiet" },
  matrix: { n: 7, name: "Priority boxes", blurb: "Do now, Plan, Hand off and Later", theme: "finder" },
  table: { n: 8, name: "Table", blurb: "A row for each to-do, a column for each detail", theme: "quiet" },
  week: { n: 9, name: "Week planner", blurb: "A column for each day, Monday to Friday", theme: "ipad" },
  caseload: { n: 10, name: "By list", blurb: "A card for each of your lists; drag to move", theme: "lilac" },
  split: { n: 11, name: "List and details", blurb: "The list beside the open to-do, like Mail", theme: "finder" },
  focus: { n: 12, name: "Focus timer", blurb: "One to-do at a time, with a 25-minute timer", theme: "quiet" },
  compact: { n: 13, name: "Compact", blurb: "Thin rows to see the most at once", theme: "night" },
  cards: { n: 14, name: "Sticky notes", blurb: "Each to-do as a colored card", theme: "lilac" },
};
/** The surface a design is drawn on now: Compact follows the app, light in day mode and dark in night mode
 *  (Dec 5, 2026); the others keep their own. */
export const designTheme = (d: TaskDesign, night: boolean): DesignTheme => (d === "compact" ? (night ? "night" : "quiet") : TASK_DESIGN_INFO[d].theme);


type T = Pick<Task, "id" | "title" | "dueDate" | "done"> & Partial<Pick<Task, "dueTime" | "listId" | "archived" | "doneAt" | "priority" | "student" | "steps" | "status" | "quad" | "color">>;
const open = <X extends T>(xs: readonly X[]) => xs.filter((t) => !t.archived && !t.done);
const byDue = <X extends T>(a: X, b: X) => `${a.dueDate || "9999"}${a.dueTime || "99"}`.localeCompare(`${b.dueDate || "9999"}${b.dueTime || "99"}`) || a.title.localeCompare(b.title);
const inList = (listId: string) => <X extends T>(t: X) => listId === "all" || (t.listId || "") === listId;
const pad = (n: number) => String(n).padStart(2, "0");
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dateOf = (iso: string) => new Date(`${iso}T12:00:00`);

// ─── Simple list's groups (design 1) ─────────────────────────────────────────

/** Simple list's groups (design 1): what's late, what's today, what's next (the coming week) and anything finished today. */
export function dayGroups<X extends T>(tasks: readonly X[], today: string, listId = "all", soonDays = 7) {
  const mine = tasks.filter((t) => !t.archived).filter(inList(listId));
  const limit = new Date(`${today}T12:00:00`); limit.setDate(limit.getDate() + soonDays);
  const until = `${limit.getFullYear()}-${String(limit.getMonth() + 1).padStart(2, "0")}-${String(limit.getDate()).padStart(2, "0")}`;
  const undone = open(mine);
  return {
    overdue: undone.filter((t) => dueState(t.dueDate, today) === "overdue").sort(byDue),
    today: undone.filter((t) => t.dueDate === today).sort(byDue),
    soon: undone.filter((t) => t.dueDate > today && t.dueDate <= until).sort(byDue),
    someday: undone.filter((t) => !t.dueDate).sort(byDue),
    doneToday: mine.filter((t) => t.done && (t.doneAt || "").slice(0, 10) === today),
  };
}

// ─── The add row reads dates (design 1) ──────────────────────────────────────

export type QuickPart = { start: number; end: number; kind: "date" | "time" | "priority" | "list" };
export type QuickTask = { title: string; dueDate: string; dueTime: string; priority: boolean; listId: string; parts: QuickPart[] };
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * "Call Isaiah's mom tomorrow 3pm !high" → the title, the day, the time, important, and where each of those words
 * sit (to highlight them as they're typed). Reads today, tonight, tomorrow, a weekday ("friday", "on friday",
 * "next friday"), "dec 7", "12/7", "3pm", "3:30 pm", "at 3", "15:00", "!", "!!", "!high", and "#list" for a list
 * of that name. What it doesn't read stays in the title.
 */
export function parseQuickTask(text: string, today: string, lists: { id: string; name: string }[] = []): QuickTask {
  const parts: QuickPart[] = [];
  let dueDate = "", dueTime = "", priority = false, listId = "";
  const take = (re: RegExp, kind: QuickPart["kind"], use: (m: RegExpExecArray) => boolean) => {
    const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
    let m: RegExpExecArray | null;
    while ((m = g.exec(text))) {
      const start = m.index + (m[0].length - m[0].trimStart().length), end = m.index + m[0].length;
      if (parts.some((p) => start < p.end && end > p.start)) continue;
      if (use(m)) parts.push({ start, end, kind });
    }
  };
  // Important.
  take(/(?:^|\s)(!high|!!|!)(?=\s|$)/i, "priority", () => { priority = true; return true; });
  // A list.
  take(/(?:^|\s)#([\w-]+)/i, "list", (m) => { const l = lists.find((x) => x.name.toLowerCase().replace(/\s+/g, "-") === m[1].toLowerCase() || x.name.toLowerCase() === m[1].toLowerCase()); if (!l) return false; listId = l.id; return true; });
  // Days.
  take(/(?:^|\s)(today|tonight)(?=\s|$|[,.])/i, "date", (m) => { if (dueDate) return false; dueDate = today; if (m[1].toLowerCase() === "tonight" && !dueTime) dueTime = "18:00"; return true; });
  take(/(?:^|\s)(tomorrow|tmrw)(?=\s|$|[,.])/i, "date", () => { if (dueDate) return false; dueDate = addDays(today, 1); return true; });
  take(/(?:^|\s)((?:on |next |this )?(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:day|nesday|sday|urday)?)(?=\s|$|[,.])/i, "date", (m) => {
    if (dueDate) return false;
    const w = WEEKDAYS.findIndex((d) => d.startsWith(m[2].toLowerCase().slice(0, 3)));
    if (w < 0) return false;
    const now = dateOf(today).getDay();
    let ahead = (w - now + 7) % 7;
    if (ahead === 0) ahead = 7;
    if (/^next /i.test(m[1]) && ahead < 7) ahead += 7;
    dueDate = addDays(today, ahead);
    return true;
  });
  take(/(?:^|\s)((?:on )?(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?)(?=\s|$|[,.])/i, "date", (m) => {
    if (dueDate) return false;
    const mo = MONTHS.indexOf(m[2].toLowerCase().slice(0, 3)); const d = +m[3];
    return setMonthDay(mo, d);
  });
  take(/(?:^|\s)((?:on )?(\d{1,2})\/(\d{1,2}))(?=\s|$|[,.])/, "date", (m) => {
    if (dueDate) return false;
    return setMonthDay(+m[2] - 1, +m[3]);
  });
  function setMonthDay(mo: number, d: number): boolean {
    if (mo < 0 || mo > 11 || d < 1 || d > 31) return false;
    const t = dateOf(today);
    let y = t.getFullYear();
    let c = new Date(y, mo, d, 12);
    if (c.getMonth() !== mo) return false;
    if (isoOf(c) < today) { y += 1; c = new Date(y, mo, d, 12); }
    dueDate = isoOf(c);
    return true;
  }
  // Times.
  take(/(?:^|\s)((?:at )?(\d{1,2})(?::(\d{2}))?\s?(am|pm|a\.m\.|p\.m\.))(?=\s|$|[,.])/i, "time", (m) => {
    let h = +m[2]; const min = m[3] ? +m[3] : 0; const ap = m[4].toLowerCase().replace(/\./g, "");
    if (h < 1 || h > 12 || min > 59) return false;
    if (ap === "pm" && h < 12) h += 12; if (ap === "am" && h === 12) h = 0;
    dueTime = `${pad(h)}:${pad(min)}`; return true;
  });
  take(/(?:^|\s)(at (\d{1,2})(?::(\d{2}))?|(\d{1,2}):(\d{2}))(?=\s|$|[,.])/i, "time", (m) => {
    if (dueTime) return false;
    let h = +(m[2] ?? m[4]); const min = +(m[3] ?? m[5] ?? 0);
    if (h > 23 || min > 59) return false;
    // "at 3" in a school day is the afternoon.
    if (m[2] !== undefined && h >= 1 && h <= 6) h += 12;
    dueTime = `${pad(h)}:${pad(min)}`; return true;
  });
  if (dueTime && !dueDate) dueDate = today;
  parts.sort((a, b) => a.start - b.start);
  let title = "", at = 0;
  for (const p of parts) { title += text.slice(at, p.start); at = p.end; }
  title = (title + text.slice(at)).replace(/\s+/g, " ").trim();
  return { title, dueDate, dueTime, priority, listId, parts };
}

// ─── The parts of a day (design 6) ───────────────────────────────────────────

/** Today's to-dos by when in the day: Morning (before noon), Afternoon (noon to 5), This evening (5 on), and
 *  Any time (no time). Late ones are their own group. */
export function dayParts<X extends T>(tasks: readonly X[], today: string, listId = "all") {
  const mine = open(tasks).filter(inList(listId));
  const due = mine.filter((t) => t.dueDate === today).sort(byDue);
  return {
    late: mine.filter((t) => dueState(t.dueDate, today) === "overdue").sort(byDue),
    morning: due.filter((t) => t.dueTime && t.dueTime < "12:00"),
    afternoon: due.filter((t) => t.dueTime && t.dueTime >= "12:00" && t.dueTime < "17:00"),
    evening: due.filter((t) => t.dueTime && t.dueTime >= "17:00"),
    anytime: due.filter((t) => !t.dueTime),
  };
}

// ─── The four boxes (design 7) ───────────────────────────────────────────────

export const QUADS = ["now", "plan", "hand", "later"] as const;
export type Quad = (typeof QUADS)[number];
export const QUAD_INFO: Record<Quad, { name: string; detail: string }> = {
  now: { name: "Do now", detail: "urgent and important" },
  plan: { name: "Plan", detail: "important, not urgent" },
  hand: { name: "Hand off", detail: "urgent, a para can do it" },
  later: { name: "Later", detail: "neither" },
};
/** Which box a to-do is in: the one it was put in, else worked out: important is High, urgent is late or due
 *  within two days. */
export function quadOf<X extends T>(t: X, today: string): Quad {
  if (t.quad && (QUADS as readonly string[]).includes(t.quad)) return t.quad as Quad;
  const urgent = !!t.dueDate && t.dueDate <= addDays(today, 2);
  const important = t.priority === "high";
  return important ? (urgent ? "now" : "plan") : urgent ? "hand" : "later";
}
/** What moving a to-do into a box changes: the box, and High for the two important boxes. */
export function moveToQuad(q: Quad): Pick<Task, "quad" | "priority"> {
  return { quad: q, priority: q === "now" || q === "plan" ? "high" : undefined };
}
export function quadGroups<X extends T>(tasks: readonly X[], today: string, listId = "all"): Record<Quad, X[]> {
  const out = { now: [], plan: [], hand: [], later: [] } as Record<Quad, X[]>;
  for (const t of open(tasks).filter(inList(listId)).sort(byDue)) out[quadOf(t, today)].push(t);
  return out;
}

// ─── Status: To do, Doing, Done (designs 4, 8, 13) ───────────────────────────

export type TaskStatus = "todo" | "doing" | "done";
export const statusOf = <X extends T>(t: X): TaskStatus => (t.done ? "done" : t.status === "doing" ? "doing" : "todo");

// ─── The week (designs 5 and 9) ──────────────────────────────────────────────

/** The five school days (Monday to Friday) of the week `weeks` from this one; on a weekend "this week" is next. */
export function schoolWeek(today: string, weeks = 0): string[] {
  const d = dateOf(today); const wd = d.getDay();
  const toMon = wd === 0 ? 1 : wd === 6 ? 2 : 1 - wd;
  const mon = addDays(today, toMon + weeks * 7);
  return [0, 1, 2, 3, 4].map((i) => addDays(mon, i));
}
/** Each day's open to-dos, and the ones with no date. A day with `busy` or more is marked busy. */
export function weekPlan<X extends T>(tasks: readonly X[], days: string[], listId = "all", busy = 5) {
  const mine = open(tasks).filter(inList(listId));
  return {
    days: days.map((day) => { const xs = mine.filter((t) => t.dueDate === day).sort(byDue); return { day, tasks: xs, busy: xs.length >= busy }; }),
    noDate: mine.filter((t) => !t.dueDate).sort(byDue),
  };
}
/** The week strip's dots: a red dot on a day with something late from it, a plain one when it has to-dos. */
export function weekDots<X extends T>(tasks: readonly X[], days: string[], today: string, listId = "all"): ("late" | "some" | "none")[] {
  const mine = open(tasks).filter(inList(listId));
  return days.map((day) => { const xs = mine.filter((t) => t.dueDate === day); return !xs.length ? "none" : day < today ? "late" : "some"; });
}
/** Today as a timeline: the timed to-dos in order, and how many have no time. Done ones stay, struck through. */
export function timeline<X extends T>(tasks: readonly X[], day: string, listId = "all") {
  const mine = tasks.filter((t) => !t.archived && t.dueDate === day).filter(inList(listId));
  return { timed: mine.filter((t) => t.dueTime).sort(byDue), untimed: mine.filter((t) => !t.dueTime && !t.done) };
}

// ─── By list (design 10) ─────────────────────────────────────────────────────

/** The open to-dos by list (each of your lists in order, with what's on it), then those on no list. A list picked
 *  above (`listId`) shows only that one. */
export function listGroups<X extends T>(tasks: readonly X[], lists: readonly { id: string; name: string; color: string }[], listId = "all") {
  const mine = open(tasks).filter(inList(listId)).sort(byDue);
  const shown = listId === "all" ? lists : lists.filter((l) => l.id === listId);
  const known = new Set(lists.map((l) => l.id));
  return { lists: shown.map((l) => ({ ...l, tasks: mine.filter((t) => t.listId === l.id) })), none: listId === "all" ? mine.filter((t) => !t.listId || !known.has(t.listId)) : [] };
}

// ─── Steps (designs 1, 11, 12, 14) ───────────────────────────────────────────

export type Step = NonNullable<Task["steps"]>[number];
export const cleanSteps = (raw: unknown): Step[] => (Array.isArray(raw) ? raw : [])
  .filter((s): s is Step => !!s && typeof s === "object" && typeof (s as Step).id === "string" && typeof (s as Step).title === "string")
  .slice(0, 50).map((s) => ({ id: s.id.slice(0, 40), title: s.title.slice(0, 200), done: !!s.done }));
export const stepsDone = (t: Pick<Task, "steps">) => (t.steps || []).filter((s) => s.done).length;
export const nextStep = (t: Pick<Task, "steps">) => (t.steps || []).find((s) => !s.done);

// ─── Focus (designs 5 and 12) ────────────────────────────────────────────────

/** The order Focus goes through: late first, then today's (High first, then by time), then the rest that have a day. */
export function focusQueue<X extends T>(tasks: readonly X[], today: string, listId = "all"): X[] {
  const mine = open(tasks).filter(inList(listId));
  const hi = (t: X) => (t.priority === "high" ? 0 : 1);
  const late = mine.filter((t) => dueState(t.dueDate, today) === "overdue").sort((a, b) => hi(a) - hi(b) || byDue(a, b));
  const now = mine.filter((t) => t.dueDate === today).sort((a, b) => hi(a) - hi(b) || byDue(a, b));
  return [...late, ...now];
}

/** A short handle for a to-do in the compact rows ("T-418"): the same for the same to-do. */
export function shortId(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return `T-${(h % 900) + 100}`;
}

/** The ring's numbers (design 2): today's and late to-dos left, the ones done today, and the percent. */
export function ringOf<X extends T>(tasks: readonly X[], today: string, listId = "all") {
  const mine = tasks.filter((t) => !t.archived).filter(inList(listId));
  const left = open(mine).filter((t) => t.dueDate && t.dueDate <= today);
  const late = left.filter((t) => t.dueDate < today).length;
  const done = mine.filter((t) => t.done && (t.doneAt || "").slice(0, 10) === today).length;
  const total = left.length + done;
  return { left: left.length, late, done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

/** Light colors for cards (design 14), and the card color for a to-do: its own, else its list's, else blue. */
export const CARD_COLORS = ["#ffe1df", "#e3ecff", "#def7ec", "#fdecc8", "#f1e4ff", "#f1f1ef"] as const;
export function cardColor(t: Pick<Task, "color" | "listId" | "priority" | "dueDate">, lists: { id: string; color: string }[], today: string): string {
  if (t.color && /^#[0-9a-f]{6}$/i.test(t.color)) return t.color;
  if (t.dueDate && t.dueDate < today) return CARD_COLORS[0];
  const i = lists.findIndex((l) => l.id === t.listId);
  return i >= 0 ? CARD_COLORS[1 + (i % 4)] : CARD_COLORS[1];
}
