// Today's check-ins for a hub's task list (shared/dailyCheckins.ts), live. LifeHub and WorkHub: Cooked's diary
// (the same saved copy Cooked uses, so a meal logged in either place shows in both), what an accountability
// partner asked for today, and (LifeHub) habits, routines, pills and chores. FamilyHub: the family's own
// shared check-ins, chores, habits, routines and pills, which anyone in the family can add, change and tick
// (each tick says who). Every action writes to the plugin itself.
import { fitWidgetData } from "@/lib/fitWidgets";
import { publishFitWidgets } from "@/lib/duoBoard";
import { setPremiumFit } from "@/lib/premiumWidgets";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { setPluginDots } from "@/lib/pluginDots";
import { pendingDots } from "@shared/pluginDots";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { useFitData } from "@/pages/fit/fitStore";
import type { Family } from "@shared/familyHub";
import type { FitData, Meal as FitMeal } from "@shared/fit";
import type { AcctTask, Checkin as AcctCheckin } from "@shared/accountability";
import { fillDaily, type DailySettings } from "@shared/dailySettings";
import { recordDay } from "@shared/rise";
import {
  addWater, buildCheckins, logMeal, logWeight, logWorkout, markChore, markHabit, markMed, markPill, markRoutine, removeCustom, removeFood, saveCustom, shownCheckins, tickCooked, tickCustom, withDone,
  type AcctInput, type Checkin, type FoodIn,
} from "@shared/dailyCheckins";

const dayNow = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

export type DailyInput = {
  /** The hub's LifeHub-style data (habits, routines, pills, chores); null in WorkHub. */
  family: Family | null;
  setFamily: (update: (f: Family) => Family) => void;
  /** Where the settings are kept: LifeHub's and FamilyHub's family.daily, or WorkHub's workspace.daily. */
  settings: DailySettings | undefined;
  setSettings: (update: (s: DailySettings) => DailySettings) => void;
  on: { cooked: boolean; habits: boolean; routines: boolean; pills: boolean; accountability: boolean; chores: boolean };
  /** FamilyHub: the family's shared check-ins; `by` is the name a tick is saved under. */
  shared?: boolean;
  by?: string;
  /** LifeHub only: keep today's done list for reminders. */
  writeDone?: boolean;
  /** WorkHub: Cooked's rows only once Cooked has been used (WorkHub can't see which LifeHub plugins are added). */
  cookedIfUsed?: boolean;
  /** Opens where a check-in is tracked in full. */
  open: (c: Checkin) => void;
  say: (text: string) => void;
};

export type DailyApi = {
  date: string;
  /** Every check-in, hidden ones too (the settings list them). */
  all: Checkin[];
  /** The ones in the list. */
  items: Checkin[];
  done: number;
  total: number;
  settings: DailySettings;
  setSettings: (update: (s: DailySettings) => DailySettings) => void;
  /** The circle: done or not done, the way that fits each kind. Returns "open" when the row should open instead. */
  toggle: (c: Checkin) => "open" | void;
  logMeal: (c: Checkin, foods: FoodIn[]) => void;
  removeFood: (foodId: string) => void;
  logWorkout: (name: string, minutes: number) => void;
  addWater: (ml: number) => void;
  logWeight: (value: number) => void;
  dose: (c: Checkin, status: "taken" | "skipped" | null) => void;
  routineStep: (c: Checkin, stepId: string, on: boolean) => void;
  open: (c: Checkin) => void;
  /** Hand-made check-ins: add or change one, or take it away. */
  saveCustom: (c: { id?: string; title: string; time: string; days: number[] }) => void;
  removeCustom: (id: string) => void;
  /** FamilyHub: shared with the family. */
  shared: boolean;
  /** Which plugins are feeding the list (the settings say what can be added). */
  on: DailyInput["on"];
  /** Cooked's data, for the meal panel (what's logged, recent foods) and units. */
  fit: FitData;
  family: Family | null;
  token: string | null;
  /** The hub's family, for the daily check-in's own data (shared/rise.ts). */
  setFamily: DailyInput["setFamily"];
  /** Sets the goal weight in Health & Fitness (kg; null clears it). */
  setGoalKg: (kg: number | null) => void;
};

export function useDailyCheckins(input: DailyInput): DailyApi {
  const { token } = useAuth();
  const { data: fit, update: updateFit } = useFitData(token);
  const [date, setDate] = useState(dayNow);
  // A new day starts the list over at midnight (checked each minute while open).
  useEffect(() => { const t = window.setInterval(() => setDate((d) => (d === dayNow() ? d : dayNow())), 60_000); return () => window.clearInterval(t); }, []);

  // Accountability: what's asked of me, refreshed while the list is open.
  const [acct, setAcct] = useState<AcctInput | null>(null);
  const loadAcct = useCallback(async () => {
    if (!input.on.accountability || !token) { setAcct(null); return; }
    try {
      const r = await fetch(`${API_BASE}/api/accountability`, { headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) return;
      const b = await r.json() as { me: number; tasks: AcctTask[]; checkins: AcctCheckin[]; spaces: { members: { userId: number; name: string }[] }[] };
      const names: Record<number, string> = {};
      for (const s of b.spaces || []) for (const m of s.members || []) names[m.userId] = m.name;
      setAcct({ me: b.me, tasks: b.tasks || [], checkins: b.checkins || [], names });
    } catch { /* offline: keep what we had */ }
  }, [input.on.accountability, token]);
  useEffect(() => {
    void loadAcct();
    const again = () => { if (document.visibilityState === "visible") void loadAcct(); };
    document.addEventListener("visibilitychange", again);
    const t = window.setInterval(again, 60_000);
    return () => { document.removeEventListener("visibilitychange", again); window.clearInterval(t); };
  }, [loadAcct]);

  const settings = useMemo(() => fillDaily(input.settings), [input.settings]);
  const cookedOn = input.on.cooked && (!input.cookedIfUsed || !!(fit.onboarded || fit.foods.length || fit.workouts.length));
  const all = useMemo(() => buildCheckins({
    date, settings, fit: cookedOn ? fit : null, family: input.family, shared: input.shared,
    on: { habits: input.on.habits, routines: input.on.routines, pills: input.on.pills, chores: input.on.chores }, acct: input.on.accountability ? acct : null,
  }), [date, settings, fit, input.family, input.shared, cookedOn, input.on.habits, input.on.routines, input.on.pills, input.on.chores, input.on.accountability, acct]);
  const shown = shownCheckins(all, settings);

  const { setFamily, setSettings } = input;

  // Today's done list goes with LifeHub's data, so a reminder (sent by the server or scheduled on the phone,
  // neither of which can see Cooked) isn't sent for something already done.
  const doneKey = all.filter((c) => c.done).map((c) => c.id).sort().join("|");
  const lastDone = useRef("");
  useEffect(() => {
    if (!input.writeDone) return;
    const key = `${date}#${doneKey}`;
    if (lastDone.current === key) return;
    lastDone.current = key;
    setFamily((f) => { const next = withDone(f.daily, date, all); return next === f.daily ? f : { ...f, daily: next }; });
  }, [date, doneKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const fitDo = (fn: (d: FitData) => FitData) => updateFit(fn);
  const say = input.say;

  const acctDone = useCallback(async (c: Checkin) => {
    if (!token || !c.ref) return;
    // Shown done straight away; put back if the server says no.
    setAcct((a) => a && { ...a, checkins: [...a.checkins, { id: `local-${Date.now()}`, taskId: c.ref!, spaceId: "", day: date, by: a.me, at: new Date().toISOString(), status: "approved", note: "", proof: [], answers: {}, score: null, feedback: "", reviewedBy: null, reviewedAt: null }] });
    try {
      const r = await fetch(`${API_BASE}/api/accountability/checkins`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ taskId: c.ref, day: date, note: "", proof: [] }) });
      if (!r.ok) { const b = await r.json().catch(() => null); say(b?.message || "Accountability couldn't be reached. Try again."); }
      else say(`Checked off "${c.title}". They'll see it.`);
    } catch { say("You're offline. Try again when you're back online."); }
    void loadAcct();
  }, [token, date, say, loadAcct]);

  const toggle = (c: Checkin): "open" | void => {
    switch (c.kind) {
      case "meal": case "workout": case "water": case "weight": case "sleep": case "fast": case "yoga": case "breathe": case "stretch":
        if (c.done && !c.byHand) return "open"; // logged: the row opens to show (or take back) what was logged
        fitDo((d) => tickCooked(d, c, date, !c.done));
        if (!c.done) say(c.kind === "meal" ? `${c.title} ticked off. Add what you had any time.` : c.kind === "workout" ? "Marked as a rest day." : `${c.title} ticked off.`);
        return;
      case "med": fitDo((d) => markMed(d, c, date, c.done ? null : "taken")); return;
      case "pill": setFamily((f) => markPill(f, c, date, c.done ? null : "taken", new Date().toISOString())); return;
      case "habit": setFamily((f) => markHabit(f, c.ref!, date, !c.done)); return;
      case "routine": setFamily((f) => markRoutine(f, c.ref!, date, !c.done)); return;
      case "acct":
        if (c.done) return "open";
        if (c.quick) { void acctDone(c); return; }
        return "open";
      case "chore": setFamily((f) => markChore(f, c.ref!, date)); return;
      case "custom":
        setSettings((x) => tickCustom(x, c.ref!, date, !c.done, input.by || ""));
        if (!c.done && input.shared) say(`Checked off "${c.title}" for the family.`);
        return;
    }
  };

  return {
    date, all, items: shown.items, done: shown.done, total: shown.total, settings, setSettings, toggle,
    logMeal: (c, foods) => { fitDo((d) => logMeal(d, date, c.meal as FitMeal, foods)); say(`Logged ${c.title.toLowerCase()} in Health & Fitness.`); },
    removeFood: (id) => fitDo((d) => removeFood(d, id)),
    logWorkout: (name, minutes) => { fitDo((d) => logWorkout(d, name, minutes)); say(`Logged ${minutes} min of ${name.toLowerCase()} in Health & Fitness.`); },
    addWater: (ml) => fitDo((d) => addWater(d, date, ml)),
    logWeight: (v) => { fitDo((d) => logWeight(d, date, v)); say("Weight logged in Health & Fitness."); },
    dose: (c, status) => { if (c.kind === "med") fitDo((d) => markMed(d, c, date, status)); else setFamily((f) => markPill(f, c, date, status, new Date().toISOString())); },
    routineStep: (c, stepId, on) => setFamily((f) => markRoutine(f, c.ref!, date, on, stepId)),
    open: input.open,
    saveCustom: (c) => setSettings((x) => saveCustom(x, c, input.by || "")),
    removeCustom: (id) => setSettings((x) => removeCustom(x, id)),
    shared: !!input.shared, on: { ...input.on, cooked: cookedOn },
    fit, family: input.family, token, setFamily,
    setGoalKg: (kg) => fitDo((d) => { const { goalKg: _old, ...rest } = d.profile; return { ...d, profile: kg ? { ...rest, goalKg: Math.round(kg * 10) / 10 } : rest }; }),
  };
}

/** Keeps today's done list (for reminders) current while LifeHub is open, even when Tasks isn't: a meal logged in
 *  Health & Fitness then stops its reminder without the list ever being opened. It also keeps the iPhone's Health &
 *  Fitness widgets (lib/fitWidgets.ts, fitWidgetData) up to date. Draws nothing. */
export function DailyDoneSync({ family, setFamily, on }: { family: Family; setFamily: DailyInput["setFamily"]; on: DailyInput["on"] }) {
  const { token } = useAuth();
  const { data: fit } = useFitData(token);
  const date = dayNow();
  const all = useMemo(() => buildCheckins({ date, settings: family.daily, fit: on.cooked ? fit : null, family, on: { habits: on.habits, routines: on.routines, pills: on.pills, chores: on.chores } }),
    [date, family, fit, on.cooked, on.habits, on.routines, on.pills, on.chores]);
  // The Home Screen widget, a moment after the numbers change.
  useEffect(() => {
    if (!on.cooked) return;
    // Food, Workouts, Food Stats, Fitness Stats and the Lock Screen ones (Dec 13, 2026; native/widget-extension/DuoFit.swift).
    setPremiumFit(fit);
    const t = window.setTimeout(() => publishFitWidgets(fitWidgetData(fit, fit.weights.length ? fit.weights[fit.weights.length - 1].kg : undefined)), 1500);
    return () => window.clearTimeout(t);
  }, [fit, on.cooked]);
  // Red dots on plugins (shared/pluginDots.ts), checked again every minute as times come round.
  const [minute, setMinute] = useState(() => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); });
  useEffect(() => { const t = window.setInterval(() => { const n = new Date(); setMinute(n.getHours() * 60 + n.getMinutes()); }, 60_000); return () => window.clearInterval(t); }, []);
  useEffect(() => { setPluginDots(pendingDots(all, minute)); }, [all, minute]);
  useEffect(() => () => setPluginDots({}), []);
  const key = `${date}#${all.filter((c) => c.done).map((c) => c.id).sort().join("|")}`;
  const last = useRef("");
  useEffect(() => {
    if (last.current === key) return;
    last.current = key;
    // Accountability isn't read here, so what the Tasks screen knows about it is kept.
    setFamily((f) => {
      const keep = f.daily?.done?.date === date && Array.isArray(f.daily.done.ids) ? f.daily.done.ids.filter((x) => x.startsWith("acct:")) : [];
      const next = withDone(f.daily, date, all);
      const merged = keep.length ? { ...next, done: { date, ids: [...new Set([...(next.done?.ids ?? []), ...keep])].sort() } } : next;
      return merged.done && f.daily?.done && merged.done.date === f.daily.done.date && merged.done.ids.join("|") === f.daily.done.ids.join("|") ? f : { ...f, daily: merged };
    });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  // The daily check-in's streak (shared/rise.ts): today's done and total, and where the weight goal stands for the
  // reminders, once the check-in has been used.
  const shown = shownCheckins(all, fillDaily(family.daily));
  const lastKg = fit.weights.length ? fit.weights[fit.weights.length - 1].kg : 0;
  const riseKey = `${date}#${shown.done}/${shown.total}#${lastKg}/${fit.profile.goalKg ?? 0}/${fit.profile.units}`;
  const lastRise = useRef("");
  useEffect(() => {
    if (lastRise.current === riseKey || !family.rise) return;
    lastRise.current = riseKey;
    setFamily((f) => {
      if (!f.rise) return f;
      let r = recordDay(f.rise, date, shown.done, shown.total);
      const kg = lastKg && fit.profile.goalKg ? { now: lastKg, goal: fit.profile.goalKg, units: fit.profile.units } : undefined;
      if (JSON.stringify(kg) !== JSON.stringify(r.kg)) { r = { ...r }; if (kg) r.kg = kg; else delete r.kg; }
      return r === f.rise ? f : { ...f, rise: r };
    });
  }, [riseKey, !!family.rise]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
