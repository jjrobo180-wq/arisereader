import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyWorkspace } from "../shared/teacherHub";
import { STUDENT_LIST, addStudentTodo, studentTodos, todosByStudent, toggleStudentTodo, removeStudentTodo } from "../shared/studentTodos";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("a student's action steps are WorkHub to-dos on the Students list, linked to the student", () => {
  let w = emptyWorkspace();
  w.students = [{ id: "s-jav", name: "Javier Remmiglio Barron-Cruz" } as any];
  w.services = [{ id: "p1", student: "Jorge Torres Zapata" } as any, { id: "p2", student: "Javier Remmiglio Barron-Cruz" } as any];
  w = addStudentTodo(w, "Javier Remmiglio Barron-Cruz", "  Reteach  fractions 1 on 1 ", "t1", "2026-12-02");
  w = addStudentTodo(w, "Jorge Torres Zapata", "Email mom", "t2");
  w = addStudentTodo(w, "Jorge Torres Zapata", "   ", "t3");
  assert.equal(w.tasks.length, 2, "an empty one isn't added");
  const t1 = w.tasks.find((t) => t.id === "t1")!;
  assert.deepEqual([t1.title, t1.dueDate, t1.student, t1.listId, t1.done], ["Reteach fractions 1 on 1", "2026-12-02", "Javier Remmiglio Barron-Cruz", STUDENT_LIST.id, false]);
  assert.deepEqual(t1.links, [{ kind: "student", id: "s-jav" }], "linked to the caseload record");
  assert.equal(w.tasks.find((t) => t.id === "t2")!.links, undefined, "no record, no link, still theirs by name");
  assert.deepEqual(w.taskLists?.map((l) => l.name), ["Students"]);
  assert.deepEqual(studentTodos(w, "jorge torres zapata").map((t) => t.title), ["Email mom"]);
  w = toggleStudentTodo(w, "t2", "2026-11-30");
  assert.equal(w.tasks.find((t) => t.id === "t2")!.done, true);
  assert.deepEqual(studentTodos(w, "Jorge Torres Zapata").map((t) => [t.title, t.done]), [["Email mom", true]], "the last few done stay, crossed out");
  const by = todosByStudent(w);
  assert.deepEqual(by.map((g) => [g.student, g.open.length, g.done.length]), [["Javier Remmiglio Barron-Cruz", 1, 0], ["Jorge Torres Zapata", 0, 1]]);
  w = removeStudentTodo(w, "t1");
  assert.equal(studentTodos(w, "Javier Remmiglio Barron-Cruz").length, 0);
});

test("every student card in the IEP plugin has a to-do box, and the IEP plugin has a Student to-dos page", () => {
  const board = read("client/src/components/teacher-hub/HubClassBoard.tsx");
  assert.match(board, /<StudentTodoBox workspace=\{workspace\} setWorkspace=\{setWorkspace\} makeId=\{makeId\} today=\{today\} student=\{s\.student\} \/>/);
  const iep = read("client/src/components/teacher-hub/HubProgress.tsx");
  assert.match(iep, /\["todos", "Student to-dos"\]/);
  assert.match(iep, /look === "todos" && <StudentTodosPage/);
  assert.match(read("client/src/components/teacher-hub/HubTasks.tsx"), /task\.student && <span[^>]*>For \{task\.student\}/, "Tasks shows who it's for");
});
