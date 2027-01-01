// Program days you pick, move and change (the owner, Jan 1, 2027: "Allow users to choose what days of the week they
// want to do each day of the program, and move days or edit after and before"): the weekday picker, the sheet a
// planned day opens (move it, skip it, change its exercises), and editing a workout after it's done.
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { defaultProgramDays, type FitData, type ProgramDay, type Workout } from "@shared/fit";
import { moveProgramDay } from "@shared/fitWeek";
import type { LibraryExercise, Update } from "./fitStore";
import { Library, RoutineEditor } from "./FitTrain";
import { Btn, C, Card, Sheet, haptic, inputCls, inputStyle } from "./fitUi";

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
// Monday first, like the week view.
const ORDER = [1, 2, 3, 4, 5, 6, 0];

/** "Mon, Wed, Fri". */
export const daysLine = (days?: number[]) => (days?.length ? ORDER.filter((d) => days.includes(d)).map((d) => WEEKDAYS[d]).join(", ") : "Any day");

/** Seven round buttons, Monday first; `per` is how many days the program has a week. */
export function DayPicker({ value, onChange, per }: { value: number[]; onChange: (v: number[]) => void; per: number }) {
  const n = value.length;
  return <div data-testid="fit-day-picker">
    <div className="flex justify-between gap-1.5">{ORDER.map((d) => { const on = value.includes(d);
      return <button key={d} type="button" aria-pressed={on} onClick={() => { haptic("light"); onChange(on ? value.filter((x) => x !== d) : [...value, d].sort((a, b) => a - b)); }}
        className="grid h-11 flex-1 place-items-center rounded-full text-[13px] font-semibold" style={{ background: on ? C.lime : C.card2, color: on ? "var(--fit-on-accent)" : C.text }} data-testid={`fit-day-${d}`}>{WEEKDAYS[d].slice(0, 2)}</button>; })}</div>
    <p className="mt-2 px-1 text-[13px]" style={{ color: n === per ? C.dim : C.text }} data-testid="fit-day-note">
      {n === per ? `${n} days a week, as the program is written.` : n < per ? `${n} of ${per} days: each workout still comes in order, so the program takes longer.` : `${n} days: more than the ${per} it's written for. Keep rest between hard days.`}
    </p>
  </div>;
}

/** Pick the days, then start (or save for the program already on). */
export function DaysSheet({ title, per, start, onClose, onSave, saveLabel }: { title: string; per: number; start?: number[]; onClose: () => void; onSave: (days: number[]) => void; saveLabel: string }) {
  const [days, setDays] = useState<number[]>(start?.length ? start : defaultProgramDays(per));
  return <Sheet title={title} onClose={onClose} testId="fit-days-sheet">
    <p className="mb-3 px-1 text-[14px]" style={{ color: C.dim }}>Which days do you want to train? The program's workouts land on these days, in order.</p>
    <DayPicker value={days} onChange={setDays} per={per} />
    <Btn className="mt-5 w-full" disabled={!days.length} onClick={() => onSave(days)} testId="fit-days-save">{saveLabel}</Btn>
  </Sheet>;
}

/** A planned program day: start it now, move it to another day this week, skip it, or change its exercises. */
export function PlannedDaySheet({ date, day, week, data, update, list, onClose, onStart }: { date: string; day: ProgramDay; week: { key: string; dow: string; date: number; past: boolean }[]; data: FitData; update: Update; list: LibraryExercise[]; onClose: () => void; onStart: (day: ProgramDay) => void }) {
  const [editing, setEditing] = useState(false);
  const move = (to: string) => { haptic("medium"); update((d) => (d.program ? { ...d, program: moveProgramDay(d.program, date, to) } : d)); onClose(); };
  const when = new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
  const changed = !!data.program?.custom?.[date];
  return <Sheet title={day.name} onClose={onClose} testId="fit-planned-day">
    <p className="px-1 text-[14px]" style={{ color: C.dim }}>{when} · {day.items.length} exercises{changed ? " · changed for this day" : ""}</p>
    <Btn className="mt-3 w-full" onClick={() => { onClose(); onStart(day); }} testId="fit-planned-start">Start now</Btn>
    <p className="mb-2 mt-5 px-1 text-[12px] font-semibold uppercase tracking-[.06em]" style={{ color: C.dim }}>Move to</p>
    <div className="grid grid-cols-7 gap-1.5">{week.map((w) => <button key={w.key} type="button" disabled={w.key === date} onClick={() => move(w.key)}
      className="flex h-14 flex-col items-center justify-center rounded-[12px] text-[12px]" style={{ background: w.key === date ? C.lime : C.card2, color: w.key === date ? "var(--fit-on-accent)" : w.past ? C.dim : C.text }} data-testid={`fit-move-${w.key}`}>
      <span>{w.dow}</span><b className="text-[16px]">{w.date}</b></button>)}</div>
    <div className="mt-4 space-y-2">
      <Btn kind="soft" className="w-full" onClick={() => setEditing(true)} testId="fit-planned-edit">Change this workout</Btn>
      {changed && <Btn kind="soft" className="w-full" onClick={() => { update((d) => { if (!d.program?.custom) return d; const { [date]: _gone, ...rest } = d.program.custom; return { ...d, program: { ...d.program, custom: rest } }; }); onClose(); }}>Use the program's workout again</Btn>}
      <button type="button" onClick={() => move("")} className="h-12 w-full text-[15px] font-semibold" style={{ color: C.red }} data-testid="fit-planned-skip">Skip this day</button>
    </div>
    {editing && <RoutineEditor title="Change this workout" list={list} data={data} routine={{ id: date, name: day.name, exercises: day.items.map((i) => ({ ...i, name: list.find((e) => e.id === i.exId)?.name ?? i.exId })) }}
      onClose={() => setEditing(false)} onSave={(r) => { update((d) => (d.program ? { ...d, program: { ...d.program, custom: { ...(d.program.custom ?? {}), [date]: r.exercises.map(({ exId, sets, reps, rest, note }) => ({ exId, sets, reps, rest, ...(note ? { note } : {}) })) } } } : d)); setEditing(false); onClose(); }} />}
  </Sheet>;
}

/** Change a workout after it's done: its name, each exercise's sets (reps and weight), add or remove. */
export function LoggedWorkoutEditor({ w, data, update, list, onClose }: { w: Workout; data: FitData; update: Update; list: LibraryExercise[]; onClose: () => void }) {
  const [x, setX] = useState(w);
  const [adding, setAdding] = useState(false);
  const unit = data.profile?.units === "kg" ? "kg" : "lb";
  const setEx = (i: number, f: (e: Workout["exercises"][number]) => Workout["exercises"][number]) => setX((v) => ({ ...v, exercises: v.exercises.map((e, k) => (k === i ? f(e) : e)) }));
  const num = "h-11 w-full rounded-[10px] text-center text-[16px] font-semibold outline-none";
  return <Sheet title="Edit workout" onClose={onClose} testId="fit-logged-edit" right={<Btn className="!min-h-10" onClick={() => { update((d) => ({ ...d, workouts: d.workouts.map((o) => (o.id === w.id ? x : o)) })); haptic("success"); onClose(); }} testId="fit-logged-save">Save</Btn>}>
    <input value={x.name} onChange={(e) => setX({ ...x, name: e.target.value.slice(0, 80) })} aria-label="Workout name" className={`${inputCls} mt-2`} style={inputStyle} />
    <p className="mt-1 px-1 text-[13px]" style={{ color: C.dim }}>{new Date(w.date).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</p>
    <div className="mt-3 space-y-2">{x.exercises.map((e, i) => <Card key={i} className="!p-3">
      <div className="flex items-center gap-2"><p className="min-w-0 flex-1 truncate font-semibold">{e.name}</p>
        <button type="button" aria-label={`Remove ${e.name}`} onClick={() => setX({ ...x, exercises: x.exercises.filter((_, k) => k !== i) })} className="grid h-9 w-9 place-items-center" style={{ color: C.dim }}><Trash2 className="h-4 w-4" /></button></div>
      <div className="mt-2 grid grid-cols-[28px_1fr_1fr_32px] items-center gap-2 text-[12px]" style={{ color: C.dim }}><span>Set</span><span className="text-center">Reps</span><span className="text-center">{unit}</span><span /></div>
      {e.sets.map((s, j) => <div key={j} className="mt-1.5 grid grid-cols-[28px_1fr_1fr_32px] items-center gap-2">
        <span className="text-center text-[14px] font-semibold" style={{ color: C.dim }}>{j + 1}</span>
        <input inputMode="numeric" aria-label={`Set ${j + 1} reps`} value={s.reps} onChange={(ev) => setEx(i, (o) => ({ ...o, sets: o.sets.map((z, q) => (q === j ? { ...z, reps: Math.max(0, Math.min(999, Number(ev.target.value) || 0)) } : z)) }))} className={num} style={inputStyle} />
        <input inputMode="decimal" aria-label={`Set ${j + 1} weight`} value={s.weight} onChange={(ev) => setEx(i, (o) => ({ ...o, sets: o.sets.map((z, q) => (q === j ? { ...z, weight: Math.max(0, Math.min(2000, Number(ev.target.value) || 0)) } : z)) }))} className={num} style={inputStyle} />
        <button type="button" aria-label={`Remove set ${j + 1}`} onClick={() => setEx(i, (o) => ({ ...o, sets: o.sets.filter((_, q) => q !== j) }))} className="grid h-9 w-8 place-items-center" style={{ color: C.dim }}><Trash2 className="h-4 w-4" /></button>
      </div>)}
      <button type="button" onClick={() => setEx(i, (o) => ({ ...o, sets: [...o.sets, { ...(o.sets[o.sets.length - 1] ?? { reps: 8, weight: 0 }), done: true }] }))} className="mt-2 flex h-9 items-center gap-1 px-1 text-[14px] font-semibold" style={{ color: C.lime }}><Plus className="h-4 w-4" />Add set</button>
    </Card>)}</div>
    <Btn kind="soft" className="mt-3 w-full" onClick={() => setAdding(true)}><Plus className="h-5 w-5" />Add exercise</Btn>
    <button type="button" onClick={() => { if (window.confirm("Delete this workout from your history?")) { update((d) => ({ ...d, workouts: d.workouts.filter((o) => o.id !== w.id) })); onClose(); } }} className="mt-6 h-12 w-full text-[15px] font-semibold" style={{ color: C.red }}>Delete workout</button>
    {adding && <Library list={list} data={data} title="Add exercise" onClose={() => setAdding(false)} onPick={(ex) => { setX((v) => ({ ...v, exercises: [...v.exercises, { exId: ex.id, name: ex.name, sets: [{ reps: 8, weight: 0, done: true }] }] })); setAdding(false); }} />}
  </Sheet>;
}
