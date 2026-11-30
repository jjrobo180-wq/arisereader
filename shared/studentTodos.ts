// To-dos for one student (Nov 30, 2026): action steps written on a student's card in the IEP plugin. Each is a
// regular WorkHub to-do (it shows in Tasks, on the "Students" list, with due dates, reminders and repeats), marked
// with the student it's for and linked to their caseload record when they have one. The IEP plugin's "Student
// to-dos" page shows them all, by student.
import type { Task, Workspace } from "./teacherHub";
import { toggleTask } from "./hubTasks";

/** The WorkHub to-do list student to-dos go on. */
export const STUDENT_LIST = { id: "list-students", name: "Students", color: "#36b6a5" } as const;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The student's caseload record, when they have one. */
export const studentRecord = (w: Workspace, name: string) => (w.students || []).find((s) => same(s.name, name)) ?? null;

/** Is this to-do one of the student's? Marked with their name, or linked to their caseload record. */
export function isStudentTodo(w: Workspace, t: Task, name: string): boolean {
  if (t.student && same(t.student, name)) return true;
  const rec = studentRecord(w, name);
  return !!rec && !!t.links?.some((l) => l.kind === "student" && l.id === rec.id);
}

/** The student's to-dos, open first (soonest due first), then the last few done. Archived ones are left out. */
export function studentTodos(w: Workspace, name: string, doneShown = 3): Task[] {
  const mine = (w.tasks || []).filter((t) => !t.archived && isStudentTodo(w, t, name));
  const open = mine.filter((t) => !t.done).sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
  const done = mine.filter((t) => t.done).sort((a, b) => String((b as any).doneAt || "").localeCompare(String((a as any).doneAt || ""))).slice(0, doneShown);
  return [...open, ...done];
}

/** Adds an action step for the student: a WorkHub to-do on the Students list, linked to them. */
export function addStudentTodo(w: Workspace, name: string, title: string, id: string, dueDate = ""): Workspace {
  const text = title.replace(/\s+/g, " ").trim().slice(0, 200);
  if (!text || !name.trim()) return w;
  const rec = studentRecord(w, name);
  const task: Task = { id, title: text, dueDate, recurring: "", done: false, student: name.trim(), listId: STUDENT_LIST.id, ...(rec ? { links: [{ kind: "student", id: rec.id }] } : {}) };
  const lists = w.taskLists || [];
  return { ...w, tasks: [task, ...w.tasks], taskLists: lists.some((l) => l.id === STUDENT_LIST.id) ? lists : [...lists, { ...STUDENT_LIST }] };
}

/** Checks one off (or back on), the same way Tasks does. */
export function toggleStudentTodo(w: Workspace, id: string, today: string): Workspace {
  return { ...w, tasks: toggleTask(w.tasks, id, today, new Date().toISOString()).tasks };
}
export const removeStudentTodo = (w: Workspace, id: string): Workspace => ({ ...w, tasks: w.tasks.filter((t) => t.id !== id) });

/** Every student with to-dos (open ones first), for the "Student to-dos" page. Students are the ones with
 *  required minutes or on the caseload, plus anyone a to-do names. */
export function todosByStudent(w: Workspace): { student: string; open: Task[]; done: Task[] }[] {
  const names = new Map<string, string>();
  for (const s of w.students || []) names.set(s.name.trim().toLowerCase(), s.name.trim());
  for (const p of w.services || []) if (p.student) names.set(p.student.trim().toLowerCase(), p.student.trim());
  for (const t of w.tasks || []) if (t.student) names.set(t.student.trim().toLowerCase(), t.student.trim());
  const out = [...names.values()].map((student) => {
    const all = (w.tasks || []).filter((t) => !t.archived && isStudentTodo(w, t, student));
    return { student, open: all.filter((t) => !t.done).sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999")), done: all.filter((t) => t.done) };
  });
  return out.sort((a, b) => b.open.length - a.open.length || a.student.localeCompare(b.student));
}
