// Templates (Dec 1, 2026): Notion-style tables with formulas, offered as data, so new ones need no app update.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { boardGroups, cleanTable, cleanTemplateDef, cleanTemplateDefs, computeTable, rowDate, showValue, sortedRows, tableFromTemplate, toSheetFormula, type HubTemplateDef } from "../shared/hubTemplates";
import { STARTER_TEMPLATES } from "../shared/hubTemplatesStarter";

const get = (id: string) => STARTER_TEMPLATES.find((t) => t.id === id)!;
const rowOf = (t: { rows: { cells: Record<string, unknown> }[] }, key: string, v: unknown) => t.rows.findIndex((r) => r.cells[key] === v);

test("every starter template is clean as it is, and every formula in it works out without an error", () => {
  assert.ok(STARTER_TEMPLATES.length >= 10);
  const now = new Date(Date.UTC(2026, 11, 1, 12));
  for (const t of STARTER_TEMPLATES) {
    const c = cleanTemplateDef(JSON.parse(JSON.stringify(t)))!;
    assert.ok(c, t.id);
    assert.deepEqual(c.columns, t.columns, `${t.id}: nothing dropped`);
    assert.equal(c.rows.length, t.rows.length, t.id);
    assert.deepEqual(c.views.map((v) => v.kind), t.views.map((v) => v.kind), t.id);
    const k = computeTable(c, now);
    for (const col of c.columns.filter((x) => x.type === "formula")) c.rows.forEach((_, r) => {
      const v = k.cell(r, col.id);
      assert.ok(!(v && typeof v === "object"), `${t.id} ${col.name} row ${r}: ${JSON.stringify(v)}`);
    });
    for (const s of c.summaries) { const v = k.summary(s); assert.ok(!(v && typeof v === "object"), `${t.id} ${s.label}: ${JSON.stringify(v)}`); }
  }
});

test("a budget: what's left line by line and in total, and the used bar", () => {
  const t = get("monthly-budget"), k = computeTable(t);
  const out = rowOf(t, "cat", "Eating out");
  assert.equal(k.cell(out, "left"), -21);
  assert.equal(showValue(k.cell(out, "left"), "money"), "-$21.00");
  assert.equal(k.cell(out, "used"), 1, "over budget shows a full bar, not more");
  assert.equal(showValue(k.summary(t.summaries[0]), "money"), "$2,730.00");
  assert.equal(k.summary(t.summaries[2]), 2730 - 2414.5);
});

test("a grade tracker: percent, letter grade, Missing for a blank score, and a class average that skips it", () => {
  const t = get("grade-tracker"), k = computeTable(t);
  assert.equal(showValue(k.cell(0, "pct"), "percent"), "90%");
  assert.equal(k.cell(0, "grade"), "A");
  assert.equal(k.cell(1, "grade"), "C");
  assert.equal(k.cell(2, "grade"), "Missing");
  assert.equal(k.summary(t.summaries[0]), (0.9 + 0.7) / 2);
  assert.equal(k.summary(t.summaries[1]), 1);
  // A board by a formula's answer.
  assert.deepEqual(boardGroups(t, "grade", k).map((g) => [g.label, g.rows.length]), [["A", 1], ["C", 1], ["Missing", 1]]);
});

test("bills: yearly and weekly turned into a monthly cost; unpaid adds the unticked ones", () => {
  const t = get("bills"), k = computeTable(t);
  assert.equal(k.cell(rowOf(t, "bill", "Car insurance"), "mo"), 90);
  assert.equal(Math.round(Number(k.cell(rowOf(t, "bill", "Daycare"), "mo")) * 100) / 100, 1040);
  assert.equal(Math.round(Number(k.summary(t.summaries[1])) * 100) / 100, 1480.49);
});

test("formulas: [Column] becomes a cell in a row and a whole column in a total; quoted text is left alone; an unknown column is an error", () => {
  const cols = get("project-tracker").columns;
  assert.equal(toSheetFormula('=IF([Status]="[Status]",1,0)', cols, 4, 9), '=IF(B5="[Status]",1,0)');
  assert.equal(toSheetFormula("SUM([due])", cols, null, 3), "=SUM(E1:E3)");
  assert.equal(toSheetFormula("=[Nope]+1", cols, 0, 1), null);
  const t = { columns: [{ id: "a", name: "A", type: "formula" as const, formula: "=[A]+1" }], rows: [{ id: "r", cells: {} }] };
  assert.deepEqual(computeTable(t).cell(0, "a"), { err: "#CYCLE!" });
});

test("days left counts from today and is blank for done tasks; the calendar reads date columns", () => {
  const t = get("project-tracker"), k = computeTable(t, new Date(2026, 11, 1, 9));
  assert.equal(k.cell(1, "days"), 3);
  assert.equal(k.cell(0, "days"), "", "done");
  assert.equal(rowDate(t, 2, "due", k), "2026-12-09");
  assert.deepEqual(sortedRows(t, { col: "due", desc: true }, k), [2, 1, 0]);
});

test("a copy is your own: new row ids, the template's columns, and the template never changes", () => {
  const t = get("reading-list");
  const before = JSON.stringify(t);
  const a = tableFromTemplate(t), b = tableFromTemplate(t);
  assert.equal(a.templateId, "reading-list");
  assert.notEqual(a.id, b.id);
  assert.ok(a.rows.every((r, i) => r.id !== b.rows[i].id && !t.rows.some((x) => x.id === r.id)));
  a.rows[0].cells.book = "Changed"; a.columns[0].name = "Title";
  assert.equal(JSON.stringify(t), before);
  assert.deepEqual(cleanTable(JSON.parse(JSON.stringify(a)))!.rows[0].cells.book, "Changed");
});

test("what comes from the server is made safe: bad columns, cells of the wrong kind and duplicate templates are dropped", () => {
  const raw: any = { id: "x y!", name: "Test", columns: [{ id: "n", name: "Num", type: "number" }, { id: "n", name: "Again", type: "text" }, { id: "z", name: "Bad", type: "script" }, { id: "d", name: "Day", type: "date" }],
    rows: [{ id: "r1", cells: { n: "12.5", d: "Dec 3", extra: 1 } }, { cells: { n: "abc", d: "2026-12-03" } }], views: [{ kind: "board", groupBy: "nope" }, { kind: "evil" }], summaries: [{ label: "", formula: "=1" }] };
  const c = cleanTemplateDef(raw)!;
  assert.equal(c.id, "xy");
  assert.deepEqual(c.columns.map((x) => x.id), ["n", "d"]);
  assert.deepEqual(c.rows.map((r) => r.cells), [{ n: 12.5 }, { d: "2026-12-03" }]);
  assert.deepEqual(c.views.map((v) => [v.kind, v.groupBy]), [["board", undefined]]);
  assert.deepEqual(c.summaries, []);
  assert.deepEqual(c.hubs, ["life", "family", "work"], "offered in every hub unless it says otherwise");
  assert.equal(cleanTemplateDefs([raw, raw, { id: "no-cols", name: "x", columns: [] }]).length, 1);
  assert.equal(cleanTemplateDef({ ...raw, color: "red;background:url(x)" })!.color, "#6d28d9");
});

test("the starter templates cover money, home, family, everyday, work and teaching, in every hub", () => {
  const cats = new Set(STARTER_TEMPLATES.map((t) => t.category));
  for (const c of ["Money & home", "Kitchen", "Family", "Everyday", "Work & planning", "Teaching"]) assert.ok(cats.has(c), c);
  for (const h of ["life", "family", "work"] as HubTemplateDef["hubs"][number][]) assert.ok(STARTER_TEMPLATES.filter((t) => t.hubs.includes(h)).length >= 3, h);
});

test("server: templates added by the admin reach everyone, replace a starter by id, and can be taken out; others can't change them", async () => {
  const { registerHubTemplateRoutes, TEMPLATES_KEY } = await import("../server/hubTemplates");
  const routes = new Map<string, Function[]>();
  const app: any = { post: (p: string, ...h: Function[]) => routes.set(`POST ${p}`, h), get: (p: string, ...h: Function[]) => routes.set(`GET ${p}`, h), put: (p: string, ...h: Function[]) => routes.set(`PUT ${p}`, h), delete: (p: string, ...h: Function[]) => routes.set(`DELETE ${p}`, h) };
  const settings = new Map<string, string>();
  let who: any = { id: 1, isAdmin: true };
  const auth = (req: any, _res: any, next: Function) => { req.user = who; next(); };
  registerHubTemplateRoutes(app, auth as any, { getSetting: async (k) => settings.get(k) ?? "", upsertSetting: async (k, v) => { settings.set(k, v); }, isAdmin: (u) => !!u?.isAdmin });
  const call = async (key: string, req: any) => {
    let out: any = null, status = 200;
    const res: any = { set() { return res; }, status(n: number) { status = n; return res; }, json(b: any) { out = b; return res; } };
    const hs = routes.get(key)!;
    let i = 0; const next = async () => { const h = hs[i++]; if (h) await h(req, res, next); };
    await next();
    return { status, body: out };
  };
  const list = async () => (await call("GET /api/templates", {})).body.templates as any[];
  const n0 = (await list()).length;
  const water = { name: "Water Log", category: "Everyday", columns: [{ id: "d", name: "Date", type: "date" }, { id: "g", name: "Glasses", type: "number" }], summaries: [{ id: "s", label: "Glasses", formula: "=SUM([Glasses])" }] };
  assert.equal((await call("PUT /api/templates/:id", { params: { id: "water-log" }, body: water })).status, 200);
  const after = await list();
  assert.equal(after.length, n0 + 1);
  assert.equal(after.find((t) => t.id === "water-log").version, 1);
  // Changing a starter replaces it (version up), not a second copy.
  await call("PUT /api/templates/:id", { params: { id: "monthly-budget" }, body: { ...STARTER_TEMPLATES[0], name: "Budget 2027" } });
  const b = (await list()).filter((t) => t.id === "monthly-budget");
  assert.deepEqual(b.map((t) => [t.name, t.version]), [["Budget 2027", 2]]);
  await call("DELETE /api/templates/:id", { params: { id: "monthly-budget" } });
  assert.ok(!(await list()).some((t) => t.id === "monthly-budget"));
  assert.ok(settings.get(TEMPLATES_KEY));
  who = { id: 2 };
  assert.equal((await call("PUT /api/templates/:id", { params: { id: "x" }, body: water })).status, 403);
  assert.equal((await call("DELETE /api/templates/:id", { params: { id: "water-log" } })).status, 403);
});

test("the hubs: tables are saved with LifeHub and FamilyHub, open inside every hub, and the gallery has a Templates tab", async () => {
  const { cleanFamily } = await import("../shared/familyHub");
  const copy = tableFromTemplate(STARTER_TEMPLATES[0]);
  const fam = cleanFamily({ tables: [copy, { junk: true }] } as any);
  assert.equal(fam.tables?.length, 1);
  assert.equal(fam.tables?.[0].name, "Monthly Budget");
  const { readFileSync } = await import("node:fs");
  const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const src = read(f);
    assert.match(src, /<HubTables hub=/, f);
    assert.match(src, /onUseTemplate=\{\(t\) => \{ const copy = tableFromTemplate\(t\)/, f);
  }
  assert.match(read("client/src/pages/AriseTodo.tsx"), /hub=\{familySpace \? "family" : "life"\}/);
  const store = read("client/src/components/plugin-store/PluginStore.tsx");
  assert.match(store, /\{ page: "templates", name: "Templates"/);
  assert.match(store, /<TemplateCards hub=\{tplHub\}/);
  assert.match(read("server/routes.ts"), /registerHubTemplateRoutes\(app, authMiddleware/);
});

test("each table made from a template is its own app in every hub's menu, not inside a Tables plugin (Dec 1, 2026)", () => {
  const life = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  const work = readFileSync("client/src/pages/TeacherHub.tsx", "utf8");
  for (const [name, src] of [["LifeHub and FamilyHub", life], ["WorkHub", work]] as const) {
    assert.doesNotMatch(src, /label: "Tables"/, `${name}: no single Tables app`);
    assert.match(src, /myTables\.map\(\(t\) => \(\{ id: `kit-tables:\$\{t\.id\}`, label: t\.name, icon: <TemplateIcon name=\{t\.icon\} \/>/, `${name}: its own icon, name and color in the apps`);
    assert.match(src, /setOpenId=\{\(\w+\) => setKitOpen\(\w+ \? `tables:\$\{\w+\}` : null\)\} asApp/, `${name}: it opens by itself and closes to home`);
  }
  assert.match(life, /lifeExtras\.set\(`x:table:\$\{t\.id\}`/, "LifeHub menu: one item per table, with remove");
  assert.match(work, /extras\.push\(\{ key: `table:\$\{t\.id\}`, label: t\.name, remove:/, "WorkHub menu: one item per table, with remove");
  const tables = readFileSync("client/src/components/templates/HubTables.tsx", "utf8");
  assert.match(tables, /onBack=\{asApp \? undefined :/, "no way back to a list of tables when it's its own app");
});
