// Automations (the owner, Dec 11, 2026): "When … then …" rules people set up once, which the app follows exactly,
// with no AI. For people who'd rather not use AI, and for anyone who wants their routine to run itself.
//
// Where they live: LifeHub and FamilyHub keep them in family.automations (cleaned by cleanFamily), WorkHub in
// workspace.automations. Two kinds of rule:
//  - change rules (a task finished or added) run on the device the change is made on, the moment it's made
//    (runOnChange, called from each hub's save step), so there is no delay and no double run;
//  - clock rules (a time of day, a day of the month, overdue tasks, a calendar event starting or ending) run on the
//    server once a minute (server/hubAutomations.ts, runOnClock), so they work with the app closed.
// Free accounts can keep FREE_AUTOMATIONS switched on across LifeHub and WorkHub; Todo Super App Unlimited has no limit.
// FamilyHub's automations don't count against anyone (like its plugins).

export const FREE_AUTOMATIONS = 3;
export const MAX_AUTOMATIONS = 50;
export const MAX_ACTIONS = 4;
export const MAX_TITLES = 12;
/** The code the server answers with when a free account has no room for another automation. */
export const AUTOMATIONS_FULL = "todo_automations_full";
/** Overdue tasks are checked once a day, at this time. */
export const OVERDUE_CHECK_AT = "08:00";
/** A clock rule the server missed (a restart, say) still runs if it's at most this late. */
export const CATCH_UP_MIN = 180;

export type AutoTrigger =
  | { kind: "daily"; at: string; /** 0 Sunday … 6 Saturday; empty = every day. */ days: number[] }
  | { kind: "monthly"; at: string; /** 1–28. */ day: number }
  | { kind: "taskDone"; /** "" = any list. */ listId: string; /** "" = any task; otherwise words in its title. */ contains: string }
  | { kind: "taskAdded"; listId: string; contains: string }
  | { kind: "overdue"; /** How many days late. */ days: number }
  | { kind: "eventStart"; contains: string }
  | { kind: "eventEnd"; contains: string };

export type DueWhen = "none" | "today" | "tomorrow" | "week";
export type AutoAction =
  | { kind: "addTasks"; titles: string[]; /** "" = the hub's first list. */ listId: string; due: DueWhen; high: boolean }
  | { kind: "moveToday" }
  | { kind: "moveList"; listId: string }
  | { kind: "markHigh" }
  | { kind: "remind"; text: string };

export type Automation = { id: string; name: string; on: boolean; when: AutoTrigger; then: AutoAction[] };
export type AutomationSet = {
  rules: Automation[];
  /** The time zone clock rules run in (the phone's, saved when a rule is made or changed). */
  tz: string;
  /** When each clock rule last ran ("2026-12-11", or "2026-12-11:eventId" for events), so it runs once. */
  ran: Record<string, string>;
};
export type HubKind = "life" | "work";

export const TRIGGER_KINDS: { id: AutoTrigger["kind"]; label: string; clock: boolean; family?: boolean }[] = [
  { id: "daily", label: "At a time of day", clock: true },
  { id: "monthly", label: "On a day of the month", clock: true },
  { id: "taskDone", label: "When I finish a task", clock: false },
  { id: "taskAdded", label: "When a task is added", clock: false },
  { id: "overdue", label: "When a task is overdue", clock: true },
  { id: "eventStart", label: "When a calendar event starts", clock: true, family: true },
  { id: "eventEnd", label: "When a calendar event ends", clock: true, family: true },
];
export const ACTION_KINDS: { id: AutoAction["kind"]; label: string; needsTask?: boolean }[] = [
  { id: "addTasks", label: "Add tasks" },
  { id: "moveToday", label: "Move it to Today", needsTask: true },
  { id: "moveList", label: "Move it to a list", needsTask: true },
  { id: "markHigh", label: "Mark it important", needsTask: true },
  { id: "remind", label: "Send me a reminder" },
];
/** Whether a trigger runs on the server's clock (the rest run when the change is made). */
export const isClock = (t: AutoTrigger) => TRIGGER_KINDS.find((k) => k.id === t.kind)?.clock ?? false;
/** Triggers that hand their actions a task ("it"): finished, added and overdue. */
export const hasTask = (t: AutoTrigger) => t.kind === "taskDone" || t.kind === "taskAdded" || t.kind === "overdue";

// ─── Cleaning ───────────────────────────────────────────────────────────────────────────────────────────────────────
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "");
const clock = (v: unknown, fallback = "08:00") => (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : fallback);
const int = (v: unknown, lo: number, hi: number, fallback: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback; };
const zone = (v: unknown) => { const z = str(v, 60); if (!z) return "UTC"; try { new Intl.DateTimeFormat("en", { timeZone: z }); return z; } catch { return "UTC"; } };

export function cleanTrigger(raw: any): AutoTrigger | null {
  const k = raw?.kind;
  if (k === "daily") return { kind: k, at: clock(raw.at), days: Array.from(new Set((Array.isArray(raw.days) ? raw.days : []).map((d: unknown) => Number(d)).filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6))).sort() as number[] };
  if (k === "monthly") return { kind: k, at: clock(raw.at), day: int(raw.day, 1, 28, 1) };
  if (k === "taskDone" || k === "taskAdded") return { kind: k, listId: str(raw.listId, 100), contains: str(raw.contains, 60) };
  if (k === "overdue") return { kind: k, days: int(raw.days, 1, 30, 1) };
  if (k === "eventStart" || k === "eventEnd") return { kind: k, contains: str(raw.contains, 60) };
  return null;
}
export function cleanAction(raw: any): AutoAction | null {
  const k = raw?.kind;
  if (k === "addTasks") {
    const titles = (Array.isArray(raw.titles) ? raw.titles : []).map((t: unknown) => str(t, 200)).filter(Boolean).slice(0, MAX_TITLES);
    return titles.length ? { kind: k, titles, listId: str(raw.listId, 100), due: (["none", "today", "tomorrow", "week"] as const).includes(raw.due) ? raw.due : "today", high: raw.high === true } : null;
  }
  if (k === "moveToday" || k === "markHigh") return { kind: k };
  if (k === "moveList") { const listId = str(raw.listId, 100); return listId ? { kind: k, listId } : null; }
  if (k === "remind") { const text = str(raw.text, 160); return text ? { kind: k, text } : null; }
  return null;
}
export function cleanAutomation(raw: any): Automation | null {
  const when = cleanTrigger(raw?.when);
  if (!when) return null;
  // An action about "it" needs a trigger that has a task.
  const then = (Array.isArray(raw?.then) ? raw.then : []).map(cleanAction).filter((a: AutoAction | null): a is AutoAction => !!a && (hasTask(when) || !ACTION_KINDS.find((x) => x.id === a.kind)?.needsTask)).slice(0, MAX_ACTIONS);
  if (!then.length) return null;
  const id = str(raw?.id, 40).replace(/[^\w-]/g, "") || `a${Math.random().toString(36).slice(2, 10)}`;
  return { id, name: str(raw?.name, 80), on: raw?.on !== false, when, then };
}
export function cleanAutomations(raw: unknown): AutomationSet | undefined {
  const r: any = raw && typeof raw === "object" ? raw : null;
  if (!r) return undefined;
  const seen = new Set<string>();
  const rules = (Array.isArray(r.rules) ? r.rules : []).map(cleanAutomation).filter((a: Automation | null): a is Automation => !!a && !seen.has(a.id) && !!seen.add(a.id)).slice(0, MAX_AUTOMATIONS);
  const ran: Record<string, string> = {};
  for (const a of rules) { const v = str(r.ran?.[a.id], 160); if (v) ran[a.id] = v; }
  return rules.length ? { rules, tz: zone(r.tz), ran } : undefined;
}
/** How many automations are switched on (what Free's limit counts). */
export const automationsOn = (set: AutomationSet | undefined | null): number => (set?.rules || []).filter((r) => r.on).length;
/** Would this save switch on more automations than Free allows? (An account already over keeps what it has.) */
export const automationsGrowPastFree = (before: number, after: number, limit = FREE_AUTOMATIONS) => after > limit && after > before;
/** Where a hub keeps its automations. */
export const automationsOf = (hub: HubKind, ws: any): AutomationSet | undefined => cleanAutomations(hub === "life" ? ws?.family?.automations : ws?.automations);

// ─── Words for a rule (the list and the builder show these) ────────────────────────────────────────────────────────
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const ampm = (hm: string) => { const [h, m] = hm.split(":").map(Number); const hh = h % 12 || 12; return `${hh}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`; };
const ord = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;
export function whenWords(t: AutoTrigger, listName: (id: string) => string = (id) => id): string {
  const words = (c: string) => (c ? ` with "${c}"` : "");
  switch (t.kind) {
    case "daily": return `${t.days.length === 0 || t.days.length === 7 ? "Every day" : t.days.join(",") === "1,2,3,4,5" ? "Every weekday" : `Every ${t.days.map((d) => DAY_NAMES[d]).join(", ")}`} at ${ampm(t.at)}`;
    case "monthly": return `On the ${ord(t.day)} of every month at ${ampm(t.at)}`;
    case "taskDone": return `When I finish a task${t.listId ? ` in ${listName(t.listId)}` : ""}${words(t.contains)}`;
    case "taskAdded": return `When a task is added${t.listId ? ` to ${listName(t.listId)}` : ""}${words(t.contains)}`;
    case "overdue": return `When a task is ${t.days === 1 ? "a day" : `${t.days} days`} overdue`;
    case "eventStart": return `When a calendar event${words(t.contains)} starts`;
    case "eventEnd": return `When a calendar event${words(t.contains)} ends`;
  }
}
export function thenWords(a: AutoAction, listName: (id: string) => string = (id) => id): string {
  const due: Record<DueWhen, string> = { none: "", today: " for today", tomorrow: " for tomorrow", week: " for a week from now" };
  switch (a.kind) {
    case "addTasks": return a.titles.length === 1 ? `Add "${a.titles[0]}"${due[a.due]}` : `Add ${a.titles.length} tasks${due[a.due]}`;
    case "moveToday": return "Move it to Today";
    case "moveList": return `Move it to ${listName(a.listId)}`;
    case "markHigh": return "Mark it important";
    case "remind": return `Remind me: "${a.text}"`;
  }
}

// ─── Doing the actions on a hub's own data ─────────────────────────────────────────────────────────────────────────
type View = { id: string; title: string; listId: string; due: string; done: boolean };
const LIFE = {
  tasks: (ws: any): View[] => (ws.tasks || []).map((t: any) => ({ id: t.id, title: t.title, listId: t.listId, due: t.due || "", done: !!t.done })),
  lists: (ws: any): { id: string; name: string }[] => ws.lists || [],
  add(ws: any, title: string, listId: string, due: string, high: boolean, makeId: () => string) {
    const lists = LIFE.lists(ws);
    const list = lists.some((l) => l.id === listId) ? listId : lists[0]?.id;
    if (!list || (ws.tasks || []).length >= 4900) return ws;
    const task = { id: makeId(), title: title.slice(0, 200), notes: "", listId: list, assignee: "", due, time: "", priority: high ? "high" : "normal", repeat: "none", done: false, createdAt: new Date().toISOString() };
    return { ...ws, tasks: [task, ...(ws.tasks || [])] };
  },
  update(ws: any, id: string, patch: { due?: string; listId?: string; high?: boolean }) {
    const lists = LIFE.lists(ws);
    return { ...ws, tasks: (ws.tasks || []).map((t: any) => t.id !== id ? t : {
      ...t, ...(patch.due !== undefined ? { due: patch.due } : {}),
      ...(patch.listId && lists.some((l) => l.id === patch.listId) ? { listId: patch.listId } : {}),
      ...(patch.high ? { priority: "high" } : {}),
    }) };
  },
};
const WORK = {
  tasks: (ws: any): View[] => (ws.tasks || []).filter((t: any) => !t.archived).map((t: any) => ({ id: t.id, title: t.title, listId: t.listId || "", due: t.dueDate || "", done: !!t.done })),
  lists: (ws: any): { id: string; name: string }[] => ws.taskLists || [],
  add(ws: any, title: string, listId: string, due: string, high: boolean, makeId: () => string) {
    if ((ws.tasks || []).length >= 4900) return ws;
    const list = WORK.lists(ws).some((l) => l.id === listId) ? listId : "";
    const task = { id: makeId(), title: title.slice(0, 200), dueDate: due, recurring: "", done: false, ...(high ? { priority: "high" } : {}), ...(list ? { listId: list } : {}) };
    return { ...ws, tasks: [task, ...(ws.tasks || [])] };
  },
  update(ws: any, id: string, patch: { due?: string; listId?: string; high?: boolean }) {
    return { ...ws, tasks: (ws.tasks || []).map((t: any) => t.id !== id ? t : {
      ...t, ...(patch.due !== undefined ? { dueDate: patch.due } : {}),
      ...(patch.listId && WORK.lists(ws).some((l) => l.id === patch.listId) ? { listId: patch.listId } : {}),
      ...(patch.high ? { priority: "high" } : {}),
    }) };
  },
};
const adapter = (hub: HubKind) => (hub === "life" ? LIFE : WORK);
export const hubLists = (hub: HubKind, ws: any) => adapter(hub).lists(ws);

/** "YYYY-MM-DD" plus n days. */
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}
const dueFor = (when: DueWhen, today: string) => (when === "none" ? "" : when === "today" ? today : addDays(today, when === "tomorrow" ? 1 : 7));
const matches = (title: string, contains: string) => !contains || title.toLowerCase().includes(contains.toLowerCase());
const defaultId = () => `auto-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** What running a rule did: its changes are in the workspace, its reminders to be sent, and words for a toast. */
export type Fired = { ruleId: string; name: string; did: string[]; reminders: string[] };

function act(hub: HubKind, ws: any, rule: Automation, task: View | null, today: string, makeId: () => string): { ws: any; fired: Fired } {
  const a = adapter(hub);
  const fired: Fired = { ruleId: rule.id, name: rule.name || whenWords(rule.when), did: [], reminders: [] };
  for (const x of rule.then) {
    if (x.kind === "addTasks") {
      for (const title of [...x.titles].reverse()) ws = a.add(ws, title, x.listId, dueFor(x.due, today), x.high, makeId);
      fired.did.push(x.titles.length === 1 ? `added "${x.titles[0]}"` : `added ${x.titles.length} tasks`);
    } else if (x.kind === "remind") {
      fired.reminders.push(x.text); fired.did.push("sent a reminder");
    } else if (task) {
      if (x.kind === "moveToday") { ws = a.update(ws, task.id, { due: today }); fired.did.push(`moved "${task.title}" to Today`); }
      if (x.kind === "moveList") { ws = a.update(ws, task.id, { listId: x.listId }); fired.did.push(`moved "${task.title}"`); }
      if (x.kind === "markHigh") { ws = a.update(ws, task.id, { high: true }); fired.did.push(`marked "${task.title}" important`); }
    }
  }
  return { ws, fired };
}

/**
 * Change rules: compares the hub before and after one change and runs the rules whose task was just finished or
 * added. Tasks the rules add are not looked at again (a rule can't set itself off). Returns the same object when
 * nothing ran, so a hub's save step can tell.
 */
export function runOnChange(hub: HubKind, before: any, after: any, today: string, makeId: () => string = defaultId): { workspace: any; fired: Fired[] } {
  const set = automationsOf(hub, after);
  const rules = (set?.rules || []).filter((r) => r.on && (r.when.kind === "taskDone" || r.when.kind === "taskAdded"));
  if (!rules.length || !before || before === after) return { workspace: after, fired: [] };
  const a = adapter(hub);
  const old = new Map(a.tasks(before).map((t) => [t.id, t]));
  const now = a.tasks(after);
  const finished = now.filter((t) => t.done && old.has(t.id) && !old.get(t.id)!.done);
  const added = now.filter((t) => !old.has(t.id));
  if (!finished.length && !added.length) return { workspace: after, fired: [] };
  let ws = after; const fired: Fired[] = [];
  for (const rule of rules) {
    const w = rule.when as Extract<AutoTrigger, { kind: "taskDone" | "taskAdded" }>;
    for (const t of w.kind === "taskDone" ? finished : added) {
      if ((w.listId && t.listId !== w.listId) || !matches(t.title, w.contains)) continue;
      const out = act(hub, ws, rule, t, today, makeId);
      ws = out.ws; fired.push(out.fired);
    }
  }
  return { workspace: ws, fired };
}

/** The family calendar's events that happen on a day (LifeHub and FamilyHub). Repeats are worked out by `occurs`. */
type EventLike = { id: string; title: string; date: string; time: string; endTime: string };

/**
 * Clock rules: everything due at this local moment (`date` and `minutes` past midnight in the rules' time zone) that
 * hasn't run yet today. Late ones run if they're at most CATCH_UP_MIN late. Records what ran in the set's `ran`.
 */
export function runOnClock(hub: HubKind, workspace: any, local: { date: string; minutes: number; weekday: number }, occurs: (e: any, date: string) => boolean = (e, d) => e.date === d, makeId: () => string = defaultId): { workspace: any; fired: Fired[] } {
  const set = automationsOf(hub, workspace);
  if (!set) return { workspace, fired: [] };
  const toMin = (hm: string) => { const [h, m] = hm.split(":").map(Number); return h * 60 + m; };
  const due = (at: string) => { const late = local.minutes - toMin(at); return late >= 0 && late <= CATCH_UP_MIN; };
  let ws = workspace; const fired: Fired[] = []; const ran = { ...set.ran };
  const events: EventLike[] = hub === "life" ? (workspace?.family?.events || []).filter((e: any) => e?.time && occurs(e, local.date)) : [];
  for (const rule of set.rules) {
    if (!rule.on || !isClock(rule.when)) continue;
    const w = rule.when;
    if (w.kind === "daily" || w.kind === "monthly" || w.kind === "overdue") {
      const at = w.kind === "overdue" ? OVERDUE_CHECK_AT : w.at;
      if (ran[rule.id] === local.date || !due(at)) continue;
      if (w.kind === "daily" && w.days.length && !w.days.includes(local.weekday)) continue;
      if (w.kind === "monthly" && Number(local.date.slice(8, 10)) !== w.day) continue;
      ran[rule.id] = local.date;
      if (w.kind === "overdue") {
        const cutoff = addDays(local.date, -w.days);
        const late = adapter(hub).tasks(ws).filter((t) => !t.done && t.due && t.due <= cutoff);
        for (const t of late.slice(0, 25)) { const out = act(hub, ws, rule, t, local.date, makeId); ws = out.ws; fired.push(out.fired); }
      } else {
        const out = act(hub, ws, rule, null, local.date, makeId); ws = out.ws; fired.push(out.fired);
      }
    } else if (w.kind === "eventStart" || w.kind === "eventEnd") {
      for (const e of events) {
        const at = w.kind === "eventStart" ? e.time : e.endTime;
        if (!at || !matches(e.title, w.contains) || !due(at) || local.minutes - toMin(at) > 30) continue;
        const key = `${local.date}:${e.id}`;
        if ((ran[rule.id] || "").split("|").includes(key)) continue;
        ran[rule.id] = [key, ...(ran[rule.id] || "").split("|").filter((k) => k.startsWith(local.date))].slice(0, 6).join("|");
        const out = act(hub, ws, rule, null, local.date, makeId);
        ws = out.ws; fired.push({ ...out.fired, reminders: out.fired.reminders.map((r) => r.replace(/\{event\}/gi, e.title)) });
      }
    }
  }
  if (!fired.length && JSON.stringify(ran) === JSON.stringify(set.ran)) return { workspace, fired };
  const nextSet: AutomationSet = { ...set, ran };
  ws = hub === "life" ? { ...ws, family: { ...ws.family, automations: nextSet } } : { ...ws, automations: nextSet };
  return { workspace: ws, fired };
}

/**
 * Minutes until any clock rule could next be due (so the server knows when to look again), at most a day.
 * Null when the hub has no clock rules switched on.
 */
export function minutesToNextClock(hub: HubKind, workspace: any, local: { date: string; minutes: number; weekday: number }, occurs: (e: any, date: string) => boolean = (e, d) => e.date === d): number | null {
  const set = automationsOf(hub, workspace);
  const rules = (set?.rules || []).filter((r) => r.on && isClock(r.when));
  if (!rules.length) return null;
  const toMin = (hm: string) => { const [h, m] = hm.split(":").map(Number); return h * 60 + m; };
  const untilAt = (at: string) => { const d = toMin(at) - local.minutes; return d > 0 ? d : d + 1440; };
  let best = 1440;
  for (const r of rules) {
    const w = r.when;
    if (w.kind === "daily" || w.kind === "monthly") best = Math.min(best, untilAt(w.at));
    else if (w.kind === "overdue") best = Math.min(best, untilAt(OVERDUE_CHECK_AT));
    else if (hub === "life") {
      const today = (workspace?.family?.events || []).filter((e: any) => e?.time && occurs(e, local.date));
      for (const e of today) { const at = w.kind === "eventStart" ? e.time : e.endTime; if (at && toMin(at) > local.minutes) best = Math.min(best, toMin(at) - local.minutes); }
      best = Math.min(best, 1440 - local.minutes + 1); // tomorrow's events
    }
  }
  return Math.max(1, best);
}

/** A new, empty rule for the builder. */
export function newAutomation(): Automation {
  return { id: `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: "", on: true, when: { kind: "daily", at: "08:00", days: [] }, then: [{ kind: "addTasks", titles: [""], listId: "", due: "today", high: false }] };
}

/** Ready-made rules people can add with one tap. */
export const AUTOMATION_IDEAS: { label: string; make: () => Omit<Automation, "id"> }[] = [
  { label: "Weekly reset every Sunday", make: () => ({ name: "Weekly reset", on: true, when: { kind: "daily", at: "18:00", days: [0] }, then: [{ kind: "addTasks", titles: ["Plan the week", "Clear the inbox", "Tidy the kitchen", "Check the calendar"], listId: "", due: "today", high: false }] }) },
  { label: "Overdue tasks come back to Today", make: () => ({ name: "Bring back overdue tasks", on: true, when: { kind: "overdue", days: 2 }, then: [{ kind: "moveToday" }] }) },
  { label: "Morning reminder to plan the day", make: () => ({ name: "Plan my day", on: true, when: { kind: "daily", at: "07:30", days: [1, 2, 3, 4, 5] }, then: [{ kind: "remind", text: "Take two minutes to plan your day." }] }) },
  { label: "Groceries done → put them away", make: () => ({ name: "Put groceries away", on: true, when: { kind: "taskDone", listId: "", contains: "groceries" }, then: [{ kind: "addTasks", titles: ["Put groceries away"], listId: "", due: "today", high: false }] }) },
  { label: "Pay the bills on the 1st", make: () => ({ name: "Bills", on: true, when: { kind: "monthly", at: "09:00", day: 1 }, then: [{ kind: "addTasks", titles: ["Pay the bills"], listId: "", due: "today", high: true }] }) },
];
