// What can be changed from Todo Super App's Apple Watch app (native/duo-watch), on any hub (Life, Family, Work).
// The owner, Dec 13, 2026: "I can't edit things, add things, mark off things, to-do list, notes… it needs a whole
// new update". The watch now sends its changes straight to the account (server/watchDuo.ts), so they land even when
// the hub isn't open on the phone; with no internet the phone applies the same changes (client pages). Both use
// these functions, so a change is made the same way whichever road it took.
//
// Every change can be sent twice without harm: a new to-do, note, grocery or event carries the id the watch gave
// it (a second copy is ignored), and checking something off says which way ("done": true or false) instead of
// flipping it.
import { addDays, choreDoneOn, choreDueOn, cleanFamily, toggleChore, type Family } from "./familyHub";
import { markDose } from "./pills";
import { billStatus, payBill, type PlanBill } from "./moneyPlan";
import { nextRepeat } from "./tvActions";
import { toggleTask } from "./hubTasks";

export type WatchEdit = { type: string; hub?: string; [field: string]: unknown };

const str = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim().slice(0, n) : "");
const line = (v: unknown, n: number) => str(v, n).replace(/\s+/g, " ");
const day = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
const hm = (v: unknown) => (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : "");
const has = (a: WatchEdit, k: string) => Object.prototype.hasOwnProperty.call(a, k);
const wantDone = (a: WatchEdit, now: boolean) => (typeof a.done === "boolean" ? a.done : !now);
/** The list without the ones `drop` picks, or the same list when there are none (so "nothing changed" is seen). */
const without = <T,>(list: T[], drop: (x: T) => boolean): T[] => (list.some(drop) ? list.filter((x) => !drop(x)) : list);
/** The list with `change` applied, or the same list when nothing in it changed. */
const changed = <T,>(list: T[], change: (x: T) => T): T[] => { const next = list.map(change); return next.some((x, i) => x !== list[i]) ? next : list; };
const idOf = (a: WatchEdit, makeId: () => string) => { const s = line(a.id, 80); return /^[\w-]{4,80}$/.test(s) ? s : makeId(); };

/** LifeHub or FamilyHub (a saved workspace: { lists, tasks, family }): to-dos, notes, groceries, events, chores,
 *  habits, medicine and bills. Returns the same object when nothing changed. */
export function applyWatchToLife(ws: Record<string, any>, edits: WatchEdit[], today: string, now: string, makeId: () => string): Record<string, any> {
  let tasks: any[] = Array.isArray(ws.tasks) ? ws.tasks : [];
  const lists: any[] = Array.isArray(ws.lists) ? ws.lists : [];
  let family: Family | null = ws.family && typeof ws.family === "object" ? cleanFamily(ws.family) : null;
  const startTasks = tasks, startFamily = family;
  const listOk = (id: unknown) => (typeof id === "string" && lists.some((l) => String(l.id) === id) ? id : null);
  for (const a of edits) {
    const id = line(a.id, 120);
    switch (a.type) {
      case "toggle": {
        const t = tasks.find((x) => x && String(x.id) === id);
        if (!t || wantDone(a, !!t.done) === !!t.done) break;
        const finished = !t.done;
        tasks = tasks.map((x) => (x === t ? { ...x, done: finished, completedAt: finished ? now : undefined } : x));
        if (finished && t.repeat && t.repeat !== "none" && t.due) {
          const due = nextRepeat(String(t.due), t.repeat);
          if (due) tasks = [...tasks, { ...t, id: makeId(), due, done: false, completedAt: undefined, createdAt: now }];
        }
        break;
      }
      case "add": {
        const title = line(a.title, 300);
        const newId = idOf(a, makeId);
        if (!title || tasks.some((x) => x && String(x.id) === newId) || tasks.length >= 5000) break;
        const due = day(a.due);
        tasks = [...tasks, { id: newId, title, notes: str(a.notes, 2000), listId: listOk(a.listId) ?? (lists[0]?.id != null ? String(lists[0].id) : ""), assignee: "", due, time: due ? hm(a.time) : "", priority: a.important === true ? "high" : "normal", repeat: "none", done: false, createdAt: now }];
        break;
      }
      case "edit": {
        if (!tasks.some((x) => x && String(x.id) === id)) break;
        tasks = changed(tasks, (x) => {
          if (!x || String(x.id) !== id) return x;
          const next = { ...x };
          if (has(a, "title") && line(a.title, 300)) next.title = line(a.title, 300);
          if (has(a, "notes")) next.notes = str(a.notes, 2000);
          if (has(a, "due")) { next.due = day(a.due); if (!next.due) next.time = ""; }
          if (has(a, "time")) next.time = next.due ? hm(a.time) : "";
          if (has(a, "important")) next.priority = a.important === true ? "high" : "normal";
          if (has(a, "listId") && listOk(a.listId)) next.listId = a.listId;
          return next;
        });
        break;
      }
      case "delete":
        tasks = without(tasks, (x) => !!x && String(x.id) === id);
        break;
      default:
        if (family) family = applyFamilyEdit(family, a, id, today, now, makeId);
    }
  }
  if (tasks === startTasks && family === startFamily) return ws;
  return { ...ws, tasks, ...(family && family !== startFamily ? { family } : {}) };
}

/** The family's own things (chores, groceries, habits, medicine, bills, notes, calendar). */
function applyFamilyEdit(f: Family, a: WatchEdit, id: string, today: string, now: string, makeId: () => string): Family {
  switch (a.type) {
    case "chore": {
      const c = f.chores.find((x) => x.id === id);
      if (!c || !choreDueOn(c, today, f.choreDone)) return f;
      return wantDone(a, !!choreDoneOn(f, c.id, today)) === !!choreDoneOn(f, c.id, today) ? f : toggleChore(f, c, today, makeId);
    }
    case "grocery": {
      const g = f.groceries.find((x) => x.id === id);
      if (!g || wantDone(a, g.checked) === g.checked) return f;
      return { ...f, groceries: f.groceries.map((x) => (x.id === id ? { ...x, checked: !x.checked } : x)) };
    }
    case "grocery-add": {
      const name = line(a.name, 80), newId = idOf(a, makeId);
      if (!name || f.groceries.some((g) => g.id === newId || (!g.checked && g.name.toLowerCase() === name.toLowerCase()))) return f;
      return { ...f, groceries: [...f.groceries, { id: newId, name, qty: line(a.qty, 20), aisle: "", checked: false }] };
    }
    case "grocery-delete":
      return f.groceries.some((g) => g.id === id) ? { ...f, groceries: f.groceries.filter((g) => g.id !== id) } : f;
    case "grocery-clear":
      return f.groceries.some((g) => g.checked) ? { ...f, groceries: f.groceries.filter((g) => !g.checked) } : f;
    case "habit": {
      const h = f.habits.find((x) => x.id === id);
      if (!h) return f;
      const on = h.days.includes(today);
      if (wantDone(a, on) === on) return f;
      return { ...f, habits: f.habits.map((x) => (x.id !== id ? x : { ...x, days: on ? x.days.filter((d) => d !== today) : [...x.days, today].sort() })) };
    }
    case "pill":
      if (typeof a.pillId !== "string" || typeof a.time !== "string") return f;
      return markDose(f, a.pillId, today, a.time, a.status === "taken" || a.status === "skipped" ? a.status : null, now);
    case "bill": {
      const bills = f.bills as PlanBill[];
      const b = bills.find((x) => x.id === id);
      if (!b) return f;
      const month = today.slice(0, 7), s = billStatus(f.money, b, month, today);
      if (!(s.left > 0)) return f;
      const r = payBill(f.money, bills, id, month, s.left, today, makeId());
      return { ...f, money: r.plan, bills: r.bills };
    }
    case "note-add": {
      const body = str(a.text, 20_000), title = line(a.title, 120), newId = idOf(a, makeId);
      if ((!body && !title) || f.notes.some((n) => n.id === newId)) return f;
      return { ...f, notes: [{ id: newId, title, body, color: "yellow", pinned: false, updatedAt: now }, ...f.notes] };
    }
    case "note-edit": {
      const n = f.notes.find((x) => x.id === id);
      if (!n || n.locked) return f;
      return { ...f, notes: f.notes.map((x) => (x.id !== id ? x : (({ html: _h, ...rest }) => ({ ...rest, ...(has(a, "title") ? { title: line(a.title, 120) } : {}), ...(has(a, "text") ? { body: str(a.text, 20_000) } : {}), updatedAt: now }))(x))) };
    }
    case "note-delete": {
      const n = f.notes.find((x) => x.id === id);
      return n && !n.locked ? { ...f, notes: f.notes.filter((x) => x.id !== id) } : f;
    }
    case "event-add": {
      const title = line(a.title, 120), date = day(a.date), newId = idOf(a, makeId);
      if (!title || !date || f.events.some((e) => e.id === newId)) return f;
      const cal = f.calendars.find((c) => !(c as any).url) ?? f.calendars[0];
      return { ...f, events: [...f.events, { id: newId, title, date, time: hm(a.time), endTime: "", calendarId: cal?.id ?? "family", memberIds: [], location: line(a.location, 80), notes: "", repeat: "none" } as Family["events"][number]] };
    }
    case "event-delete":
      return f.events.some((e) => e.id === id) ? { ...f, events: f.events.filter((e) => e.id !== id) } : f;
    default:
      return f;
  }
}

/** WorkHub (a saved teacher_hub_workspaces copy): to-dos, notes and calendar events. */
export function applyWatchToWork(ws: Record<string, any>, edits: WatchEdit[], today: string, now: string, makeId: () => string): Record<string, any> {
  let tasks: any[] = Array.isArray(ws.tasks) ? ws.tasks : [];
  let notes: any[] = Array.isArray(ws.notes) ? ws.notes : [];
  let events: any[] = Array.isArray(ws.events) ? ws.events : [];
  const lists: any[] = Array.isArray(ws.taskLists) ? ws.taskLists : [];
  const start = { tasks, notes, events };
  const listOk = (v: unknown) => (typeof v === "string" && lists.some((l) => String(l.id) === v) ? v : null);
  for (const a of edits) {
    const id = line(a.id, 120);
    switch (a.type) {
      case "toggle": {
        const t = tasks.find((x) => x && String(x.id) === id);
        if (!t || wantDone(a, !!t.done) === !!t.done) break;
        tasks = toggleTask(tasks, id, today, now).tasks;
        break;
      }
      case "add": {
        const title = line(a.title, 200), newId = idOf(a, makeId);
        if (!title || tasks.some((x) => x && String(x.id) === newId)) break;
        const dueDate = day(a.due), dueTime = dueDate ? hm(a.time) : "", notesText = str(a.notes, 1000), list = listOk(a.listId);
        tasks = [...tasks, { id: newId, title, dueDate, ...(dueTime ? { dueTime } : {}), recurring: "", ...(a.important === true ? { priority: "high" } : {}), ...(notesText ? { notes: notesText } : {}), ...(list ? { listId: list } : {}), done: false }];
        break;
      }
      case "edit": {
        tasks = changed(tasks, (x) => {
          if (!x || String(x.id) !== id) return x;
          const next = { ...x };
          if (has(a, "title") && line(a.title, 200)) next.title = line(a.title, 200);
          if (has(a, "notes")) { const n = str(a.notes, 1000); if (n) next.notes = n; else delete next.notes; }
          if (has(a, "due")) { next.dueDate = day(a.due); if (!next.dueDate) delete next.dueTime; }
          if (has(a, "time")) { const t = next.dueDate ? hm(a.time) : ""; if (t) next.dueTime = t; else delete next.dueTime; }
          if (has(a, "important")) { if (a.important === true) next.priority = "high"; else delete next.priority; }
          if (has(a, "listId") && listOk(a.listId)) next.listId = a.listId;
          return next;
        });
        break;
      }
      case "delete":
        tasks = without(tasks, (x) => !!x && String(x.id) === id);
        break;
      case "note-add": {
        const body = str(a.text, 20_000), title = line(a.title, 120), newId = idOf(a, makeId);
        if ((!body && !title) || notes.some((n) => n && n.id === newId)) break;
        notes = [{ id: newId, student: "", type: "Note", body, date: today, ...(title ? { title } : {}), updatedAt: now }, ...notes];
        break;
      }
      case "note-edit":
        notes = changed(notes, (n) => (!n || n.id !== id || n.locked ? n : (({ html: _h, ...rest }) => ({ ...rest, ...(has(a, "title") ? { title: line(a.title, 120) } : {}), ...(has(a, "text") ? { body: str(a.text, 20_000) } : {}), updatedAt: now }))(n)));
        break;
      case "note-delete":
        notes = without(notes, (n) => !!n && n.id === id && !n.locked);
        break;
      case "event-add": {
        const title = line(a.title, 120), date = day(a.date), newId = idOf(a, makeId);
        if (!title || !date || events.some((e) => e && e.id === newId)) break;
        events = [...events, { id: newId, title, date, start: hm(a.time), end: "", location: line(a.location, 80), notes: "" }];
        break;
      }
      case "event-delete":
        events = without(events, (e) => !!e && e.id === id && !e.calendarId && !e.meetingId);
        break;
    }
  }
  if (tasks === start.tasks && notes === start.notes && events === start.events) return ws;
  return { ...ws, tasks, notes, events };
}

/** Days the watch offers for "when": today, tomorrow, this weekend (Saturday), next week (Monday). */
export function watchDays(today: string): { today: string; tomorrow: string; weekend: string; nextWeek: string } {
  const dow = new Date(`${today}T12:00:00Z`).getUTCDay();
  return { today, tomorrow: addDays(today, 1), weekend: addDays(today, dow === 6 ? 7 : 6 - dow), nextWeek: addDays(today, ((8 - dow) % 7) || 7) };
}
