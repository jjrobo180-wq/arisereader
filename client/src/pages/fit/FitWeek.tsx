// Workouts in a hub (Dec 7, 2026; the owner picked prototype 4, "Agenda"): this week as a calm list, Monday to
// Sunday. Today is open with its workout and Start; the other days are one line each (shared/fitWeek.ts). Then every
// part of Workouts as a plain list, each opening in the page, not over it (the owner: "access everything without pop
// up", and "build a workout easily": Build a workout is the first button).
import { BarChart3, Check, ChevronRight, ClipboardList, Dumbbell, Footprints, History, LayoutGrid, MapPin, Play, Plus, ScanFace, ScanLine, Search, Sparkles, SquarePen, Trophy, UserRound, Users, Video, CalendarRange, type LucideIcon } from "lucide-react";
import { PROGRAMS, PROGRAM_BY_ID, dayKey, nextProgramDay, runningProgram, type FitData } from "@shared/fit";
import { useState } from "react";
import { moveProgramDay, programDayMins, trainingDates, weekAgenda, weekRange } from "@shared/fitWeek";
import type { ProgramDay, Workout } from "@shared/fit";
import { LoggedWorkoutEditor, PlannedDaySheet } from "./FitProgramDays";
import type { Update } from "./fitStore";
import type { LibraryExercise } from "./fitStore";
import { planned, startWorkout, type Active } from "./FitTrain";
import { smartPlanNow } from "./FitSmart";
import { C, haptic } from "./fitUi";

const mins = (secs: number) => `${Math.max(1, Math.round(secs / 60))} min`;

/** Every part of Workouts, as the list under the week opens them (FitApp.tsx openTo). */
export type WeekGo = "build" | "empty" | "templates" | "programs" | "types" | "library" | "videos" | "maxes" | "history" | "stats" | "extras" | "gym" | "scan" | "gyms" | "ask" | "coach" | "all" | "form" | "steps" | "buddy";
export const WEEK_GO_TITLE: Partial<Record<WeekGo, string>> = { programs: "Workout programs", types: "Train by type", videos: "Form videos", history: "History", stats: "Stats", extras: "Your split", all: "Everything in Workouts" };
// Each kind of thing in its own area (the owner, Dec 31, 2026: "some may click template and think it's for made
// templates, or build a workout and think it's the fitness library, those needs to be in different areas and workout
// programs button needs to be in that area"): ready-made plans, the workouts you make, the exercise library and gym
// tools, tracking (with Stats and Steps, once their own plugins), and the workout buddy.
const SECTIONS: { title: string; items: [WeekGo, string, string, LucideIcon][] }[] = [
  { title: "Workout programs", items: [
    ["programs", "Workout programs", "Ready-made plans for every goal and level, week by week", CalendarRange],
    ["types", "Train by type", "Recovery map, runs, HIIT, yoga and more", LayoutGrid],
  ] },
  // Building your own is in My workouts (the owner, Dec 31, 2026: "why is build a workout there and not programs"),
  // so this page leads with programs; this row takes you there.
  { title: "Your workouts", items: [
    ["templates", "My workouts", "Build a workout, start one you saved, or start empty", ClipboardList],
  ] },
  { title: "Exercise library & gym", items: [
    ["library", "Exercise library", "Every exercise, with how to do it", Search],
    ["videos", "Form videos", "Watch the big lifts done right", Video],
    ["form", "Form check", "The camera coaches each rep", ScanFace],
    ["scan", "Gym machines", "Point the camera at a machine to learn it", ScanLine],
    ["gym", "My gym", "Workouts use only its equipment", Dumbbell],
    ["gyms", "Gyms near me", "Map, hours and how busy", MapPin],
  ] },
  { title: "Track", items: [
    ["stats", "Stats", "Volume, records, calories and weight", BarChart3],
    ["steps", "Steps", "Daily steps and your week", Footprints],
    ["maxes", "Maxes", "Your best on every lift", Trophy],
    ["history", "History", "Every workout you've finished", History],
    ["extras", "Your split", "Your weekly split and any trip", CalendarRange],
  ] },
  { title: "Buddy & help", items: [
    ["buddy", "Workout buddy", "Your circle and a buddy to keep you going", Users],
    ["ask", "Ask Fit", "Ask anything about training", Sparkles],
    ["all", "Everything on one page", "All of Workouts in one long page", LayoutGrid],
  ] },
];

const PLAN_LATER = "arise-fit-plan-later";
export function WorkoutsWeek({ data, update, list, onStart, onToday, onBuild, onGo, onPlan, now = new Date() }: { data: FitData; update?: Update; list: LibraryExercise[]; onStart: (a: Active) => void; onToday: () => void; onBuild: () => void; onGo: (id: WeekGo) => void;
  /** No plan yet (the owner, Dec 7, 2026: "the user needs to be prompted to pick a workout plan"): open one to start it. */ onPlan: (id: string) => void; now?: Date }) {
  const days = weekAgenda(data, now);
  // Asked until a plan is picked; "Not now" quiets it on this device for a week.
  const [later, setLater] = useState(() => { try { return Number(localStorage.getItem(PLAN_LATER) || 0) > Date.now(); } catch { return false; } });
  const askPlan = !data.program && !later;
  const suggested = [...PROGRAMS].sort((a, b) => (a.level === "Beginner" ? 0 : 1) - (b.level === "Beginner" ? 0 : 1)).slice(0, 3);
  const prog = runningProgram(data) ? PROGRAM_BY_ID.get(data.program!.id) : undefined;
  const progDoneToday = !!data.program?.done.some((x) => x.split("@")[1] === dayKey(now));
  // Today's workout: the program's next day while one is on (none once today's is done), else the built-for-you one.
  const startDay = (day: ProgramDay) => startWorkout({ name: `${prog!.name}: ${day.name}`, programId: prog!.id, dayId: day.id, exercises: planned(data, day.items, list) });
  const picked = !!data.program?.days?.length;
  const todayPlan = days.find((d) => d.today)?.plan;
  // With training days picked, today has a workout only on a training day (or one moved here).
  const todo = prog && data.program
    ? (progDoneToday ? null : picked ? (todayPlan?.kind === "program" ? (() => { const day = todayPlan.day; return { title: day.name, count: day.items.length, mins: programDayMins(day), start: () => startDay(day) }; })() : null)
      : (() => { const n = nextProgramDay(prog, data.program.done); return { title: n.day.name, count: n.day.items.length, mins: programDayMins(n.day), start: () => startDay(n.day) }; })())
    : (() => { const p = smartPlanNow(data); return { title: p.title, count: p.items.length, mins: p.mins,
      start: () => startWorkout({ name: p.title, programId: "smart", dayId: dayKey(now), exercises: planned(data, p.items, list) }) }; })();
  const [planOpen, setPlanOpen] = useState<{ date: string; day: ProgramDay } | null>(null);
  const [logged, setLogged] = useState<Workout | null>(null);
  // A rest day today: bring the next training day this week to today.
  const nextSlot = picked && data.program ? [...trainingDates(data.program, days.map((d) => d.key))].sort().find((k) => k > dayKey(now)) : undefined;
  const dayCol = (d: (typeof days)[number]) => <span className="w-10 shrink-0 text-center">
    <span className="block text-[12px]" style={{ color: d.today ? C.lime : C.dim, fontWeight: d.today ? 600 : 400 }}>{d.dow}</span>
    <span className="block font-semibold" style={{ color: d.today ? C.lime : C.text, fontSize: d.today ? 22 : 17, fontWeight: d.today ? 700 : 600 }}>{d.date}</span>
  </span>;
  return <section data-testid="fit-week">
    <div className="mb-1 flex items-end justify-between gap-3 px-1">
      <div className="min-w-0">
        <p className="text-[13px] font-medium" style={{ color: C.dim }}>{weekRange(now)}</p>
        <h2 className="text-xl font-bold" style={{ color: C.text }}>This week</h2>
      </div>
      <button type="button" onClick={() => onGo("programs")} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[10px] px-4 text-[14px] font-semibold" style={{ background: C.lime, color: "var(--fit-on-accent)" }} data-testid="fit-week-programs"><CalendarRange className="h-4 w-4" />Workout programs</button>
    </div>
    {askPlan && <section className="mb-4 mt-2 rounded-[14px] p-4" style={{ background: "var(--fit-tint)" }} data-testid="fit-pick-plan">
      <p className="text-[16px] font-bold" style={{ color: C.text }}>Pick a workout plan</p>
      <p className="mt-0.5 text-[13.5px]" style={{ color: C.dim }}>A plan fills your week with the right workouts and moves you forward each time.</p>
      <ul className="mt-3 overflow-hidden rounded-[12px]" style={{ background: C.card, boxShadow: `0 0 0 1px ${C.line}` }}>{suggested.map((p, i) => <li key={p.id} style={i ? { borderTop: `1px solid ${C.line}` } : undefined}>
        <button type="button" onClick={() => onPlan(p.id)} className="flex min-h-[58px] w-full items-center gap-3 px-3 text-left hover:bg-black/[.02]" data-testid={`fit-pick-plan-${p.id}`}>
          <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold" style={{ color: C.text }}>{p.name}</span><span className="block truncate text-[12.5px]" style={{ color: C.dim }}>{p.level} · {p.daysPerWeek}×/week · {p.weeks} weeks · {p.equipment}</span></span>
          <ChevronRight className="h-4 w-4 shrink-0" style={{ color: C.dim }} />
        </button></li>)}</ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => onGo("programs")} className="inline-flex h-10 items-center rounded-[10px] px-4 text-[14px] font-semibold" style={{ background: C.lime, color: "var(--fit-on-accent)" }} data-testid="fit-pick-plan-all">See all plans</button>
        <button type="button" onClick={() => { setLater(true); try { localStorage.setItem(PLAN_LATER, String(Date.now() + 7 * 864e5)); } catch { /* not kept */ } }} className="inline-flex h-10 items-center rounded-[10px] px-4 text-[14px] font-medium" style={{ color: C.dim }} data-testid="fit-pick-plan-later">Not now</button>
      </div>
    </section>}
    <ul className="px-1">
      {days.map((d) => d.today
        ? <li key={d.key} className="flex gap-4 py-[18px]" style={{ borderBottom: `1px solid ${C.line}` }} data-testid="fit-week-today">
          {dayCol(d)}
          <div className="min-w-0 flex-1">
            {todo && <><button type="button" onClick={onToday} className="block max-w-full truncate text-left text-[17px] font-bold hover:underline" style={{ color: C.text }} data-testid="fit-week-today-title">{todo.title}</button>
              <p className="mt-0.5 text-[13px]" style={{ color: C.dim }}>Today · {todo.count} exercises · {todo.mins} min</p></>}
            {!todo && <p className="text-[13px]" style={{ color: C.dim }}>{prog && picked && !progDoneToday ? "Today · rest day" : "Today"}</p>}
            {!todo && prog && picked && !progDoneToday && nextSlot && update && <button type="button" onClick={() => { haptic("medium"); update((x) => (x.program ? { ...x, program: moveProgramDay(x.program, nextSlot, dayKey(now)) } : x)); }} className="mt-2 inline-flex h-10 items-center rounded-[10px] px-4 text-[14px] font-semibold" style={{ background: C.card, color: C.text, boxShadow: `inset 0 0 0 1px ${C.line}` }} data-testid="fit-week-train-today">Train today instead</button>}
            {d.done.map((w) => <button type="button" key={w.id} onClick={() => { const full = data.workouts.find((x) => x.id === w.id); if (full && update) setLogged(full); }} className="mt-1 flex max-w-full items-center gap-1.5 truncate text-left text-[14px] font-medium" style={{ color: C.text }} data-testid="fit-week-done"><Check className="h-4 w-4 shrink-0" style={{ color: C.lime }} />{w.name} · {mins(w.secs)}</button>)}
            {todo && <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => { haptic("medium"); onStart(todo.start()); }} className="inline-flex h-10 items-center gap-1.5 rounded-[10px] px-4 text-[14px] font-semibold"
                style={{ background: C.lime, color: "var(--fit-on-accent)" }} data-testid="fit-week-start"><Play className="h-4 w-4" fill="currentColor" />Start</button>
              {prog && picked && todayPlan?.kind === "program" && update && <button type="button" onClick={() => setPlanOpen({ date: dayKey(now), day: todayPlan.day })} className="inline-flex h-10 items-center rounded-[10px] px-4 text-[14px] font-semibold" style={{ background: C.card, color: C.text, boxShadow: `inset 0 0 0 1px ${C.line}` }} data-testid="fit-week-today-move">Move or change</button>}
              {!prog && <button type="button" onClick={onToday} className="inline-flex h-10 items-center rounded-[10px] px-4 text-[14px] font-semibold" style={{ background: C.card, color: C.text, boxShadow: `inset 0 0 0 1px ${C.line}` }} data-testid="fit-week-see">See exercises</button>}
            </div>}
          </div>
        </li>
        : <li key={d.key} className="flex min-h-[60px] items-center gap-4" style={{ borderBottom: `1px solid ${C.line}`, cursor: (d.plan?.kind === "program" && picked) || d.done.length ? "pointer" : undefined }} data-testid={`fit-week-${d.key}`}
          onClick={() => { if (!update) return; if (d.done.length) { const full = data.workouts.find((x) => x.id === d.done[0].id); if (full) setLogged(full); } else if (d.plan?.kind === "program" && picked) setPlanOpen({ date: d.key, day: d.plan.day }); }}>
          {dayCol(d)}
          <span className="min-w-0 flex-1 truncate text-[15px]" style={{ color: d.plan?.kind === "rest" ? C.dim : C.text }}>
            {d.done.length ? d.done.map((w) => w.name).join(", ") : d.plan?.kind === "program" ? d.plan.day.name : d.plan?.kind === "rest" ? "Rest day" : ""}
          </span>
          <span className="shrink-0 text-[13px]" style={{ color: C.dim }}>
            {d.done.length ? mins(d.done.reduce((t, w) => t + w.secs, 0)) : d.plan?.kind === "program" ? `${d.plan.mins} min` : ""}
          </span>
        </li>)}
    </ul>
    {planOpen && update && <PlannedDaySheet date={planOpen.date} day={planOpen.day} week={days} data={data} update={update} list={list} onClose={() => setPlanOpen(null)} onStart={(day) => { haptic("medium"); onStart(startDay(day)); }} />}
    {logged && update && <LoggedWorkoutEditor w={logged} data={data} update={update} list={list} onClose={() => setLogged(null)} />}
    {SECTIONS.map((g) => <div key={g.title} className="mt-8" data-testid={`fit-week-section-${g.title.split(" ")[0].toLowerCase()}`}>
      <p className="mb-1 px-1 text-[12px] font-semibold uppercase tracking-[.06em]" style={{ color: C.dim }}>{g.title}</p>
      <ul className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">{g.items.map(([id, label, sub, Icon]) => <li key={id}>
        <button type="button" onClick={() => (id === "build" ? onBuild() : onGo(id))} className="flex min-h-[60px] w-full items-center gap-3 px-1 text-left hover:bg-black/[.02]" style={{ borderBottom: `1px solid ${C.line}` }} data-testid={`fit-week-go-${id}`}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px]" style={{ background: "var(--fit-tint)", color: C.lime }}><Icon className="h-[18px] w-[18px]" /></span>
          <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold" style={{ color: C.text }}>{label}</span><span className="block truncate text-[12.5px]" style={{ color: C.dim }}>{sub}</span></span>
          <ChevronRight className="h-4 w-4 shrink-0" style={{ color: C.dim }} />
        </button>
      </li>)}</ul>
    </div>)}
  </section>;
}
