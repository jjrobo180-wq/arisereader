// Workouts in a hub (Dec 7, 2026; the owner picked prototype 4, "Agenda"): this week as a calm list, Monday to
// Sunday. Today is open with its workout and Start; the other days are one line each (shared/fitWeek.ts). Everything
// else Train has (Ask Fit, your gym, types, programs, form videos, templates, history) opens with More.
import { Check, Play } from "lucide-react";
import { PROGRAM_BY_ID, dayKey, nextProgramDay, type FitData } from "@shared/fit";
import { programDayMins, weekAgenda, weekRange } from "@shared/fitWeek";
import type { LibraryExercise } from "./fitStore";
import { planned, startWorkout, type Active } from "./FitTrain";
import { smartPlanNow } from "./FitSmart";
import { C, haptic } from "./fitUi";

const mins = (secs: number) => `${Math.max(1, Math.round(secs / 60))} min`;

export function WorkoutsWeek({ data, list, onStart, onMore, now = new Date() }: { data: FitData; list: LibraryExercise[]; onStart: (a: Active) => void; onMore: () => void; now?: Date }) {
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
      <button type="button" onClick={onMore} className="h-11 shrink-0 rounded-full px-4 text-[14px] font-semibold" style={{ background: C.card2, color: C.text }} data-testid="fit-week-more">More</button>
    </div>
    <ul className="px-1">
      {days.map((d) => d.today
        ? <li key={d.key} className="flex gap-4 py-[18px]" style={{ borderBottom: `1px solid ${C.line}` }} data-testid="fit-week-today">
          {dayCol(d)}
          <div className="min-w-0 flex-1">
            {todo && <><p className="truncate text-[17px] font-bold" style={{ color: C.text }}>{todo.title}</p>
              <p className="mt-0.5 text-[13px]" style={{ color: C.dim }}>Today · {todo.count} exercises · {todo.mins} min</p></>}
            {!todo && <p className="text-[13px]" style={{ color: C.dim }}>Today</p>}
            {d.done.map((w) => <p key={w.id} className="mt-1 flex items-center gap-1.5 truncate text-[14px] font-medium" style={{ color: C.text }}><Check className="h-4 w-4 shrink-0" style={{ color: C.lime }} />{w.name} · {mins(w.secs)}</p>)}
            {todo && <button type="button" onClick={() => { haptic("medium"); onStart(todo.start()); }} className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-[10px] px-4 text-[14px] font-semibold"
              style={{ background: C.lime, color: "var(--fit-on-accent)" }} data-testid="fit-week-start"><Play className="h-4 w-4" fill="currentColor" />Start</button>}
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
  </section>;
}
