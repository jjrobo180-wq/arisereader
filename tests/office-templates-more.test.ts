// About 100 more templates for Arise WorkHub Essentials (Nov 29, 2026): every one builds, and ids don't repeat.
import test from "node:test";
import assert from "node:assert/strict";
import { DOC_TEMPLATES } from "../shared/office/docTemplates";
import { SLIDE_TEMPLATES } from "../shared/office/slideTemplates";
import { SHEET_TEMPLATES } from "../shared/office/sheetTemplates";
import { TEMPLATES } from "../shared/office/designTemplates";

test("docs, slides, sheets and designs: 100 more, all building, ids unique", () => {
  const lists = { docs: DOC_TEMPLATES, slides: SLIDE_TEMPLATES, sheets: SHEET_TEMPLATES, design: TEMPLATES } as Record<string, { id: string; make: () => unknown }[]>;
  let total = 0;
  for (const [name, list] of Object.entries(lists)) {
    assert.equal(new Set(list.map((t) => t.id)).size, list.length, `${name}: an id repeats`);
    for (const t of list) assert.ok(t.make(), `${name}: ${t.id}`);
    total += list.length;
  }
  assert.ok(total >= 209, String(total)); // 109 before, 100 added
});
