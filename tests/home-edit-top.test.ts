// A small Edit button at the top of Home in LifeHub, FamilyHub and WorkHub (the owner, Dec 12, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Home has a small Edit button at the top that opens the same editing (move, add, remove)", () => {
  const src = readFileSync("client/src/components/teacher-hub/HubHomeEdit.tsx", "utf8");
  const top = src.indexOf('data-testid="home-edit-top"'), grid = src.indexOf('data-testid="home-grid"'), bottom = src.indexOf('data-testid="home-edit"');
  assert.ok(top > 0 && top < grid && grid < bottom, "above the parts, with the bottom one kept");
  assert.match(src.slice(top - 400, top), /onClick=\{\(\) => setEditing\(true\)\} aria-label="Edit Home: move, add or remove things"/);
  // Both hubs' Home pages are this component.
  for (const f of ["client/src/components/family-hub/FamilyHome.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(readFileSync(f, "utf8"), /<HomeParts /, f);
});

test("the top Edit button has its own row and isn't hidden behind Home's first card (Dec 13, 2026)", () => {
  const src = readFileSync("client/src/components/teacher-hub/HubHomeEdit.tsx", "utf8");
  const top = src.indexOf('data-testid="home-edit-top"');
  const row = src.lastIndexOf("<div", top);
  assert.match(src.slice(row, top), /^<div className="relative z-10 flex justify-end">/);
  assert.ok(!/-mb-2 flex justify-end/.test(src));
});
