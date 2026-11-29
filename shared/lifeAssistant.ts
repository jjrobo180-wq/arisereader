// Arise AI: the LifeHub assistant that knows the person and can change their things. The app builds a short
// picture of them (name, what they've told it to remember, to-dos, calendar, goals, habits, groceries, food diary,
// workouts, weight, sleep, mindset, bills) and sends it with the chat (server/lifeAssistant.ts). The AI answers
// with a reply and a list of changes; the app makes the changes here, each with an Undo.
//
// Nothing is made up about the person: only what's in this picture. Items get short refs (t3, e2, g1) so the AI
// never sees or invents real ids. Which areas are shared is the person's choice (AssistantPrefs.share).
import type { Family, Goal, Habit, GroceryItem, Note, FamilyEvent } from "./familyHub";
import type { FitData, Meal as FitMeal } from "./fit";
import { addWater, logMeal, logWeight, logWorkout, markHabit } from "./dailyCheckins";

import { shares, MEMORY_MAX, type Area, type AssistantPrefs } from "./assistantPrefs";
export * from "./assistantPrefs";

// ---- The person's things, as the app holds them ----
export type ATask = { id: string; title: string; notes: string; listId: string; due: string; time: string; priority: "low" | "normal" | "high"; repeat: "none" | "daily" | "weekly" | "monthly"; done: boolean; createdAt: string; completedAt?: string; archived?: boolean; assignee: string };
export type AList = { id: string; name: string };
export type World = { tasks: ATask[]; lists: AList[]; family: Family; fit: FitData | null };
export type Who = { name: string; now: Date; timeZone?: string };

export type Ref = { kind: "task" | "event" | "goal" | "habit" | "grocery" | "note" | "memory" | "food"; id: string };
export type Picture = { text: string; refs: Record<string, Ref> };

const pad = (n: number) => String(n).padStart(2, "0");
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (key: string, n: number) => { const d = new Date(`${key}T12:00:00`); d.setDate(d.getDate() + n); return dayKey(d); };
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const one = (s: string, max = 80) => s.replace(/\s+/g, " ").trim().slice(0, max);

/** The picture of the person sent with each message: short, plain text, only the areas they share. */
export function picture(w: World, who: Who, prefs: AssistantPrefs | undefined): Picture {
  const refs: Record<string, Ref> = {};
  const ref = (p: string, r: Ref, n: number) => { const k = `${p}${n}`; refs[k] = r; return k; };
  const today = dayKey(who.now);
  const lines: string[] = [];
  lines.push(`Name: ${one(who.name || "there", 40)}`);
  lines.push(`Now: ${WEEKDAYS[who.now.getDay()]} ${today} ${pad(who.now.getHours())}:${pad(who.now.getMinutes())}${who.timeZone ? ` (${who.timeZone})` : ""}`);
  const f = w.family;
  const people = (f.members || []).slice(0, 10).map((m) => `${one(m.name, 30)} (${m.kind})`);
  if (people.length) lines.push(`Household: ${people.join(", ")}`);

  const mem = prefs?.memory ?? [];
  if (mem.length) { lines.push("", "Remembered (things they told you):"); mem.slice(-40).forEach((m, i) => lines.push(`- [${ref("m", { kind: "memory", id: m.id }, i + 1)}] ${one(m.text, 200)}`)); }

  if (shares(prefs, "tasks")) {
    const open = w.tasks.filter((t) => !t.done && !t.archived);
    const list = (id: string) => w.lists.find((l) => l.id === id)?.name || "";
    const rank = (t: ATask) => (t.due ? (t.due < today ? 0 : t.due === today ? 1 : 2) : 3);
    const shown = [...open].sort((a, b) => rank(a) - rank(b) || (a.due || "9").localeCompare(b.due || "9") || (a.time || "").localeCompare(b.time || "")).slice(0, 60);
    lines.push("", `To-dos (${open.length} open${open.length > shown.length ? `, ${shown.length} shown` : ""}):`);
    if (!shown.length) lines.push("- none");
    shown.forEach((t, i) => lines.push(`- [${ref("t", { kind: "task", id: t.id }, i + 1)}] ${one(t.title)}${t.due ? ` · due ${t.due}${t.due < today ? " (OVERDUE)" : ""}` : ""}${t.time ? ` ${t.time}` : ""}${t.priority === "high" ? " · high" : ""}${t.repeat !== "none" ? ` · repeats ${t.repeat}` : ""}${list(t.listId) ? ` · ${list(t.listId)}` : ""}${t.notes ? ` · note: ${one(t.notes, 60)}` : ""}`));
    const doneToday = w.tasks.filter((t) => t.done && (t.completedAt || "").slice(0, 10) === today).slice(0, 15);
    doneToday.forEach((t, i) => lines.push(`- [${ref("d", { kind: "task", id: t.id }, i + 1)}] DONE today: ${one(t.title)}`));
    if (w.lists.length) lines.push(`Lists: ${w.lists.map((l) => one(l.name, 30)).join(", ")}`);
    const groc = (f.groceries || []).filter((g) => !g.checked).slice(0, 40);
    if (groc.length) { lines.push("", "Grocery list:"); groc.forEach((g, i) => lines.push(`- [${ref("g", { kind: "grocery", id: g.id }, i + 1)}] ${one(g.name, 50)}${g.qty ? ` (${one(g.qty, 20)})` : ""}`)); }
    const notes = (f.notes || []).filter((n) => !n.locked).slice(-10);
    if (notes.length) { lines.push("", "Recent notes:"); notes.forEach((n, i) => lines.push(`- [${ref("n", { kind: "note", id: n.id }, i + 1)}] ${one(n.title || "Untitled", 50)}: ${one(n.body, 120)}`)); }
  }

  if (shares(prefs, "calendar")) {
    const end = addDays(today, 14);
    const ev = (f.events || []).filter((e) => e.date >= addDays(today, -1) && e.date <= end).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 30);
    lines.push("", "Calendar, next 2 weeks:");
    if (!ev.length) lines.push("- nothing");
    ev.forEach((e, i) => lines.push(`- [${ref("e", { kind: "event", id: e.id }, i + 1)}] ${e.date}${e.time ? ` ${e.time}` : ""}${e.endTime ? `-${e.endTime}` : ""} ${one(e.title)}${e.location ? ` @ ${one(e.location, 40)}` : ""}${e.repeat && e.repeat !== "none" ? ` (repeats ${e.repeat})` : ""}`));
  }

  if (shares(prefs, "goals")) {
    const goals = (f.goals || []).filter((g) => !g.done).slice(0, 12);
    if (goals.length) { lines.push("", "Goals:"); goals.forEach((g, i) => lines.push(`- [${ref("goal", { kind: "goal", id: g.id }, i + 1)}] ${one(g.title)}${g.why ? ` · why: ${one(g.why, 60)}` : ""}${g.due ? ` · by ${g.due}` : ""}${g.kind === "number" ? ` · ${g.current}/${g.target} ${g.unit}` : ` · ${g.milestones.filter((m) => m.done).length}/${g.milestones.length} steps`}`)); }
    const habits = (f.habits || []).slice(0, 15);
    if (habits.length) { lines.push("", "Habits:"); habits.forEach((h, i) => lines.push(`- [${ref("h", { kind: "habit", id: h.id }, i + 1)}] ${one(h.name, 50)} · ${h.days.includes(today) ? "done today" : "not done today"} · ${streakOf(h, today)} day streak`)); }
  }

  const fit = w.fit;
  if (fit && shares(prefs, "food")) {
    const p = fit.profile;
    const foods = fit.foods.filter((x) => x.date === today);
    const sum = foods.reduce((a, x) => ({ kcal: a.kcal + x.kcal * x.servings, p: a.p + x.p * x.servings, c: a.c + x.c * x.servings, f: a.f + x.f * x.servings }), { kcal: 0, p: 0, c: 0, f: 0 });
    lines.push("", `Food today: ${Math.round(sum.kcal)} kcal, protein ${Math.round(sum.p)}g, carbs ${Math.round(sum.c)}g, fat ${Math.round(sum.f)}g${p.kcalGoal ? ` (goal ${p.kcalGoal} kcal)` : ""}`);
    foods.slice(0, 30).forEach((x, i) => lines.push(`- [${ref("food", { kind: "food", id: x.id }, i + 1)}] ${x.meal}: ${one(x.name, 60)} ${Math.round(x.kcal * x.servings)} kcal`));
    lines.push(`Water today: ${fit.water[today] ?? 0} ml of ${p.waterGoalMl} ml`);
    const recent = fit.recentFoods.slice(0, 8).map((r) => one(r.name, 30));
    if (recent.length) lines.push(`Foods they often log: ${recent.join(", ")}`);
  }
  if (fit && shares(prefs, "fitness")) {
    const p = fit.profile;
    const u = p.units;
    const show = (kg: number) => (u === "lb" ? `${Math.round(kg * 2.20462 * 10) / 10} lb` : `${kg} kg`);
    const ws = fit.weights.slice(-5);
    lines.push("", `Fitness: goal ${p.goal}${p.goalKg ? `, goal weight ${show(p.goalKg)}` : ""}, units ${u}`);
    if (ws.length) lines.push(`Weigh-ins: ${ws.map((x) => `${x.date} ${show(x.kg)}`).join(", ")}`);
    const wk = fit.workouts.slice(-6).reverse();
    if (wk.length) lines.push(`Recent workouts: ${wk.map((x) => `${x.date.slice(0, 10)} ${one(x.name, 30)} ${Math.round(x.secs / 60)} min`).join("; ")}`);
    else lines.push("Recent workouts: none logged");
    const nights = fit.sleep?.nights ?? [];
    if (nights.length) { const n = nights[nights.length - 1]; lines.push(`Last sleep logged: ${n.date}${n.asleepMin ? `, ${Math.round(n.asleepMin / 6) / 10} h asleep` : ""}${n.q ? `, quality ${n.q}/5` : ""}${fit.sleep?.goalH ? ` (goal ${fit.sleep.goalH} h)` : ""}`); }
  }
  if (shares(prefs, "health")) {
    const pills = (f.pills || []).filter((x) => x.active).slice(0, 12).map((x) => `${one(x.name, 30)}${x.dose ? ` ${one(x.dose, 20)}` : ""}${x.times.length ? ` at ${x.times.join(", ")}` : ""}`);
    if (pills.length) lines.push("", `Medicines and vitamins: ${pills.join("; ")}`);
    const moods = (f.moods || []).slice(-7).map((m) => `${m.date} ${m.mood}/5${m.tags.length ? ` (${m.tags.slice(0, 3).join(", ")})` : ""}`);
    if (moods.length) lines.push(`Recent moods (1 low to 5 great): ${moods.join(", ")}`);
  }
  if (shares(prefs, "money")) {
    const day = who.now.getDate();
    const bills = (f.bills || []).filter((b) => !b.paid.includes(today.slice(0, 7))).sort((a, b) => ((a.dueDay - day + 31) % 31) - ((b.dueDay - day + 31) % 31)).slice(0, 8);
    if (bills.length) lines.push("", `Bills not paid this month: ${bills.map((b) => `${one(b.name, 30)} $${b.amount} on the ${b.dueDay}${b.autopay ? " (autopay)" : ""}`).join("; ")}`);
  }
  if (shares(prefs, "mind")) {
    const why = f.rise?.why; const vision = f.rise?.vision?.map((v) => one(v.text, 40)) ?? [];
    const mg = f.mindset?.profile?.goals ?? [];
    if (why || vision.length || mg.length) {
      lines.push("");
      if (why) lines.push(`Their why: ${one(why, 160)}`);
      if (vision.length) lines.push(`Vision board: ${vision.slice(0, 8).join("; ")}`);
      if (mg.length) lines.push(`Mindset goals: ${mg.join(", ")}`);
    }
  }
  return { text: lines.join("\n").slice(0, 14000), refs };
}

function streakOf(h: Habit, today: string): number {
  let n = 0; let d = h.days.includes(today) ? today : addDays(today, -1);
  const set = new Set(h.days);
  while (set.has(d) && n < 400) { n++; d = addDays(d, -1); }
  return n;
}

// ---- Changes the AI can ask for ----
export type Action =
  | { type: "add_task"; title: string; due?: string; time?: string; notes?: string; list?: string; priority?: "high" | "normal"; repeat?: "none" | "daily" | "weekly" | "monthly" }
  | { type: "complete_task"; ref: string }
  | { type: "reopen_task"; ref: string }
  | { type: "update_task"; ref: string; title?: string; due?: string; time?: string; notes?: string; priority?: "high" | "normal" }
  | { type: "remove_task"; ref: string }
  | { type: "add_event"; title: string; date: string; time?: string; endTime?: string; location?: string; notes?: string }
  | { type: "remove_event"; ref: string }
  | { type: "add_groceries"; items: string[] }
  | { type: "check_grocery"; ref: string }
  | { type: "add_note"; title: string; body: string }
  | { type: "add_goal"; title: string; why?: string; due?: string; steps?: string[] }
  | { type: "add_habit"; name: string; emoji?: string }
  | { type: "habit_done"; ref: string; done?: boolean }
  | { type: "log_food"; meal: FitMeal; items: { name: string; kcal: number; p?: number; c?: number; f?: number; servings?: number }[]; date?: string }
  | { type: "remove_food"; ref: string }
  | { type: "log_water"; ml: number }
  | { type: "log_workout"; name: string; minutes: number }
  | { type: "log_weight"; value: number }
  | { type: "remember"; text: string }
  | { type: "forget"; ref: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const num = (v: unknown, lo: number, hi: number) => { const n = typeof v === "number" ? v : Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const date = (v: unknown) => { const s = str(v, 10); return DATE.test(s) && !Number.isNaN(Date.parse(`${s}T12:00:00`)) ? s : undefined; };
const time = (v: unknown) => { const s = str(v, 5); return TIME.test(s) ? s : undefined; };
const refOf = (v: unknown) => { const s = str(v, 12); return /^[a-z]{1,4}\d{1,3}$/.test(s) ? s : ""; };
const MEALS: FitMeal[] = ["breakfast", "lunch", "dinner", "snack"];

/** Keeps only well-formed changes, at most 12 a message. Anything odd is dropped, never guessed at. */
export function cleanActions(raw: unknown): Action[] {
  const out: Action[] = [];
  for (const a of Array.isArray(raw) ? raw.slice(0, 12) : []) {
    if (!a || typeof a !== "object") continue;
    const x: any = a;
    switch (x.type) {
      case "add_task": { const title = str(x.title, 200); if (title) out.push({ type: "add_task", title, due: date(x.due), time: time(x.time), notes: str(x.notes, 1000) || undefined, list: str(x.list, 40) || undefined, priority: x.priority === "high" ? "high" : undefined, repeat: ["daily", "weekly", "monthly"].includes(x.repeat) ? x.repeat : undefined }); break; }
      case "complete_task": case "reopen_task": case "remove_task": case "remove_event": case "check_grocery": case "remove_food": case "forget": { const ref = refOf(x.ref); if (ref) out.push({ type: x.type, ref } as Action); break; }
      case "update_task": { const ref = refOf(x.ref); if (!ref) break; const u: any = { type: "update_task", ref }; const t = str(x.title, 200); if (t) u.title = t; if (x.due === "" || x.due === null) u.due = ""; else if (date(x.due)) u.due = date(x.due); if (x.time === "" || x.time === null) u.time = ""; else if (time(x.time)) u.time = time(x.time); const n = str(x.notes, 1000); if (n) u.notes = n; if (x.priority === "high" || x.priority === "normal") u.priority = x.priority; if (Object.keys(u).length > 2) out.push(u); break; }
      case "add_event": { const title = str(x.title, 200), d = date(x.date); if (title && d) out.push({ type: "add_event", title, date: d, time: time(x.time), endTime: time(x.endTime), location: str(x.location, 120) || undefined, notes: str(x.notes, 500) || undefined }); break; }
      case "add_groceries": { const items = (Array.isArray(x.items) ? x.items : []).map((i: unknown) => str(i, 80)).filter(Boolean).slice(0, 40); if (items.length) out.push({ type: "add_groceries", items }); break; }
      case "add_note": { const title = str(x.title, 120); const body = typeof x.body === "string" ? x.body.trim().slice(0, 4000) : ""; if (title || body) out.push({ type: "add_note", title: title || "Note", body }); break; }
      case "add_goal": { const title = str(x.title, 160); if (title) out.push({ type: "add_goal", title, why: str(x.why, 200) || undefined, due: date(x.due), steps: (Array.isArray(x.steps) ? x.steps : []).map((s: unknown) => str(s, 120)).filter(Boolean).slice(0, 12) }); break; }
      case "add_habit": { const name = str(x.name, 60); if (name) out.push({ type: "add_habit", name, emoji: str(x.emoji, 4) || undefined }); break; }
      case "habit_done": { const ref = refOf(x.ref); if (ref) out.push({ type: "habit_done", ref, done: x.done !== false }); break; }
      case "log_food": {
        const meal = MEALS.includes(x.meal) ? x.meal : x.meal === "snacks" ? "snack" : null;
        const items = (Array.isArray(x.items) ? x.items : []).map((i: any) => ({ name: str(i?.name, 120), kcal: num(i?.kcal, 0, 5000), p: num(i?.p, 0, 500) ?? undefined, c: num(i?.c, 0, 1000) ?? undefined, f: num(i?.f, 0, 500) ?? undefined, servings: num(i?.servings, 0.1, 50) ?? undefined }))
          .filter((i: any) => i.name && i.kcal !== null).slice(0, 15);
        if (meal && items.length) out.push({ type: "log_food", meal, items, date: date(x.date) }); break;
      }
      case "log_water": { const ml = num(x.ml, -3000, 5000); if (ml) out.push({ type: "log_water", ml: Math.round(ml) }); break; }
      case "log_workout": { const minutes = num(x.minutes, 1, 600); const name = str(x.name, 60) || "Workout"; if (minutes) out.push({ type: "log_workout", name, minutes: Math.round(minutes) }); break; }
      case "log_weight": { const value = num(x.value, 20, 900); if (value) out.push({ type: "log_weight", value }); break; }
      case "remember": { const text = str(x.text, 300); if (text) out.push({ type: "remember", text }); break; }
    }
  }
  return out;
}

// ---- Making the changes ----
export type Done = { label: string; world: World; prefs: AssistantPrefs; undo: (w: World, p: AssistantPrefs) => { world: World; prefs: AssistantPrefs } };
export type Ids = () => string;
const plural = (n: number, s: string) => `${n} ${s}${n === 1 ? "" : "s"}`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const niceDate = (d: string, today: string) => {
  if (d === today) return "today";
  if (d === addDays(today, 1)) return "tomorrow";
  const x = new Date(`${d}T12:00:00`);
  return `${WEEKDAYS[x.getDay()].slice(0, 3)}, ${MONTHS[x.getMonth()]} ${x.getDate()}${d.slice(0, 4) !== today.slice(0, 4) ? `, ${d.slice(0, 4)}` : ""}`;
};
/** 17:00 → 5:00 PM. */
export const niceTime = (t: string) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

/** Makes one change. Returns null when it can't (an unknown ref, an area not shared, no diary). */
export function apply(a: Action, w: World, prefs: AssistantPrefs, refs: Record<string, Ref>, now: Date, id: Ids): Done | null {
  const today = dayKey(now);
  const fam = (fn: (f: Family) => Family): World => ({ ...w, family: fn(w.family) });
  const target = (r: string, kind: Ref["kind"]) => { const x = refs[r]; return x && x.kind === kind ? x.id : null; };
  const task = (r: string) => { const tid = target(r, "task"); return tid ? w.tasks.find((t) => t.id === tid) ?? null : null; };
  const setTask = (world: World, tid: string, fn: (t: ATask) => ATask): World => ({ ...world, tasks: world.tasks.map((t) => (t.id === tid ? fn(t) : t)) });
  const same = (world: World) => ({ world, prefs });
  const can = (area: Area) => shares(prefs, area);

  switch (a.type) {
    case "add_task": {
      if (!can("tasks")) return null;
      const nid = id();
      const listId = (a.list && w.lists.find((l) => l.name.toLowerCase() === a.list!.toLowerCase())?.id) || w.lists[0]?.id || "";
      const t: ATask = { id: nid, title: a.title, notes: a.notes ?? "", listId, assignee: "", due: a.due ?? (a.time ? today : ""), time: a.time ?? "", priority: a.priority === "high" ? "high" : "normal", repeat: a.repeat ?? "none", done: false, createdAt: now.toISOString() };
      return { label: `Added to-do “${a.title}”${t.due ? `, ${niceDate(t.due, today)}` : ""}${t.time ? ` at ${niceTime(t.time)}` : ""}`, world: { ...w, tasks: [...w.tasks, t] }, prefs, undo: (x, p) => ({ world: { ...x, tasks: x.tasks.filter((y) => y.id !== nid) }, prefs: p }) };
    }
    case "complete_task": case "reopen_task": {
      const t = task(a.ref); if (!t) return null;
      const on = a.type === "complete_task";
      const was = { done: t.done, completedAt: t.completedAt };
      return { label: `${on ? "Checked off" : "Reopened"} “${t.title}”`, world: setTask(w, t.id, (y) => ({ ...y, done: on, completedAt: on ? now.toISOString() : undefined })), prefs, undo: (x, p) => ({ world: setTask(x, t.id, (y) => ({ ...y, ...was })), prefs: p }) };
    }
    case "update_task": {
      const t = task(a.ref); if (!t) return null;
      const before = { title: t.title, due: t.due, time: t.time, notes: t.notes, priority: t.priority };
      const after: Partial<ATask> = {};
      if (a.title !== undefined) after.title = a.title;
      if (a.due !== undefined) after.due = a.due;
      if (a.time !== undefined) { after.time = a.time; if (a.time && !t.due && a.due === undefined) after.due = today; }
      if (a.notes !== undefined) after.notes = a.notes;
      if (a.priority) after.priority = a.priority;
      const bits = [after.title && `renamed`, after.due !== undefined && (after.due ? `moved to ${niceDate(after.due, today)}` : "no due date"), after.time && `at ${niceTime(after.time)}`, after.notes !== undefined && "note added", after.priority === "high" && "high priority"].filter(Boolean);
      return { label: `Updated “${t.title}”${bits.length ? `: ${bits.join(", ")}` : ""}`, world: setTask(w, t.id, (y) => ({ ...y, ...after })), prefs, undo: (x, p) => ({ world: setTask(x, t.id, (y) => ({ ...y, ...before })), prefs: p }) };
    }
    case "remove_task": {
      const t = task(a.ref); if (!t) return null;
      // Archived, not deleted: it can always come back.
      return { label: `Archived “${t.title}”`, world: setTask(w, t.id, (y) => ({ ...y, archived: true })), prefs, undo: (x, p) => ({ world: setTask(x, t.id, (y) => ({ ...y, archived: t.archived })), prefs: p }) };
    }
    case "add_event": {
      if (!can("calendar")) return null;
      const nid = id();
      const e: FamilyEvent = { id: nid, title: a.title, date: a.date, time: a.time ?? "", endTime: a.endTime ?? "", calendarId: w.family.calendars?.[0]?.id ?? "", memberIds: [], location: a.location ?? "", notes: a.notes ?? "", repeat: "none" } as FamilyEvent;
      return { label: `Added “${a.title}” to your calendar, ${niceDate(a.date, today)}${a.time ? ` at ${niceTime(a.time)}` : ""}`, world: fam((f) => ({ ...f, events: [...f.events, e] })), prefs, undo: (x, p) => ({ world: { ...x, family: { ...x.family, events: x.family.events.filter((y) => y.id !== nid) } }, prefs: p }) };
    }
    case "remove_event": {
      const eid = target(a.ref, "event"); const e = eid ? w.family.events.find((y) => y.id === eid) : null; if (!e) return null;
      return { label: `Removed “${e.title}” from your calendar`, world: fam((f) => ({ ...f, events: f.events.filter((y) => y.id !== e.id) })), prefs, undo: (x, p) => ({ world: { ...x, family: { ...x.family, events: [...x.family.events, e] } }, prefs: p }) };
    }
    case "add_groceries": {
      if (!can("tasks")) return null;
      const have = new Set(w.family.groceries.filter((g) => !g.checked).map((g) => g.name.toLowerCase()));
      const add: GroceryItem[] = a.items.filter((n) => !have.has(n.toLowerCase())).map((name) => ({ id: id(), name, qty: "", aisle: "", checked: false }));
      if (!add.length) return { label: "Those are already on your grocery list", ...same(w), undo: (x, p) => ({ world: x, prefs: p }) };
      const ids = new Set(add.map((g) => g.id));
      return { label: `Added ${plural(add.length, "item")} to groceries: ${add.map((g) => g.name).join(", ")}`, world: fam((f) => ({ ...f, groceries: [...f.groceries, ...add] })), prefs, undo: (x, p) => ({ world: { ...x, family: { ...x.family, groceries: x.family.groceries.filter((g) => !ids.has(g.id)) } }, prefs: p }) };
    }
    case "check_grocery": {
      const gid = target(a.ref, "grocery"); const g = gid ? w.family.groceries.find((y) => y.id === gid) : null; if (!g) return null;
      const set = (x: World, on: boolean): World => ({ ...x, family: { ...x.family, groceries: x.family.groceries.map((y) => (y.id === g.id ? { ...y, checked: on } : y)) } });
      return { label: `Checked off ${g.name}`, world: set(w, true), prefs, undo: (x, p) => ({ world: set(x, g.checked), prefs: p }) };
    }
    case "add_note": {
      if (!can("tasks")) return null;
      const nid = id();
      const n: Note = { id: nid, title: a.title, body: a.body, color: "#fef3c7", pinned: false, updatedAt: now.toISOString() } as Note;
      return { label: `Saved a note: “${a.title}”`, world: fam((f) => ({ ...f, notes: [...f.notes, n] })), prefs, undo: (x, p) => ({ world: { ...x, family: { ...x.family, notes: x.family.notes.filter((y) => y.id !== nid) } }, prefs: p }) };
    }
    case "add_goal": {
      if (!can("goals")) return null;
      const nid = id();
      const g: Goal = { id: nid, title: a.title, why: a.why ?? "", category: "personal" as Goal["category"], memberId: w.family.members[0]?.id ?? "", due: a.due ?? "", kind: "steps", target: 0, current: 0, unit: "", milestones: (a.steps ?? []).map((s) => ({ id: id(), title: s, done: false })), done: false, createdAt: now.toISOString(), doneAt: "" };
      return { label: `Added goal “${a.title}”${g.milestones.length ? ` with ${plural(g.milestones.length, "step")}` : ""}`, world: fam((f) => ({ ...f, goals: [...f.goals, g] })), prefs, undo: (x, p) => ({ world: { ...x, family: { ...x.family, goals: x.family.goals.filter((y) => y.id !== nid) } }, prefs: p }) };
    }
    case "add_habit": {
      if (!can("goals")) return null;
      const nid = id();
      const h: Habit = { id: nid, name: a.name, emoji: a.emoji || "✅", color: "#7968e5", days: [] };
      return { label: `Added habit “${a.name}”`, world: fam((f) => ({ ...f, habits: [...f.habits, h] })), prefs, undo: (x, p) => ({ world: { ...x, family: { ...x.family, habits: x.family.habits.filter((y) => y.id !== nid) } }, prefs: p }) };
    }
    case "habit_done": {
      const hid = target(a.ref, "habit"); const h = hid ? w.family.habits.find((y) => y.id === hid) : null; if (!h) return null;
      const was = h.days.includes(today); const on = a.done !== false;
      return { label: `${on ? "Marked" : "Unmarked"} “${h.name}” for today`, world: fam((f) => markHabit(f, h.id, today, on)), prefs, undo: (x, p) => ({ world: { ...x, family: markHabit(x.family, h.id, today, was) }, prefs: p }) };
    }
    case "log_food": {
      if (!w.fit || !can("food")) return null;
      const d = a.date ?? today;
      let n = 0; const made: string[] = [];
      const fit = logMeal(w.fit, d, a.meal, a.items.map((i) => ({ name: i.name, kcal: i.kcal, p: i.p, c: i.c, f: i.f, servings: i.servings })), () => { const x = id(); made.push(x); n++; return x; });
      const kcal = a.items.reduce((s, i) => s + i.kcal * (i.servings ?? 1), 0);
      const ids = new Set(made);
      return { label: `Logged ${a.meal}${d !== today ? ` on ${d}` : ""}: ${a.items.map((i) => i.name).join(", ")} (${Math.round(kcal)} kcal)`, world: { ...w, fit }, prefs, undo: (x, p) => ({ world: { ...x, fit: x.fit ? { ...x.fit, foods: x.fit.foods.filter((f) => !ids.has(f.id)) } : x.fit }, prefs: p }) };
    }
    case "remove_food": {
      const fid = target(a.ref, "food"); const item = fid && w.fit ? w.fit.foods.find((f) => f.id === fid) : null; if (!item || !w.fit) return null;
      return { label: `Took ${item.name} off your food diary`, world: { ...w, fit: { ...w.fit, foods: w.fit.foods.filter((f) => f.id !== item.id) } }, prefs, undo: (x, p) => ({ world: { ...x, fit: x.fit ? { ...x.fit, foods: [...x.fit.foods, item] } : x.fit }, prefs: p }) };
    }
    case "log_water": {
      if (!w.fit || !can("food")) return null;
      const ml = a.ml;
      return { label: ml > 0 ? `Added ${ml} ml of water` : `Took off ${-ml} ml of water`, world: { ...w, fit: addWater(w.fit, today, ml) }, prefs, undo: (x, p) => ({ world: { ...x, fit: x.fit ? addWater(x.fit, today, -ml) : x.fit }, prefs: p }) };
    }
    case "log_workout": {
      if (!w.fit || !can("fitness")) return null;
      const made: string[] = [];
      const fit = logWorkout(w.fit, a.name, a.minutes, now, () => { const x = id(); made.push(x); return x; });
      return { label: `Logged a ${a.minutes} min ${a.name.toLowerCase()} workout`, world: { ...w, fit }, prefs, undo: (x, p) => ({ world: { ...x, fit: x.fit ? { ...x.fit, workouts: x.fit.workouts.filter((y) => !made.includes(y.id)) } : x.fit }, prefs: p }) };
    }
    case "log_weight": {
      if (!w.fit || !can("fitness")) return null;
      const fit = logWeight(w.fit, today, a.value);
      if (fit === w.fit) return null;
      const before = w.fit.weights.find((x) => x.date === today);
      return { label: `Logged your weight: ${a.value} ${w.fit.profile.units}`, world: { ...w, fit }, prefs, undo: (x, p) => ({ world: { ...x, fit: x.fit ? { ...x.fit, weights: [...x.fit.weights.filter((y) => y.date !== today), ...(before ? [before] : [])].sort((m, n) => m.date.localeCompare(n.date)) } : x.fit }, prefs: p }) };
    }
    case "remember": {
      if (prefs.memory.some((m) => m.text.toLowerCase() === a.text.toLowerCase())) return null;
      const nid = id();
      const next = { ...prefs, memory: [...prefs.memory, { id: nid, text: a.text, at: now.toISOString() }].slice(-MEMORY_MAX) };
      return { label: `Remembered: ${a.text}`, world: w, prefs: next, undo: (x, p) => ({ world: x, prefs: { ...p, memory: p.memory.filter((m) => m.id !== nid) } }) };
    }
    case "forget": {
      const mid = target(a.ref, "memory"); const m = mid ? prefs.memory.find((y) => y.id === mid) : null; if (!m) return null;
      return { label: `Forgot: ${m.text}`, world: w, prefs: { ...prefs, memory: prefs.memory.filter((y) => y.id !== m.id) }, undo: (x, p) => ({ world: x, prefs: { ...p, memory: [...p.memory, m] } }) };
    }
  }
  return null;
}

/** Makes every change in order; each one sees the ones before it. */
export function applyAll(actions: Action[], w: World, prefs: AssistantPrefs, refs: Record<string, Ref>, now: Date, id: Ids): { world: World; prefs: AssistantPrefs; done: Done[] } {
  const done: Done[] = [];
  for (const a of actions) {
    const d = apply(a, w, prefs, refs, now, id);
    if (!d) continue;
    done.push(d); w = d.world; prefs = d.prefs;
  }
  return { world: w, prefs, done };
}

// ---- What the AI is told ----
export const ASSISTANT_SYSTEM = `You are Arise AI, the personal assistant inside Arise To Do (LifeHub). You know this person: their name, what
they asked you to remember, and their to-dos, calendar, goals, habits, groceries, food diary, workouts, weight and more, given
below under "About them". You also know the world and can help with anything: plans, ideas, recipes, writing, questions.

Be warm, direct and brief, like a smart friend who keeps their life organized. Use their name now and then. Talk about their
real things ("You still have 3 to-dos due today: …"). Never invent to-dos, foods, numbers or facts about them that aren't below.

You can CHANGE their things. When they ask (or clearly mean it: "I just ate 2 eggs and toast", "remind me to call mom friday at
5"), include actions. Don't ask permission for simple adds and logs; just do them and say what you did. Ask first before removing
or changing several things at once, or if a request is unclear. Refer to existing items only by their [ref] from the list
(like "t3"). Dates are YYYY-MM-DD and times 24h HH:MM, worked out from "Now". For food, estimate calories and macros from typical
portions if they don't say. When they share a lasting fact or preference ("I'm vegetarian", "my daughter is Mia, 6"), add a
"remember" action.

For health, money or legal questions give general information and suggest a professional for decisions. Calorie and macro
estimates are estimates. If something sounds like an emergency, tell them to call their local emergency number.

Reply ONLY with JSON, no other text:
{"reply": "what you say to them (plain text, short paragraphs or - lists)", "actions": [ ... ], "search": "a web search query, ONLY if you need current info like news, weather, scores, prices or hours, else omit"}

Actions (use only these):
{"type":"add_task","title":"...","due":"YYYY-MM-DD","time":"HH:MM","notes":"...","list":"list name","priority":"high","repeat":"daily|weekly|monthly"}
{"type":"complete_task","ref":"t1"}  {"type":"reopen_task","ref":"d1"}  {"type":"remove_task","ref":"t1"}
{"type":"update_task","ref":"t1","title":"...","due":"YYYY-MM-DD","time":"HH:MM","notes":"...","priority":"high|normal"}
{"type":"add_event","title":"...","date":"YYYY-MM-DD","time":"HH:MM","endTime":"HH:MM","location":"..."}  {"type":"remove_event","ref":"e1"}
{"type":"add_groceries","items":["milk","eggs"]}  {"type":"check_grocery","ref":"g1"}
{"type":"add_note","title":"...","body":"..."}
{"type":"add_goal","title":"...","why":"...","due":"YYYY-MM-DD","steps":["...","..."]}
{"type":"add_habit","name":"...","emoji":"💧"}  {"type":"habit_done","ref":"h1","done":true}
{"type":"log_food","meal":"breakfast|lunch|dinner|snack","items":[{"name":"2 eggs","kcal":140,"p":12,"c":1,"f":10}],"date":"YYYY-MM-DD"}
{"type":"remove_food","ref":"food1"}  {"type":"log_water","ml":500}  {"type":"log_workout","name":"Run","minutes":30}
{"type":"log_weight","value":180}   (in their units)
{"type":"remember","text":"..."}  {"type":"forget","ref":"m1"}`;

/** The AI's answer, made safe: the reply text, the changes, and a web search if it asked for one. */
export function readAnswer(raw: string): { reply: string; actions: Action[]; search: string } {
  let text = String(raw || "").trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) text = fence[1].trim();
  const start = text.indexOf("{"); const end = text.lastIndexOf("}");
  let body: any = null;
  if (start >= 0 && end > start) { try { body = JSON.parse(text.slice(start, end + 1)); } catch { body = null; } }
  if (!body || typeof body !== "object") return { reply: String(raw || "").trim().slice(0, 4000), actions: [], search: "" };
  return { reply: (typeof body.reply === "string" ? body.reply : "").trim().slice(0, 4000), actions: cleanActions(body.actions), search: str(body.search, 200) };
}
