// Spotlight, the hub look (shared/hubLayout.ts MENU_LOOKS), on a phone: the words and numbers its screens show,
// worked out the same way in LifeHub, FamilyHub and WorkHub (client/src/components/spotlight/). Built to the design
// canvas "Spotlight theme" (Dec 25, 2026).

/** The few things of a to-do these screens read (WorkHub's Task, and LifeHub's through shared/hubSwap.ts). */
export type SpotTaskLike = { id: string; title: string; dueDate: string; dueTime?: string; done: boolean; doneAt?: string; archived?: boolean; priority?: string; listId?: string };
export type SpotList = { id: string; name: string; color?: string };

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

/** 18:00 → "6", 18:30 → "6:30". */
export function clockWords(t: string): string {
  const [h, m] = (t || "").split(":").map(Number);
  if (!Number.isFinite(h)) return "";
  const hh = h % 12 || 12;
  return m ? `${hh}:${String(m).padStart(2, "0")}` : String(hh);
}
/** 18:00 → "6:00 PM". */
export function clock12(t: string): string {
  const [h, m] = (t || "").split(":").map(Number);
  if (!Number.isFinite(h)) return "";
  return `${h % 12 || 12}:${String(m || 0).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** "Good afternoon, Jermaine." */
export function spotHello(hour: number, first: string): string {
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  return `${hello}${first ? `, ${first}` : ""}.`;
}

/** The line under the hello: "Four tasks left today, and Maya's piano recital is at 6." */
export function spotSummary(tasksLeft: number, next: { title: string; time: string } | null): string {
  const n = tasksLeft <= 10 ? WORDS[tasksLeft] : String(tasksLeft);
  const tasks = tasksLeft === 0 ? "Nothing left to do today" : `${n} ${tasksLeft === 1 ? "task" : "tasks"} left today`;
  if (!next) return `${tasks}.`;
  const title = next.title.replace(/[.!?]+$/, "");
  return `${tasks}, and ${title} ${next.time ? `is at ${clockWords(next.time)}` : "is today"}.`;
}

/** Monday of the week `day` is in (YYYY-MM-DD). */
export function weekStart(day: string): string {
  const d = new Date(`${day}T12:00:00`);
  const back = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - back);
  return localDay(d);
}
export function addDays(day: string, n: number): string { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() + n); return localDay(d); }
function localDay(d: Date): string { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
/** The local day of a moment ("2026-12-25T15:00:00.000Z"), or of a plain day. */
function dayOf(at: string): string { if (/^\d{4}-\d{2}-\d{2}$/.test(at)) return at; const d = new Date(at); return Number.isNaN(d.getTime()) ? "" : localDay(d); }

/** To-dos left for today (due today or before, not done). */
export function tasksLeft(tasks: SpotTaskLike[], today: string): SpotTaskLike[] {
  return tasks.filter((t) => !t.done && !t.archived && !!t.dueDate && t.dueDate <= today)
    .sort((a, b) => (a.dueDate + (a.dueTime || "99")).localeCompare(b.dueDate + (b.dueTime || "99")));
}
/** Checked off in the week (Monday on) of `today`, and in the week before. */
export function doneByWeek(tasks: SpotTaskLike[], today: string): { thisWeek: number; lastWeek: number } {
  const start = weekStart(today), before = addDays(start, -7);
  let thisWeek = 0, lastWeek = 0;
  for (const t of tasks) {
    if (!t.done || !t.doneAt) continue;
    const d = dayOf(t.doneAt);
    if (d >= start && d <= today) thisWeek++;
    else if (d >= before && d < start) lastWeek++;
  }
  return { thisWeek, lastWeek };
}
/** "Tasks done 12 / 16": done this week out of done this week plus what's still open and due by Sunday. */
export function weekProgress(tasks: SpotTaskLike[], today: string): { done: number; total: number; change: number } {
  const { thisWeek, lastWeek } = doneByWeek(tasks, today);
  const sunday = addDays(weekStart(today), 6);
  const open = tasks.filter((t) => !t.done && !t.archived && !!t.dueDate && t.dueDate <= sunday).length;
  return { done: thisWeek, total: thisWeek + open, change: thisWeek - lastWeek };
}
/** "↑ 3", "↓ 2", "Same". */
export const changeChip = (n: number) => (n > 0 ? `↑ ${n}` : n < 0 ? `↓ ${-n}` : "Same");

/** Tasks' dark header: "4 left today." and "12 done this week. Nice pace." */
export function spotTasksHead(tasks: SpotTaskLike[], today: string): { title: string; line: string } {
  const left = tasksLeft(tasks, today).length;
  const { thisWeek, lastWeek } = doneByWeek(tasks, today);
  const title = left ? `${left} left today.` : "All done for today.";
  const pace = thisWeek === 0 ? "" : thisWeek >= lastWeek ? " Nice pace." : "";
  const line = thisWeek ? `${thisWeek} done this week.${pace}` : "Nothing checked off yet this week.";
  return { title, line };
}

export type SpotFilter = "today" | "upcoming" | "shared" | "done";
export const SPOT_FILTERS: { id: SpotFilter; label: string }[] = [{ id: "today", label: "Today" }, { id: "upcoming", label: "Upcoming" }, { id: "shared", label: "Shared" }, { id: "done", label: "Done" }];

export type SpotGroup = { id: string; name: string; color: string; done: number; total: number; tasks: SpotTaskLike[] };
/** The cards of the Tasks screen: one per list, in the lists' order (then "No list"). Today keeps what was checked
 *  off today in its card ("2 of 4"); Upcoming is what's due after today; Done is everything checked off. */
export function spotGroups(tasks: SpotTaskLike[], lists: SpotList[], filter: SpotFilter, today: string, listId = "all", search = ""): SpotGroup[] {
  const q = search.trim().toLowerCase();
  const pick = tasks.filter((t) => {
    if (t.archived) return false;
    if (listId !== "all" && (t.listId || "") !== listId) return false;
    if (q && !t.title.toLowerCase().includes(q)) return false;
    if (filter === "done") return t.done;
    if (filter === "upcoming") return !t.done && !!t.dueDate && t.dueDate > today;
    if (filter === "today") return t.done ? (!!t.doneAt && dayOf(t.doneAt) === today) || t.dueDate === today : !t.dueDate || t.dueDate <= today;
    return false;
  });
  const order = [...lists.map((l) => l.id), ""];
  const known = new Set(lists.map((l) => l.id));
  const groups: SpotGroup[] = [];
  for (const id of order) {
    const mine = pick.filter((t) => (known.has(t.listId || "") ? t.listId || "" : "") === id);
    if (!mine.length) continue;
    const list = lists.find((l) => l.id === id);
    const sorted = [...mine].sort((a, b) => Number(a.done) - Number(b.done)
      || (filter === "done" ? (b.doneAt || "").localeCompare(a.doneAt || "") : (a.dueDate || "9999").localeCompare(b.dueDate || "9999") || (a.dueTime || "99").localeCompare(b.dueTime || "99")));
    groups.push({ id: id || "none", name: list?.name || "No list", color: list?.color || "#a1a1aa", done: mine.filter((t) => t.done).length, total: mine.length, tasks: sorted });
  }
  return groups;
}

/** Under a to-do's name: "2:00 PM", "Tomorrow", "Dec 28 · Errands", "Overdue · Dec 20". */
export function spotWhen(t: SpotTaskLike, today: string, listName = ""): string {
  let when = "";
  if (t.dueDate) {
    if (t.dueDate < today && !t.done) when = `Overdue · ${shortDay(t.dueDate)}`;
    else if (t.dueDate === today) when = t.dueTime ? clock12(t.dueTime) : "Today";
    else if (t.dueDate === addDays(today, 1)) when = t.dueTime ? `Tomorrow, ${clock12(t.dueTime)}` : "Tomorrow";
    else when = shortDay(t.dueDate) + (t.dueTime ? `, ${clock12(t.dueTime)}` : "");
  }
  return [when, listName].filter(Boolean).join(" · ");
}
function shortDay(day: string): string { return new Date(`${day}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }); }

/** "JR" from "Jermaine Robinson", "J" from "jermaine". */
export function initialsOf(name: string): string {
  // Words that start with a letter only: "Jermaine (Admin)" is "J", never "J(".
  const parts = (name || "").trim().split(/\s+/).filter((w) => /^\p{L}/u.test(w));
  if (!parts.length) return "Y";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** "$842" (no cents), "$1,204". */
export const dollars = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

// ─── The four cards of Overview ─────────────────────────────────────────────
/** One card: what it shows, and which screen it opens (the hub turns `go` into a tap). */
export type SpotCard = { id: string; label: string; value: string; unit?: string; chip?: { text: string; tone: "plain" | "good" | "bad" }; note?: string; bar?: number; go: string };

const monthName = (today: string) => new Date(`${today}T12:00:00`).toLocaleDateString("en-US", { month: "long" });
function tasksCard(tasks: SpotTaskLike[], today: string): SpotCard {
  const w = weekProgress(tasks, today);
  return { id: "tasks", label: "Tasks done", value: String(w.done), unit: `/ ${w.total}`, chip: { text: changeChip(w.change), tone: "plain" }, note: "vs last week", go: "tasks" };
}

/** To-dos still open and due by Sunday. */
function dueWeekCard(tasks: SpotTaskLike[], today: string): SpotCard {
  const sunday = addDays(weekStart(today), 6);
  const n = tasks.filter((t) => !t.done && !t.archived && !!t.dueDate && t.dueDate > today && t.dueDate <= sunday).length;
  return { id: "week", label: "Due this week", value: String(n), unit: n === 1 ? "task" : "tasks", note: n ? "After today" : "Nothing else due", go: "tasks" };
}
/** LifeHub and FamilyHub: tasks done, money spent this month, steps today, the grocery list; and when one of those
 *  isn't on, chores, events or bills in its place. Always four when the hub has that much, never made up. */
export function familyCards(f: {
  on: (section: string) => boolean;
  expenses: { amount: number; date: string }[]; budget: { limit: number }[];
  steps: { today: number; goal: number } | null;
  groceries: { name: string; checked: boolean }[];
  choresLeft: number; eventsToday: number; billsThisWeek: number; notes?: number;
}, tasks: SpotTaskLike[], today: string): SpotCard[] {
  const out: SpotCard[] = [tasksCard(tasks, today)];
  const month = today.slice(0, 7);
  if (f.on("money")) {
    const spent = f.expenses.filter((e) => (e.date || "").slice(0, 7) === month).reduce((n, e) => n + (Number(e.amount) || 0), 0);
    const limit = f.budget.reduce((n, b) => n + (Number(b.limit) || 0), 0);
    out.push({ id: "money", label: `Spent in ${monthName(today)}`, value: dollars(spent), go: "money",
      ...(limit > 0 ? { chip: spent <= limit ? { text: "On budget", tone: "good" as const } : { text: "Over budget", tone: "bad" as const } } : { note: "No budget set" }) });
  }
  if (f.on("health") && f.steps && f.steps.today > 0) out.push({ id: "steps", label: "Steps today", value: f.steps.today.toLocaleString("en-US"), bar: f.steps.goal > 0 ? f.steps.today / f.steps.goal : 0, go: "health" });
  if (f.on("grocery")) {
    const left = f.groceries.filter((g) => !g.checked);
    out.push({ id: "grocery", label: "Grocery list", value: String(left.length), unit: left.length === 1 ? "item" : "items", note: left.length ? listWords(left.map((g) => g.name)) : "All picked up", go: "grocery" });
  }
  if (out.length < 4 && f.on("chores")) out.push({ id: "chores", label: "Chores left", value: String(f.choresLeft), note: f.choresLeft ? "Today" : "All done today", go: "chores" });
  if (out.length < 4 && f.on("calendar")) out.push({ id: "events", label: "Events today", value: String(f.eventsToday), note: f.eventsToday ? "On your calendar" : "A clear day", go: "calendar" });
  if (out.length < 4 && f.on("money")) out.push({ id: "bills", label: "Bills due", value: String(f.billsThisWeek), note: "This week", go: "money" });
  if (out.length < 4) out.push(dueWeekCard(tasks, today));
  if (out.length < 4 && f.on("notes")) out.push({ id: "notes", label: "Notes", value: String(f.notes ?? 0), note: f.notes ? "Saved" : "None yet", go: "notes" });
  return out.slice(0, 4);
}
/** "Eggs, milk, cranberries…" */
export function listWords(names: string[]): string {
  const first = names.slice(0, 3).map((n, i) => (i ? n.toLowerCase() : n)).join(", ");
  return names.length > 3 ? `${first}…` : first;
}

/** WorkHub: tasks done, meetings this week, events today, and students (or notes). */
export function workCards(w: { meetingsThisWeek: number; nextMeeting: string; eventsToday: number; students: number | null; notes: number; unread: number }, tasks: SpotTaskLike[], today: string): SpotCard[] {
  const out: SpotCard[] = [tasksCard(tasks, today)];
  out.push({ id: "meetings", label: "Meetings", value: String(w.meetingsThisWeek), unit: "this week", note: w.nextMeeting || "Nothing booked", go: "iep" });
  out.push({ id: "events", label: "Events today", value: String(w.eventsToday), note: w.eventsToday ? "On your calendar" : "A clear day", go: "calendar" });
  out.push(w.students !== null
    ? { id: "students", label: "Students", value: String(w.students), note: "On your caseload", go: "caseload" }
    : { id: "notes", label: "Notes", value: String(w.notes), note: w.unread ? `${w.unread} unread email${w.unread === 1 ? "" : "s"}` : "Saved", go: "notes" });
  return out;
}
