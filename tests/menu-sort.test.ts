// The menu's plugins by use (the owner, Dec 4, 2026): A–Z as usual, most recent first, or most used first.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanLayout, noteUse, sortByUse, type MenuUse } from "../shared/hubLayout";

const items = ["Calendar", "Goals", "Para Team", "Tasks"].map((label) => ({ label }));
const name = (i: { label: string }) => i.label;

test("as usual: nothing moves", () => {
  const use: MenuUse = { tasks: { n: 9, at: 5 } };
  assert.deepEqual(sortByUse(items, name, use, undefined).map(name), ["Calendar", "Goals", "Para Team", "Tasks"]);
  assert.deepEqual(sortByUse(items, name, use, "set").map(name), ["Calendar", "Goals", "Para Team", "Tasks"]);
});

test("most recent: the last opened first, then the never-opened in their usual order", () => {
  let use: MenuUse = {};
  use = noteUse(use, "Tasks", 100);
  use = noteUse(use, "Goals", 200);
  use = noteUse(use, "Tasks", 300);
  assert.deepEqual(sortByUse(items, name, use, "recent").map(name), ["Tasks", "Goals", "Calendar", "Para Team"]);
});

test("most used: the most opened first; a tie goes to the more recent", () => {
  let use: MenuUse = {};
  for (const [n, at] of [["Para Team", 1], ["Para Team", 2], ["Para Team", 3], ["Goals", 4], ["Goals", 5], ["Calendar", 6], ["Tasks", 7], ["Tasks", 8]] as const) use = noteUse(use, n, at);
  assert.deepEqual(sortByUse(items, name, use, "used").map(name), ["Para Team", "Tasks", "Goals", "Calendar"]);
});

test("opening counts by name, any case, and keeps the 150 most recent", () => {
  let use: MenuUse = noteUse({}, " Para Team ", 1);
  use = noteUse(use, "para team", 2);
  assert.deepEqual(use, { "para team": { n: 2, at: 2 } });
  for (let i = 0; i < 200; i++) use = noteUse(use, `p${i}`, 10 + i);
  assert.equal(Object.keys(use).length, 150);
  assert.ok(use.p199 && !use["para team"]);
  assert.equal(noteUse(use, "  ", 1), use);
});

test("the choice is kept with the layout; a hub never set starts on Most used (the owner, Dec 6, 2026)", async () => {
  assert.equal(cleanLayout({ menuSort: "recent" }).menuSort, "recent");
  assert.equal(cleanLayout({ menuSort: "used" }).menuSort, "used");
  assert.equal(cleanLayout({ menuSort: "set" }).menuSort, "set", "A to Z, once picked, is kept");
  assert.equal(cleanLayout({ menuSort: "random" }).menuSort, "used");
  assert.equal(cleanLayout({}).menuSort, "used", "every current and new hub");
  const { cleanLifeLayout } = await import("../shared/lifeLayout");
  assert.equal((cleanLifeLayout({} as any) as any).menuSort, "used", "LifeHub, FamilyHub and every hub of your own too");
  assert.match(readFileSync("client/src/components/HubCustomizeExtras.tsx", "utf8"), /onClick=\{\(\) => setLayout\(\{ \.\.\.layout, menuSort: o\.id \}\)\}/, "A to Z is saved as a choice");
});

test("every hub: picked in Customize, applied to the computer's menu and the phone menu, counted on open", () => {
  for (const page of ["client/src/pages/TeacherHub.tsx", "client/src/pages/AriseTodo.tsx"]) {
    const src = readFileSync(page, "utf8");
    assert.match(src, /<MenuSortPicker layout=\{layout\} setLayout=\{setLayout\}/, page);
    assert.match(src, /const menuUse = useMenuUse\(useHub, byUse\);/, page);
    assert.match(src, /sortByUse\(/, page);
    assert.match(src, /onPick=\{\(item\) => noteMenuOpen\(useHub, item\.label\)\}/, page);
  }
  assert.match(readFileSync("client/src/pages/TeacherHub.tsx", "utf8"), /onClickCapture=\{\(\) => noteMenuOpen\(useHub, r\.label\)\}/);
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /if \(shown !== "home"\) noteMenuOpen\(useHub, groupLabel\(shown/);
  assert.match(readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8"), /const pick = \(item: PhoneMenuItem\) => \{ (?:closeAllMenuGroups\(\); )?onPick\?\.\(item\);/);
});

// Most recent and Most used are kept with the account (the owner, Dec 5, 2026): opening Tasks on the computer and in the
// app counts together, and a device's earlier counts are brought along once.
test("menu use is kept with the account and counts every device together", async () => {
  const { registerMenuUseRoutes, mergeUse, cleanUse } = await import("../server/menuUse");
  const files = new Map<string, unknown>();
  const store = { getJson: async (p: string) => (files.get(p) as any) ?? null, putJson: async (p: string, v: unknown) => { files.set(p, JSON.parse(JSON.stringify(v))); } };
  const routes = new Map<string, (req: any, res: any) => Promise<unknown>>();
  const app: any = { get: (p: string, _a: unknown, h: any) => routes.set(`GET ${p}`, h), post: (p: string, _a: unknown, h: any) => routes.set(`POST ${p}`, h) };
  let t = 1000;
  registerMenuUseRoutes(app, (_r, _s, n) => n(), { store, now: () => t });
  const call = async (key: string, req: any) => { let body: any; const res: any = { set: () => res, status: () => res, json: (b: any) => { body = b; return res; } }; await routes.get(key)!(req, res); return body; };
  const me = { id: 7 };
  // The phone opened Tasks 3 times before counts were kept with the account; it sends them along once.
  await call("POST /api/menu-use/:hub", { user: me, params: { hub: "life" }, body: { name: "Tasks", local: { tasks: { n: 3, at: 500 } } } });
  t = 2000;
  const fromComputer = await call("POST /api/menu-use/:hub", { user: me, params: { hub: "life" }, body: { name: "Tasks" } });
  assert.deepEqual(fromComputer.use.tasks, { n: 5, at: 2000 }, "the phone's 3, its next open and the computer's open");
  assert.deepEqual((await call("GET /api/menu-use/:hub", { user: me, params: { hub: "life" } })).use.tasks, { n: 5, at: 2000 });
  assert.deepEqual((await call("GET /api/menu-use/:hub", { user: { id: 8 }, params: { hub: "life" } })).use, {}, "each account its own");
  assert.deepEqual(mergeUse({ a: { n: 2, at: 5 } }, { a: { n: 1, at: 9 } }), { a: { n: 2, at: 9 } });
  assert.deepEqual(cleanUse({ x: { n: "nope" } }), {});
  const lib = readFileSync("client/src/lib/menuUse.ts", "utf8");
  assert.match(lib, /void sync\(hub, name\)/);
  assert.match(lib, /\/api\/menu-use\//);
});
