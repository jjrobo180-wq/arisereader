// Details while adding a to-do (the owner, Dec 12, 2026: "in all the tasks in all themes allow an edit button or more
// button without having to press enter and then edit so i can quickly add to the task like date, time, location,
// tagging a person etc"). The ⋯ button on every design's add row (AddRow, TaskDesignParts.tsx) opens these chips:
// date, time, repeat, priority, list, person, place, note, steps and color, all set before the to-do is added.
// Every design and every hub uses AddRow, so every one gets them.
import { useState, type CSSProperties, type ReactNode } from "react";
import { Calendar, Clock, Flag, ListChecks, ListTree, MapPin, Palette, Repeat, StickyNote, User, X } from "lucide-react";
import { addDays, friendlyDate } from "@shared/hubDates";
import { clock12, type Task } from "@shared/teacherHub";
import { repeatLabel } from "@shared/hubTasks";
import { CARD_COLORS } from "@shared/taskDesigns";
import type { DesignProps, Tokens } from "./TaskDesignParts";

/** What the chips set; it is added to the to-do along with what was typed. */
export type AddDraft = Pick<Partial<Task>, "dueDate" | "dueTime" | "recurring" | "priority" | "listId" | "student" | "location" | "notes" | "steps" | "color">;
type Field = "date" | "time" | "repeat" | "list" | "person" | "place" | "note" | "steps" | "color";

/** The next weekday `day` (0 = Sunday) after today, or today+7 when today is that day. */
export function nextWeekday(today: string, day: number): string {
  const d = new Date(`${today}T12:00:00`).getDay();
  return addDays(today, ((day - d + 7) % 7) || 7);
}
export const REPEATS: { v: string; label: string }[] = [
  { v: "Daily", label: "Every day" }, { v: "Days:1,2,3,4,5", label: "Weekdays" }, { v: "Weekly", label: "Every week" },
  { v: "Monthly", label: "Every month" }, { v: "", label: "Never" },
];
const TIMES = ["09:00", "12:00", "15:00", "18:00"];

/** The to-do's fields from a draft: a repeat needs a day, so it starts today when none was picked. */
export function draftFields(d: AddDraft, today: string): Partial<Task> {
  const out: Partial<Task> = {};
  for (const [key, v] of Object.entries(d)) if (v !== undefined && v !== "" && !(Array.isArray(v) && !v.length)) (out as Record<string, unknown>)[key] = v;
  if (out.recurring && !out.dueDate) out.dueDate = today;
  if (out.dueTime && !out.dueDate) out.dueDate = today;
  return out;
}

export function AddDetails({ p, k, draft, setDraft, read }: {
  p: DesignProps; k: Tokens; draft: AddDraft; setDraft: (d: AddDraft) => void;
  /** What the typed words already say ("tomorrow 3pm"), shown on the chips until a chip is set. */
  read?: { dueDate?: string; dueTime?: string; priority?: boolean; listId?: string };
}) {
  const [open, setOpen] = useState<Field | null>(null);
  const [step, setStep] = useState("");
  const set = (fields: AddDraft) => setDraft({ ...draft, ...fields });
  const clear = (...keys: (keyof AddDraft)[]) => { const next = { ...draft }; for (const key of keys) delete next[key]; setDraft(next); };
  const list = p.lists.find((l) => l.id === (draft.listId || read?.listId));
  const date = draft.dueDate || read?.dueDate;
  const time = draft.dueTime || read?.dueTime;
  const high = draft.priority === "high" || !!read?.priority;
  const steps = draft.steps || [];
  const people = Array.from(new Set((p.people || []).map((x) => x.trim()).filter(Boolean))).slice(0, 40);
  const pill = (on: boolean): CSSProperties => (on ? { background: k.accent, color: k.accentInk } : { background: k.raised, color: k.ink });
  const field: CSSProperties = { background: k.dark ? "#2a2a2a" : k.panel, color: k.ink, colorScheme: k.dark ? "dark" : "light" };
  const toggle = (f: Field) => setOpen((o) => (o === f ? null : f));
  // A chip: its icon and name, or what it's set to with an x to clear it.
  const chip = (f: Field | "priority", icon: ReactNode, name: string, value: string | null, onClear: () => void, onClick?: () => void) => (
    <span key={f} className="inline-flex shrink-0 items-center overflow-hidden rounded-full text-[12px] font-medium" style={pill(!!value || open === f)}>
      <button type="button" onClick={onClick || (() => toggle(f as Field))} aria-expanded={f === "priority" ? undefined : open === f} aria-pressed={f === "priority" ? !!value : undefined}
        data-testid={`add-chip-${f}`} className="inline-flex min-h-8 items-center gap-1.5 pl-2.5 pr-2.5">
        {icon}<span className="max-w-[140px] truncate">{value || name}</span></button>
      {value && <button type="button" onClick={onClear} aria-label={`Clear ${name.toLowerCase()}`} className="-ml-1 inline-flex min-h-8 items-center pl-0.5 pr-2 opacity-80 hover:opacity-100"><X className="h-3 w-3" /></button>}
    </span>);
  const ico = "h-3.5 w-3.5 shrink-0";
  const quick = (label: string, on: boolean, run: () => void) => <button key={label} type="button" onClick={run} className="min-h-8 rounded-full px-3 text-[12px] font-medium" style={pill(on)}>{label}</button>;
  // Enter in a detail's box closes it instead of adding the to-do half-made.
  const doneKey = (e: React.KeyboardEvent) => { if (e.key === "Enter" && e.target instanceof HTMLInputElement) { e.preventDefault(); setOpen(null); } };
  const addStep = () => { const v = step.trim(); if (!v) return; set({ steps: [...steps, { id: Math.random().toString(36).slice(2, 10), title: v.slice(0, 200), done: false }] }); setStep(""); };

  return <div className="mt-2" data-testid="add-details" style={{ fontFamily: k.font }}>
    <div className="-mx-0.5 flex flex-wrap gap-1.5 px-0.5">
      {chip("date", <Calendar className={ico} />, "Date", date ? friendlyDate(date, p.today) : null, () => clear("dueDate"))}
      {chip("time", <Clock className={ico} />, "Time", time ? clock12(time) : null, () => clear("dueTime"))}
      {chip("repeat", <Repeat className={ico} />, "Repeat", draft.recurring ? repeatLabel(draft.recurring) : null, () => clear("recurring"))}
      {chip("priority", <Flag className={ico} />, "Priority", high ? "High" : null, () => clear("priority"), () => (draft.priority === "high" ? clear("priority") : set({ priority: "high" })))}
      {p.lists.length > 0 && chip("list", <ListTree className={ico} />, "List", list ? list.name : null, () => clear("listId"))}
      {chip("person", <User className={ico} />, p.hubKey === "work" ? "Student" : "Person", draft.student || null, () => clear("student"))}
      {chip("place", <MapPin className={ico} />, "Place", draft.location || null, () => clear("location"))}
      {chip("note", <StickyNote className={ico} />, "Note", draft.notes ? "Note" : null, () => clear("notes"))}
      {chip("steps", <ListChecks className={ico} />, "Steps", steps.length ? `${steps.length} ${steps.length === 1 ? "step" : "steps"}` : null, () => clear("steps"))}
      {chip("color", draft.color ? <span className="h-3 w-3 rounded-full" style={{ background: draft.color, boxShadow: "0 0 0 1px rgba(0,0,0,.12)" }} /> : <Palette className={ico} />, "Color", draft.color ? "Color" : null, () => clear("color"))}
    </div>

    {open && <div className="mt-2 rounded-xl p-2.5" style={{ background: k.dark ? "#232323" : k.panel }} data-testid={`add-panel-${open}`} onKeyDown={doneKey}>
      {open === "date" && <div className="flex flex-wrap items-center gap-1.5">
        {quick("Today", date === p.today, () => set({ dueDate: p.today }))}
        {quick("Tomorrow", date === addDays(p.today, 1), () => set({ dueDate: addDays(p.today, 1) }))}
        {quick("This weekend", date === nextWeekday(p.today, 6), () => set({ dueDate: nextWeekday(p.today, 6) }))}
        {quick("Next week", date === nextWeekday(p.today, 1), () => set({ dueDate: nextWeekday(p.today, 1) }))}
        <input type="date" value={draft.dueDate || ""} onChange={(e) => set({ dueDate: e.target.value || undefined })} aria-label="Pick a date" className="min-h-8 rounded-full px-3 text-[12px] outline-none" style={field} />
      </div>}
      {open === "time" && <div className="flex flex-wrap items-center gap-1.5">
        {TIMES.map((t) => quick(clock12(t), time === t, () => set({ dueTime: t })))}
        <input type="time" value={draft.dueTime || ""} onChange={(e) => set({ dueTime: e.target.value || undefined })} aria-label="Pick a time" className="min-h-8 rounded-full px-3 text-[12px] outline-none" style={field} />
      </div>}
      {open === "repeat" && <div className="flex flex-wrap gap-1.5">{REPEATS.map((r) => quick(r.label, (draft.recurring || "") === r.v, () => { set({ recurring: r.v || undefined }); setOpen(null); }))}</div>}
      {open === "list" && <div className="flex flex-wrap gap-1.5">
        {quick("No list", !draft.listId, () => { clear("listId"); setOpen(null); })}
        {p.lists.map((l) => <button key={l.id} type="button" onClick={() => { set({ listId: l.id }); setOpen(null); }} className="inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium" style={pill(draft.listId === l.id)}>
          <span className="h-2 w-2 rounded-full" style={{ background: l.color }} />{l.name}</button>)}
      </div>}
      {open === "person" && <div>
        <input autoFocus value={draft.student || ""} onChange={(e) => set({ student: e.target.value.slice(0, 100) || undefined })} list="add-people" placeholder={p.hubKey === "work" ? "Which student?" : "Who is it for or with?"}
          aria-label={p.hubKey === "work" ? "Student" : "Person"} className="min-h-9 w-full rounded-lg px-3 text-[13px] outline-none" style={field} />
        <datalist id="add-people">{people.map((x) => <option key={x} value={x} />)}</datalist>
        {people.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{people.slice(0, 10).map((x) => quick(x, draft.student === x, () => { set({ student: x }); setOpen(null); }))}</div>}
      </div>}
      {open === "place" && <input autoFocus value={draft.location || ""} onChange={(e) => set({ location: e.target.value.slice(0, 160) || undefined })} placeholder="Where? A store, an address, a room…" aria-label="Place"
        className="min-h-9 w-full rounded-lg px-3 text-[13px] outline-none" style={field} />}
      {open === "note" && <textarea autoFocus value={draft.notes || ""} onChange={(e) => set({ notes: e.target.value.slice(0, 2000) || undefined })} rows={3} placeholder="Details, a phone number, a link…" aria-label="Note"
        className="w-full resize-y rounded-lg px-3 py-2 text-[13px] outline-none" style={field} />}
      {open === "steps" && <div>
        {steps.length > 0 && <ul className="mb-1.5">{steps.map((s) => <li key={s.id} className="flex min-h-8 items-center gap-2 text-[13px]" style={{ color: k.ink }}>
          <span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 rounded" style={{ border: `1.5px solid ${k.muted}` }} /><span className="min-w-0 flex-1 truncate">{s.title}</span>
          <button type="button" onClick={() => set({ steps: steps.filter((x) => x.id !== s.id) })} aria-label={`Remove step ${s.title}`} className="inline-flex h-7 w-7 items-center justify-center" style={{ color: k.muted }}><X className="h-3.5 w-3.5" /></button></li>)}</ul>}
        <div className="flex gap-1.5"><input autoFocus value={step} onChange={(e) => setStep(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); addStep(); } }} placeholder="Add a step" aria-label="Add a step"
          className="min-h-9 min-w-0 flex-1 rounded-lg px-3 text-[13px] outline-none" style={field} />
          <button type="button" onClick={addStep} className="min-h-9 rounded-lg px-3 text-[12px] font-semibold" style={{ background: k.raised, color: k.ink }}>Add step</button></div>
      </div>}
      {open === "color" && <div className="flex flex-wrap gap-2">{CARD_COLORS.map((c) => <button key={c} type="button" onClick={() => { set({ color: c }); setOpen(null); }} aria-label={`Color ${c}`} aria-pressed={draft.color === c}
        className="h-8 w-8 rounded-full" style={{ background: c, boxShadow: draft.color === c ? `0 0 0 2px ${k.accent}` : "0 0 0 1px rgba(0,0,0,.12)" }} />)}</div>}
    </div>}
  </div>;
}
