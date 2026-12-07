// Workouts in a hub (Dec 7, 2026; the owner picked prototype 4, "Agenda"): this week as a calm list, Monday to
// Sunday. Today is open with its workout and Start; the other days are one line each (shared/fitWeek.ts). Then every
// part of Workouts as a plain list, each opening in the page, not over it (the owner: "access everything without pop
// up", and "build a workout easily": Build a workout is the first button).
import { BarChart3, Check, ChevronRight, ClipboardList, Dumbbell, History, LayoutGrid, MapPin, Play, Plus, ScanLine, Search, Sparkles, SquarePen, Trophy, UserRound, Video, CalendarRange, type LucideIcon } from "lucide-react";
import { PROGRAM_BY_ID, dayKey, nextProgramDay, type FitData } from "@shared/fit";
import { programDayMins, weekAgenda, weekRange } from "@shared/fitWeek";
import type { LibraryExercise } from "./fitStore";
import { planned, startWorkout, type Active } from "./FitTrain";
import { smartPlanNow } from "./FitSmart";
import { C, haptic } from "./fitUi";

const mins = (secs: number) => `${Math.max(1, Math.round(secs / 60))} min`;

/** Every part of Workouts, as the list under the week opens them (FitApp.tsx openTo). */
export type WeekGo = "build" | "empty" | "templates" | "programs" | "types" | "library" | "videos" | "maxes" | "history" | "stats" | "extras" | "gym" | "scan" | "gyms" | "ask" | "coach" | "all";
export const WEEK_GO_TITLE: Partial<Record<WeekGo, string>> = { programs: "Programs", types: "Train by type", videos: "Form videos", history: "History", stats: "Stats", extras: "Your split", all: "Everything in Workouts" };
const SECTIONS: { title: string; items: [WeekGo, string, string, LucideIcon][] }[] = [
  { title: "Train", items: [
    ["build", "Build a workout", "Pick exercises, sets and reps, then start or save", SquarePen],
    ["empty", "Empty workout", "Start now and add exercises as you go", Plus],
    ["templates", "Templates", "Your saved workouts, one tap to start", ClipboardList],
    ["programs", "Programs", "Plans for 6 to 12 weeks", CalendarRange],
    ["types", "Train by type", "Recovery map, runs, form check, HIIT, yoga", LayoutGrid],
    ["library", "Exercises", "Every exercise, with how to do it", Search],
    ["videos", "Form videos", "Watch the big lifts done right", Video],
  ] },
  { title: "Track", items: [
    ["maxes", "Maxes", "Your best on every lift", Trophy],
    ["history", "History", "Every workout you've finished", History],
    ["stats", "Stats", "Your totals and how they're going", BarChart3],
    ["extras", "Your split", "Your weekly split and any trip", CalendarRange],
  ] },
  { title: "Gym and help", items: [
    ["gym", "My gym", "Workouts use only its equipment", Dumbbell],
    ["scan", "Scan a machine", "Point the camera at it to find its exercises", ScanLine],
    ["gyms", "Gyms near me", "Map, hours and how busy", MapPin],
    ["ask", "Ask Fit", "Ask anything about training", Sparkles],
    ["coach", "Find a trainer", "A real person: in person, live video or online", UserRound],
    ["all", "Everything on one page", "All of Workouts in one long page", LayoutGrid],
  ] },
];

export function WorkoutsWeek({ data, list, onStart, onToday, onBuild, onGo, now = new Date() }: { data: FitData; list: LibraryExercise[]; onStart: (a: Active) => void; onToday: () => void; onBuild: () => void; onGo: (id: WeekGo) => void; now?: Date }) {
  const days = weekAgenda(data, now);
  const prog = data.program ? PROGRAM_BY_ID.get(data.program.id) : undefined;
  const progDoneToday = !!data.program?.done.some((x) => x.split("@")[1] === dayKey(now));
  // Today's workout: the program's next day while one is on (none once today's is done), else the built-for-you one.
  const todo = prog && data.program
    ? (progDoneToday ? null : (() => { const n = nextProgramDay(prog, data.program.done); return { title: n.day.name, count: n.day.items.length, mins: programDayMins(n.day),
      start: () => startWorkout({ name: `${prog.name}: ${n.day.name}`, programId: prog.id, dayId: n.day.id, exercises: planned(data, n.day.items, list) }) }; })())
    : (() => { const p = smartPlanNow(data); return { title: p.title, count: p.items.length, mins: p.mins,
      start: () => startWorkout({ name: p.title, programId: "smart", dayId: dayKey(now), exercises: planned(data, p.items, list) }) }; })();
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
      <button type="button" onClick={onBuild} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[10px] px-4 text-[14px] font-semibold" style={{ background: C.lime, color: "var(--fit-on-accent)" }} data-testid="fit-week-build"><SquarePen className="h-4 w-4" />Build a workout</button>
    </div>
    <ul className="px-1">
      {days.map((d) => d.today
        ? <li key={d.key} className="flex gap-4 py-[18px]" style={{ borderBottom: `1px solid ${C.line}` }} data-testid="fit-week-today">
          {dayCol(d)}
          <div className="min-w-0 flex-1">
            {todo && <><button type="button" onClick={onToday} className="block max-w-full truncate text-left text-[17px] font-bold hover:underline" style={{ color: C.text }} data-testid="fit-week-today-title">{todo.title}</button>
              <p className="mt-0.5 text-[13px]" style={{ color: C.dim }}>Today · {todo.count} exercises · {todo.mins} min</p></>}
            {!todo && <p className="text-[13px]" style={{ color: C.dim }}>Today</p>}
            {d.done.map((w) => <p key={w.id} className="mt-1 flex items-center gap-1.5 truncate text-[14px] font-medium" style={{ color: C.text }}><Check className="h-4 w-4 shrink-0" style={{ color: C.lime }} />{w.name} · {mins(w.secs)}</p>)}
            {todo && <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => { haptic("medium"); onStart(todo.start()); }} className="inline-flex h-10 items-center gap-1.5 rounded-[10px] px-4 text-[14px] font-semibold"
                style={{ background: C.lime, color: "var(--fit-on-accent)" }} data-testid="fit-week-start"><Play className="h-4 w-4" fill="currentColor" />Start</button>
              {!prog && <button type="button" onClick={onToday} className="inline-flex h-10 items-center rounded-[10px] px-4 text-[14px] font-semibold" style={{ background: C.card, color: C.text, boxShadow: `inset 0 0 0 1px ${C.line}` }} data-testid="fit-week-see">See exercises</button>}
            </div>}
          </div>
        </li>
        : <li key={d.key} className="flex min-h-[60px] items-center gap-4" style={{ borderBottom: `1px solid ${C.line}` }} data-testid={`fit-week-${d.key}`}>
          {dayCol(d)}
          <span className="min-w-0 flex-1 truncate text-[15px]" style={{ color: d.plan?.kind === "rest" ? C.dim : C.text }}>
            {d.done.length ? d.done.map((w) => w.name).join(", ") : d.plan?.kind === "program" ? d.plan.day.name : d.plan?.kind === "rest" ? "Rest day" : ""}
          </span>
          <span className="shrink-0 text-[13px]" style={{ color: C.dim }}>
            {d.done.length ? mins(d.done.reduce((t, w) => t + w.secs, 0)) : d.plan?.kind === "program" ? `${d.plan.mins} min` : ""}
          </span>
        </li>)}
    </ul>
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
