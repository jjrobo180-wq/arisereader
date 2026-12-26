// A student's to-dos (shared/studentTodos.ts): a small box on each student's card in the IEP plugin to write action
// steps and tick them off, and the "Student to-dos" page with everyone's. Each one is a WorkHub to-do too (Tasks,
// on the Students list), so it has due dates and reminders there.
import { useState } from "react";
import { CalendarDays, Check, ListChecks, Plus, X } from "lucide-react";
import type { Workspace } from "@shared/teacherHub";
import { addStudentTodo, removeStudentTodo, studentTodos, todosByStudent, toggleStudentTodo } from "@shared/studentTodos";
import type { Task } from "@shared/teacherHub";

type Setter = (fn: (w: Workspace) => Workspace) => void;
const dueText = (d: string, today: string) => !d ? "" : d < today ? "Overdue" : d === today ? "Today" : new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });

function Row({ t, today, onToggle, onRemove }: { t: Task; today: string; onToggle: () => void; onRemove: () => void }) {
  const due = dueText(t.dueDate, today);
  return <li className="group flex min-h-10 items-center gap-2" data-testid="student-todo">
    <button type="button" onClick={onToggle} aria-pressed={t.done} aria-label={`${t.done ? "Not done" : "Done"}: ${t.title}`}
      className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${t.done ? "border-teal-600 bg-teal-600 text-white" : "border-slate-300 hover:border-teal-600"}`}>{t.done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</button>
    <span className={`min-w-0 flex-1 text-sm ${t.done ? "text-slate-400 line-through" : "font-semibold text-slate-800"}`}>{t.title}</span>
    {due && !t.done && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${due === "Overdue" ? "bg-red-50 text-red-700" : "bg-slate-100 text-slate-600"}`}>{due}</span>}
    <button type="button" onClick={onRemove} aria-label={`Delete ${t.title}`} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-300 hover:bg-slate-100 hover:text-slate-600 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"><X className="h-4 w-4" /></button>
  </li>;
}

/** The box on a student's card: their open action steps and a line to add one. */
export function StudentTodoBox({ workspace, setWorkspace, makeId, today, student }: { workspace: Workspace; setWorkspace: Setter; makeId: () => string; today: string; student: string }) {
  const [text, setText] = useState("");
  const [due, setDue] = useState("");
  const todos = studentTodos(workspace, student, 2);
  const first = student.split(" ")[0];
  const add = () => { if (!text.trim()) return; const id = makeId(); setWorkspace((w) => addStudentTodo(w, student, text, id, due)); setText(""); setDue(""); };
  return <div className="mt-3 rounded-2xl bg-slate-50 p-3" data-testid="student-todo-box" aria-label={`${first}'s to-dos`}>
    <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[.12em] text-slate-500"><ListChecks className="h-3.5 w-3.5" />To-do for {first}{todos.filter((t) => !t.done).length ? <span className="text-teal-700"> · {todos.filter((t) => !t.done).length}</span> : null}</p>
    {todos.length > 0 && <ul className="mt-1.5">{todos.map((t) => <Row key={t.id} t={t} today={today} onToggle={() => setWorkspace((w) => toggleStudentTodo(w, t.id, today))} onRemove={() => setWorkspace((w) => removeStudentTodo(w, t.id))} />)}</ul>}
    <form className="mt-2 flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); add(); }}>
      <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder={`Action step for ${first} (email mom, reteach fractions…)`} aria-label={`New to-do for ${student}`}
        className="min-h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-500" data-testid="student-todo-input" />
      <label className="relative grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-teal-700" title="Due date">
        <CalendarDays className="h-4 w-4" /><span className="sr-only">Due date</span>
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
        {due && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-teal-600" />}
      </label>
      <button type="submit" disabled={!text.trim()} aria-label="Add the to-do" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-600 text-white disabled:opacity-40" data-testid="student-todo-add"><Plus className="h-4 w-4" /></button>
    </form>
    <p className="mt-1.5 text-[11px] text-slate-400">Also in Tasks, on the Students list.</p>
  </div>;
}

/** Every student's to-dos, by student: the IEP plugin's "Student to-dos" page. */
export function StudentTodosPage({ workspace, setWorkspace, makeId, today }: { workspace: Workspace; setWorkspace: Setter; makeId: () => string; today: string }) {
  const [onlyOpen, setOnlyOpen] = useState(true);
  const groups = todosByStudent(workspace);
  const openCount = groups.reduce((n, g) => n + g.open.length, 0);
  return <div className="space-y-3" data-testid="student-todos-page">
    <div className="flex items-center justify-between gap-3 px-1">
      <p className="text-sm text-slate-600"><span className="font-extrabold text-slate-950">{openCount}</span> open action step{openCount === 1 ? "" : "s"} across your students</p>
      <label className="flex items-center gap-2 text-sm font-semibold text-slate-600"><input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} className="h-4 w-4 accent-teal-600" />Only open</label>
    </div>
    {!groups.length && <p className="rounded-3xl border-2 border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">No students yet. Add students with required minutes, then write their action steps here or on their cards.</p>}
    <ul className="grid gap-3 lg:grid-cols-2">
      {groups.filter((g) => !onlyOpen || g.open.length || !g.done.length).map((g) => <li key={g.student} className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm" data-testid="student-todos-group">
        <p className="text-[16px] font-extrabold text-slate-950">{g.student}</p>
        <StudentTodoBox workspace={workspace} setWorkspace={setWorkspace} makeId={makeId} today={today} student={g.student} />
      </li>)}
    </ul>
  </div>;
}
