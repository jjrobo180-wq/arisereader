// Arise LifeHub reminders, sent to phones the same way as Arise WorkHub reminders.
// What is sent, when and how often follows the person's choices in family.notify (shared/todoNotify.ts):
//  - A morning summary (from the chosen time to noon, once a day): tasks, events, chores, bills, trips, polls.
//  - A heads-up a few minutes before a family event or a task that has a time.
//  - A bill reminder the day before an unpaid bill is due (in the morning summary's window).
//  - Water reminders, spread evenly over the day, as many as chosen (skipped once the water goal is met).
//  - Meal reminders to log breakfast, lunch, dinner or snacks (skipped when that meal is logged).
//  - Workout and weigh-in reminders on the chosen days, a mood check-in, and an evening recap.
//  - News headlines, as many a day as chosen. These carry `news`; the server fills in the headline.
// Nothing is sent during quiet hours.
import { onVacation } from "./hubNotify";
import { fitTrackersOn } from "./fitGroups";
import { billLink, checkinLink, eventLink, healthLink, logLink, pillLink, taskLink } from "./notifyLinks";
import { addDays, billDue, choreDueOn, choreDoneOn, cleanFamily, eventsOn, isOn, type Meal } from "./familyHub";
import { localParts, MORNING_UNTIL_HOUR, type HubReminder } from "./hubReminders";
import { pollOpen } from "./todoShare";
import { FOLLOW_UPS, FOLLOW_UP_EVERY, fromMinutes, inQuiet, spreadTimes, toMinutes as clockMinutes, SEND_WINDOW_MINUTES, type Weekday } from "./todoNotify";
import { caloriesLeft, dayTotals, goalsFor, healthPeople, ME_ID } from "./familyHealth";
import { dosesOn, needsRefill } from "./pills";
import { cycleSummary } from "./familyCycle";
import { duePlanReminders } from "./lifePlan";
import { dailyReminderPlan, dueDailyReminders } from "./dailyCheckins";
import { motivation, riseReminders } from "./rise";

export const TODO_REMINDER_URL = "/#/lifehub";
/** Where tapping a reminder lands: the screen it's about (AriseTodo reads `go`). */
export const goUrl = (section: string, extra = "") => `${TODO_REMINDER_URL}?go=${section}${extra ? `&${extra}` : ""}`;
/** `news.mode`: "headline" (one story), "brief" (the top 3 in one note) or "follow" (a fresh story about a followed word). */
export type TodoReminder = HubReminder & { news?: { topic: string; place: string; index: number; mode?: "headline" | "brief" | "follow" } };
const MEAL_WORD: Record<Meal, string> = { breakfast: "breakfast", lunch: "lunch", dinner: "dinner", snacks: "snacks" };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** How many to-dos get a notification of their own at each "still to do" time; the rest share one. */
export const TODO_NUDGE_EACH = 8;
const shortDate = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const toMinutes = (hm: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hm || "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const clock12 = (hm: string) => {
  const m = toMinutes(hm);
  if (m === null) return hm;
  const h = Math.floor(m / 60), min = m % 60;
  return `${h % 12 || 12}:${String(min).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};
const money = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** Reminders due now that have not been sent yet (`sent` holds keys already sent; all start with "todo:"). */
/** The phone plans reminders for every five minutes of the next three days (864 checks in a row). Checking
 *  and copying the whole hub (every event, recipe, note…) on each one took seconds and froze the app a few
 *  seconds after every change. prepareTodoReminders does it once; dueTodoReminders then uses that copy. */
const PREPARED = Symbol("prepared-todo-reminders");
export function prepareTodoReminders(workspace: unknown): Record<string | symbol, any> {
  const ws = (workspace && typeof workspace === "object" ? workspace : {}) as Record<string, any>;
  if (ws[PREPARED as any]) return ws;
  // `tasks` stays every task (the evening summary counts the ones done today); `openTasks` are the ones still to do.
  const openTasks: any[] = (Array.isArray(ws.tasks) ? ws.tasks : []).filter((t) => t && typeof t.title === "string" && !t.done);
  // A day's events are worked out once per run and reused for each of that day's 288 five-minute steps.
  return { ...ws, family: cleanFamily(ws.family), openTasks, eventsByDay: new Map<string, ReturnType<typeof eventsOn>>(), [PREPARED]: true };
}
function eventsFor(ws: Record<string | symbol, any>, family: ReturnType<typeof cleanFamily>, date: string) {
  const memo = ws.eventsByDay as Map<string, ReturnType<typeof eventsOn>>;
  let list = memo.get(date);
  if (!list) { list = eventsOn(family, date); memo.set(date, list); }
  return list;
}
export function dueTodoReminders(workspace: unknown, nowMs: number, timeZone: string, sent: Record<string, unknown> = {}): TodoReminder[] {
  const ws = prepareTodoReminders(workspace);
  const family = ws.family as ReturnType<typeof cleanFamily>;
  const tasks: any[] = ws.openTasks;
  const prefs = family.notify;
  const { date, minutes } = localParts(nowMs, timeZone);
  // On vacation (shared/todoNotify.ts): nothing from LifeHub, not even pills, until it's back.
  if (onVacation(prefs, date)) return [];
  const out: TodoReminder[] = [];
  const nameOf = (memberId: string) => family.members.find((m) => m.id === memberId)?.name || "";
  const quiet = inQuiet(prefs, minutes);
  // Pills: a reminder at each dose time not yet taken or skipped. These can come through quiet hours.
  if (prefs.pills.on && isOn("pills", family) && (!quiet || prefs.pills.loud)) {
    for (const dose of dosesOn(family, date)) {
      const at = clockMinutes(dose.time);
      const key = `todo:pill:${dose.id}`;
      if (dose.status || sent[key] || minutes < at || minutes >= at + SEND_WINDOW_MINUTES) continue;
      const who = nameOf(dose.pill.memberId);
      out.push({ key, title: `Time for ${dose.pill.name} 💊`, body: [dose.pill.dose, who ? `for ${who}` : "", `at ${clock12(dose.time)}`].filter(Boolean).join(" · ") + ". Tap to mark it taken.", url: pillLink(TODO_REMINDER_URL, dose.pill.id) });
    }
  }
  if (quiet) return out;
  // AI Reminders (shared/lifePlan.ts): each reminder at its time, or at its snoozed time, until it's done or skipped today.
  if (isOn("lifeplan", family)) out.push(...duePlanReminders(family.lifePlan, date, minutes, SEND_WINDOW_MINUTES, TODO_REMINDER_URL).filter((r) => !sent[r.key]));
  const soon = (hm: string) => {
    const start = toMinutes(hm);
    return prefs.headsUp.on && start !== null && minutes < start && start - minutes <= prefs.headsUp.minutes;
  };
  /** A scheduled time has come, and it's not so long ago that the reminder would be stale. */
  const now = (hm: string) => { const at = clockMinutes(hm); return minutes >= at && minutes < at + SEND_WINDOW_MINUTES; };
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay() as Weekday;

  // Daily check-ins (shared/dailyCheckins.ts): log each meal, train, weigh in, habits and routines with a time.
  // They come back (when "Keep after me" is on) until done; "done" comes from the phone, which sees Cooked too.
  const basePlan = dailyReminderPlan({ settings: family.daily, cooked: fitTrackersOn(family), family, habits: isOn("habits", family), routines: isOn("routines", family) }, date);
  // The daily check-in (shared/rise.ts): once it's been used, each reminder also says why it matters (it still opens
  // the exact place it's about), and the morning nudge and the evening streak saver, which open the check-in, join in.
  const rise = family.rise;
  const doneToday = family.daily?.done?.date === date ? family.daily.done.ids.length : 0;
  const totalToday = rise?.days.find((d) => d.date === date)?.total ?? 0;
  const dailyPlan = rise && family.daily?.on !== false ? [
    ...basePlan.map((r) => { const why = motivation(rise, date, r.id); return { ...r, body: why ? `${r.body.replace(/\.$/, "")}. ${why}` : r.body }; }),
    ...riseReminders(rise, date, totalToday ? { done: Math.max(doneToday, rise.days.find((d) => d.date === date)?.done ?? 0), total: totalToday } : null, goUrl("tasks", "view=today&rise=start")),
  ].sort((a, b) => a.time.localeCompare(b.time)) : basePlan;
  const dailyCovers = fitTrackersOn(family) && family.daily?.on !== false;
  out.push(...dueDailyReminders(dailyPlan, { date, minutes, sent, keyPrefix: "todo:daily:", url: goUrl("tasks", "view=today"), link: (id) => checkinLink(TODO_REMINDER_URL, id), followUps: prefs.level === "persistent" ? FOLLOW_UPS : 0, every: FOLLOW_UP_EVERY, window: SEND_WINDOW_MINUTES }));

  const events = isOn("calendar", family) ? eventsFor(ws, family, date) : [];
  for (const e of events) {
    if (!e.time || !soon(e.time)) continue;
    const key = `todo:event:${e.id}:${date}:${e.time}`;
    if (sent[key]) continue;
    out.push({ key, title: e.title || "Event", body: `Starts at ${clock12(e.time)}${e.location ? ` · ${e.location}` : ""}`, url: eventLink(TODO_REMINDER_URL, e.id, date) });
  }
  for (const t of tasks) {
    if (t.due !== date || !t.time || !soon(t.time)) continue;
    const key = `todo:task:${t.id}:${date}:${t.time}`;
    if (sent[key]) continue;
    out.push({ key, title: String(t.title).slice(0, 120), body: `Due at ${clock12(t.time)}${t.assignee ? ` · ${t.assignee}` : ""}`, url: taskLink(TODO_REMINDER_URL, t.id) });
  }

  const morningFrom = clockMinutes(prefs.morning.time);
  const morningUntil = Math.max(MORNING_UNTIL_HOUR * 60, morningFrom + SEND_WINDOW_MINUTES);
  if (minutes >= morningFrom && minutes < morningUntil) {
    const key = `todo:morning:${date}`;
    if (prefs.morning.on && !sent[key]) {
      const due = tasks.filter((t) => typeof t.due === "string" && t.due && t.due <= date);
      const overdue = due.filter((t) => t.due < date).length;
      const chores = isOn("chores", family) ? family.chores.filter((c) => choreDueOn(c, date, family.choreDone) && !choreDoneOn(family, c.id, date)).length : 0;
      const month = date.slice(0, 7);
      const bills = isOn("money", family) ? family.bills.filter((b) => !b.paid.includes(month) && billDue(b, month) === date) : [];
      const trips = isOn("trips", family) ? family.trips.filter((t) => t.start === date) : [];
      const polls = isOn("polls", family) ? family.polls.filter((p) => pollOpen(p, date) && p.closesOn === date) : [];
      const bits: string[] = [];
      if (due.length) bits.push(overdue ? `${plural(due.length, "task")} (${overdue} overdue)` : plural(due.length, "task"));
      if (events.length) bits.push(plural(events.length, "event"));
      if (chores) bits.push(plural(chores, "chore"));
      if (bills.length) bits.push(`${plural(bills.length, "bill")} due`);
      if (bits.length || trips.length || polls.length) {
        const first = events.find((e) => e.time);
        const extra = [
          first ? `First up: ${first.title} at ${clock12(first.time)}.` : "",
          trips.length ? `${trips.map((t) => t.name).join(", ")} starts today!` : "",
          polls.length ? `Vote closes today: ${polls[0].question}` : "",
        ].filter(Boolean).join(" ");
        out.push({ key, title: "Today in Arise LifeHub", body: [bits.length ? `${bits.join(", ")}.` : "", extra].filter(Boolean).join(" "), url: goUrl("home") });
      }
    }
    // Pills running low, once a day in the morning.
    if (prefs.pills.on && prefs.pills.refill && isOn("pills", family)) {
      for (const p of family.pills) {
        const key = `todo:refill:${p.id}:${date}`;
        if (!needsRefill(p) || sent[key]) continue;
        const who = nameOf(p.memberId);
        out.push({ key, title: `Refill ${p.name} soon`, body: `${p.supply} left${who ? ` for ${who}` : ""}. Time to order more.`, url: pillLink(TODO_REMINDER_URL, p.id) });
      }
    }
    // A heads-up a few days before an expected period, for each person who tracks theirs.
    if (prefs.period.on && isOn("cycle", family)) {
      for (const memberId of [...new Set(family.cycleLogs.map((l) => l.memberId))]) {
        const s = cycleSummary(family.cycleLogs, memberId, date);
        if (!s.nextStart || s.late || s.onPeriod || s.daysUntil !== prefs.period.daysBefore) continue;
        const key = `todo:period:${memberId}:${s.nextStart}`;
        if (sent[key]) continue;
        const who = nameOf(memberId);
        out.push({ key, title: who ? `${who}'s period may start in ${s.daysUntil} days` : `Your period may start in ${s.daysUntil} days`, body: "Pack supplies and plan for cramps. Tap to see the cycle tracker.", url: logLink(TODO_REMINDER_URL, "cycle", "cycle", memberId) });
      }
    }
    // Tomorrow's unpaid bills, so there's a day to pay them (autopay ones look after themselves).
    if (prefs.bills.on && isOn("money", family)) {
      const tomorrow = addDays(date, 1);
      const month = tomorrow.slice(0, 7);
      for (const b of family.bills) {
        if (b.autopay || b.paid.includes(month) || billDue(b, month) !== tomorrow) continue;
        const billKey = `todo:bill:${b.id}:${tomorrow}`;
        if (sent[billKey]) continue;
        out.push({ key: billKey, title: `${b.name} is due tomorrow`, body: b.amount ? `${money(b.amount)} · tap to mark it paid` : "Tap to mark it paid", url: billLink(TODO_REMINDER_URL, b.id) });
      }
    }
  }

  /* ---- food & fitness, mood, news and the evening recap ---- */
  const people = healthPeople(family, "");
  const member = people.find((m) => m.id === prefs.memberId) || people.find((m) => m.kind === "adult") || people[0]
    || { id: ME_ID, name: "Me", emoji: "", color: "", kind: "adult" as const };
  const health = family.health;
  const healthOn = isOn("health", family);
  const totals = dayTotals(health, member.id, date);
  const goals = goalsFor(health, member);
  const kid = member.kind === "kid";
  const forWho = people.length > 1 ? ` for ${member.name}` : "";
  // How hard to push (shared/todoNotify.ts NOTIFY_LEVELS): "important" sends only what's above;
  // "persistent" sends follow-ups until the thing is done.
  if (prefs.level === "important") return out;
  const persistent = prefs.level === "persistent";
  /** A reminder's time, then (when persistent) its follow-ups: [[time, key suffix], …]. */
  const withFollowUps = (hm: string): [string, string][] => {
    const at = clockMinutes(hm);
    const list: [string, string][] = [[hm, ""]];
    if (persistent) for (let i = 1; i <= FOLLOW_UPS; i++) if (at + i * FOLLOW_UP_EVERY < 1440) list.push([fromMinutes(at + i * FOLLOW_UP_EVERY), `:f${i}`]);
    return list;
  };
  const loggedMeal = (meal: Meal) => health.food.some((f) => f.memberId === member.id && f.date === date && f.meal === meal);
  const foodToday = health.food.filter((f) => f.memberId === member.id && f.date === date);

  // "You have to-dos to do": at each chosen time while today's or overdue to-dos are left, one
  // notification per to-do (not one bundle), so each can be read and tapped on its own. A long list
  // sends the first TODO_NUDGE_EACH on their own and the rest as one "+ N more".
  if (prefs.todoNudge.on) {
    const left = tasks.filter((t) => typeof t.due === "string" && t.due && t.due <= date)
      .sort((a, b) => Number(b.priority === "high") - Number(a.priority === "high") || String(a.due).localeCompare(String(b.due)));
    const times = persistent ? [...new Set([...prefs.todoNudge.times, "10:00", "15:00", "19:30"])].sort() : prefs.todoNudge.times;
    if (left.length) for (const at of times) {
      if (!now(at)) continue;
      const key = `todo:nudge:tasks:${date}:${at}`;
      const each = left.slice(0, TODO_NUDGE_EACH);
      for (const t of each) {
        const taskKey = `${key}:${t.id}`;
        if (sent[taskKey]) continue;
        const overdue = t.due < date;
        out.push({ key: taskKey, title: `${String(t.title).slice(0, 120)}${overdue ? "" : " ✅"}`,
          body: `${overdue ? `Overdue since ${shortDate(t.due)}` : "Due today"}${t.priority === "high" ? " · high priority" : ""}${t.assignee ? ` · ${t.assignee}` : ""}. Tap to check it off.`, url: taskLink(TODO_REMINDER_URL, t.id) });
      }
      const rest = left.length - each.length;
      if (rest > 0 && !sent[key]) out.push({ key, title: `+ ${plural(rest, "more to-do")} still to do`, body: "Open LifeHub to see them all.", url: goUrl("tasks", "view=today") });
      break; // one nudge time at a time, even if a pass was missed
    }
  }

  // "You didn't track your food": once (or, when persistent, until it's tracked).
  if (healthOn && !kid && prefs.foodNudge.on) {
    const missing = prefs.meals.which.filter((m) => m !== "snacks" && clockMinutes(prefs.meals.times[m]) < clockMinutes(prefs.foodNudge.time) && !loggedMeal(m));
    if (!foodToday.length || missing.length) for (const [at, suffix] of withFollowUps(prefs.foodNudge.time)) {
      const key = `todo:nudge:food:${date}${suffix}`;
      if (sent[key] || !now(at)) continue;
      out.push({ key, title: foodToday.length ? `${missing.map((m) => MEAL_WORD[m][0].toUpperCase() + MEAL_WORD[m].slice(1)).join(" and ")} ${missing.length === 1 ? "isn't" : "aren't"} tracked yet 🍽️` : "You haven't tracked your food today 🍽️",
        body: foodToday.length ? `Add ${missing.map((m) => MEAL_WORD[m]).join(" and ")} to the food diary${forWho} while you still remember.` : `Nothing in the food diary${forWho} yet. Tap to log what you've eaten.`, url: healthLink(TODO_REMINDER_URL, (missing[0] ?? "breakfast"), member.id) });
      break;
    }
  }

  if (healthOn && prefs.water.on) {
    spreadTimes(prefs.water.from, prefs.water.until, prefs.water.perDay).forEach((at, i) => {
      const key = `todo:water:${date}:${i}`;
      if (sent[key] || !now(at)) return;
      if (prefs.water.skipWhenMet && goals.water > 0 && totals.water >= goals.water) return;
      const left = Math.max(0, goals.water - totals.water);
      out.push({ key, title: "Time for some water 💧", body: totals.water
        ? `${totals.water} of ${goals.water} cups so far${forWho}.${left ? ` ${left} to go.` : " Goal reached!"} Tap to log a cup.`
        : `Nothing logged yet today${forWho}. Tap to log a cup.`, url: healthLink(TODO_REMINDER_URL, "water", member.id) });
    });
  }
  if (healthOn && prefs.meals.on && !dailyCovers) {
    for (const meal of prefs.meals.which) {
      // Persistent: the reminder comes back until the meal is logged (follow-ups never go to a logged meal).
      const due = withFollowUps(prefs.meals.times[meal]).find(([at, suffix]) => now(at) && !sent[`todo:meal:${meal}:${date}${suffix}`]);
      if (!due) continue;
      const key = `todo:meal:${meal}:${date}${due[1]}`;
      if ((prefs.meals.skipIfLogged || due[1]) && loggedMeal(meal)) continue;
      out.push({ key, title: due[1] ? `Still need to log ${MEAL_WORD[meal]}` : `Log your ${MEAL_WORD[meal]}`, body: kid ? `What did ${member.name} have for ${MEAL_WORD[meal]}?` : `Add ${MEAL_WORD[meal]} to the food diary${forWho} while it's fresh.`, url: healthLink(TODO_REMINDER_URL, meal, member.id) });
    }
  }
  if (healthOn && prefs.workout.on && prefs.workout.days.includes(weekday) && !dailyCovers) {
    const key = `todo:workout:${date}`;
    const moved = health.exercise.some((x) => x.memberId === member.id && x.date === date);
    if (!sent[key] && now(prefs.workout.time) && !(prefs.workout.skipIfLogged && moved)) {
      out.push({ key, title: "Time to move 🏃", body: goals.activeMinutes ? `${totals.minutes} of ${goals.activeMinutes} active minutes today. A walk counts!` : "A walk, a ride or a workout. Log it when you're done.", url: healthLink(TODO_REMINDER_URL, "exercise", member.id) });
    }
  }
  if (healthOn && !kid && prefs.weighIn.on && prefs.weighIn.days.includes(weekday)) {
    const key = `todo:weigh:${date}`;
    if (!sent[key] && now(prefs.weighIn.time) && !health.weights.some((w) => w.memberId === member.id && w.date === date)) {
      out.push({ key, title: "Weigh-in day ⚖️", body: goals.goalWeight ? `Log today's weight to see your progress toward ${goals.goalWeight} lb.` : "Log today's weight to keep your chart up to date.", url: healthLink(TODO_REMINDER_URL, "weight", member.id) });
    }
  }
  if (isOn("mood", family) && prefs.mood.on) {
    const key = `todo:mood:${date}`;
    if (!sent[key] && now(prefs.mood.time) && !family.moods.some((m) => m.memberId === member.id && m.date === date)) {
      out.push({ key, title: "How was today?", body: "Take five seconds to log your mood.", url: logLink(TODO_REMINDER_URL, "mood", "mood", member.id) });
    }
  }
  const newsDay = prefs.news.days.includes(weekday);
  if (prefs.news.on && newsDay) {
    // "mine": each headline from the next of the topics picked in News (Local only once a town is set).
    const mine = family.news.topics.filter((t) => t !== "local" || !!family.news.place);
    spreadTimes(prefs.news.from, prefs.news.until, prefs.news.perDay).forEach((at, index) => {
      const key = `todo:news:${date}:${index}`;
      if (sent[key] || !now(at)) return;
      const topic = prefs.news.topic === "mine" ? (mine[index % Math.max(1, mine.length)] || "top") : prefs.news.topic;
      out.push({ key, title: "News", body: "", url: goUrl("news"), news: { topic, place: family.news.place, index, mode: "headline" } });
    });
  }
  if (prefs.news.brief.on && newsDay) {
    const key = `todo:newsbrief:${date}`;
    if (!sent[key] && now(prefs.news.brief.time)) out.push({ key, title: "Your morning news", body: "", url: goUrl("news"), news: { topic: "top", place: family.news.place, index: 0, mode: "brief" } });
  }
  if (prefs.news.follow.on && newsDay) {
    // Words followed in News: each one's fresh stories, at most `perDay` a day, spread through the news window.
    for (const word of family.news.follows ?? []) {
      spreadTimes(prefs.news.from, prefs.news.until, prefs.news.follow.perDay).forEach((at, index) => {
        const key = `todo:newsfollow:${date}:${word.toLowerCase()}:${index}`;
        if (sent[key] || !now(at)) return;
        out.push({ key, title: word, body: "", url: goUrl("news"), news: { topic: "search", place: word, index, mode: "follow" } });
      });
    }
  }
  if (prefs.evening.on) {
    const key = `todo:evening:${date}`;
    if (!sent[key] && now(prefs.evening.time)) {
      const all: any[] = Array.isArray(ws.tasks) ? ws.tasks : [];
      const doneToday = all.filter((t) => t && t.done && typeof t.completedAt === "string" && t.completedAt.slice(0, 10) === date).length;
      const stillDue = tasks.filter((t) => typeof t.due === "string" && t.due && t.due <= date).length;
      const bits: string[] = [];
      bits.push(doneToday ? `${plural(doneToday, "task")} done` : "No tasks checked off yet");
      if (stillDue) bits.push(`${stillDue} still due`);
      if (healthOn && !kid && totals.items) bits.push(`${Math.round(caloriesLeft(goals.calories, totals)).toLocaleString("en-US")} calories left`);
      if (healthOn && totals.water) bits.push(`${totals.water} of ${goals.water} cups of water`);
      out.push({ key, title: "Your day in Arise LifeHub", body: `${bits.join(" · ")}.`, url: goUrl("home") });
    }
  }
  return out;
}

/** FamilyHub's reminders (Nov 24, 2026): the family's shared check-ins and chores, sent to everyone in the family
 *  until someone ticks them off. Quiet hours and "Keep after me" follow the family's notification settings. */
export const FAMILY_REMINDER_URL = "/#/familyhub";
export function dueFamilyReminders(workspace: unknown, nowMs: number, timeZone: string, sent: Record<string, unknown> = {}): TodoReminder[] {
  const ws = prepareTodoReminders(workspace);
  const family = ws.family as ReturnType<typeof cleanFamily>;
  const prefs = family.notify;
  const { date, minutes } = localParts(nowMs, timeZone);
  if (onVacation(prefs, date) || inQuiet(prefs, minutes)) return [];
  const plan = dailyReminderPlan({ settings: family.daily, cooked: false, family, habits: isOn("habits", family), routines: isOn("routines", family), chores: isOn("chores", family) ? family : null }, date);
  return dueDailyReminders(plan, { date, minutes, sent, keyPrefix: "todo:fam:", url: `${FAMILY_REMINDER_URL}?go=tasks&view=today`, link: (id) => checkinLink(FAMILY_REMINDER_URL, id), followUps: prefs.level === "persistent" ? FOLLOW_UPS : 0, every: FOLLOW_UP_EVERY, window: SEND_WINDOW_MINUTES });
}
