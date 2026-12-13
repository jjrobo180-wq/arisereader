// Sharing a Docs, Sheets, Slides or Designs file with people or a team (the owner, Dec 13, 2026: "there is no share
// collab button on arise docs"). Real Express routes, fake private storage and fake people.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import express, { type RequestHandler } from "express";
import { registerUserDocRoutes, type DocStore } from "../server/userDocs";

async function setup() {
  const map = new Map<string, string>();
  const store: DocStore = {
    read: async (p) => map.get(p) ?? null, write: async (p, b) => { map.set(p, b); },
    remove: async (ps) => { ps.forEach((p) => map.delete(p)); },
    list: async (pre) => [...map.keys()].filter((p) => p.startsWith(pre + "/")).map((p) => p.slice(pre.length + 1)),
  };
  const people: Record<string, { id: number; name: string }> = { ben: { id: 2, name: "Ben" }, cara: { id: 3, name: "Cara" }, dan: { id: 4, name: "Dan" } };
  const told: { to: number; title: string }[] = [];
  const app = express(); app.use(express.json());
  const auth: RequestHandler = (req: any, res, next) => { const u = req.header("x-test-user"); if (!u) return res.status(401).json({}); req.user = { id: u, displayName: `User ${u}` }; next(); };
  registerUserDocRoutes(app, auth, store, undefined, undefined, undefined, undefined, {
    findUser: async (w) => people[w] ?? null,
    teamsOf: async (u) => (u === 1 || u === 4 ? [{ id: "team1", name: "Crew", members: [{ id: 1, name: "Ann" }, { id: 4, name: "Dan" }] }] : []),
    peopleOf: async () => [people.cara],
    notify: async (to, m) => { told.push({ to, title: m.title }); },
  });
  const l = app.listen(0); await new Promise<void>((r) => l.once("listening", r));
  const root = `http://127.0.0.1:${(l.address() as any).port}`;
  const send = async (path: string, user: string, method = "GET", data?: unknown) => {
    const res = await fetch(root + path, { method, headers: { "x-test-user": user, ...(data ? { "content-type": "application/json" } : {}) }, ...(data ? { body: JSON.stringify(data) } : {}) });
    return { status: res.status, data: await res.json() as any };
  };
  return { send, told, close: () => l.close() };
}

test("the owner shares a file to edit or view; they open it, edit (or not), and it shows in Shared with me", async () => {
  const { send, told, close } = await setup();
  try {
    const made = await send("/api/docs", "1", "POST", { kind: "doc", name: "Plan", content: { html: "<p>Hi</p>" } });
    const id = made.data.doc.id;
    assert.equal((await send(`/api/docs/${id}?owner=1`, "2")).status, 404, "not shared yet");
    const s1 = await send(`/api/docs/${id}/share`, "1", "POST", { who: "ben", level: "edit" });
    assert.equal(s1.status, 200); assert.deepEqual(s1.data.shared.people, [{ id: 2, name: "Ben", level: "edit" }]);
    assert.equal(told[0].to, 2);
    assert.equal((await send(`/api/docs/${id}/share`, "1", "POST", { who: "nobody", level: "edit" })).status, 404);
    // Ben sees it and edits it.
    const list = await send("/api/docs-shared?kind=doc", "2");
    assert.equal(list.data.docs.length, 1); assert.equal(list.data.docs[0].ownerId, 1); assert.equal(list.data.docs[0].access, "edit");
    const opened = await send(`/api/docs/${id}?owner=1`, "2");
    assert.equal(opened.data.access, "edit"); assert.equal(opened.data.content.html, "<p>Hi</p>");
    const saved = await send(`/api/docs/${id}?owner=1`, "2", "PUT", { content: { html: "<p>Hi from Ben</p>" }, baseUpdatedAt: opened.data.updatedAt, starred: true });
    assert.equal(saved.status, 200);
    const mine = await send(`/api/docs/${id}`, "1");
    assert.equal(mine.data.content.html, "<p>Hi from Ben</p>"); assert.notEqual(mine.data.starred, true, "a guest can't star the owner's file");
    // Cara, view only, can't change it.
    await send(`/api/docs/${id}/share`, "1", "POST", { userId: 3, level: "view" });
    assert.equal((await send(`/api/docs/${id}?owner=1`, "3")).data.access, "view");
    assert.equal((await send(`/api/docs/${id}?owner=1`, "3", "PUT", { content: { html: "x" } })).status, 403);
    // Only the owner shares it.
    assert.equal((await send(`/api/docs/${id}/share`, "2", "POST", { who: "cara", level: "edit" })).status, 404);
    // Taking Ben off.
    await send(`/api/docs/${id}/share?userId=2`, "1", "DELETE");
    assert.equal((await send(`/api/docs/${id}?owner=1`, "2")).status, 404);
    assert.equal((await send("/api/docs-shared", "2")).data.docs.length, 0);
  } finally { close(); }
});

test("sharing with a team reaches everyone in it; leaving takes it off my list", async () => {
  const { send, close } = await setup();
  try {
    const id = (await send("/api/docs", "1", "POST", { kind: "sheet", name: "Budget", content: {} })).data.doc.id;
    assert.equal((await send(`/api/docs/${id}/share`, "1", "POST", { teamId: "nope", level: "edit" })).status, 404);
    assert.equal((await send(`/api/docs/${id}/share`, "1", "POST", { teamId: "team1", level: "view" })).status, 200);
    assert.equal((await send("/api/docs-shared?kind=sheet", "4")).data.docs[0].access, "view");
    assert.equal((await send(`/api/docs/${id}?owner=1`, "2")).status, 404, "not in the team");
    await send(`/api/docs/${id}/share`, "1", "POST", { who: "ben", level: "edit" });
    assert.equal((await send(`/api/docs/${id}/share?owner=1`, "2", "DELETE")).status, 200);
    assert.equal((await send("/api/docs-shared", "2")).data.docs.length, 0);
  } finally { close(); }
});

test("every editor has the Share button, and the file lists have Shared with me", () => {
  for (const f of ["DocsEditor", "SheetsEditor", "SlidesEditor", "DesignEditor"]) {
    assert.match(readFileSync(`client/src/components/office/${f}.tsx`, "utf8"), /<ShareFileButton id=\{id\} kind="\w+" name=\{doc\.name\} access=\{doc\.access\}/, f);
  }
  assert.match(readFileSync("client/src/components/office/OfficeApp.tsx", "utf8"), /label: "Shared with me"/);
  assert.match(readFileSync("client/src/components/office/DesignHome.tsx", "utf8"), /Shared with me/);
  const lib = readFileSync("client/src/lib/cloudDocs.ts", "utf8");
  assert.match(lib, /if \(accessRef\.current === "view"\)/, "view only never saves");
  assert.match(lib, /}, 6000\);/, "shared files pick up others' changes");
});
