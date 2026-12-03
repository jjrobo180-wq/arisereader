// Organizing files in Arise Docs, Sheets and Slides (Dec 2, 2026): folders, pinned, colours, date groups.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanFolders, dateGroups, isDocColor } from "../shared/office/docOrganize";
import { registerUserDocRoutes, type DocStore } from "../server/userDocs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

function fakeApp() {
  const routes = new Map<string, Function[]>();
  const add = (m: string) => (path: string, ...h: Function[]) => { routes.set(`${m} ${path}`, h); };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), delete: add("DELETE") };
  const map = new Map<string, string>();
  const store: DocStore = {
    read: async (p) => map.get(p) ?? null, write: async (p, b) => { map.set(p, b); },
    remove: async (ps) => { ps.forEach((p) => map.delete(p)); },
    list: async (pre) => [...map.keys()].filter((p) => p.startsWith(pre + "/")).map((p) => p.slice(pre.length + 1)),
  };
  let clock = Date.parse("2026-12-02T10:00:00Z");
  registerUserDocRoutes(app, ((_q: any, _s: any, next: any) => next()) as any, store, () => clock);
  async function send(method: string, path: string, body?: unknown, params: Record<string, string> = {}) {
    const h = routes.get(`${method} ${path}`)!;
    let status = 200, data: any;
    const res: any = { status(n: number) { status = n; return res; }, json(d: any) { data = d; return res; }, set() { return res; }, type() { return res; }, send(d: string) { data = JSON.parse(d); return res; } };
    await h[h.length - 1]({ user: { id: "u1" }, body, params, query: {} }, res);
    return { status, data };
  }
  return { send, tick: (ms: number) => { clock += ms; } };
}

test("files can be put in folders, pinned and coloured, and that doesn't change their date", async () => {
  const a = fakeApp();
  const doc = (await a.send("POST", "/api/docs", { kind: "doc", name: "Lesson plan", content: { html: "<p>x</p>" } })).data.doc;
  a.tick(60_000);
  const f = await a.send("PUT", "/api/docs-folders", { folders: [{ id: "f1", name: "  Science  " }, { id: "bad id!", name: "x" }, { id: "f2", name: "" }] });
  assert.deepEqual(f.data.folders, [{ id: "f1", name: "Science" }]);
  assert.deepEqual((await a.send("GET", "/api/docs-folders")).data.folders, [{ id: "f1", name: "Science" }]);
  const moved = (await a.send("PUT", "/api/docs/:id", { folder: "f1", pinned: true, color: "blue" }, { id: doc.id })).data.doc;
  assert.equal(moved.folder, "f1"); assert.equal(moved.pinned, true); assert.equal(moved.color, "blue");
  assert.equal(moved.updatedAt, doc.updatedAt, "organizing isn't an edit");
  const cleared = (await a.send("PUT", "/api/docs/:id", { folder: null, pinned: false, color: "not-a-colour" }, { id: doc.id })).data.doc;
  assert.ok(!("folder" in cleared) && !("pinned" in cleared) && !("color" in cleared));
  const renamed = (await a.send("PUT", "/api/docs/:id", { name: "Lesson plan 2" }, { id: doc.id })).data.doc;
  assert.notEqual(renamed.updatedAt, doc.updatedAt, "renaming still counts as a change");
});

test("the list groups by date like Arise Notes, pinned first", () => {
  const now = new Date(2026, 11, 2, 15, 0);
  const at = (d: number, h = 9) => new Date(2026, 11, 2 - d, h).toISOString();
  const g = dateGroups([
    { id: "a", updatedAt: at(0) }, { id: "b", updatedAt: at(1) }, { id: "c", updatedAt: at(4) }, { id: "d", updatedAt: at(20) },
    { id: "e", updatedAt: new Date(2026, 2, 5).toISOString() }, { id: "f", updatedAt: new Date(2024, 2, 5).toISOString() }, { id: "p", updatedAt: at(40), pinned: true },
  ], now);
  assert.deepEqual(g.map((x) => [x.label, x.files.map((f) => f.id).join("")]), [
    ["Pinned", "p"], ["Today", "a"], ["Yesterday", "b"], ["Previous 7 Days", "c"], ["Previous 30 Days", "d"], ["March", "e"], ["2024", "f"],
  ]);
  assert.ok(isDocColor("green") && !isDocColor("toString"));
  assert.equal(cleanFolders(Array.from({ length: 150 }, (_, i) => ({ id: `f${i}`, name: `F${i}` }))).length, 100);
});

test("the file home shows folders beside the list on an iPad or computer and as a row on a phone", () => {
  const home = read("client/src/components/office/OfficeApp.tsx");
  assert.match(home, /md:grid md:grid-cols-\[190px_minmax\(0,1fr\)\]/);
  assert.match(home, /className="hidden md:block" aria-label="Folders"/);
  assert.match(home, /data-testid="office-folders-row"/);
  assert.match(home, /label: d\.pinned \? "Unpin" : "Pin to the top"/);
  assert.match(home, /label: "Move to folder"/);
  assert.match(home, /sort === "modified" \? dateGroups\(shown\)/);
});
