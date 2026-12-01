// Arise Intelligence in WorkHub (client/src/components/LifeAssistant.tsx with hub="work"). WorkHub keeps its own workspace
// (shared/teacherHub.ts); this turns its to-dos, lists and notes into the shape Arise Intelligence already works with, and
// back, and adds the rest of work (meetings, lessons, emails, schedule) to the picture. Students' records (names in
// goals, behavior, services) are only shared when the person turns on "Students" (off by default).
import { kitDef } from "./pluginKit";
import { emptyFamily, type Family } from "./familyHub";
import { normalizeWorkspace, type Workspace } from "./teacherHub";
import { kitBlock, kitTitle, type AList, type ATask, type AssistantPrefs, type Ref } from "./lifeAssistant";
import { cleanAssistant, shares } from "./assistantPrefs";

const RECUR: Record<string, ATask["repeat"]> = { Daily: "daily", Weekly: "weekly", Monthly: "monthly" };
const RECUR_BACK: Record<ATask["repeat"], string> = { none: "", daily: "Daily", weekly: "Weekly", monthly: "Monthly" };

/** WorkHub's to-dos, lists, notes and Arise Intelligence settings, in Arise Intelligence's shape. */
export function workToLife(ws: Workspace): { tasks: ATask[]; lists: AList[]; family: Family } {
  const family = emptyFamily();
  family.notes = (ws.notes || []).filter((n) => !n.locked).map((n) => ({ id: n.id, title: n.title || n.type || "Note", body: n.body, color: n.color || "#fef3c7", pinned: !!n.pinned, updatedAt: n.updatedAt || n.date } as any));
  const a = cleanAssistant((ws as any).assistant);
  if (a) family.assistant = a;
  return {
    tasks: (ws.tasks || []).map((t) => ({ id: t.id, title: t.title, notes: t.notes ?? "", listId: t.listId ?? "", due: t.dueDate || "", time: t.dueTime || "", priority: t.priority === "high" ? "high" : "normal", repeat: RECUR[t.recurring] ?? "none", done: !!t.done, createdAt: "", completedAt: t.doneAt, archived: t.archived, assignee: "" })),
    lists: (ws.taskLists || []).map((l: any) => ({ id: l.id, name: l.name })),
    family,
  };
}

/** Arise Intelligence's changes put back into WorkHub: to-dos (keeping WorkHub's own fields), new notes, its settings. */
export function lifeToWork(ws: Workspace, life: { tasks: ATask[]; family: Family }): Workspace {
  const before = new Map((ws.tasks || []).map((t) => [t.id, t]));
  const tasks = life.tasks.map((t) => {
    const old = before.get(t.id);
    const base = old ?? ({ id: t.id, title: t.title, dueDate: "", recurring: "", done: false } as Workspace["tasks"][number]);
    const next: any = { ...base, title: t.title, dueDate: t.due || "", dueTime: t.time || undefined, recurring: old && RECUR[old.recurring] === t.repeat ? old.recurring : RECUR_BACK[t.repeat], done: t.done, notes: t.notes || undefined, archived: t.archived || undefined };
    if (t.priority === "high") next.priority = "high"; else delete next.priority;
    if (t.listId) next.listId = t.listId;
    if (t.done && !old?.done) next.doneAt = t.completedAt || new Date().toISOString();
    if (!t.done) delete next.doneAt;
    return next;
  });
  const known = new Set((ws.notes || []).map((n) => n.id));
  const lifeNotes = new Map(life.family.notes.map((n) => [n.id, n]));
  const notes = [
    ...(ws.notes || []).filter((n) => n.locked || lifeNotes.has(n.id)).map((n) => { const l = lifeNotes.get(n.id); return l ? { ...n, title: l.title, body: l.body } : n; }),
    ...life.family.notes.filter((n) => !known.has(n.id)).map((n) => ({ id: n.id, student: "", type: "Note", body: n.body, date: (n.updatedAt || new Date().toISOString()).slice(0, 10), title: n.title, updatedAt: n.updatedAt })),
  ];
  return { ...ws, tasks, notes, ...(life.family.assistant ? { assistant: life.family.assistant } : {}) } as Workspace;
}

const one = (s: unknown, max = 80) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const blob = (v: unknown, max: number) => { let t = ""; try { t = JSON.stringify(v); } catch { t = String(v); } return t.length > max ? `${t.slice(0, max)}…` : t; };

/** WorkKeys the AI may look at and change (the same field names as WorkHub's own). */
export const WORK_KEYS = ["meetings", "lessons", "emails", "schedules", "parentLogs", "assignments", "goals", "behavior", "attendance", "services", "serviceLogs", "students", "gradeScores"] as const;
/** Lists about students: only seen or changed when they share Students with the AI. */
const STUDENT_KEYS = new Set(["parentLogs", "assignments", "goals", "behavior", "attendance", "services", "serviceLogs", "students", "gradeScores",
  "caseload", "parents", "incidents", "oneOnOnes", "makeups", "retakes", "retakePulls", "retakeContacts", "retakeWhere", "gradePlans", "iepNotes", "iepDrafts", "pushInNotes", "goalQuizzes", "minuteBlocks",
  "helpLogs", "ariseRecords", "spedContacts", "pmFiles", "questions", "results", "recorded", "goalIds", "goalsStd", "arise", "profiles"]);
/** WorkHub's settings and bookkeeping, and the lists the main AI handles itself (to-dos, notes). */
const WORK_SKIP = new Set(["tasks", "notes", "layout", "sheetsInstalled", "notesInstalled", "kit", "bundleSet", "superPages", "sections", "layers", "members", "quickAdd", "pinned", "recent", "notify", "visibleTabs", "groupOrder", "pins", "lock", "version", "profile", "kitInstalled",
  "hiddenEvents", "hiddenCalendars", "extraCalendars", "minutesShared", "lessonState", "lessonCalendar", "scheduleOk", "scheduleClashHide", "assistant", "daily", "taskLists", "guideLinks", "calendars", "minuteOptionalDays", "modTests"]);
/** Every WorkHub list the AI may look at and change: all of them but settings, and students' only when shared. */
export function workListKeys(ws: Workspace, studentsShared: boolean): string[] {
  // Never the hub's own settings: what's added to the menu or the order of things (Nov 30, 2026: a tracker it was
  // asked to make went into "sheetsInstalled", the list of added apps, and showed as "Added to sheetsInstalled").
  return Object.keys(ws).filter((k) => Array.isArray((ws as any)[k]) && !WORK_SKIP.has(k) && !/Installed$|Order$|^hidden|^menu|^widget/i.test(k) && (studentsShared || !STUDENT_KEYS.has(k))).sort();
}

/** The rest of WorkHub for the picture: what's coming up, and every list's detail to look at. */
export function workPicture(ws: Workspace, today: string, prefs: AssistantPrefs | undefined): { text: string; more: Record<string, string>; refs: Record<string, Ref> } {
  const lines: string[] = [];
  const more: Record<string, string> = {};
  const refs: Record<string, Ref> = {};
  const students = shares(prefs, "students");
  const plus14 = (() => { const d = new Date(`${today}T12:00:00`); d.setDate(d.getDate() + 14); return d.toISOString().slice(0, 10); })();
  lines.push("This is their WorkHub (work and school). Their personal life (LifeHub) isn't shown here.");
  const meet = (ws.meetings || []).filter((m) => m.date >= today && m.date <= plus14).sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || ""))).slice(0, 15);
  if (meet.length) lines.push("", "Meetings, next 2 weeks:", ...meet.map((m) => `- ${m.date}${m.time ? ` ${m.time}` : ""} ${one(m.type, 30)}${students && m.student ? ` for ${one(m.student, 30)}` : ""}${m.room ? ` · ${one(m.room, 20)}` : ""}`));
  const les = (ws.lessons || []).filter((l) => l.date >= today && l.date <= plus14).slice(0, 10);
  if (les.length) lines.push("", "Lessons coming up:", ...les.map((l) => `- ${l.date} ${one(l.title, 50)}${l.subject ? ` (${one(l.subject, 20)})` : ""}`));
  const mail = (ws.emails || []).filter((e: any) => e.action && !e.done).slice(0, 10);
  if (mail.length) lines.push("", "Emails needing something:", ...mail.map((e) => `- ${one(e.subject, 60)} from ${one(e.from, 30)}: ${one(e.action, 60)}`));
  const dow = new Date(`${today}T12:00:00`).toLocaleDateString("en-US", { weekday: "long" });
  const sched = (ws.schedules || []).filter((s) => s.day === dow || s.day === dow.slice(0, 3)).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 15);
  if (sched.length) lines.push("", `Today's schedule (${dow}):`, ...sched.map((s) => `- ${s.start}-${s.end} ${one(s.label, 40)}${students && s.student ? ` · ${one(s.student, 30)}` : ""}`));
  if (!students) lines.push("", "Students' records aren't shared with you (they can turn on Students in your settings).");
  let n = 0;
  const index: string[] = [];
  const empty: string[] = [];
  for (const key of workListKeys(ws, students)) {
    if (key === "kit") continue; // kit plugins: one by one below
    const list: any[] = Array.isArray((ws as any)[key]) ? (ws as any)[key] : [];
    if (!list.length) { empty.push(`work.${key}`); continue; }
    const k = `work.${key}`;
    more[k] = `${k} (${list.length}${list.length > 40 ? ", newest 40" : ""}):\n${list.slice(-40).map((x) => { const r = `w${++n}`; refs[r] = { kind: "item", id: String(x.id), key: k }; const { id: _id, ...rest } = x; if (!students) { delete (rest as any).student; delete (rest as any).students; delete (rest as any).links; } return `[${r}] ${blob(rest, 280)}`; }).join("\n")}`;
    index.push(`${k} (${list.length})`);
  }
  // WorkHub's kit plugins (Field trips, Volunteers…), each by name with its fields and entries.
  const kits = kitBlock((ws as any).kitInstalled, (ws as any).kit, "work.kit", () => ++n, (p, r, k) => { const key = `w${k}`; refs[key] = r; return key; });
  if (kits.lines.length) { lines.push("", ...kits.lines); Object.assign(more, kits.more); index.push(...kits.index); }
  if (index.length) lines.push("", `WorkHub data you can look at (ask with "look"): ${index.join(", ")}`);
  if (empty.length) lines.push(`WorkHub lists with nothing in them yet (data_add to them): ${empty.join(", ")}`);
  return { text: lines.join("\n"), more, refs };
}

/** A data_add/data_update/data_remove/data_set on a WorkHub list ("work.meetings"), kept to WorkHub's own shape. */
export function applyWorkData(ws: Workspace, a: { type: string; key?: string; ref?: string; item?: any; changes?: any }, refs: Record<string, Ref>, prefs: AssistantPrefs | undefined, id: () => string): { ws: Workspace; label: string; undo: (w: Workspace) => Workspace } | null {
  let key = a.key ?? "", itemId = "";
  if (a.ref) { const r = refs[a.ref]; if (!r || r.kind !== "item" || !r.key?.startsWith("work.")) return null; key = r.key; itemId = r.id; }
  if (!key.startsWith("work.")) return null;
  const name = key.slice(5);
  // Kit entries ("kit") are allowed before the first one exists: the list is made with it.
  if (name !== "kit" && !workListKeys(ws, shares(prefs, "students")).includes(name)) return null;
  const was: any[] = Array.isArray((ws as any)[name]) ? (ws as any)[name] : [];
  let next: any[];
  let label = "";
  const title = (x: any) => one(x?.title ?? x?.subject ?? x?.type ?? x?.label ?? x?.name ?? x?.date ?? "item", 50);
  const kd = (x: any) => (name === "kit" ? kitDef(String(x?.plugin || "")) : undefined);
  if (a.type === "data_add" && a.item && typeof a.item === "object") {
    itemId = id();
    const item = name === "kit" ? { date: new Date().toISOString().slice(0, 10), ...a.item } : a.item;
    next = [...was, { ...item, id: itemId }];
    label = kd(a.item) ? `Added to ${kd(a.item)!.name}: ${kitTitle(a.item.data)}` : `Added to ${name}: ${title(a.item)}`;
  }
  else if (a.type === "data_update" && itemId) { const { id: _i, ...ch } = a.changes || {}; next = was.map((x) => (x.id === itemId ? (name === "kit" && ch.data && typeof ch.data === "object" ? { ...x, ...ch, data: { ...(x.data || {}), ...ch.data } } : { ...x, ...ch }) : x)); label = `Updated ${title(next.find((x) => x.id === itemId))} in ${name}`; }
  else if (a.type === "data_remove" && itemId) { next = was.filter((x) => x.id !== itemId); label = `Removed from ${name}: ${title(was.find((x) => x.id === itemId))}`; }
  else return null;
  const kept = (normalizeWorkspace({ ...ws, [name]: next }) as any)[name];
  if (a.type === "data_add" && !kept?.some((x: any) => x.id === itemId)) return null;
  if (JSON.stringify(kept) === JSON.stringify(was)) return null;
  return { ws: { ...ws, [name]: kept } as Workspace, label, undo: (w) => ({ ...w, [name]: was } as Workspace) };
}
