// A small Edit button at the top of Home in LifeHub, FamilyHub and WorkHub (the owner, Dec 12, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Home has a small Edit button at the top that opens the same editing (move, add, remove)", () => {
  const src = readFileSync("client/src/components/teacher-hub/HubHomeEdit.tsx", "utf8");
  const top = src.indexOf('data-testid="home-edit-top"'), grid = src.indexOf('data-testid="home-grid"'), bottom = src.indexOf('data-testid="home-edit"');
  assert.ok(top > 0 && top < grid && grid < bottom, "above the parts, with the bottom one kept");
  assert.match(src.slice(top - 500, top), /onClick=\{\(\) => setEditing\(true\)\} aria-label="Edit Home: move, add or remove things"/);
  // Both hubs' Home pages are this component.
  for (const f of ["client/src/components/family-hub/FamilyHome.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(readFileSync(f, "utf8"), /<HomeParts /, f);
});

test("the top Edit button has its own row and isn't hidden behind Home's first card (Dec 13, 2026)", () => {
  const src = readFileSync("client/src/components/teacher-hub/HubHomeEdit.tsx", "utf8");
  assert.match(src, /<div className="relative z-10 flex justify-end">\{editTop\}<\/div>/);
  assert.ok(!/-mb-2 flex justify-end/.test(src));
});

test("with a big Home title, the Edit button sits on the title's row: no empty gap (Dec 23, 2026)", () => {
  const src = readFileSync("client/src/components/teacher-hub/HubHomeEdit.tsx", "utf8");
  assert.match(src, /titleSlot \? createPortal\(editTop, titleSlot\)/);
  assert.ok(src.includes('document.querySelector<HTMLElement>("[data-home-title-slot]")'));
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"])
    assert.ok(readFileSync(f, "utf8").includes('<h2 className="quiet-title flex items-center gap-3"><span className="min-w-0 flex-1">Home</span><span data-home-title-slot /></h2>'), f);
});
