// Every plugin in every hub's menu is a colored tile (the owner, Dec 2, 2026), drawn by one component with one color
// rule, on the computer and the phone, in WorkHub, LifeHub and FamilyHub.
// Run with: npx tsx --test tests/menu-tiles.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tileColor } from "../shared/appTileColor";

const read = (f: string) => readFileSync(f, "utf8");

test("every menu row draws its icon in a MenuTile", () => {
  const work = read("client/src/pages/TeacherHub.tsx");
  assert.match(work, /<MenuTile id=\{item\.id\}>\{GROUP_ICON\[item\.id\]\}<\/MenuTile>/, "WorkHub's menu places");
  assert.match(work, /<MenuTile id=\{groupOf\(t\)\.id\}>\{tabIcon\(t\)\}<\/MenuTile>/, "WorkHub's screens inside a place");
  assert.match(work, /<MenuTile id=\{a\.id\}><OfficeAppIcon/, "WorkHub's office apps");
  assert.doesNotMatch(work, /inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-white"/, "no small, different tiles left");
  const life = read("client/src/pages/AriseTodo.tsx");
  assert.match(life, /<MenuTile id=\{id\}><Icon className="h-4 w-4" \/><\/MenuTile>/, "LifeHub and FamilyHub's sections");
  assert.equal((life.match(/<MenuTile id=\{p\.id\}><OfficeAppIcon/g) || []).length, 2);
  const phone = read("client/src/components/family-hub/PhoneMenu.tsx");
  assert.equal((phone.match(/<MenuTile id=\{item\.id\} color=\{item\.color\}/g) || []).length, 3, "the phone menu and its editor");
  assert.doesNotMatch(phone, /bg-slate-100 text-slate-700 \[&_svg\]:h-5 \[&_svg\]:w-5">\{item\.icon\}/, "no grey icon squares left");
});

test("a plugin gets the same color every time, and a known page its own color", () => {
  assert.equal(tileColor({ id: "lessons" }), tileColor({ id: "lessons" }));
  assert.notEqual(tileColor({ id: "calendar" }), tileColor({ id: "tasks" }));
  assert.match(tileColor({ id: "some-new-plugin" }), /^linear-gradient/);
});
