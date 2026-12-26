// Step 4 of Notion-style templates (Dec 22, 2026): button columns and automations, in every table (the hub's Tables
// and the databases on Plugin Maker pages). All settings, never code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applySets, cleanTable, cleanTemplateDef, runRules, setWordsFor, tableFromTemplate, COL_TYPES } from "../shared/hubTemplates";
import { pageFromTableTemplate } from "../shared/pluginMaker";

const raw = {
  id: "t1", name: "Bills",
  columns: [
    { id: "name", name: "Bill", type: "text" }, { id: "status", name: "Status", type: "select", options: [{ name: "Due" }, { name: "Paid" }] },
    { id: "paid", name: "Paid", type: "checkbox" }, { id: "on", name: "Paid on", type: "date" }, { id: "times", name: "Times", type: "number" },
    { id: "tags", name: "Tags", type: "tags", options: [{ name: "home" }] }, { id: "f", name: "F", type: "formula", formula: "=1" },
    { id: "pay", name: "Pay", type: "button", button: { label: "Pay it", sets: [{ col: "status", to: "Paid" }, { col: "times", to: "@plus1" }, { col: "f", to: "1" }, { col: "status", to: "Due" }, { col: "on", to: "@check" }, { col: "nope", to: "x" }] } },
  ],
  rows: [{ id: "r1", cells: { name: "Rent", status: "Due", times: 2, pay: "x" } }],
  rules: [
    { id: "u1", when: { col: "status", is: "Paid" }, then: [{ col: "paid", to: "@check" }, { col: "on", to: "@today" }, { col: "status", to: "Due" }] },
    { id: "u2", when: { col: "paid", is: "@uncheck" }, then: [{ col: "on", to: "@clear" }] },
    { id: "u3", when: { col: "f", is: "1" }, then: [{ col: "on", to: "@today" }] },
    { id: "u4", when: { col: "status", is: "Paid" }, then: [{ col: "status", to: "Due" }] },
    { id: "u5", when: { col: "tags", is: "home" }, then: [{ col: "times", to: "9" }] },
  ],
};

test("buttons and automations are offered and cleaned", () => {
  assert.ok(COL_TYPES.some((c) => c.type === "button"));
  const t = cleanTable(raw)!;
  const pay = t.columns.find((c) => c.id === "pay")!;
  assert.equal(pay.button!.label, "Pay it");
  assert.deepEqual(pay.button!.sets, [{ col: "status", to: "Paid" }, { col: "times", to: "@plus1" }], "a formula, a second set of one column, a wrong word and a missing column are dropped; at most one per column");
  assert.equal(t.rows[0].cells.pay, undefined, "a button holds no data");
  assert.deepEqual(t.rules!.map((r) => r.id), ["u1", "u2", "u5"], "rules on formulas, or that only set their own column, are dropped");
  assert.deepEqual(t.rules![0].then.map((x) => x.col), ["paid", "on"], "a rule doesn't set the column it waits on");
  assert.deepEqual(setWordsFor(t.columns[3]), ["@today", "@clear"]);
  assert.deepEqual(setWordsFor(t.columns.find((c) => c.id === "f")!), []);
});

test("a button sets its cells, then the automations run", () => {
  const t = cleanTable(raw)!;
  const r0 = t.rows[0];
  const pay = t.columns.find((c) => c.id === "pay")!;
  const pressed = runRules(r0, applySets(r0, pay.button!.sets, t.columns, "2027-01-10"), t.columns, t.rules, "2027-01-10");
  assert.deepEqual(pressed.cells, { name: "Rent", status: "Paid", times: 3, paid: true, on: "2027-01-10" });
  // Unticking Paid clears the day; ticking again (not to Paid status) doesn't set it back.
  const unticked = runRules(pressed, { ...pressed, cells: { ...pressed.cells, paid: false } }, t.columns, t.rules, "2027-01-11");
  assert.equal(unticked.cells.on, undefined);
  // A rule runs only when its column changes to the value, not when something else changes.
  const other = runRules(pressed, { ...pressed, cells: { ...pressed.cells, name: "Rent!" } }, t.columns, t.rules, "2027-02-01");
  assert.equal(other.cells.on, "2027-01-10");
  // Tags: a rule waiting for a tag runs when that tag is added.
  const tagged = runRules(r0, { ...r0, cells: { ...r0.cells, tags: "home" } }, t.columns, t.rules, "2027-01-10");
  assert.equal(tagged.cells.times, 9);
});

test("automations travel with templates, copies and pages", () => {
  const def = cleanTemplateDef({ ...raw, id: "bills", rows: raw.rows })!;
  assert.equal(def.rules!.length, 3);
  const copy = tableFromTemplate(def);
  assert.equal(copy.rules!.length, 3);
  const page = pageFromTableTemplate(def);
  const db = page.blocks.find((b) => b.type === "database")!;
  assert.equal(db.db!.rules!.length, 3);
  assert.equal(db.db!.columns.find((c) => c.id === "pay")!.button!.sets.length, 2);
});
