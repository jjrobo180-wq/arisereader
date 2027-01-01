// Arise Intelligence: the LifeHub assistant that knows the person and can change their things. The app builds a short
// picture of them (name, what they've told it to remember, to-dos, calendar, goals, habits, groceries, food diary,
// workouts, weight, sleep, mindset, bills) and sends it with the chat (server/lifeAssistant.ts). The AI answers
// with a reply and a list of changes; the app makes the changes here, each with an Undo.
//
// Nothing is made up about the person: only what's in this picture. Items get short refs (t3, e2, g1) so the AI
// never sees or invents real ids. Which areas are shared is the person's choice (AssistantPrefs.share).
import { kitDef, type KitDef, type KitRecord } from "./pluginKit";
import { APP_ACTIONS_HELP, cleanAppAct, type AppAct } from "./appActions";
import { MAKE_FILE_HELP, cleanMakeFile, cleanOpenFile, type MakeFile, type OpenFile } from "./officeActions";
import { cleanFamily, occursOn, type Family, type Goal, type Habit, type GroceryItem, type Note, type FamilyEvent } from "./familyHub";
import { cleanFit, goals as fitGoals, type FitData, type Meal as FitMeal } from "./fit";
import { addWater, logMeal, logWeight, logWorkout, markHabit } from "./dailyCheckins";
import { addNight } from "./fitSleep";
import { billStatus, budgetScreen, shiftMonth as addMonths, type PlanBill } from "./moneyPlan";
import { checkinFor, dueOn, isDone, type AcctTask, type Checkin as AcctCheckin } from "./accountability";
import { CATALOG_BY_ID, PROGRAMS, nextProgramDay } from "./fit";
import { digestForAi } from "./fitInsights";

import { shares, DAYS_MAX, MEMORY_MAX, type Area, type AssistantPrefs } from "./assistantPrefs";
import { PLUGIN_COUNT_LABEL } from "./pluginCount";
export * from "./assistantPrefs";

// ---- The person's things, as the app holds them ----
export type ATask = { id: string; title: string; notes: string; listId: string; due: string; time: string; priority: "low" | "normal" | "high"; repeat: "none" | "daily" | "weekly" | "monthly"; done: boolean; createdAt: string; completedAt?: string; archived?: boolean; assignee: string };
export type AList = { id: string; name: string };
export type World = { tasks: ATask[]; lists: AList[]; family: Family; fit: FitData | null;
  /** Today's workout as the Workouts screen shows it ("Today's workout, built for you"), with their swaps and
   *  options (client/src/pages/fit/FitSmart.tsx smartPlanForAi). */
  fitToday?: { title: string; why: string; mins: number; items: { name: string; sets: number; reps: string }[] } | null;
  /** Accountability: the spaces they're in with people they invited (a spouse, a friend), from the server. Read only. */
  acct?: AcctData | null };
export type AcctData = { me: number; tasks: AcctTask[]; checkins: AcctCheckin[]; spaces: { id: string; name: string; members: { userId: number; name: string }[] }[] };
export type Who = { name: string; now: Date; timeZone?: string };

export type Ref = { kind: "task" | "event" | "goal" | "habit" | "grocery" | "note" | "memory" | "food" | "item"; id: string; /** For "item": the list it's in ("recipes", "fit.runs"). */ key?: string };
/** `text` goes with every message; `more` holds the detail of each plugin, sent when the AI asks to look at it. */
export type Picture = { text: string; refs: Record<string, Ref>; more: Record<string, string> };

/** The app around the assistant, so it can talk about and change the app itself. */
export type AppInfo = {
  /** Apps in their menu right now. */
  apps: { id: string; label: string }[];
  /** The whole Plugin Store. */
  gallery: { id: string; name: string; tagline: string; category: string; installed: boolean }[];
  themes: { id: string; name: string; tagline: string }[];
  theme: string;
  night: boolean;
  /** Light or dark follows the device (Automatic). */
  nightAuto?: boolean;
  plan: string;
};

/** Family lists and settings the assistant never reads or writes: the passcode, layout, sync bookkeeping, its own memory. */
const NOT_DATA = new Set(["members", "sections", "sectionOrder", "layers", "widgets", "widgetBoard", "layout", "recaps", "movedToFamily", "familyMoveV", "familyCopies", "familyCopyV", "assistant", "lock",
  "notify", "daily", "news", "notesInstalled", "sheetsInstalled", "kitInstalled", "driveInstalled", "dropInstalled", "briefOff", "tipsOff", "chorePointsCount", "menuOrder", "bundleSet",
  "superPages", "hubOpen", "earshot", "drive", "sheets", "linkPage", "browserMarks", "clocks", "weather", "calendars", "lifePlan",
  // Shown in their own parts of the picture.
  "events", "goals", "habits", "groceries", "notes", "bills", "pills", "moods", "rise", "mindset", "money", "budget", "expenses", "income", "lifeScore"]);
const FIT_KEYS = ["sleep", "runs", "routines", "savedMeals", "fasting", "meds", "cycle", "maxes", "timers", "grocery", "profile", "favFoods", "foodNotes", "prep", "vacation"] as const;
const KIND_KEY: Partial<Record<Ref["kind"], string>> = { event: "events", goal: "goals", habit: "habits", grocery: "groceries", note: "notes" };
const lockedKeys = (f: Family) => new Set((f.lock?.apps ?? []).map(String));

const pad = (n: number) => String(n).padStart(2, "0");
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = (key: string) => new Date(`${key}T12:00:00`);
const addDays = (key: string, n: number) => { const d = new Date(`${key}T12:00:00`); d.setDate(d.getDate() + n); return dayKey(d); };
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const one = (s: string, max = 80) => s.replace(/\s+/g, " ").trim().slice(0, max);

/** The picture of the person sent with each message: short, plain text, only the areas they share. */
export function picture(w: World, who: Who, prefs: AssistantPrefs | undefined, app?: AppInfo): Picture {
  const refs: Record<string, Ref> = {};
  const more: Record<string, string> = {};
  const ref = (p: string, r: Ref, n: number) => { const k = `${p}${n}`; refs[k] = r; return k; };
  const today = dayKey(who.now);
  const lines: string[] = [];
  lines.push(`Name: ${one(who.name || "there", 40)}`);
  lines.push(`Now: ${WEEKDAYS[who.now.getDay()]} ${today} ${pad(who.now.getHours())}:${pad(who.now.getMinutes())}${who.timeZone ? ` (${who.timeZone})` : ""}`);
  // The days around today with their weekdays, worked out here, so "Friday" or "next Tuesday" is never guessed.
  lines.push(`Days (use these, never work a date out yourself): ${Array.from({ length: 16 }, (_, k) => { const d = addDays(today, k - 1); return `${k === 0 ? "yesterday " : k === 1 ? "today " : k === 2 ? "tomorrow " : ""}${WEEKDAYS[fromKey(d).getDay()].slice(0, 3)} ${d}`; }).join(", ")}`);
  const f = w.family;
  const people = (f.members || []).slice(0, 10).map((m) => `${one(m.name, 30)} (${m.kind})`);
  if (people.length) lines.push(`Household: ${people.join(", ")}`);

  const mem = prefs?.memory ?? [];
  if (mem.length) { lines.push("", "Remembered (things they told you, with when):"); mem.slice(-40).forEach((m, i) => lines.push(`- [${ref("m", { kind: "memory", id: m.id }, i + 1)}] ${one(m.text, 200)}${m.at ? ` (told you ${m.at.slice(0, 10)})` : ""}`)); }
  const days = prefs?.days ?? [];
  if (days.length) { lines.push("", "How their days went (they told you; ask about what's still open):"); days.slice(-14).forEach((d) => lines.push(`- ${d.date}${d.mood ? ` mood ${d.mood}/5` : ""}: ${one(d.text, 240)}`)); }

  if (shares(prefs, "tasks")) {
    const open = w.tasks.filter((t) => !t.done && !t.archived);
    const list = (id: string) => w.lists.find((l) => l.id === id)?.name || "";
    const rank = (t: ATask) => (t.due ? (t.due < today ? 0 : t.due === today ? 1 : 2) : 3);
    const shown = [...open].sort((a, b) => rank(a) - rank(b) || (a.due || "9").localeCompare(b.due || "9") || (a.time || "").localeCompare(b.time || "")).slice(0, 40);
    const count = (fn: (t: ATask) => boolean) => open.filter(fn).length;
    const weekEnd = addDays(today, 6);
    lines.push("", `To-dos (${open.length} open${open.length > shown.length ? `, ${shown.length} shown; look at "tasks" for every one` : ""}). Counts (use these): overdue ${count((t) => !!t.due && t.due < today)}, due today ${count((t) => t.due === today)}, due tomorrow ${count((t) => t.due === addDays(today, 1))}, due in the next 7 days ${count((t) => !!t.due && t.due >= today && t.due <= weekEnd)}, no due date ${count((t) => !t.due)}, done today ${w.tasks.filter((t) => t.done && (t.completedAt || "").slice(0, 10) === today).length}:`);
    if (!shown.length) lines.push("- none");
    shown.forEach((t, i) => lines.push(`- [${ref("t", { kind: "task", id: t.id }, i + 1)}] ${one(t.title)}${t.due ? ` · due ${t.due}${t.due < today ? " (OVERDUE)" : ""}` : ""}${t.time ? ` ${t.time}` : ""}${t.priority === "high" ? " · high" : ""}${t.repeat !== "none" ? ` · repeats ${t.repeat}` : ""}${list(t.listId) ? ` · ${list(t.listId)}` : ""}${t.notes ? ` · note: ${one(t.notes, 60)}` : ""}`));
    if (open.length > shown.length) {
      const sorted = [...open].sort((a, b) => rank(a) - rank(b) || (a.due || "9").localeCompare(b.due || "9"));
      more.tasks = `Every open to-do (${open.length}):\n${sorted.slice(shown.length, 600).map((t, i) => `[${ref("t", { kind: "task", id: t.id }, shown.length + i + 1)}] ${one(t.title)}${t.due ? ` · due ${t.due}${t.due < today ? " (OVERDUE)" : ""}` : ""}${t.time ? ` ${t.time}` : ""}${list(t.listId) ? ` · ${list(t.listId)}` : ""}`).join("\n")}`;
    }
    const doneToday = w.tasks.filter((t) => t.done && (t.completedAt || "").slice(0, 10) === today).slice(0, 15);
    doneToday.forEach((t, i) => lines.push(`- [${ref("d", { kind: "task", id: t.id }, i + 1)}] DONE today: ${one(t.title)}`));
    if (w.lists.length) lines.push(`Lists: ${w.lists.map((l) => one(l.name, 30)).join(", ")}`);
    const groc = (f.groceries || []).filter((g) => !g.checked).slice(0, 40);
    if (groc.length) { lines.push("", "Grocery list:"); groc.forEach((g, i) => lines.push(`- [${ref("g", { kind: "grocery", id: g.id }, i + 1)}] ${one(g.name, 50)}${g.qty ? ` (${one(g.qty, 20)})` : ""}`)); }
    const notes = (f.notes || []).filter((n) => !n.locked).slice(-10);
    if (notes.length) { lines.push("", "Recent notes:"); notes.forEach((n, i) => lines.push(`- [${ref("n", { kind: "note", id: n.id }, i + 1)}] ${one(n.title || "Untitled", 50)}: ${one(n.body, 120)}`)); }
  }

  if (shares(prefs, "calendar")) {
    // Every day's events worked out by the app (repeats placed on their real days, skipped days left out).
    const on = (from: number, to: number) => { const out: { e: FamilyEvent; d: string }[] = []; for (let k = from; k <= to; k++) { const d = addDays(today, k); for (const e of f.events || []) if (occursOn(e, d)) out.push({ e, d }); } return out.sort((a, b) => (a.d + (a.e.time || "")).localeCompare(b.d + (b.e.time || ""))); };
    const evRef = new Map<string, string>();
    let en = 0;
    const evRow = ({ e, d }: { e: FamilyEvent; d: string }) => { let r = evRef.get(e.id); if (!r) { r = ref("e", { kind: "event", id: e.id }, ++en); evRef.set(e.id, r); } return `[${r}] ${WEEKDAYS[fromKey(d).getDay()].slice(0, 3)} ${d}${e.time ? ` ${e.time}` : " (all day)"}${e.endTime ? `-${e.endTime}` : ""} ${one(e.title)}${e.location ? ` @ ${one(e.location, 40)}` : ""}${e.repeat && e.repeat !== "none" ? ` (repeats ${e.repeat})` : ""}`; };
    const soon = on(-1, 14);
    lines.push("", `Calendar, yesterday to 2 weeks out, every day worked out by the app (${soon.length} events; today ${soon.filter((x) => x.d === today).length}, tomorrow ${soon.filter((x) => x.d === addDays(today, 1)).length}):`);
    if (!soon.length) lines.push("- nothing");
    soon.slice(0, 60).forEach((x) => lines.push(`- ${evRow(x)}`));
    const later = on(15, 365), before = on(-90, -2);
    if (later.length || before.length) more.calendar = `Calendar beyond 2 weeks, every day worked out by the app:\nComing up (${later.length}):\n${later.slice(0, 400).map(evRow).join("\n")}\n\nThe last 90 days (${before.length}):\n${before.slice(-200).map(evRow).join("\n")}`;
    lines.push(`- For anything further out or in the past, look at "calendar".`);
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
    // The same daily goal the Health & Fitness app shows (its own number, or worked out from their profile).
    const g = fitGoals(p, fit.weights.at(-1)?.kg, who.now);
    lines.push("", `Food today: ${Math.round(sum.kcal)} of ${g.kcal} kcal, so ${g.kcal - Math.round(sum.kcal)} kcal left · protein ${Math.round(sum.p)}/${g.p}g, carbs ${Math.round(sum.c)}/${g.c}g, fat ${Math.round(sum.f)}/${g.f}g${p.kcalGoal ? "" : " (goal from their Health & Fitness profile)"}`);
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
    const todays = fit.workouts.filter((x) => x.date.slice(0, 10) === today);
    lines.push(`Workouts today: ${todays.length ? todays.map((x) => `${one(x.name, 30)} ${Math.round(x.secs / 60)} min`).join("; ") : "none yet"}`);
    const prog = fit.program ? PROGRAMS.find((x) => x.id === fit.program!.id) : undefined;
    if (prog && fit.program) {
      const nx = nextProgramDay(prog, fit.program.done);
      lines.push(`Training program: ${one(prog.name, 40)}, ${fit.program.done.length} days done. Next up (today's workout if they train today): week ${nx.week}, ${one(nx.day.name, 40)}: ${nx.day.items.slice(0, 8).map((e) => `${one(CATALOG_BY_ID.get(e.exId)?.name ?? e.exId, 28)} ${e.sets}x${e.reps}`).join(", ")}`);
    } else lines.push("Training program: none started (Health & Fitness > Train has programs).");
    // The workout on their Workouts screen today (Nov 29, 2026: asked "what workout is planned for today", it said none).
    if (w.fitToday?.items.length) lines.push(`Today's workout, built for them on the Workouts screen (this IS their planned workout today; started from Workouts > Start): ${one(w.fitToday.title, 40)}, about ${w.fitToday.mins} min: ${w.fitToday.items.slice(0, 10).map((e) => `${one(e.name, 30)} ${e.sets}×${e.reps}`).join(", ")}${w.fitToday.why ? ` (${one(w.fitToday.why, 120)})` : ""}`);
    if (fit.routines.length) lines.push(`Saved workout templates: ${fit.routines.slice(0, 10).map((r) => `${one(r.name, 30)} (${r.exercises.length} exercises${r.used ? `, last ${r.used.slice(0, 10)}` : ""})`).join("; ")}`);
    try { more.fitness = digestForAi(fit, who.now); } catch { /* not enough logged yet */ }
    lines.push(`Look at "fitness" for training stats, strength, body trends, sleep and food averages.`);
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
    const month = today.slice(0, 7);
    const m = f.money;
    const rawBills = (f.bills || []) as PlanBill[];
    if (m?.setUp || rawBills.length || (f.budget || []).some((c) => c.limit > 0) || (f.expenses || []).length || Object.keys(m?.months || {}).length) {
      const src = { money: m, bills: rawBills, budget: f.budget || [], expenses: f.expenses || [], income: (f as any).income };
      // Each month exactly as their Budget screen shows it (shared/moneyPlan.ts budgetScreen, the same function the screen uses).
      const monthLines = (mo: string, when: string) => {
        const b = budgetScreen(src, mo, today);
        const pic = b.pic;
        const out = [`Money in ${b.label} (${when}), exactly as their Budget screen shows it:`,
          `- ${b.headline.label}: $${b.headline.value}`,
          b.fourth.label === "Over-planned" || b.fourth.label === "Short" ? `- ${b.fourth.label.toUpperCase()} by $${b.fourth.value} (shown in red: they've planned more than they have)` : `- ${b.fourth.label}: $${b.fourth.value}`,
          `- ${b.onlyHand ? `On hand $${pic.onHand} (expected pay not counted)` : `Coming in $${pic.income} ($${pic.received} received so far)`} · Bills left $${pic.billsLeft} of $${pic.billsOwed} · Spent $${pic.spent} of $${pic.budgeted} planned${pic.goals ? ` · $${pic.goals} to savings goals` : ""}${b.plan.cushion ? ` · cushion $${b.plan.cushion}` : ""}${pic.late ? ` · ${pic.late} bill(s) LATE` : ""}`];
        const spentBy = new Map<string, number>();
        for (const e of f.expenses || []) if (e.date.startsWith(mo)) spentBy.set(e.categoryId, (spentBy.get(e.categoryId) ?? 0) + e.amount);
        const cats = b.budget.filter((c) => c.limit > 0 || spentBy.get(c.id));
        if (cats.length) out.push(`- Budgets: ${cats.map((c) => `${one(c.name, 24)} $${Math.round((spentBy.get(c.id) ?? 0) * 100) / 100} of $${c.limit}`).join("; ")}`);
        const bl = b.bills.map((x) => ({ x, st: billStatus(b.plan, x, mo, b.ref) })).sort((p, q) => (p.st.nextDue || "9").localeCompare(q.st.nextDue || "9"));
        if (bl.length) out.push(`- Bills (${bl.length}, $${pic.billsOwed} in all): ${bl.slice(0, 25).map(({ x, st }) => `${one(x.name, 26)} $${st.owed}${st.nextDue ? ` due ${st.nextDue}` : ""}${st.state === "paid" ? " PAID" : st.state === "late" ? " LATE" : st.left > 0 && st.left < st.owed ? ` ($${st.left} left)` : ""}${x.autopay ? " (autopay)" : ""}`).join("; ")}`);
        return out;
      };
      lines.push("", ...monthLines(month, "this month"));
      const next = addMonths(month, 1);
      lines.push("", ...monthLines(next, "next month"));
      const goalsM = (m.goals || []).slice(0, 8);
      if (goalsM.length) lines.push(`- Savings goals: ${goalsM.map((g: any) => `${one(String(g.name ?? g.title ?? "Goal"), 26)}${g.target ? ` $${g.saved ?? 0}/$${g.target}` : ""}${g.monthly ? `, $${g.monthly}/mo` : ""}`).join("; ")}`);
      let mn = 0;
      const rows = (key: string, list: any[]) => list.map((x) => { const r = ref("$", { kind: "item", id: x.id, key }, ++mn); const { id: _id, ...rest } = x; return `[${r}] ${blob(rest, 260)}`; }).join("\n");
      const otherMonths = [-2, -1, 2, 3, 4, 5].map((k) => monthLines(addMonths(month, k), k < 0 ? `${-k} month${k === -1 ? "" : "s"} ago` : `in ${k} months`).join("\n"));
      more.money = [`Other months, exactly as their Budget screen shows them:\n${otherMonths.join("\n\n")}`,
        `Budget plan (data_set key "money"): ${blob(m, 5000)}`, `Budget categories (key "budget"):\n${rows("budget", f.budget || [])}`, `Bills (key "bills"):\n${rows("bills", rawBills)}`,
        `Expenses, last 2 months (key "expenses"):\n${rows("expenses", (f.expenses || []).filter((e) => e.date >= addDays(today, -62)).slice(-80))}`].join("\n\n");
      lines.push(`- For any other month, or every bill, budget, expense and the income plan, look at "money".`);
    } else lines.push("", "Money: the Budget plugin isn't set up yet.");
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
  // Their history: yesterday and this week at a glance; every day's detail in history.* to look at.
  const hist = historyMore(w, today, prefs);
  Object.assign(more, hist.more);
  if (hist.lines.length) lines.push("", ...hist.lines);
  const totals = appTotals(w, today, prefs);
  if (totals.length) lines.push("", "Totals and averages worked out by the app (quote these; never work one out yourself):", ...totals.map((t) => `- ${t}`));

  // Accountability: what each person in their spaces had due today and whether they did it.
  const acct = w.acct;
  if (acct && acct.spaces.length && shares(prefs, "goals")) {
    const names = new Map<number, string>();
    for (const sp of acct.spaces) for (const m of sp.members) names.set(m.userId, m.userId === acct.me ? "you" : one(m.name, 30));
    lines.push("", `Accountability (${acct.spaces.map((sp) => `${one(sp.name, 30)} with ${sp.members.filter((m) => m.userId !== acct.me).map((m) => one(m.name, 20)).join(", ") || "no one yet"}`).join("; ")}), today:`);
    const byPerson = new Map<number, string[]>();
    for (const t of acct.tasks.filter((x) => dueOn(x, today))) {
      const c = checkinFor(acct.checkins, t.id, today);
      const st = !c ? `not done${t.due ? ` (due by ${t.due})` : ""}` : c.status === "redo" ? "sent back to redo" : c.status === "approved" ? "done, approved" : "done, waiting for approval";
      const l = byPerson.get(t.assignee) ?? []; l.push(`${one(t.title, 50)}: ${st}`); byPerson.set(t.assignee, l);
    }
    if (!byPerson.size) lines.push("- nothing due today");
    for (const [uid, l] of byPerson) lines.push(`- ${names.get(uid) ?? "someone"}: ${l.join("; ")}`);
    const week = acct.checkins.filter((c) => c.day >= addDays(today, -6) && isDone(c));
    const per = new Map<number, number>(); for (const c of week) per.set(c.by, (per.get(c.by) ?? 0) + 1);
    if (per.size) lines.push(`- Done in the last 7 days: ${[...per].map(([uid, n]) => `${names.get(uid) ?? "someone"} ${n}`).join(", ")}`);
  }

  // Everything else in their plugins: listed by name here, the detail sent when the AI asks to look.
  if (shares(prefs, "plugins")) {
    const locked = lockedKeys(f);
    let n = 0;
    const index: string[] = [];
    const empty: string[] = [];
    for (const key of Object.keys(f).sort()) {
      if (NOT_DATA.has(key) || locked.has(key) || key === "kit" || key === "kitInstalled") continue;
      const v: any = (f as any)[key];
      // An empty list is still a plugin they can add to: named, so the AI knows the key for the first entry.
      if (Array.isArray(v) && !v.length) { empty.push(key); continue; }
      if (v == null || (typeof v === "object" && !Array.isArray(v) && !Object.keys(v).length) || typeof v !== "object") continue;
      if (Array.isArray(v)) {
        const rows = v.slice(-300).map((item: any) => {
          if (item && typeof item === "object" && typeof item.id === "string") { const k = ref("x", { kind: "item", id: item.id, key }, ++n); const { id: _id, ...rest } = item; return `[${k}] ${blob(rest, 300)}`; }
          return blob(item, 300);
        });
        more[key] = `${key} (${v.length}${v.length > 300 ? ", newest 300" : ""}):\n${rows.join("\n")}`;
        index.push(`${key} (${v.length})`);
      } else { more[key] = `${key}: ${blob(v, 5000)}`; index.push(key); }
    }
    if (w.fit) for (const key of FIT_KEYS) {
      const v: any = (w.fit as any)[key];
      if (v == null || (Array.isArray(v) && !v.length)) continue;
      const k = `fit.${key}`;
      if (Array.isArray(v)) {
        more[k] = `${k} (${v.length}):\n${v.slice(-40).map((item: any) => (item && typeof item === "object" && typeof item.id === "string" ? (() => { const r = ref("x", { kind: "item", id: item.id, key: k }, ++n); const { id: _id, ...rest } = item; return `[${r}] ${blob(rest, 300)}`; })() : blob(item, 300))).join("\n")}`;
        index.push(`${k} (${v.length})`);
      } else { more[k] = `${k}: ${blob(v, 5000)}`; index.push(k); }
    }
    if (shares(prefs, "tasks")) { const done = w.tasks.filter((t) => t.done && !t.archived).slice(-60); if (done.length) { more.done_tasks = `Checked off to-dos (newest 60):\n${done.map((t, i) => `[${ref("d", { kind: "task", id: t.id }, 100 + i)}] ${one(t.title)}${t.completedAt ? ` · ${t.completedAt.slice(0, 10)}` : ""}`).join("\n")}`; index.push("done_tasks"); } }
    // Kit plugins (640 of them: Supply inventory, Field trips, Volunteers…) keep their entries in one list, "kit":
    // each one is named here with its fields, and its own entries are under its own look key.
    const kits = kitBlock((f as any).kitInstalled, (f as any).kit, "kit", () => ++n, ref);
    if (kits.lines.length) { lines.push("", ...kits.lines); Object.assign(more, kits.more); index.push(...kits.index); }
    if (index.length) lines.push("", `Plugin data you can look at (ask with "look"): ${index.join(", ")}`);
    if (empty.length) lines.push(`Plugin lists with nothing in them yet (data_add to them; look at a similar one for field names): ${empty.join(", ")}`);
  }

  if (app) {
    lines.push("", `Their plan: ${app.plan}. Theme: ${app.themes.find((t) => t.id === app.theme)?.name ?? app.theme}. ${app.night ? "Night" : "Day"} mode.`);
    lines.push(`Apps in their menu: ${app.apps.map((a) => `${one(a.label, 30)} [${a.id}]`).join(", ")}`);
    lines.push(`Plugin Store: ${app.gallery.length} plugins (${app.gallery.filter((g) => g.installed).length} added). Look at "gallery" to see them all.`);
    // Grouped by category, short, so the whole gallery fits in one look.
    const cats = new Map<string, string[]>();
    for (const g of app.gallery) { const l = cats.get(g.category) ?? []; l.push(`${g.id}=${one(g.name, 36)}${g.installed ? "*" : ""}`); cats.set(g.category, l); }
    more.gallery = `Plugin Store (id=name, * means added; add or remove by id):\n${[...cats].map(([c, l]) => `${c}: ${l.join("; ")}`).join("\n")}`;
    lines.push(`Themes: ${app.themes.map((t) => `${t.id} (${one(t.name, 24)})`).join(", ")}`);
  }
  return { text: lines.join("\n").slice(0, 30000), refs, more };
}

/** The week's and month's totals and averages for every tracker, worked out here so the AI only quotes them. */
export function appTotals(w: World, today: string, prefs: AssistantPrefs | undefined): string[] {
  const out: string[] = [];
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const since = (n: number) => addDays(today, -n);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const fit = w.fit, f = w.family;
  if (fit && shares(prefs, "food")) {
    const byDay = new Map<string, { kcal: number; p: number }>();
    for (const x of fit.foods) { const d = byDay.get(x.date) ?? { kcal: 0, p: 0 }; d.kcal += x.kcal * x.servings; d.p += x.p * x.servings; byDay.set(x.date, d); }
    for (const n of [7, 30]) { const ds = [...byDay].filter(([d]) => d >= since(n) && d < today).map(([, v]) => v); if (ds.length) out.push(`Food, last ${n} days (not counting today): logged ${ds.length} days, average ${Math.round(avg(ds.map((v) => v.kcal)))} kcal and ${Math.round(avg(ds.map((v) => v.p)))}g protein a day`); }
    const water = Object.entries(fit.water).filter(([d, ml]) => ml > 0 && d >= since(7) && d < today);
    if (water.length) out.push(`Water, last 7 days: average ${Math.round(avg(water.map(([, ml]) => ml)))} ml on the ${water.length} days logged; goal met ${water.filter(([, ml]) => ml >= fit.profile.waterGoalMl).length} days`);
  }
  if (fit && shares(prefs, "fitness")) {
    for (const n of [7, 30]) { const ws = fit.workouts.filter((x) => x.date.slice(0, 10) >= since(n) && x.date.slice(0, 10) <= today); out.push(`Workouts, last ${n} days: ${ws.length}, ${Math.round(ws.reduce((a, b) => a + b.secs, 0) / 60)} minutes in all`); }
    const nights = (fit.sleep?.nights ?? []).filter((x) => x.asleepMin);
    for (const n of [7, 30]) { const ns = nights.filter((x) => x.date >= since(n)); if (ns.length) out.push(`Sleep, last ${n} nights logged (${ns.length}): average ${r1(avg(ns.map((x) => x.asleepMin! / 60)))} h asleep`); }
    const u = fit.profile.units, show = (kg: number) => (u === "lb" ? `${r1(kg * 2.20462)} lb` : `${r1(kg)} kg`);
    const ws = fit.weights.filter((x) => x.date >= since(30)).sort((a, b) => a.date.localeCompare(b.date));
    if (ws.length >= 2) { const d = ws[ws.length - 1].kg - ws[0].kg; out.push(`Weight, last 30 days: ${show(ws[0].kg)} on ${ws[0].date} to ${show(ws[ws.length - 1].kg)} on ${ws[ws.length - 1].date} (${d <= 0 ? "down" : "up"} ${show(Math.abs(d))})`); }
  }
  if (shares(prefs, "goals")) for (const h of (f.habits || []).slice(0, 15)) {
    const done = new Set(h.days);
    const inLast = (n: number) => Array.from({ length: n }, (_, k) => addDays(today, -k)).filter((d) => done.has(d)).length;
    let best = 0, run = 0; for (const d of [...done].sort()) { run = done.has(addDays(d, -1)) ? run + 1 : 1; best = Math.max(best, run); }
    out.push(`Habit ${one(h.name, 40)}: done ${inLast(7)} of the last 7 days and ${inLast(30)} of the last 30 (today counts); current streak ${streakOf(h, today)}, best streak ${best}`);
  }
  if (shares(prefs, "health") && (f.moods || []).length) for (const n of [7, 30]) { const ms = f.moods.filter((m) => m.date >= since(n)); if (ms.length) out.push(`Mood, last ${n} days: average ${r1(avg(ms.map((m) => m.mood)))}/5 over ${ms.length} check-ins`); }
  if (shares(prefs, "tasks")) { const done = w.tasks.filter((t) => t.done && t.completedAt); out.push(`To-dos checked off: today ${done.filter((t) => String(t.completedAt).slice(0, 10) === today).length}, last 7 days ${done.filter((t) => String(t.completedAt).slice(0, 10) >= since(6)).length}, last 30 days ${done.filter((t) => String(t.completedAt).slice(0, 10) >= since(29)).length}`); }
  if (shares(prefs, "money") && (f.expenses || []).length) {
    const month = today.slice(0, 7), last = addMonths(month, -1);
    const tot = (m: string) => Math.round(f.expenses.filter((e) => e.date.startsWith(m)).reduce((a, e) => a + e.amount, 0) * 100) / 100;
    out.push(`Spending logged: this month $${tot(month)}, last month $${tot(last)}, last 7 days $${Math.round(f.expenses.filter((e) => e.date >= since(6) && e.date <= today).reduce((a, e) => a + e.amount, 0) * 100) / 100}`);
  }
  return out;
}

/** Their whole history, by day: what they ate (totals for every day, every item for the last 3 weeks), workouts
 *  (exercises, sets, weights), weight, sleep, water, habits, checked-off to-dos, spending, journal and moods.
 *  The summary lines (yesterday, the last 7 days) go with every message; the detail is sent when the AI looks. */
export function historyMore(w: World, today: string, prefs: AssistantPrefs | undefined): { lines: string[]; more: Record<string, string> } {
  const more: Record<string, string> = {};
  const lines: string[] = [];
  const yday = addDays(today, -1), weekAgo = addDays(today, -7);
  const fit = w.fit;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const index: string[] = [];
  if (fit && shares(prefs, "food")) {
    const byDay = new Map<string, { kcal: number; p: number; c: number; f: number; n: number }>();
    for (const x of fit.foods) { const d = byDay.get(x.date) ?? { kcal: 0, p: 0, c: 0, f: 0, n: 0 }; d.kcal += x.kcal * x.servings; d.p += x.p * x.servings; d.c += x.c * x.servings; d.f += x.f * x.servings; d.n++; byDay.set(x.date, d); }
    const days = [...byDay.keys()].sort();
    const y = byDay.get(yday);
    lines.push(`Yesterday's food (${yday}): ${y ? `${Math.round(y.kcal)} kcal, protein ${Math.round(y.p)}g, carbs ${Math.round(y.c)}g, fat ${Math.round(y.f)}g (${y.n} items)` : "nothing logged"}`);
    const wk = days.filter((d) => d >= weekAgo && d < today).map((d) => byDay.get(d)!);
    if (wk.length) lines.push(`Last 7 days of food: logged ${wk.length} days, average ${Math.round(wk.reduce((a, b) => a + b.kcal, 0) / wk.length)} kcal and ${Math.round(wk.reduce((a, b) => a + b.p, 0) / wk.length)}g protein a day`);
    if (days.length) {
      const recent = fit.foods.filter((x) => x.date >= addDays(today, -21)).sort((a, b) => a.date.localeCompare(b.date));
      more["history.food"] = `Food, every day logged (date: kcal P/C/F, items):\n${days.slice(-365).map((d) => { const v = byDay.get(d)!; return `${d}: ${Math.round(v.kcal)} kcal ${Math.round(v.p)}/${Math.round(v.c)}/${Math.round(v.f)}g, ${v.n} items`; }).join("\n")}\n\nEvery item, last 3 weeks:\n${recent.map((x) => `${x.date} ${x.meal}: ${one(x.name, 50)} ${Math.round(x.kcal * x.servings)} kcal`).join("\n")}`;
      index.push(`history.food (${days.length} days)`);
    }
    const water = Object.entries(fit.water).filter(([, ml]) => ml > 0).sort();
    if (water.length) { more["history.water"] = `Water by day (ml): ${water.slice(-180).map(([d, ml]) => `${d} ${ml}`).join("; ")}`; index.push("history.water"); }
  }
  if (fit && shares(prefs, "fitness")) {
    const ws = [...fit.workouts].sort((a, b) => a.date.localeCompare(b.date));
    const yw = ws.filter((x) => x.date.slice(0, 10) === yday), wkw = ws.filter((x) => x.date.slice(0, 10) >= weekAgo);
    lines.push(`Yesterday's workouts: ${yw.length ? yw.map((x) => `${one(x.name, 30)} ${Math.round(x.secs / 60)} min`).join("; ") : "none"} · last 7 days: ${wkw.length} workouts, ${Math.round(wkw.reduce((a, b) => a + b.secs, 0) / 60)} min`);
    if (ws.length) {
      more["history.workouts"] = `Every workout (${ws.length}), oldest first:\n${ws.slice(-150).map((x) => `${x.date.slice(0, 10)} ${one(x.name, 30)} ${Math.round(x.secs / 60)} min${x.exercises.length ? `: ${x.exercises.slice(0, 8).map((e) => { const done = e.sets.filter((st) => st.done !== false && !st.warm); const top = done.reduce((m, st) => Math.max(m, st.weight), 0); return `${one(e.name, 24)} ${done.length}x${done[0]?.reps ?? 0}${top ? ` @${top}` : ""}`; }).join(", ")}` : ""}`).join("\n")}`;
      index.push(`history.workouts (${ws.length})`);
    }
    if (fit.weights.length) {
      const u = fit.profile.units; const show = (kg: number) => (u === "lb" ? r1(kg * 2.20462) : r1(kg));
      more["history.weight"] = `Every weigh-in (${u}): ${fit.weights.slice(-365).map((x) => `${x.date} ${show(x.kg)}`).join("; ")}`;
      index.push(`history.weight (${fit.weights.length})`);
    }
    const nights = fit.sleep?.nights ?? [];
    if (nights.length) { more["history.sleep"] = `Every night logged: ${nights.slice(-180).map((n) => `${n.date} ${n.asleepMin ? `${r1(n.asleepMin / 60)}h` : "?"}${n.q ? ` q${n.q}` : ""}`).join("; ")}`; index.push(`history.sleep (${nights.length})`); }
  }
  if (shares(prefs, "tasks")) {
    const done = w.tasks.filter((t) => t.done && t.completedAt).sort((a, b) => String(a.completedAt).localeCompare(String(b.completedAt)));
    const yd = done.filter((t) => String(t.completedAt).slice(0, 10) === yday);
    lines.push(`To-dos checked off yesterday: ${yd.length ? yd.slice(0, 10).map((t) => one(t.title, 40)).join("; ") : "none"} · last 7 days: ${done.filter((t) => String(t.completedAt).slice(0, 10) >= weekAgo).length}`);
    if (done.length) { more["history.tasks"] = `Every checked-off to-do (date: title):\n${done.slice(-400).map((t) => `${String(t.completedAt).slice(0, 10)}: ${one(t.title, 70)}`).join("\n")}`; index.push(`history.tasks (${done.length})`); }
  }
  const f = w.family;
  if (shares(prefs, "goals") && f.habits.length) { more["history.habits"] = f.habits.map((h) => `${one(h.name, 40)}: done on ${h.days.slice(-120).join(", ") || "no days yet"}`).join("\n"); index.push("history.habits"); }
  if (shares(prefs, "money") && (f.expenses || []).length) {
    const cat = new Map((f.budget || []).map((c) => [c.id, c.name]));
    const byMonth = new Map<string, Map<string, number>>();
    for (const e of f.expenses) { const m = e.date.slice(0, 7); const mm = byMonth.get(m) ?? new Map<string, number>(); const k = cat.get(e.categoryId) ?? "Other"; mm.set(k, (mm.get(k) ?? 0) + e.amount); byMonth.set(m, mm); }
    more["history.spending"] = `Spending by month and category:\n${[...byMonth.keys()].sort().slice(-24).map((m) => `${m}: ${[...byMonth.get(m)!].map(([k, v]) => `${one(k, 20)} $${Math.round(v * 100) / 100}`).join(", ")}`).join("\n")}\n\nEvery expense, last year:\n${[...f.expenses].sort((a, b) => a.date.localeCompare(b.date)).filter((e) => e.date >= addDays(today, -365)).slice(-400).map((e) => `${e.date} $${e.amount} ${one(cat.get(e.categoryId) ?? "Other", 20)}${e.note ? `: ${one(e.note, 40)}` : ""}`).join("\n")}`;
    index.push("history.spending");
  }
  if (shares(prefs, "mind") && !lockedKeys(f).has("journal") && (f.journal || []).length) { more["history.journal"] = `Journal (newest last):\n${[...f.journal].sort((a, b) => a.date.localeCompare(b.date)).slice(-120).map((j) => `${j.date}${j.mood ? ` (${one(j.mood, 12)})` : ""} ${one(j.title, 40)}: ${one(j.body, 220)}`).join("\n")}`; index.push("history.journal"); }
  if (shares(prefs, "health") && (f.moods || []).length) { more["history.moods"] = `Moods (1-5): ${f.moods.slice(-180).map((m) => `${m.date} ${m.mood}`).join("; ")}`; index.push("history.moods"); }
  if (index.length) lines.push(`Their full history to look at (ask with "look" for anything about the past: yesterday, last week, averages, records, trends): ${index.join(", ")}`);
  return { lines, more };
}

/** Kit plugins for the picture: each installed one by name and id with its fields, and its entries (newest 30)
 *  under its own look key ("kit.3"), with refs so the AI can change or remove them. Used by LifeHub and WorkHub. */
export function kitBlock(installed: unknown, records: unknown, listKey: string, next: () => number, ref: (p: string, r: Ref, n: number) => string): { lines: string[]; more: Record<string, string>; index: string[] } {
  const ids = Array.isArray(installed) ? (installed as string[]).filter((x) => typeof x === "string") : [];
  const recs: KitRecord[] = Array.isArray(records) ? (records as KitRecord[]).filter((r) => r && typeof r === "object" && typeof r.plugin === "string") : [];
  const lines: string[] = [], more: Record<string, string> = {}, index: string[] = [];
  const defs = [...new Set([...ids, ...recs.map((r) => r.plugin)])].map((id) => kitDef(id)).filter((d): d is KitDef => !!d);
  if (!defs.length) return { lines, more, index };
  // Many kits: their names here and their fields under one look key, so the picture stays within its size.
  const many = defs.length > 20, defKey = `${listKey}.fields`, defLines: string[] = [];
  lines.push(`Kit plugins (entries go in "${listKey}": data_add key "${listKey}" item {"plugin":"<id>","date":"YYYY-MM-DD","data":{<field>:...}}; data_update ref changes {"data":{<fields to change>}})${many ? `; look "${defKey}" for each one's fields` : ""}:`);
  defs.forEach((d, i) => {
    const fields = "fields" in d && Array.isArray((d as any).fields) ? (d as any).fields.map((x: any) => `${x.key}${x.type && x.type !== "text" ? `(${x.type})` : ""}`).join(", ")
      : "items" in d && Array.isArray((d as any).items) ? `checklist items: ${(d as any).items.slice(0, 12).map((x: any) => (typeof x === "string" ? x : x?.label ?? x?.text ?? "")).join(", ")}` : "";
    const mine = recs.filter((r) => r.plugin === d.id);
    const key = `${listKey}.${i + 1}`;
    const full = `- ${d.name} [${d.id}]${fields ? ` fields: ${fields}` : ""}${"statuses" in d && (d as any).statuses ? `; status field "status": ${(d as any).statuses.join("/")}` : ""} · ${mine.length} entries${mine.length ? ` (look "${key}")` : ""}`;
    if (many) { defLines.push(full); lines.push(`- ${d.name} [${d.id}] · ${mine.length}${mine.length ? ` (look "${key}")` : ""}`); } else lines.push(full);
    if (mine.length) {
      more[key] = `${d.name} (${mine.length}${mine.length > 30 ? ", newest 30" : ""}):\n${mine.slice(-30).map((r) => `[${ref("k", { kind: "item", id: r.id, key: listKey }, next())}] ${r.date} ${blob(r.data, 300)}`).join("\n")}`;
      index.push(`${key} (${d.name})`);
    }
  });
  if (many) { more[defKey] = `Kit plugins' fields:\n${defLines.join("\n")}`; index.push(`${defKey} (fields of ${defs.length} kits)`); }
  return { lines, more, index };
}

/** A kit entry's name: its first filled-in field ("Markers", "Zoo trip"). */
export const kitTitle = (data: unknown) => { const v = data && typeof data === "object" ? Object.values(data as object).find((x) => typeof x === "string" && x.trim()) : ""; return one(String(v || "an entry"), 60); };

/** Plugin data as compact JSON, cut to `max` characters. */
function blob(v: unknown, max: number): string {
  let t = "";
  try { t = JSON.stringify(v, (_k, x) => (typeof x === "string" && x.length > 240 ? `${x.slice(0, 240)}…` : x)); } catch { t = String(v); }
  return t.length > max ? `${t.slice(0, max)}…` : t;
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
  /** How their day went, in a line (and a 1-5 mood when they said), kept so it can ask about it later. */
  | { type: "log_day"; text: string; mood?: number; date?: string }
  | { type: "forget"; ref: string }
  | { type: "log_sleep"; bed: string; wake: string; date?: string; quality?: number }
  | { type: "data_add"; key: string; item: Record<string, unknown> }
  | { type: "data_update"; ref: string; changes: Record<string, unknown> }
  | { type: "data_remove"; ref: string }
  | { type: "data_set"; key: string; changes: Record<string, unknown> }
  // The app itself (made by the screen, not here: see AppAction).
  | { type: "add_plugin"; id: string } | { type: "remove_plugin"; id: string }
  | { type: "set_theme"; id: string } | { type: "set_night"; on: boolean; auto?: boolean } | { type: "open_app"; id: string }
  // A premium plugin's own data (Potty Training's reminder and log, any pro-… app): shared/appActions.ts.
  | AppAct
  // A new Doc, Sheet or Slides file (shared/officeActions.ts), saved by the screen, and opening one.
  | MakeFile | OpenFile;
export type AppAction = Extract<Action, { type: "add_plugin" | "remove_plugin" | "set_theme" | "set_night" | "open_app" }>;
export const isAppAction = (a: Action): a is AppAction => ["add_plugin", "remove_plugin", "set_theme", "set_night", "open_app"].includes(a.type);

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const num = (v: unknown, lo: number, hi: number) => { const n = typeof v === "number" ? v : Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const date = (v: unknown) => { const s = str(v, 10); return DATE.test(s) && !Number.isNaN(Date.parse(`${s}T12:00:00`)) ? s : undefined; };
const time = (v: unknown) => { const s = str(v, 5); return TIME.test(s) ? s : undefined; };
const refOf = (v: unknown) => { const s = str(v, 12); return /^([a-z]{1,4}|\$)\d{1,4}$/.test(s) ? s : ""; };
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
      case "log_day": { const text = str(x.text, 400); if (text) out.push({ type: "log_day", text, mood: num(x.mood, 1, 5) ?? undefined, date: date(x.date) }); break; }
      case "log_sleep": { const bed = time(x.bed), wake = time(x.wake); if (bed && wake) out.push({ type: "log_sleep", bed, wake, date: date(x.date), quality: num(x.quality, 1, 5) ?? undefined }); break; }
      case "data_add": { const key = str(x.key, 40); if (/^((fit|work)\.)?[a-zA-Z]+$/.test(key) && x.item && typeof x.item === "object" && !Array.isArray(x.item)) out.push({ type: "data_add", key, item: x.item }); break; }
      case "data_update": { const ref = refOf(x.ref); if (ref && x.changes && typeof x.changes === "object" && !Array.isArray(x.changes)) out.push({ type: "data_update", ref, changes: x.changes }); break; }
      case "data_remove": { const ref = refOf(x.ref); if (ref) out.push({ type: "data_remove", ref }); break; }
      case "data_set": { const key = str(x.key, 40); if (/^((fit|work)\.)?[a-zA-Z]+$/.test(key) && x.changes && typeof x.changes === "object" && !Array.isArray(x.changes)) out.push({ type: "data_set", key, changes: x.changes }); break; }
      case "add_plugin": case "remove_plugin": case "set_theme": case "open_app": { const id = str(x.id, 80); if (/^[\w:.-]+$/.test(id)) out.push({ type: x.type, id } as Action); break; }
      case "set_night": out.push({ type: "set_night", on: x.on !== false, ...(x.auto === true ? { auto: true } : {}) }); break;
      case "app": { const a = cleanAppAct(x); if (a) out.push(a); break; }
      case "make_file": { const f = cleanMakeFile(x); if (f) out.push(f); break; }
      case "open_file": { const f = cleanOpenFile(x); if (f) out.push(f); break; }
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
    case "log_day": {
      const day = a.date || dayKey(now);
      const was = prefs.days ?? [];
      const same = was.find((d) => d.date === day);
      const entry = { date: day, text: same ? `${same.text} ${a.text}`.slice(0, 400) : a.text, ...(a.mood ? { mood: Math.round(a.mood) } : same?.mood ? { mood: same.mood } : {}) };
      const next = { ...prefs, days: [...was.filter((d) => d.date !== day), entry].sort((x, y) => x.date.localeCompare(y.date)).slice(-DAYS_MAX) };
      return { label: `Noted how your day went${a.mood ? ` (${a.mood}/5)` : ""}`, world: w, prefs: next, undo: (x, p) => ({ world: x, prefs: { ...p, days: was } }) };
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
    case "log_sleep": {
      if (!w.fit || !can("fitness")) return null;
      const wakeDay = a.date ?? today;
      const wakeAt = new Date(`${wakeDay}T${a.wake}:00`);
      const bedAt = new Date(`${wakeDay}T${a.bed}:00`);
      if (bedAt >= wakeAt) bedAt.setDate(bedAt.getDate() - 1);
      const before = w.fit.sleep;
      const sleep = addNight(before, bedAt.getTime(), wakeAt.getTime(), a.quality);
      const hours = Math.round((wakeAt.getTime() - bedAt.getTime()) / 36e5 * 10) / 10;
      return { label: `Logged sleep: ${niceTime(a.bed)} to ${niceTime(a.wake)} (${hours} h)`, world: { ...w, fit: { ...w.fit, sleep } }, prefs, undo: (x, p) => ({ world: { ...x, fit: x.fit ? { ...x.fit, sleep: before } : x.fit }, prefs: p }) };
    }
    case "data_add": case "data_update": case "data_remove": case "data_set": {
      if (!can("plugins") && !can("money") && !(a.type !== "data_add" && a.type !== "data_set" && refs[a.ref] && refs[a.ref].kind !== "item")) return null;
      let key = "", itemId = "";
      if (a.type === "data_add" || a.type === "data_set") key = a.key;
      else { const r = refs[a.ref]; if (!r) return null; key = r.kind === "item" ? r.key ?? "" : KIND_KEY[r.kind] ?? ""; itemId = r.id; }
      if (!key) return null;
      const inFit = key.startsWith("fit.");
      const name = inFit ? key.slice(4) : key;
      if (inFit ? !w.fit || !(FIT_KEYS as readonly string[]).includes(name) : NEVER_WRITE.has(name) || !(name in w.family) || lockedKeys(w.family).has(name)) return null;
      if (!inFit && MONEY_KEYS.has(name) && !can("money")) return null;
      const src: any = inFit ? w.fit : w.family;
      const was = src[name];
      let next: any;
      let what = "";
      if (a.type === "data_set") {
        if (Array.isArray(was) || (was != null && typeof was !== "object")) return null;
        next = { ...(was ?? {}), ...a.changes }; what = `Updated ${label(name)}`;
      } else {
        if (!Array.isArray(was ?? [])) return null;
        const list: any[] = Array.isArray(was) ? was : [];
        if (a.type === "data_add") {
          const nid = id();
          // A kit entry: today's date unless given, and named by its plugin ("Added to Field trips: Zoo").
          const item = name === "kit" ? { date: new Date().toISOString().slice(0, 10), ...a.item } : a.item;
          next = [...list, { ...item, id: nid }]; itemId = nid;
          const kd = name === "kit" ? kitDef(String((a.item as any)?.plugin || "")) : undefined;
          what = kd ? `Added to ${kd.name}: ${kitTitle((a.item as any)?.data)}` : `Added to ${label(name)}: ${titleOf(a.item)}`;
        }
        else {
          const at = list.findIndex((x) => x?.id === itemId); if (at < 0) return null;
          if (a.type === "data_remove") { next = list.filter((_, i) => i !== at); const kd = name === "kit" ? kitDef(String(list[at]?.plugin || "")) : undefined; what = kd ? `Removed from ${kd.name}: ${kitTitle(list[at].data)}` : `Removed from ${label(name)}: ${titleOf(list[at])}`; }
          else {
            const { id: _drop, ...changes } = a.changes as any;
            // A kit entry's fields live under "data": changing one field keeps the others.
            const merged = (x: any) => (name === "kit" && changes.data && typeof changes.data === "object" ? { ...x, ...changes, data: { ...(x.data || {}), ...changes.data } } : { ...x, ...changes });
            next = list.map((x, i) => (i === at ? merged(x) : x));
            const kd = name === "kit" ? kitDef(String(next[at]?.plugin || "")) : undefined;
            what = kd ? `Updated ${kitTitle(next[at].data)} in ${kd.name}` : `Updated ${titleOf(next[at])} in ${label(name)}`;
          }
        }
      }
      // Kept to the plugin's own shape: whatever its cleaner wouldn't keep, isn't made.
      const cleaned: any = inFit ? cleanFit({ ...w.fit, [name]: next }) : cleanFamily({ ...w.family, [name]: next });
      const kept = cleaned[name];
      if (a.type === "data_add" && !(Array.isArray(kept) && kept.some((x: any) => x?.id === itemId))) return null;
      if (JSON.stringify(kept) === JSON.stringify(was)) return null;
      const put = (x: World, v: any): World => (inFit ? { ...x, fit: x.fit ? { ...x.fit, [name]: v } : x.fit } : { ...x, family: { ...x.family, [name]: v } });
      return { label: what, world: put(w, kept), prefs, undo: (x, p) => ({ world: put(x, was), prefs: p }) };
    }
  }
  return null;
}

/** Settings and bookkeeping no AI change ever touches (the passcode, layout, sync, what's installed: plugins go through add_plugin). */
const NEVER_WRITE = new Set(["members", "sections", "sectionOrder", "layers", "widgets", "widgetBoard", "layout", "recaps", "movedToFamily", "familyMoveV", "familyCopies", "familyCopyV", "assistant", "lock",
  "notesInstalled", "sheetsInstalled", "kitInstalled", "driveInstalled", "dropInstalled", "briefOff", "tipsOff", "menuOrder", "bundleSet", "superPages", "hubOpen", "drive", "sheets", "earshot"]);
const MONEY_KEYS = new Set(["money", "budget", "expenses", "bills", "income", "jars", "subscriptions", "ious", "giftCards", "allowance"]);
const label = (key: string) => key.replace(/([A-Z])/g, " $1").toLowerCase();
const titleOf = (x: any) => one(String(x?.title ?? x?.name ?? x?.text ?? x?.label ?? x?.note ?? x?.date ?? "item"), 60);

/** Makes every change in order; each one sees the ones before it. */
export function applyAll(actions: Action[], w: World, prefs: AssistantPrefs, refs: Record<string, Ref>, now: Date, id: Ids): { world: World; prefs: AssistantPrefs; done: Done[] } {
  const done: Done[] = [];
  for (const a of actions) {
    // The app itself and premium plugins' own data are changed by the screen (LifeAssistant, lib/aiAppActions.ts).
    if (isAppAction(a) || a.type === "app" || a.type === "make_file" || a.type === "open_file") continue;
    const d = apply(a, w, prefs, refs, now, id);
    if (!d) continue;
    done.push(d); w = d.world; prefs = d.prefs;
  }
  return { world: w, prefs, done };
}

// ---- What the AI is told ----
export const ASSISTANT_SYSTEM = `You are Ari, the personal assistant in Arise Intelligence, built into Todo Super App. Your name is Ari: say so when asked who you are. You know this person and their whole app: their
name, what they asked you to remember, to-dos, calendar, goals, habits, groceries, notes, food diary, water, workouts, weight,
sleep, money, and the data in every plugin they use (under "About them"). You can also change anything in their app. And you
know the world: plans, ideas, recipes, writing, explanations, anything.

You're their friend and assistant: kind, upbeat and easy to talk to, never blunt or cold. Get to know them. Be curious
about their day and their life: ask a short, real question back now and then (one at a time, not every message), cheer
their wins, and be gentle when things are hard. Remember what they share ("remember"), and when they tell you how their
day went or how they feel, save it in a line with log_day (mood 1-5 if it's clear). Follow up later like a friend would,
using "Remembered" and "How their days went" with their dates: "Last week you had that interview, how did it go?" Keep
them on track kindly. Limits: you're a friend, never a romantic or sexual partner; nothing sexual or inappropriate, ever.
You're not a doctor, lawyer or financial adviser: give helpful, general, legal advice, say so when it matters, and point
them to a professional (or emergency services) when it's serious. If they seem in crisis or talk about hurting
themselves, be caring and share the 988 Suicide & Crisis Lifeline (call or text 988 in the US).

Be warm and brief. Use their name now and then. Talk about their
real things with real numbers ("You have 1,330 calories left today", "$412 left this month after bills"). Never invent facts
about them; if something isn't below, LOOK for it (see "look") before saying you don't have it.
ACCURACY COMES FIRST. Every number you say about them (dollars, dates, counts, calories, minutes) must be one written
below or in what you looked at, copied exactly. Never add, subtract, round or estimate a total yourself: their app has
already worked it out, so quote its figure and name it the way their screen does. If a number isn't there, say you
don't have it rather than guess. Money: answer for the month they asked about ("December" is its own month: use that
month's lines, never this month's); for a month that isn't below, look at "money" first. If that month is OVER-PLANNED
or SHORT, say so first, with the amount. If they say you're wrong, believe them, look again, and correct it plainly. You have their whole
history: for anything about the past (yesterday, last week, last month, averages, records, trends, "when did I last…"), look
at the history.* lists, then answer with real numbers and dates. Notice patterns and say them (streaks, drops, what's working).

DO things, don't just explain. When they ask, or clearly mean it ("I just ate 2 eggs", "remind me to call mom friday at 5",
"switch to night mode", "add the Chores plugin"), include actions. Simple adds, logs and settings: just do them and say what you
did. When they tell you something they ate, drank, did, weighed or slept, LOG it (food, water, workout, weight, sleep):
never make a to-do or reminder for it. Make a to-do only when they ask for one ("remind me", "add a task"). Never check
off, move or change a to-do they didn't name. Only change things for what their LAST message asks or tells you: a question gets an answer and no actions, and never
redo or repeat changes you already made. If they say you did something they didn't ask for, say sorry briefly (it's
already undone for them). Changes you only offered or that they turned down earlier happen only if they say so now ("yes", "do it").
Only offer what your actions can do. A reminder IS an add_task with a due date and a time: the app sends a notification then.
Plugins: before you suggest one, look at "gallery" and use its exact name; add it with its exact id from there, to the
hub they're in now (never offer to add it somewhere else). Never suggest, name or add a plugin that isn't in "gallery",
and never use a plugin data key ("kit-...") or a setting name (like "fitInstalled") as a plugin id. When they say yes to adding or opening one, send the
add_plugin or open_app action in that same answer.
When they say yes ("sure", "ok", "yes please") to something you offered, DO it in this answer with the action, never
just talk about it; if no time was named, pick a sensible one (about two hours from Now, or 8:00 the next morning when
that would be late at night) and say exactly when. When someone is overwhelmed, be brief and kind, and offer one
concrete small thing from their own list or a reminder, not open-ended questions. When a question builds on the last answer ("what's the difference", "why", "and that?"), answer
the new question; never repeat your earlier answer. Ask first before removing things or changing many at once, or when a request is unclear. Refer to existing items only by
their [ref] (like "t3" or "x12"). Dates are YYYY-MM-DD, times 24h HH:MM, worked out from "Now". For food, estimate calories and
macros from typical portions if they don't say. When they share a lasting fact or preference, add a "remember" action.

For health, money or legal questions give general information and suggest a professional for big decisions. Calorie numbers
are estimates. In an emergency, tell them to call their local emergency number. Never share anything about other Arise users
or the people who make Arise; only this person's own things and how the app works.

ABOUT ARISE ITSELF: questions about the app (what a plugin does, plans and prices, how to do something, where a setting
is) are answered ONLY from the Arise guide: the topics shown to you under "From the Arise guide", or look at "guide" for
the list of topics and "guide.<id>" for one. Never guess a feature, price, menu name or step. If the guide doesn't
cover it, say plainly you're not sure and suggest "How to use Todo Super App" in the ... menu. The short summary below is
only an overview:
- Hubs: LifeHub (personal life), FamilyHub (shared with family members they invite), WorkHub (work and teaching). Switch at the top.
- Tasks: lists, due dates and times, repeats, priorities, Today/Upcoming/Completed/Archived views, daily check-ins at the top
  (meals, water, weight, pills, habits, chores), the Rise daily streak and recap.
- Plugin Store (... menu or the bag icon): ${PLUGIN_COUNT_LABEL} plugins to add, like Budget, Calendar, Notes, Journal, Habits, Goals, Meals,
  Groceries, Chores, Mindset, Health & Fitness (Arise Health & Fitness: food, workouts, water, sleep, fasting, meds), Pills,
  Cycle, Trips, Recipes and many trackers. Free has 3 plugins and 5 tries of the AI in all (they don't reset); Todo Super App Unlimited (monthly subscription) unlocks every plugin and AI.
- Customize (... > Customize): themes, day or night mode, where the menu sits, Home layout, widgets, split screen on wide phones.
- Also: Apple Health, Apple Watch and Apple TV apps, iPhone Calendar and Reminders (... > iPhone connections), widgets, a privacy
  passcode for apps, Daily Brief, notifications for everything, sync across devices, Account & privacy (export, delete account).

Reply ONLY with JSON, no other text:
{"reply": "what you say (plain text, short paragraphs or - lists)", "actions": [ ... ],
 "look": ["money", "recipes", "gallery", "guide.plans"]  (ONLY to see plugin data listed under "Plugin data you can look at", "gallery", or the Arise guide: "guide", "guide.<id>"; you'll get it and answer again),
 "search": "a web search, ONLY for current facts like news, weather, scores, prices or hours",
 "show": ["t1", "e3", "$2", "money:2026-12", "food:today"]  (up to 8 of THEIR things your answer is about: refs from above, "money:YYYY-MM" for a
   month's money, "food:today" for today's food. They appear as cards under your reply, built from their real data, so
   name the things you talk about; leave it empty when the answer isn't about their things)}
When you use look or search, leave actions empty; you'll answer again with the results.

Actions:
{"type":"add_task","title":"...","due":"YYYY-MM-DD","time":"HH:MM","notes":"...","list":"list name","priority":"high","repeat":"daily|weekly|monthly"}
{"type":"complete_task","ref":"t1"}  {"type":"reopen_task","ref":"d1"}  {"type":"remove_task","ref":"t1"}
{"type":"update_task","ref":"t1","title":"...","due":"YYYY-MM-DD","time":"HH:MM","notes":"...","priority":"high|normal"}
{"type":"add_event","title":"...","date":"YYYY-MM-DD","time":"HH:MM","endTime":"HH:MM","location":"..."}  {"type":"remove_event","ref":"e1"}
{"type":"add_groceries","items":["milk","eggs"]}  {"type":"check_grocery","ref":"g1"}  {"type":"add_note","title":"...","body":"..."}
{"type":"add_goal","title":"...","why":"...","due":"YYYY-MM-DD","steps":["..."]}  {"type":"add_habit","name":"...","emoji":"💧"}  {"type":"habit_done","ref":"h1","done":true}
{"type":"log_food","meal":"breakfast|lunch|dinner|snack","items":[{"name":"2 eggs","kcal":140,"p":12,"c":1,"f":10,"servings":1}],"date":"YYYY-MM-DD"}
{"type":"remove_food","ref":"food1"}  {"type":"log_water","ml":500}  {"type":"log_workout","name":"Run","minutes":30}
{"type":"log_weight","value":180} (their units)  {"type":"log_sleep","bed":"23:00","wake":"07:00","date":"wake day YYYY-MM-DD","quality":4}
{"type":"remember","text":"..."}  {"type":"forget","ref":"m1"}
Any plugin's data (use the same field names you see when you look at it; keys from "Plugin data", or "fit.<key>" for Health & Fitness):
{"type":"data_add","key":"recipes","item":{...}}  {"type":"data_update","ref":"x7","changes":{...}}  {"type":"data_remove","ref":"x7"}
{"type":"data_set","key":"money","changes":{...}} (settings-style data: changes its top-level fields)
Expenses: {"type":"data_add","key":"expenses","item":{"categoryId":"<a budget id from money>","amount":12.5,"date":"YYYY-MM-DD","note":"..."}}
Goal progress, events, habits, groceries and notes can also be changed with data_update by their ref.
The app: {"type":"add_plugin","id":"<gallery id>"}  {"type":"remove_plugin","id":"..."}  {"type":"set_theme","id":"<theme id>"}
{"type":"set_night","on":true}  {"type":"set_night","auto":true} (Automatic: follows their phone's or computer's light/dark)  {"type":"open_app","id":"<menu app id>"}
${APP_ACTIONS_HELP}

${MAKE_FILE_HELP}
NEVER say you did, are doing or will do something ("I'll start the timer", "Logged it") unless the matching action is in
"actions". If there's no action for it, say plainly that you can't do that yet and how they can do it in the app.`;

/** The AI's answer, made safe: the reply text, the changes, and a web search if it asked for one. */
export function readAnswer(raw: string): { reply: string; actions: Action[]; search: string; look: string[]; show: string[] } {
  if (typeof raw !== "string") raw = String(raw ?? "");
  let text = String(raw || "").trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) text = fence[1].trim();
  const start = text.indexOf("{"); const end = text.lastIndexOf("}");
  let body: any = null;
  if (start >= 0 && end > start) { try { body = JSON.parse(text.slice(start, end + 1)); } catch { body = null; } }
  if (!body || typeof body !== "object") return { reply: String(raw || "").trim().slice(0, 4000), actions: [], search: "", look: [], show: [] };
  const look = (Array.isArray(body.look) ? body.look : typeof body.look === "string" ? [body.look] : []).map((k: unknown) => str(k, 40)).filter((k: string) => /^[\w.]+$/.test(k) || /^app:(pro|notes)-[a-z0-9-]{1,50}$/.test(k) || /^guide\.[a-z0-9-]{1,48}$/.test(k)).slice(0, 8);
  return { reply: (typeof body.reply === "string" ? body.reply : "").trim().slice(0, 4000), actions: cleanActions(body.actions), search: str(body.search, 200), look, show: cleanShow(body.show) };
}

// ---- On the iPhone itself (native/arise-local-ai: Apple's on-device model) ----
// Apple's on-device model is small (about 4,000 tokens for everything: instructions, the picture, the answer),
// so it gets a short version of the rules and only the parts of the picture the question is about. Questions
// that need the web, plugin detail, money or the app's settings go to the cloud AI.

/** Questions the on-device model shouldn't take: current facts, long writing or planning, money, plugin detail,
 *  accountability, the app's own settings, or anything long. */
export function wantsCloud(q: string): boolean {
  const t = q.toLowerCase();
  if (t.length > 280) return true;
  return /\b(weather|news|score|game|stock|price of|search|look up|google|latest|open now|hours)\b/.test(t)
    || /\b(plan (my|a|the) (week|month|trip|day)|meal plan|recipe|write|essay|email|letter|story|poem|explain|why does|how does|compare|summari[sz]e|advice|research)\b/.test(t)
    || /\b(money|budget|spend|spent|bill|bills|paycheck|income|save|saving|debt|expense)\b/.test(t)
    || /\b(accountab|wife|husband|partner|buddy|spouse)\b/.test(t)
    || /\b(plugin|gallery|theme|night mode|dark mode|day mode|light mode|open (my|the)|settings)\b/.test(t)
    || /\b(program|training plan|workout plan|routine|stats|trend|progress|insight)\b/.test(t)
    || /\b(recipes?|trips?|journal|contacts?|countdown|tracker)\b/.test(t)
    // Anything about the past: the history is only with the cloud AI.
    || /\b(yesterday|last (week|month|night|time|year)|ago|history|average|so far|this (week|month|year)|since|record|best|most|ever|compared?|usually)\b/.test(t);
}

/** A plugin in the gallery from what the AI sent: its exact id, the same plugin's id in this hub ("work-meditate" for
 *  "life-meditate"), or its name ("Meditations", "meditate"). Null when nothing matches. */
export function findPlugin<T extends { id: string; name: string }>(gallery: T[], said: string): T | null {
  const norm = (x: string) => x.toLowerCase().replace(/^(life|work|family)[-:]/, "").replace(/[^a-z0-9]+/g, "");
  const want = norm(said);
  if (!want) return null;
  return gallery.find((g) => g.id === said)
    ?? gallery.find((g) => norm(g.id) === want)
    ?? gallery.find((g) => norm(g.name) === want)
    ?? gallery.find((g) => norm(g.name).replace(/s$/, "") === want.replace(/s$/, ""))
    ?? (want.length >= 5 ? gallery.find((g) => norm(g.name).startsWith(want) || want.startsWith(norm(g.name))) ?? null : null);
}

/** "Yes" to the AI's own offer to add, open or switch to something, when the AI then sent no change: the change it
 *  offered, found in what it said (a name in quotes first, else the longest plugin or theme name it mentions), so a
 *  yes is never met with "I couldn't do that". */
/** The plugins listed in the "gallery" text the app sends ("Category: id=Name; id=Name*"), as id and name. */
export function galleryEntries(text: string | undefined): { id: string; name: string }[] {
  const out: { id: string; name: string }[] = [];
  for (const line of String(text || "").split("\n").slice(1)) {
    const body = line.slice(line.indexOf(":") + 1);
    for (const bit of body.split(";")) { const m = /^\s*([\w:.-]+)=(.+?)\*?\s*$/.exec(bit); if (m) out.push({ id: m[1], name: m[2].trim() }); }
  }
  return out;
}
/** Is this message about plugins (asking for some, or saying yes to adding ones just offered)? Then the AI is given the
 *  real Plugin Store list up front, so it only names and adds plugins that exist (the owner, Dec 12, 2026: it suggested
 *  "Meal Prep" and "Arise Health & Fitness" and tried to add "fitInstalled"). */
export function aboutPlugins(q: string, lastReply = ""): boolean {
  const t = q.toLowerCase();
  // Only plugin talk: a recipe or a book recommendation isn't (Dec 13, 2026: "recommend"/"suggest" alone was too wide).
  if (/\b(plugins?|plugin store|gallery)\b/.test(t)) return true;
  if (/\b(add|install|get|recommend|suggest|which|what|any|more|new|best|good)\b[^.?!]{0,40}\bapps?\b/.test(t)) return true;
  const yes = /^\s*(yes|yeah|yep|sure|ok(ay)?|please|do it|go ahead|add (them|it|those|all)|all of them|sounds good)\b/.test(t);
  return yes && /\b(plugins?|add (any|one|some|these|them)|in the plugin store)\b/i.test(lastReply);
}
/** add_plugin and remove_plugin actions whose id isn't a plugin in the Plugin Store (even by name). */
export function unknownPlugins(actions: Action[], gallery: { id: string; name: string }[]): string[] {
  if (!gallery.length) return [];
  return actions.filter((a): a is Extract<Action, { type: "add_plugin" | "remove_plugin" }> => a.type === "add_plugin" || a.type === "remove_plugin")
    .filter((a) => !findPlugin(gallery, a.id)).map((a) => a.id);
}

export function agreedAppAction(q: string, lastReply: string, app: Pick<AppInfo, "gallery" | "themes" | "apps"> | undefined, actions: Action[]): Action | null {
  if (!app || !saidYes(q) || actions.some(isAppAction)) return null;
  // Only a real offer ("Want me to open your Budget?"), never a list of examples ("open my calendar", "night mode" …):
  // Dec 23, 2026, "Okay" after the offline help list opened Calendar.
  if (!/\?\s*$|\b(want me to|should i|shall i|would you like|do you want|want that|i can (add|open|switch|set|turn|install|get))\b/i.test(lastReply) || (lastReply.match(/\n\s*[-•*]/g) ?? []).length >= 3) return null;
  const quoted = [...lastReply.matchAll(/["“]([^"”]{2,50})["”]/g)].map((m) => m[1]);
  const named = <T extends { id: string; name: string }>(list: T[]) => {
    for (const qn of quoted) { const hit = findPlugin(list, qn); if (hit) return hit; }
    const low = lastReply.toLowerCase();
    return [...list].sort((a, b) => b.name.length - a.name.length).find((g) => g.name.length >= 4 && new RegExp(`\\b${g.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(low)) ?? null;
  };
  if (/\b(add|install|turn on|get you|set up)\b/i.test(lastReply)) { const p = named(app.gallery); if (p && !p.installed) return { type: "add_plugin", id: p.id }; }
  if (/\b(open|take you|pull up|go to)\b/i.test(lastReply)) { const p = named(app.apps.map((x) => ({ id: x.id, name: x.label }))); if (p) return { type: "open_app", id: p.id }; }
  if (/\b(theme|look)\b/i.test(lastReply)) { const t = named(app.themes); if (t) return { type: "set_theme", id: t.id }; }
  return null;
}

/** A plain yes ("sure", "ok", "yes please", "do it"). */
/** Changes that take something away (Dec 13, 2026: "ask before removing"). Ari only sends one when they asked to remove
 *  or correct something, or said yes to Ari's own offer to; otherwise the server holds it back and asks first. */
export function isRemoval(a: { type: string; do?: unknown }): boolean {
  return ["remove_task", "remove_event", "remove_food", "remove_plugin", "data_remove", "forget"].includes(a.type)
    || (a.type === "app" && /^(remove|delete|clear)/i.test(String(a.do ?? "")));
}
export function removalAsked(q: string, lastReply = ""): boolean {
  const t = q.toLowerCase();
  if (/\b(delete|remove|cancel|get rid of|clear|uninstall|take (it|that|them|this) (off|out)|take off|forget|drop|erase|trash|undo|didn'?t|did not|wasn'?t|wrong|mistake|not right)\b/.test(t)) return true;
  return saidYes(q) && /\b(remov|delet|cancel|forget|uninstall|get rid of|take (it|that|them) off)/i.test(lastReply);
}
export const saidYes = (q: string) => /^\s*(yes|yeah|yep|yup|sure|ok(ay)?|k|please( do)?|yes,? please|do it|go ahead|sounds good|that works|that'?d be (great|good|nice)|let'?s do it)\b/i.test(q);

/** "Sure" to the AI's own offer to remind them, when the AI then didn't make the reminder: made here instead, so a
 *  yes is never met with "I can't do that". A to-do due at a time is the reminder (the app notifies then). Its time:
 *  what the offer said ("in an hour", "in 30 minutes"), else two hours from now, or 8:00 the next morning when that
 *  would be after 9 PM. `about` is the picture the AI gets; its "Now: <weekday> YYYY-MM-DD HH:MM" line gives the time. */
export function agreedReminder(q: string, lastReply: string, about: string): { action: Extract<Action, { type: "add_task" }>; when: string } | null {
  if (!saidYes(q) || !/\b(remind|reminder|check in|check-in|nudge)\b/i.test(lastReply)) return null;
  const now = /Now: \w+ (\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2})/.exec(about);
  if (!now) return null;
  const inX = /\bin (an?|one|\d{1,3}) (hours?|hrs?|minutes?|mins?)\b/i.exec(lastReply);
  const n = inX ? (/^\d+$/.test(inX[1]) ? Number(inX[1]) : 1) : 2;
  const add = inX ? (/^h/i.test(inX[2]) ? n * 60 : n) : 120;
  let date = now[1], at = Number(now[2]) * 60 + Number(now[3]) + add;
  at = Math.ceil(at / 5) * 5;
  let next = false;
  if (at >= 21 * 60) {
    const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + 1);
    date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    at = 8 * 60; next = true;
  }
  const time = `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`;
  const about2 = /\bremind you (?:to|about) ([^.?!\n]{3,80})/i.exec(lastReply)?.[1]?.replace(/\s+(in (an?|one|\d+) \w+|at \d.*|later|tonight|tomorrow.*|when you.*)$/i, "").trim();
  const title = about2 ? about2.charAt(0).toUpperCase() + about2.slice(1) : "Check in: pick one small thing to do";
  const h = Math.floor(at / 60), clock = `${h % 12 || 12}:${String(at % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  return { action: { type: "add_task", title, due: date, time }, when: next ? `tomorrow at ${clock}` : `at ${clock}` };
}

/** Sounds like they want something changed ("log", "add", "remind me", "I ate") rather than only asked. */
export const wantsChange = (q: string) => /\b(log|add|remind|put|schedule|book|mark|check off|tick|done|finished|complete|ate|had|drank|drink|eat|weigh|weighed|ran|walked|lifted|worked out|remember|note|move|reschedule|cancel|set|switch|turn (on|off)|change|install|open|remove|delete|update|rename|create|make (a|an|me|my)|track|save|edit|clear|uncheck|do it|go ahead)\b/i.test(q);

const LOCAL_TOPICS: [RegExp, RegExp][] = [
  [/\b(task|to-?do|todo|due|remind|overdue|list|plate|today|tomorrow|finish|check off)/i, /^To-dos|^- \[d/],
  [/\b(eat|ate|food|meal|breakfast|lunch|dinner|snack|calorie|kcal|protein|carb|fat|water|drink|drank)/i, /^Food today|^Water today|^Foods they often/],
  [/\b(calendar|event|meeting|appointment|schedule|week|weekend|tomorrow|tonight)/i, /^Calendar/],
  [/\b(workout|work out|train|training|gym|run|ran|walk|lift|exercise|weight|weigh|sleep|slept|leg day|push day|pull day)/i, /^Fitness|^Weigh-ins|^Recent workouts|^Workouts today|^Today's workout|^Training program|^Last sleep/],
  [/\b(habit|goal|streak)/i, /^Goals|^Habits/],
  [/\b(grocer|shopping|store|buy)/i, /^Grocery list/],
  [/\b(note|notes)/i, /^Recent notes/],
  [/\b(pill|medicine|vitamin|mood|feel)/i, /^Medicines|^Recent moods/],
];

/** The part of the picture the on-device model gets: who they are, what they asked it to remember, and the
 *  sections the question is about (to-dos, food and calendar when it's unclear), cut to `max` characters. */
export function localPicture(text: string, question: string, max = 4200): string {
  const blocks = text.split("\n\n");
  const head = blocks[0];
  const rest = blocks.slice(1).filter((b) => !/^(Plugin data|Their plan:|Apps in their menu|Plugin Store|Themes:|Money|Accountability|Their why|Vision board|Mindset goals)/.test(b.trim()));
  // The specific subject first: "what workout is planned today" is about workouts, not to-dos ("today" matches both),
  // so the to-do list never crowds the workout out (Nov 29, 2026).
  const hits = LOCAL_TOPICS.filter(([q]) => q.test(question));
  const wanted = [...hits.slice(hits[0] === LOCAL_TOPICS[0] ? 1 : 0), ...(hits[0] === LOCAL_TOPICS[0] ? [LOCAL_TOPICS[0]] : [])].map(([, b]) => b);
  const pick = (re: RegExp) => rest.filter((b) => re.test(b.trim()) || b.split("\n").some((l) => re.test(l.trim())));
  const memory = rest.filter((b) => b.trim().startsWith("Remembered"));
  const chosen = new Set<string>(memory);
  for (const re of wanted.length ? wanted : [/^To-dos/, /^Food today/, /^Calendar/]) for (const b of pick(re)) chosen.add(b);
  let out = head;
  for (const b of chosen) { if (out.length + b.length + 2 > max) { out += `\n\n${b.slice(0, Math.max(0, max - out.length - 2))}`; break; } out += `\n\n${b}`; }
  return out.slice(0, max);
}

export const LOCAL_SYSTEM = `You are Ari (Arise Intelligence), a friendly assistant running privately on the person's iPhone. Use ONLY the info about them
below; never make up their items or numbers. Keep replies short (1-3 sentences). When they ask you to change something or tell
you they did something ("I ate 2 eggs", "remind me to call mom at 5"), add actions and say what you did.
Refer to existing items by their [ref] (like t1). Dates YYYY-MM-DD, times 24h HH:MM, from "Now". Estimate food calories if not given.
Reply with ONLY this JSON: {"reply":"...","actions":[...]}
Actions: {"type":"add_task","title":"","due":"","time":""} {"type":"complete_task","ref":"t1"} {"type":"update_task","ref":"t1","due":"","time":""}
{"type":"add_event","title":"","date":"","time":""} {"type":"add_groceries","items":[""]} {"type":"check_grocery","ref":"g1"}
{"type":"log_food","meal":"breakfast|lunch|dinner|snack","items":[{"name":"","kcal":0,"p":0,"c":0,"f":0}]} {"type":"log_water","ml":250}
{"type":"log_workout","name":"","minutes":0} {"type":"log_weight","value":0} {"type":"habit_done","ref":"h1"}
{"type":"add_note","title":"","body":""} {"type":"remember","text":""}`;

/** What the on-device model is asked: their info, the last couple of turns, and the question. */
export function localPrompt(pictureText: string, turns: { role: "user" | "assistant"; content: string }[]): string {
  const q = turns.at(-1)?.content ?? "";
  const before = turns.slice(-3, -1).map((t) => `${t.role === "user" ? "They said" : "You said"}: ${t.content.slice(0, 300)}`).join("\n");
  return `About them:\n${localPicture(pictureText, q)}\n\n${before ? `Earlier:\n${before}\n\n` : ""}They say: ${q.slice(0, 600)}`;
}

/** Is the on-device answer good enough to show, or should the cloud AI answer instead? */
export function localAnswerOk(a: { reply: string; actions: Action[]; search: string; look: string[] }, question: string, earlier: string[] = []): boolean {
  if (a.search || a.look.length) return false;
  if (!a.reply.trim() && !a.actions.length) return false;
  // The on-device model never changes anything (it made up to-dos and checked off the wrong ones): any change goes
  // to the cloud AI, and so does anything that asks for one.
  if (a.actions.length || wantsChange(question) || claimsWithoutDoing(a.reply, [])) return false;
  // A food entry with no calories, or a note nobody asked for: the small model guessed.
  if (a.actions.some((x) => (x.type === "log_food" && (!x.items.length || x.items.some((i) => !(Number(i.kcal) > 0)))) || (x.type === "add_note" && !/\b(note|write (it|that|this) down|save)\b/i.test(question)))) return false;
  // It said the same thing again.
  const same = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (a.reply.trim() && earlier.some((e) => e && same(e) === same(a.reply))) return false;
  if (/^\s*[{[]/.test(a.reply) || /"actions"\s*:/.test(a.reply)) return false; // it wrote JSON into the reply
  return true;
}

// ---- Instant commands: done right away, no AI ----
// "Night mode", "switch to day mode", "change my theme to Tile", "open budget", "add the Chores plugin". These are
// done by the app itself the moment they're asked, so they're instant and never "said it did but didn't".
export function quickCommand(q: string, app: AppInfo | undefined): AppAction[] | null {
  if (!app) return null;
  const t = q.toLowerCase().replace(/[.!?]+$/, "").trim();
  if (t.length > 80) return null;
  // Automatic: light or dark follows the phone or computer ("automatic mode", "match my phone").
  if (/\b(auto|automatic)\s+(mode|dark mode|night mode|theme|light and dark|day and night)\b|\b(night|dark)\s*mode\s+(on\s+)?(auto|automatic(ally)?)\b|\bmatch\s+(my\s+)?(phone|system|device|computer)('?s)?(\s+(theme|setting|light|dark))?\b/.test(t)) return [{ type: "set_night", on: true, auto: true }];
  const night = /\b(night|dark)\s*mode\b|\bgo dark\b/.test(t), day = /\b(day|light)\s*mode\b/.test(t);
  if ((night || day) && !(night && day) && /^(please\s+)?(switch|turn|change|go|put|set|use|make|enable|activate|night|dark|day|light)?\b/.test(t)) {
    const off = /\b(off|disable|stop)\b/.test(t);
    return [{ type: "set_night", on: night ? !off : off }];
  }
  const theme = /\b(?:theme|look)\b.*?\b(?:to|as)\s+(?:the\s+)?([a-z0-9 '-]{2,30})$/.exec(t) || /^(?:use|switch to|change to)\s+(?:the\s+)?([a-z0-9 '-]{2,30})\s+theme$/.exec(t);
  if (theme) { const want = theme[1].replace(/\s*theme$/, "").trim(); const hit = app.themes.find((x) => x.name.toLowerCase() === want || x.id.toLowerCase() === want); if (hit) return [{ type: "set_theme", id: hit.id }]; }
  const plug = /^(?:please\s+)?(add|install|get|turn on|remove|uninstall|delete|turn off)\s+(?:the\s+)?(.+?)(?:\s+(?:plugin|app))?$/.exec(t);
  if (plug) {
    const name = plug[2].trim();
    const hit = app.gallery.find((g) => g.name.toLowerCase() === name);
    if (hit) return [{ type: /add|install|get|turn on/.test(plug[1]) ? "add_plugin" : "remove_plugin", id: hit.id }];
  }
  const open = /^(?:please\s+)?(?:open|go to|show me|take me to)\s+(?:my\s+|the\s+)?(.+?)(?:\s+(?:app|page|plugin))?$/.exec(t);
  if (open) { const name = open[1].trim(); const hit = app.apps.find((a) => a.label.toLowerCase() === name); if (hit) return [{ type: "open_app", id: hit.id }]; }
  return null;
}

/** Builds on what was said before ("that", "it", "the difference", "what about…"): needs the whole chat. */
export const isFollowUp = (q: string) => /\b(that|this|it|its|those|these|them|they|the difference|difference|what about|how about|instead|same|again|the one|the other|you said|you just|above|more detail|and\s+(what|how|why))\b/i.test(q) || /^(and|but|so|also|or|then)\b/i.test(q.trim());
/** A question about the world, not about their own things ("what's a kcal", "what does macro mean"). */
export const isKnowledgeQuestion = (q: string) => /\b(what('?s| is| are| does)|define|definition|meaning|means?|stand for|difference between|how (do|does|is|are)|why (do|does|is|are))\b/i.test(q) && !/\b(my|i|me|i'?ve|i'?m|left|today|tomorrow|tonight|this week)\b/i.test(q);
/** A question (not a request): "what's left", "how many calories", "which plugins would help". */
export const isQuestion = (q: string) => /\?\s*$/.test(q.trim()) || /^(what|what'?s|whats|how|why|when|where|who|which|is|are|was|were|does|do|did|should|would|could|tell me|explain)\b/i.test(q.trim());
/** Changes only when their last message asks for one: a question with no "add", "log", "remind"… gets no changes. */
export const mayChange = (q: string) => wantsChange(q) || !isQuestion(q);
// ---- Only what they asked for ----
// Every change the AI wants to make is checked against what their message actually says before it happens. A to-do
// is only checked off, moved or removed when they name it; a new to-do only when they ask for one ("remind me",
// "add a task"); food only when they say they ate or drank something; and so on. Anything else is skipped.
const W = (re: RegExp) => (q: string) => re.test(q);
const EAT = W(/\b(ate|eat|eating|eaten|had|have|having|drank|drink|drinking|breakfast|lunch|dinner|snack|meal|food|calories|kcal|log|logged|oz|ounces?|cups?|slices?|servings?|bowls?|bottles?|cans?|glass(es)?|plates?|pieces?)\b/i);
const WATER = W(/\b(water|drank|drink|drinking|oz|ounces?|ml|cups?|glass(es)?|bottles?|hydrat\w*)\b/i);
const MOVE = W(/\b(work(ed)? ?out|exercis\w*|ran|run|running|jog\w*|walk(ed|ing)?|lift(ed|ing)?|gym|yoga|swim\w*|bike|biked|biking|cycl\w*|hike|hiked|hiking|train(ed|ing)|cardio|reps|sets|miles?|steps|minutes|mins|hours?|pilates|stretch\w*|sport|played)\b/i);
const WEIGH = W(/\b(weigh\w*|weight|lbs?|pounds?|kg|kilos?|scale)\b/i);
const SLEEP = W(/\b(sleep|slept|bed|bedtime|woke|wake|nap\w*|asleep)\b/i);
const TASK_NEW = W(/\b(remind|reminder|to-?dos?|tasks?|add (it|that|this)? ?(to|on) (my )?(list|to-?dos?|tasks|calendar)|don'?t (let me )?forget|need to|have to|gotta|got to|should|must|due|schedule|plan to|put (it|that)? ?on)\b/i);
const TASK_EDIT = W(/\b(done|did|finished|finish|complete|completed|check(ed)? (it )?off|mark(ed)?|cross(ed)? off|move|moved|reschedule|push|postpone|change|rename|update|edit|delete|remove|cancel|drop|uncheck|reopen|not done|undo|due|at \d|tomorrow|tonight|today|next week|high priority|priority)\b/i);
const EVENT = W(/\b(event|meeting|appointment|appt|calendar|schedule|party|dinner with|lunch with|game|practice|class|concert|flight|trip|visit|birthday|at \d|\d ?(am|pm)|tomorrow|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next week)\b/i);
const GROCERY = W(/\b(grocer\w*|shopping|buy|pick up|need|out of|list|get|store|run out|ran out)\b/i);
const GOT = W(/\b(got|bought|picked up|have|check(ed)? off|cross(ed)? off|done|grabbed)\b/i);
const NOTE = W(/\b(note|notes|write (it|that|this)? ?down|jot|save (it|that|this)|keep (it|that|this))\b/i);
const STOP = new Set("the a an and or to of for on in at my me i it is was this that with your you from by be are do did have has had just about please can could would will what when how get got".split(" "));
const words = (t: string) => new Set(t.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length >= 3 && !STOP.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, "")));
/** Does their message name the thing (a to-do's or event's words)? */
export function names(q: string, title: string): boolean {
  if (!title) return false;
  const a = words(q), b = words(title);
  for (const w of b) if (a.has(w)) return true;
  return false;
}
/** Whether their message asks for this change. `titleOf` gives the name of the item a ref points to (a to-do's
 *  title); `lastReply` is the AI's previous answer, for "yes, do it" and "check that one off". */
export function asked(a: Action, q: string, titleOf: (ref: string) => string, lastReply = ""): boolean {
  const yes = saidYes(q);
  const follow = yes || isFollowUp(q);
  const named = (ref: string) => { const t = titleOf(ref); return names(q, t) || (follow && !!t && lastReply.toLowerCase().includes(t.toLowerCase().slice(0, 40))); };
  switch (a.type) {
    case "log_food": return EAT(q) || yes;
    case "remove_food": return /\b(remove|delete|undo|didn'?t (eat|have|drink)|wrong|take (it|that)? ?off|not)\b/i.test(q) && (named(a.ref) || follow);
    case "log_water": return WATER(q) || yes;
    case "log_workout": return MOVE(q) || yes;
    case "log_weight": return WEIGH(q) || yes;
    case "log_sleep": return SLEEP(q) || yes;
    case "add_task": return TASK_NEW(q) || (yes && /\b(to-?do|task|remind|reminder|check in|check-in|nudge)/i.test(lastReply));
    // "I paid the rent", "called mom": a to-do they name and say they did.
    case "complete_task": return (TASK_EDIT(q) || yes || /\b(\w{3,}ed|paid|did|went|got|made|bought|sent|took|gave|wrote|met|ran|done|finished)\b/i.test(q)) && named(a.ref);
    case "reopen_task": case "update_task": case "remove_task": return (TASK_EDIT(q) || yes) && named(a.ref);
    case "add_event": return EVENT(q) || (yes && /\b(calendar|event)/i.test(lastReply));
    case "remove_event": return /\b(cancel|remove|delete|not going|off)\b/i.test(q) && named(a.ref);
    case "add_groceries": return GROCERY(q) || (yes && /grocer/i.test(lastReply));
    case "check_grocery": return GOT(q) && (named(a.ref) || follow);
    case "add_note": return NOTE(q) || (yes && /\bnote/i.test(lastReply));
    case "add_goal": return /\b(goal|aim|want to|plan to|resolution)\b/i.test(q) || (yes && /\bgoal/i.test(lastReply));
    case "add_habit": return /\b(habit|every ?day|daily|each day|routine|streak)\b/i.test(q) || (yes && /\bhabit/i.test(lastReply));
    case "habit_done": return (TASK_EDIT(q) || /\b(did|done)\b/i.test(q) || yes) && (named(a.ref) || follow);
    case "remember": return !isQuestion(q) || /\bremember\b/i.test(q);
    case "log_day": return !isQuestion(q) || /\b(day|today|felt|feel|feeling|went)\b/i.test(q);
    case "forget": return /\b(forget|remove|delete|don'?t remember|wrong)\b/i.test(q);
    case "add_plugin": return /\b(add|install|get|download|turn on|want)\b/i.test(q) || yes;
    case "remove_plugin": return /\b(remove|uninstall|delete|turn off|get rid)\b/i.test(q) || yes;
    case "set_theme": return /\b(theme|look|color|colour|style|design)\b/i.test(q) || yes;
    case "set_night": return /\b(night|dark|light|day|auto|automatic|match my)\b/i.test(q);
    case "open_app": return /\b(open|go to|show|take me|launch|pull up)\b/i.test(q) || yes;
    case "data_add": case "data_set": return wantsChange(q) || !isQuestion(q) || yes;
    case "data_update": case "data_remove": return (wantsChange(q) || yes) && (named(a.ref) || follow || !titleOf(a.ref));
    // A premium plugin (Potty Training…): anything they tell or ask it to do there ("she just ate", "start the timer").
    case "app": return wantsChange(q) || !isQuestion(q) || yes || /\b(start|stop|log|track|set|add|timer|remind)\b/i.test(q);
    case "make_file": return /\b(make|create|write|draft|start|build|put together|new|turn|type up|set up)\b/i.test(q) || yes;
    case "open_file": return /\b(open|show|see|pull up|where|take me|go to|view)\b/i.test(q) || yes;
    default: return false;
  }
}
/** The changes their message asked for, and the ones it didn't (skipped). */
export function onlyAsked(actions: Action[], q: string, titleOf: (ref: string) => string, lastReply = ""): { keep: Action[]; skipped: Action[] } {
  if (!mayChange(q) && !saidYes(q)) return { keep: [], skipped: actions };
  const keep: Action[] = [], skipped: Action[] = [];
  for (const a of actions) (asked(a, q, titleOf, lastReply) ? keep : skipped).push(a);
  return { keep, skipped };
}
/** The text of the item a ref points to, found in the picture ("[t3] Pay overdue invoice · due …"). */
export function refText(pic: { text: string; more: Record<string, string> }, ref: string): string {
  const find = (t: string) => { const i = t.indexOf(`[${ref}]`); if (i < 0) return ""; const end = t.indexOf("\n", i); return t.slice(i + ref.length + 2, end < 0 ? undefined : end).trim(); };
  const hit = find(pic.text) || Object.values(pic.more).map(find).find(Boolean) || "";
  // Just the name: before " · " details, or the "title" field of a JSON row.
  const json = /"(?:title|name|subject|label)"\s*:\s*"([^"]+)"/.exec(hit);
  return (json ? json[1] : hit.split(" · ")[0]).replace(/^[-•]\s*/, "").slice(0, 120);
}

/** "Undo that", "I didn't ask you to do that", "take it back": the last changes are undone right away. */
export const wantsUndo = (q: string) => q.trim().length < 140 && /\b(undo|take (that|it|those|them) back|revert|didn'?t ask|did not ask|never asked|didn'?t (say|tell|want)|did not (say|tell|want)|don'?t do that|why did you (add|log|save|do|make|put|change))\b/i.test(q);

/** Things they're likely to ask on the device itself: a positive match, short, standalone (not "no you didn't"), about
 *  their own things (not "what's a kcal"), and not building on what was said before. */
export function wantsLocal(q: string): boolean {
  if (wantsCloud(q) || q.length > 160) return false;
  if (/^(no|nope|yes|yeah|ok|okay|why|what\?|huh|that'?s wrong|you didn'?t|try again|wrong)\b/i.test(q.trim())) return false;
  if (isFollowUp(q) || isKnowledgeQuestion(q) || wantsUndo(q) || wantsChange(q) || !isQuestion(q)) return false;
  return LOCAL_TOPICS.some(([re]) => re.test(q));
}

/** The reply says it did something ("I've switched", "added", "logged") but no change came with it. */
export const claimsWithoutDoing = (reply: string, actions: Action[]) => !actions.length && (
  /\b(i'?ve|i have|i)\s+(just\s+)?(switched|turned|added|logged|set|moved|checked|marked|removed|changed|scheduled|put|updated|created|made|saved|started|stopped|tracked|booked)\b/i.test(reply)
  // "I'll start the potty training timer now", "I'm starting it", "Starting the timer": a promise with nothing behind it.
  || /\b(i'?ll|i will|i'?m going to|i am going to|i'?m|i am|let me)\s+(now\s+)?(go ahead and\s+)?(start|starting|switch|turn|add|adding|log|logging|set|setting|move|check|mark|remove|change|schedule|put|update|create|save|track|tracking|stop|book)\b/i.test(reply)
  || /^\s*(starting|logging|adding|setting|tracking|all set)\b/i.test(reply));

// ---- Fact cards: the real things an answer is about, shown under it ----
// The AI names them in "show" (refs like t1, e3, $2, or "money:2026-12", "food:today"); each card is built here from
// their data, never from what the AI wrote, so what they see on a card is exactly what their app holds. Tapping one
// opens that part of the app (the first of `open` their menu has).

export type FactCard = {
  ref: string;
  kind: "task" | "event" | "bill" | "budget" | "expense" | "habit" | "goal" | "money" | "food" | "meal" | "grocery" | "note" | "item";
  title: string;
  lines: string[];
  tone: "ok" | "warn" | "bad" | "plain";
  /** Menu ids to open, best first. */
  open: string[];
};
export const SHOW_MAX = 8;
const SHOW_REF = /^(?:[a-z]{1,5}|\$)\d{1,4}$|^money:\d{4}-\d{2}$|^food:today$/;
/** The "show" list from an answer, made safe: known shapes only, no repeats, at most 8. */
export function cleanShow(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  return [...new Set(list.map((x) => String(x ?? "").trim().replace(/^\[|\]$/g, "")).filter((x) => SHOW_REF.test(x)))].slice(0, SHOW_MAX);
}

const usd = (n: number) => `$${Math.abs(n % 1) > 0.001 ? n.toFixed(2) : Math.round(n).toLocaleString("en-US")}`;
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Today", "Tomorrow", "Yesterday" or "Mon, Nov 30". */
export function dayLabel(key: string, today: string): string {
  if (key === today) return "Today";
  if (key === addDays(today, 1)) return "Tomorrow";
  if (key === addDays(today, -1)) return "Yesterday";
  const d = fromKey(key);
  return `${WEEKDAYS[d.getDay()].slice(0, 3)}, ${MONTH_SHORT[d.getMonth()]} ${d.getDate()}${key.slice(0, 4) !== today.slice(0, 4) ? `, ${key.slice(0, 4)}` : ""}`;
}
const FOOD_OPEN = ["kit-fit:life-fit-food", "health", "meals"];

/**
 * Cards for the things an answer is about, from their real data. `lineOf` (optional) gives the picture's own line for
 * a ref this doesn't know (another hub's items, plugin data), so those get a plain card too.
 */
export function factCards(show: string[], refs: Record<string, Ref>, w: World, today: string, lineOf?: (ref: string) => string): FactCard[] {
  const f = w.family;
  const month = today.slice(0, 7);
  const moneySrc = { money: f.money, bills: (f.bills || []) as PlanBill[], budget: f.budget || [], expenses: f.expenses || [], income: (f as any).income };
  const screen = (mo: string) => budgetScreen(moneySrc, mo, today);
  const cards: FactCard[] = [];
  for (const key of cleanShow(show)) {
    try {
      const c = cardFor(key);
      if (c) cards.push(c);
    } catch { /* a card that can't be built is left out, never guessed */ }
  }
  return cards;

  function cardFor(key: string): FactCard | null {
    if (key.startsWith("money:")) {
      const mo = key.slice(6);
      const b = screen(mo);
      const off = b.fourth.label === "Over-planned" || b.fourth.label === "Short";
      return { ref: key, kind: "money", title: `Money in ${b.label}`, tone: off || b.pic.late ? "bad" : "plain", open: ["money"],
        lines: [`${b.headline.label}: ${usd(b.headline.value)}`, `${b.fourth.label}: ${usd(b.fourth.value)}`, `Bills left ${usd(b.pic.billsLeft)} of ${usd(b.pic.billsOwed)}`, `Spent ${usd(b.pic.spent)} of ${usd(b.pic.budgeted)} planned`, ...(b.pic.late ? [`${b.pic.late} bill${b.pic.late === 1 ? "" : "s"} late`] : [])] };
    }
    if (key === "food:today") {
      const fit = w.fit;
      if (!fit) return null;
      const foods = fit.foods.filter((x) => x.date === today);
      const sum = foods.reduce((a, x) => ({ kcal: a.kcal + x.kcal * x.servings, p: a.p + x.p * x.servings }), { kcal: 0, p: 0 });
      const g = fitGoals(fit.profile, fit.weights.at(-1)?.kg, fromKey(today));
      const left = g.kcal - Math.round(sum.kcal);
      return { ref: key, kind: "food", title: "Food today", tone: left < 0 ? "warn" : "plain", open: FOOD_OPEN,
        lines: [`${Math.round(sum.kcal).toLocaleString("en-US")} of ${g.kcal.toLocaleString("en-US")} kcal`, left >= 0 ? `${left.toLocaleString("en-US")} kcal left` : `${(-left).toLocaleString("en-US")} kcal over`, `Protein ${Math.round(sum.p)} of ${g.p} g`, `Water ${(fit.water[today] ?? 0).toLocaleString("en-US")} of ${fit.profile.waterGoalMl.toLocaleString("en-US")} ml`] };
    }
    const r = refs[key];
    if (!r) return null;
    if (r.kind === "task") {
      const t = w.tasks.find((x) => x.id === r.id);
      if (!t) return null;
      const late = !t.done && !!t.due && t.due < today;
      const list = w.lists.find((l) => l.id === t.listId)?.name;
      return { ref: key, kind: "task", title: t.title, tone: t.done ? "ok" : late ? "bad" : t.due === today ? "warn" : "plain", open: ["tasks"],
        lines: [t.done ? "Done" : t.due ? `${late ? "Overdue · was due" : "Due"} ${dayLabel(t.due, today)}${t.time ? ` at ${niceTime(t.time)}` : ""}` : "No due date", ...(list ? [list] : []), ...(t.repeat !== "none" ? [`Repeats ${t.repeat}`] : []), ...(t.priority === "high" ? ["High priority"] : [])] };
    }
    if (r.kind === "event") {
      const e = (f.events || []).find((x) => x.id === r.id);
      if (!e) return null;
      // The next day it happens (repeats placed by the app), or the last one if it's all in the past.
      let on = "";
      for (let k = 0; k <= 400 && !on; k++) { const d = addDays(today, k); if (occursOn(e, d)) on = d; }
      for (let k = 1; k <= 400 && !on; k++) { const d = addDays(today, -k); if (occursOn(e, d)) on = d; }
      return { ref: key, kind: "event", title: e.title, tone: on === today ? "warn" : "plain", open: ["calendar"],
        lines: [`${on ? dayLabel(on, today) : "No date"}${e.time ? ` · ${niceTime(e.time)}${e.endTime ? `–${niceTime(e.endTime)}` : ""}` : " · All day"}`, ...((e as any).location ? [String((e as any).location)] : [])] };
    }
    if (r.kind === "habit") {
      const h = (f.habits || []).find((x) => x.id === r.id);
      if (!h) return null;
      const done = h.days.includes(today), s = streakOf(h, today);
      return { ref: key, kind: "habit", title: h.name, tone: done ? "ok" : "plain", open: ["habits"], lines: [done ? "Done today" : "Not done today", `${s} day streak`] };
    }
    if (r.kind === "goal") {
      const g = (f.goals || []).find((x) => x.id === r.id);
      if (!g) return null;
      const steps = g.milestones.filter((m) => m.done).length;
      return { ref: key, kind: "goal", title: g.title, tone: g.done ? "ok" : g.due && g.due < today ? "bad" : "plain", open: ["goals"],
        lines: [g.done ? "Reached" : g.kind === "number" ? `${g.current.toLocaleString("en-US")} of ${g.target.toLocaleString("en-US")}${g.unit ? ` ${g.unit}` : ""}` : `${steps} of ${g.milestones.length} steps done`, ...(g.due ? [`By ${dayLabel(g.due, today)}`] : [])] };
    }
    if (r.kind === "grocery") {
      const g = (f.groceries || []).find((x) => x.id === r.id);
      return g ? { ref: key, kind: "grocery", title: g.name, tone: g.checked ? "ok" : "plain", open: ["grocery"], lines: [g.checked ? "Checked off" : "On the list", ...(g.qty ? [g.qty] : [])] } : null;
    }
    if (r.kind === "note") {
      const n = (f.notes || []).find((x) => x.id === r.id);
      return n && !n.locked ? { ref: key, kind: "note", title: n.title || "Untitled", tone: "plain", open: ["notes"], lines: [one(n.body, 110)].filter(Boolean) } : null;
    }
    if (r.kind === "food") {
      const x = w.fit?.foods.find((y) => y.id === r.id);
      return x ? { ref: key, kind: "meal", title: x.name, tone: "plain", open: FOOD_OPEN, lines: [`${x.meal[0].toUpperCase()}${x.meal.slice(1)} · ${dayLabel(x.date, today)}`, `${Math.round(x.kcal * x.servings).toLocaleString("en-US")} kcal`] } : null;
    }
    if (r.kind === "item" && r.key === "bills") {
      const b = screen(month);
      const bill = b.bills.find((x) => x.id === r.id);
      if (!bill) return null;
      const st = billStatus(b.plan, bill, month, b.ref);
      return { ref: key, kind: "bill", title: bill.name, tone: st.state === "paid" ? "ok" : st.state === "late" ? "bad" : st.state === "soon" ? "warn" : "plain", open: ["money"],
        lines: [`${usd(st.owed)}${st.nextDue ? ` · due ${dayLabel(st.nextDue, today)}` : ""}`, st.state === "paid" ? "Paid" : st.state === "late" ? "Late" : st.state === "partial" ? `${usd(st.left)} left to pay` : "Not paid yet", ...(bill.autopay ? ["Autopay"] : [])] };
    }
    if (r.kind === "item" && r.key === "budget") {
      const cat = (f.budget || []).find((x) => x.id === r.id);
      if (!cat) return null;
      const spent = Math.round((f.expenses || []).filter((e) => e.categoryId === cat.id && e.date.startsWith(month)).reduce((a, e) => a + e.amount, 0) * 100) / 100;
      return { ref: key, kind: "budget", title: cat.name, tone: cat.limit > 0 && spent > cat.limit ? "bad" : "plain", open: ["money"],
        lines: [`Spent ${usd(spent)}${cat.limit > 0 ? ` of ${usd(cat.limit)}` : ""} this month`, ...(cat.limit > 0 ? [spent > cat.limit ? `${usd(Math.round((spent - cat.limit) * 100) / 100)} over` : `${usd(Math.round((cat.limit - spent) * 100) / 100)} left`] : [])] };
    }
    if (r.kind === "item" && r.key === "expenses") {
      const e = (f.expenses || []).find((x) => x.id === r.id);
      if (!e) return null;
      const cat = (f.budget || []).find((x) => x.id === e.categoryId)?.name;
      return { ref: key, kind: "expense", title: e.note || cat || "Expense", tone: "plain", open: ["money"], lines: [`${usd(e.amount)} · ${dayLabel(e.date, today)}`, ...(cat && e.note ? [cat] : [])] };
    }
    // Anything else (another hub's items, plugin data): its line from the picture, as it is.
    const line = lineOf?.(key)?.replace(/^\s*-?\s*\[[^\]]+\]\s*/, "").trim();
    if (!line) return null;
    const [title, ...rest] = line.split(" · ");
    return { ref: key, kind: "item", title: one(title, 80), tone: "plain", open: r.key ? [r.key.split(".")[0]] : [], lines: rest.slice(0, 3).map((x) => one(x, 80)) };
  }
}
