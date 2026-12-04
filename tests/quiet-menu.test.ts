import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Design #19 (the quiet side menu) is on every hub's computer sidebar: WorkHub, LifeHub and FamilyHub.
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the quiet menu stylesheet loads with the app", () => {
  assert.match(read("client/src/main.tsx"), /import "\.\/quiet-menu\.css";/);
});

test("WorkHub's sidebar asks for the quiet menu only when it is a sidebar", () => {
  assert.match(read("client/src/pages/TeacherHub.tsx"), /data-quiet-menu=\{deskSidebar && !deskCompact \? "md" : undefined\}/);
});

test("LifeHub and FamilyHub's sidebar asks for the quiet menu only on the left or right", () => {
  assert.match(read("client/src/pages/AriseTodo.tsx"), /data-quiet-menu=\{dsk === "left" \|\| dsk === "right" \? "lg" : undefined\}/);
});

test("the stylesheet styles both hubs, at their own computer widths", () => {
  const css = read("client/src/quiet-menu.css");
  assert.match(css, /@media \(min-width: 768px\)[\s\S]*aside\[data-quiet-menu="md"\]/);
  assert.match(css, /@media \(min-width: 1024px\)[\s\S]*aside\[data-quiet-menu="lg"\]/);
  assert.match(css, /#f7f7f5/);
});
