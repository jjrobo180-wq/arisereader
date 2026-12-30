// The templates made by Arise (shared/hubTemplatesArise.ts, Dec 3, 2026): every formula and total works out with
// no error, on the sample rows and on a new blank row, and every template says it was made by Arise.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ARISE_TEMPLATES } from "../shared/hubTemplatesArise";
import { STARTER_TEMPLATES } from "../shared/hubTemplatesStarter";
import { boardGroups, cleanTemplateDef, computeTable, showValue, toSheetFormula } from "../shared/hubTemplates";
import { isErr } from "../shared/office/formula";
import { catalogOf } from "../server/hubTemplates";

const now = new Date("2026-12-03T18:00:00Z");
const find = (id: string) => STARTER_TEMPLATES.find((t) => t.id === id)!;

test("about 50 new templates across fun, personal, work and professional shelves, all made by Arise", () => {
  assert.ok(ARISE_TEMPLATES.length >= 50, `${ARISE_TEMPLATES.length}`);
  const ids = STARTER_TEMPLATES.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length, "ids are unique");
  for (const t of STARTER_TEMPLATES) assert.equal(t.by, "Arise", t.id);
  const shelves = new Set(ARISE_TEMPLATES.map((t) => t.category));
  for (const s of ["Personal", "Fun & hobbies", "Work & planning", "Business & career", "Money & home", "Family"]) assert.ok(shelves.has(s), s);
  // The server serves them (no app update) and keeps "by" through its cleaning.
  const served = catalogOf({ added: [], hidden: [] });
  assert.ok(served.some((t) => t.id === "zero-based-budget" && t.by === "Arise"));
  assert.equal(cleanTemplateDef(find("watchlist"))?.by, "Arise");
});

test("every template is whole: nothing lost when cleaned, every sample cell fits its column", () => {
  for (const t of ARISE_TEMPLATES) {
    const c = cleanTemplateDef(t)!;
    assert.ok(c, t.id);
    assert.equal(c.columns.length, t.columns.length, `${t.id} columns`);
    assert.equal(c.rows.length, t.rows.length, `${t.id} rows`);
    assert.equal(c.views.length, t.views.length, `${t.id} views`);
    assert.equal(c.summaries.length, t.summaries.length, `${t.id} totals`);
    assert.ok(t.rows.length >= 2 && t.columns.length >= 4 && t.views.length >= 2 && t.summaries.length >= 2 && t.description.length > 60, `${t.id} is a full template`);
    t.rows.forEach((r, i) => {
      for (const [k, v] of Object.entries(r.cells)) {
        const col = t.columns.find((x) => x.id === k);
        assert.ok(col, `${t.id}: no column ${k}`);
        if (col!.type === "select") assert.ok(col!.options!.some((o) => o.name === v), `${t.id}: "${v}" isn't a ${col!.name} choice`);
        assert.notEqual(c.rows[i].cells[k], undefined, `${t.id}: ${col!.name} value ${v} was dropped`);
      }
    });
    for (const v of t.views) if (v.groupBy) assert.ok(boardGroups(t, v.groupBy).length > 0, `${t.id} ${v.name}`);
  }
});

test("no formula or total shows an error, on the samples or on a new blank row", () => {
  for (const t of ARISE_TEMPLATES) {
    const k = computeTable(t, now);
    const kb = computeTable({ columns: t.columns, rows: [...t.rows, { id: "blank", cells: {} }] }, now);
    for (const col of t.columns.filter((x) => x.type === "formula")) {
      assert.notEqual(toSheetFormula(col.formula!, t.columns, 0, t.rows.length), null, `${t.id} ${col.name}: names a column that isn't there`);
      t.rows.forEach((_, i) => assert.ok(!isErr(k.cell(i, col.id)), `${t.id} ${col.name} row ${i}: ${showValue(k.cell(i, col.id))}`));
      assert.ok(!isErr(kb.cell(t.rows.length, col.id)), `${t.id} ${col.name} on a blank row: ${showValue(kb.cell(t.rows.length, col.id))}`);
    }
    for (const s of t.summaries) assert.ok(!isErr(k.summary(s)), `${t.id} total ${s.label}: ${showValue(k.summary(s))}`);
  }
});

test("the math is right", () => {
  const total = (id: string, label: string) => { const t = find(id); return showValue(computeTable(t, now).summary(t.summaries.find((s) => s.label === label)!), t.summaries.find((s) => s.label === label)!.format); };
  const cell = (id: string, row: number, col: string) => { const t = find(id); const c = t.columns.find((x) => x.name === col)!; return showValue(computeTable(t, now).cell(row, c.id), c.format === "bar" ? "percent" : c.format, c.decimals); };
  assert.equal(total("zero-based-budget", "Left to assign"), "$980.00");
  assert.equal(total("net-worth", "Net worth"), "$118,600.00");
  assert.equal(cell("debt-snowball", 0, "Months left"), "4");
  assert.equal(cell("debt-snowball", 1, "Months left"), "75");
  assert.equal(total("subscription-audit", "Cancelling saves (yearly)"), "$3,759.36");
  assert.equal(total("home-maintenance", "Yearly cost"), "$502.00");
  assert.equal(total("gpa-calculator", "GPA"), "3.45");
  assert.equal(cell("sales-pipeline", 2, "Weighted"), "$11,250.00");
  assert.equal(cell("invoices", 0, "Status"), "Overdue");
  assert.equal(cell("invoices", 0, "Days late"), "12");
  assert.equal(cell("watchlist", 3, "Stars"), "★★★★☆");
  assert.equal(cell("running-log", 0, "Pace (min/mi)"), "9.50");
  assert.equal(total("guest-list", "Coming"), "5");
  assert.equal(total("trip-planner", "Days"), "5");
});

test("calendars and cards are labelled by the right column (the first text column)", () => {
  const label = (id: string) => find(id).columns.find((c) => c.type === "text")!.name;
  assert.equal(label("daily-journal"), "Highlight");
  assert.equal(label("trip-planner"), "Plan");
  assert.equal(label("lesson-plans"), "Lesson");
  assert.equal(label("okrs"), "Key result");
});

test("the gallery shows Made by Arise on every card and in the preview, and money as money", () => {
  const s = readFileSync(new URL("../client/src/components/templates/HubTables.tsx", import.meta.url), "utf8");
  assert.match(s, /\{t\.by && <MadeBy by=\{t\.by\} \/>\}/);
  assert.match(s, /data-testid="template-card-made-by">Made by \{t\.by\}/, "in the store too");
  assert.match(s, /data-testid="template-made-by"/);
  assert.match(s, /showCell\(c, r\.cells\[c\.id\] \?\? null\)/);
  assert.match(s, /\.sort\(\(a, b\) => shelfRank\(hub, a\) - shelfRank\(hub, b\)\)/);
  // What the admin adds is Arise's too.
  assert.match(readFileSync(new URL("../server/hubTemplates.ts", import.meta.url), "utf8"), /by: "Arise" \}\);/);
});
