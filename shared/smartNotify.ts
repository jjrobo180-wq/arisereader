// Smart notifications (the owner, Dec 13, 2026: "AI controls a lot of the food tracking, workout tracking, tasks…
// in the notification settings page add AI smart notification settings the user can see and edit, that mirror and
// sync with the AI notifications already there").
//
// There are two kinds, and this changes the very settings they already use (nothing is copied, so the AI Reminders
// app, the daily check-ins and the notification senders always agree):
//   · AI Reminders: the plan Arise Intelligence built (family.lifePlan, shared/lifePlan.ts): each reminder's time,
//     days and on/off, and the plan's own on/off.
//   · Check-ins: food, workouts, weigh-ins, habits, routines and your own (family.daily, shared/dailySettings.ts):
//     each one's time and whether it reminds (`mute`), and check-in reminders on or off (`remind`).
import { isOn, type Family } from "./familyHub";
import { ANYTIME_REMIND, dailyReminderPlan } from "./dailyCheckins";
import { fillDaily, type DailySettings } from "./dailySettings";
import { fitTrackersOn } from "./fitGroups";
import { PLAN_AREAS, busyClash, toMinutes, type LifePlan, type PlanArea } from "./lifePlan";

export type SmartSource = "plan" | "checkin";
export type SmartItem = {
  /** The reminder's id in its own settings (a plan reminder's id, or a check-in id like "cooked:lunch"). */
  id: string;
  source: SmartSource;
  title: string;
  emoji: string;
  /** "HH:MM". */
  time: string;
  /** It will notify (its own switch, and its group's). */
  on: boolean;
  /** Its own switch, whatever its group's is. */
  own: boolean;
  /** Weekdays (0 Sunday) it reminds on: a plan reminder's days, a check-in's days (every day but its rest days,
   *  or a hand-made one's own days). */
  days: number[];
  /** Arise Intelligence's reason, for plan reminders. */
  why: string;
  area?: PlanArea;
  /** It falls in a busy time from the plan (work, school pickup). */
  clash: string;
};
export type SmartView = {
  /** AI Reminders is added and has a plan. */
  hasPlan: boolean;
  planOn: boolean;
  /** The daily check-ins are shown at all, and their reminders are on. */
  checkinsShown: boolean;
  checkinsOn: boolean;
  plan: SmartItem[];
  checkins: SmartItem[];
  /** What comes today, in time order (only ones that are on and due today). */
  today: SmartItem[];
};

const EMOJI: Record<string, string> = {
  "cooked:breakfast": "🍳", "cooked:lunch": "🥗", "cooked:dinner": "🍽️", "cooked:snack": "🍎", "cooked:workout": "💪", "cooked:weight": "⚖️",
  "cooked:sleep": "😴", "cooked:yoga": "🧘", "cooked:breathe": "🌬️", "cooked:stretch": "🤸", "cooked:fast": "⏳",
};
const emojiFor = (id: string) => EMOJI[id] ?? (id.startsWith("habit:") ? "🔥" : id.startsWith("routine:") ? "🔁" : id.startsWith("chore:") ? "🧹" : "✅");
const ALL = [0, 1, 2, 3, 4, 5, 6];
const byTime = (a: SmartItem, b: SmartItem) => a.time.localeCompare(b.time) || a.title.localeCompare(b.title);

/** The weekdays a check-in reminds on: a hand-made one's own days, any other's every day but its rest days. */
function checkinDays(s: DailySettings, id: string): number[] {
  const own = id.startsWith("custom:") ? s.custom.find((c) => `custom:${c.id}` === id)?.days ?? ALL : ALL;
  const rest = s.restDays?.[id] ?? [];
  return own.filter((d) => !rest.includes(d));
}

/** WorkHub's side (its workspace has check-ins you make yourself, and no AI Reminders plan). */
export type WorkSmart = { daily?: DailySettings };

/** Everything Arise Intelligence and the check-ins would notify about, and what comes today. LifeHub and FamilyHub
 *  pass their family; WorkHub passes its workspace with `work` (only its own check-ins, as its sender works them out). */
export function smartView(f: Family | WorkSmart, date: string, work = false): SmartView {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  const fam = work ? null : (f as Family);
  const plan = fam && isOn("lifeplan", fam) ? fam.lifePlan : undefined;
  const planItems: SmartItem[] = (plan?.reminders ?? []).map((r) => ({
    id: r.id, source: "plan" as const, title: r.title, emoji: r.emoji || PLAN_AREAS[r.area]?.emoji || "✨", time: r.time,
    on: !!plan?.on && !r.off, own: !r.off, days: r.days, why: r.why, area: r.area, clash: plan ? busyClash(plan.busy, r) : "",
  })).sort(byTime);
  const s = fillDaily(f.daily);
  // Every check-in that could remind, as the sender works them out (shared/todoReminders.ts), before mutes and
  // today's done list, so a switched-off one can be switched back on here.
  const all = fam
    ? dailyReminderPlan({ settings: { ...s, on: true, remind: true, mute: [], done: undefined, restDays: {} }, cooked: fitTrackersOn(fam), family: fam, habits: isOn("habits", fam), routines: isOn("routines", fam) }, date)
    : dailyReminderPlan({ settings: { ...s, on: true, remind: true, mute: [], done: undefined, restDays: {} }, cooked: false, family: { habits: [], routines: [], notify: undefined as never }, habits: false, routines: false }, date);
  // Hand-made check-ins not due today (or already ticked) are listed too, so their days can be changed any day.
  const listed = new Set(all.map((r) => r.id));
  const rows = [...all.map((r) => ({ id: r.id, title: r.title, time: r.time })),
    ...s.custom.filter((c) => !listed.has(`custom:${c.id}`)).map((c) => ({ id: `custom:${c.id}`, title: c.title, time: s.times[`custom:${c.id}`] || c.time || ANYTIME_REMIND }))];
  const checkins: SmartItem[] = rows.map((r) => ({
    id: r.id, source: "checkin" as const, title: r.title.replace(/^Time for: /, "").replace(/^Log your /, "Log ").replace(/^Still to do today: /, ""), emoji: emojiFor(r.id), time: r.time,
    on: s.on && s.remind && !s.mute.includes(r.id), own: !s.mute.includes(r.id), days: checkinDays(s, r.id), why: "", clash: "",
  })).sort(byTime);
  const today = [...planItems.filter((x) => x.on && x.days.includes(weekday)), ...checkins.filter((x) => x.on && x.days.includes(weekday))].sort(byTime);
  return { hasPlan: !!plan && plan.reminders.length > 0, planOn: !!plan?.on, checkinsShown: s.on, checkinsOn: s.on && s.remind, plan: planItems, checkins, today };
}

export type SmartEdit =
  | { kind: "plan-on"; on: boolean }
  | { kind: "checkins-on"; on: boolean }
  | { kind: "item-on"; source: SmartSource; id: string; on: boolean }
  | { kind: "time"; source: SmartSource; id: string; time: string }
  /** The weekdays it reminds on (at least one). `source` is the AI Reminders plan when left out. */
  | { kind: "days"; source?: SmartSource; id: string; days: number[] };

/** Changes the AI Reminders plan or the check-in settings themselves (the same data the apps and senders read). */
export function applySmartEdit<T extends { daily?: DailySettings; lifePlan?: LifePlan }>(f: T, e: SmartEdit): T {
  const plan = f.lifePlan;
  switch (e.kind) {
    case "plan-on":
      return plan ? { ...f, lifePlan: { ...plan, on: e.on } } : f;
    case "checkins-on":
      return { ...f, daily: { ...fillDaily(f.daily), remind: e.on } };
    case "days": {
      const days = [...new Set(e.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
      if (!days.length) return f;
      if (e.source === "checkin") {
        const s = fillDaily(f.daily);
        const { [e.id]: _gone, ...rest } = s.restDays ?? {};
        if (e.id.startsWith("custom:")) {
          const cid = e.id.slice(7);
          if (!s.custom.some((c) => c.id === cid)) return f;
          return { ...f, daily: { ...s, restDays: rest, custom: s.custom.map((c) => (c.id === cid ? { ...c, days } : c)) } };
        }
        const off = ALL.filter((d) => !days.includes(d));
        return { ...f, daily: { ...s, restDays: off.length ? { ...rest, [e.id]: off } : rest } };
      }
      if (!plan) return f;
      return { ...f, lifePlan: { ...plan, reminders: plan.reminders.map((r) => (r.id === e.id ? { ...r, days } : r)) } };
    }
    case "time": {
      if (toMinutes(e.time) === null) return f;
      if (e.source === "plan") return plan ? { ...f, lifePlan: { ...plan, reminders: plan.reminders.map((r) => (r.id === e.id ? { ...r, time: e.time } : r)) } } : f;
      const s = fillDaily(f.daily);
      return { ...f, daily: { ...s, times: { ...s.times, [e.id]: e.time } } };
    }
    case "item-on": {
      if (e.source === "plan") return plan ? { ...f, lifePlan: { ...plan, reminders: plan.reminders.map((r) => (r.id === e.id ? (e.on ? (({ off: _o, ...rest }) => rest)(r) : { ...r, off: true }) : r)) } } : f;
      const s = fillDaily(f.daily);
      const mute = e.on ? s.mute.filter((x) => x !== e.id) : [...new Set([...s.mute, e.id])];
      return { ...f, daily: { ...s, mute } };
    }
  }
}
