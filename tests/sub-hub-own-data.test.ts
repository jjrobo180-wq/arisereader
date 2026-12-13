// A sub hub has its own documents, notes, boards and chats (the owner, Dec 13, 2026): Docs, Sheets, Slides, Arise
// Notes, Notes pages, the Notes apps, Kanban and Messenger keep a separate set in each sub hub (shared/subHubScope.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inSubHub, scopedAppId, subHubOf } from "../shared/subHubScope";
import { cleanPage } from "../shared/arisePages";
import { directChatId, isConvId } from "../shared/teamChat";
import { registerUserDocRoutes, type DocStore } from "../server/userDocs";
import { registerTeamChatRoutes } from "../server/teamChat";
import { memoryKV } from "../server/podcastDirectory";
import { createMemoryNotesStore } from "../server/ariseNotesStore";

const SUB = "hsubhub0001";
const read = (p: string) => readFileSync(p, "utf8");

test("which sub hub: only a real hub id counts; app data for Notes apps and Kanban gets its own name", () => {
  assert.equal(subHubOf(SUB), SUB); assert.equal(subHubOf("../x"), null); assert.equal(subHubOf(undefined), null);
  assert.equal(scopedAppId("pro-kanban", SUB), `pro-kanban-in-${SUB}`);
  assert.equal(scopedAppId("notes-stickies", SUB), `notes-stickies-in-${SUB}`);
  assert.equal(scopedAppId("pro-kanban", null), "pro-kanban");
  assert.equal(scopedAppId("pro-potty", SUB), "pro-potty", "other plugins stay as they were");
  assert.match(scopedAppId("notes-flashcards", SUB), /^[a-z0-9-]{2,60}$/, "the server takes the name");
  assert.ok(inSubHub(undefined, null) && inSubHub(SUB, SUB) && !inSubHub(SUB, null) && !inSubHub(undefined, SUB));
});

function docsApp() {
  const routes = new Map<string, Function[]>();
  const add = (m: string) => (path: string, ...h: Function[]) => { routes.set(`${m} ${path}`, h); };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), delete: add("DELETE") };
  const map = new Map<string, string>();
  const store: DocStore = { read: async (p) => map.get(p) ?? null, write: async (p, b) => { map.set(p, b); }, remove: async (ps) => { ps.forEach((p) => map.delete(p)); }, list: async () => [] };
  registerUserDocRoutes(app, ((_q: any, _s: any, next: any) => next()) as any, store, () => Date.parse("2026-12-13T10:00:00Z"));
  return async (method: string, path: string, body?: unknown, query: Record<string, string> = {}, params: Record<string, string> = {}) => {
    const h = routes.get(`${method} ${path}`)!;
    let status = 200, data: any;
    const res: any = { status(n: number) { status = n; return res; }, json(d: any) { data = d; return res; }, set() { return res; }, type() { return res; }, send(d: string) { data = JSON.parse(d); return res; } };
    await h[h.length - 1]({ user: { id: "7" }, body, params, query }, res);
    return { status, data };
  };
}

test("Docs, Sheets and Slides: a file made in a sub hub is listed only there, and each has its own folders", async () => {
  const send = docsApp();
  await send("POST", "/api/docs", { kind: "doc", name: "Main plan", content: {} });
  const inSub = (await send("POST", "/api/docs", { kind: "sheet", name: "Kids budget", content: {} }, { sub: SUB })).data.doc;
  assert.deepEqual((await send("GET", "/api/docs")).data.docs.map((d: any) => d.name), ["Main plan"]);
  assert.deepEqual((await send("GET", "/api/docs", undefined, { sub: SUB })).data.docs.map((d: any) => d.name), ["Kids budget"]);
  // Opening and saving it works the same way, and it stays in its sub hub.
  assert.equal((await send("PUT", "/api/docs/:id", { name: "Kids budget 2" }, {}, { id: inSub.id })).status, 200);
  assert.deepEqual((await send("GET", "/api/docs", undefined, { sub: SUB })).data.docs.map((d: any) => d.name), ["Kids budget 2"]);
  await send("PUT", "/api/docs-folders", { folders: [{ id: "f1", name: "School" }] }, { sub: SUB });
  assert.equal((await send("GET", "/api/docs-folders", undefined, { sub: SUB })).data.folders.length, 1);
  assert.equal((await send("GET", "/api/docs-folders")).data.folders.length, 0);
});

test("Arise Notes: notes made in a sub hub are listed only there", async () => {
  const store = createMemoryNotesStore(() => Date.now());
  await store.createNote({ ownerId: 1, title: "Main" });
  await store.createNote({ ownerId: 1, title: "Sub", sub: SUB });
  assert.deepEqual((await store.listNotes([1], { sub: null })).map((n) => n.title), ["Main"]);
  assert.deepEqual((await store.listNotes([1], { sub: SUB })).map((n) => n.title), ["Sub"]);
  assert.equal((await store.listNotes([1])).length, 2, "left out: all (search, AI)");
  const src = read("server/ariseNotesStore.ts");
  assert.match(src, /extras->>hub/, "kept in extras on Supabase (no new column)");
});

test("Notes pages remember the sub hub they were made in, and can't be moved by a later save", () => {
  const now = "2026-12-13T10:00:00.000Z";
  const made = cleanPage({ id: "00000000-0000-4000-8000-000000000001", kind: "text", content: { title: "x", html: "" }, sub: SUB }, now);
  assert.equal(made.sub, SUB);
  assert.equal(cleanPage({ ...made, sub: undefined }, now, made).sub, SUB);
  assert.equal(cleanPage({ ...made, sub: "hother00001" }, now, { ...made, sub: undefined }).sub, undefined);
  assert.match(read("server/arisePagesStore.ts"), /sub:content->>sub/);
  assert.match(read("client/src/components/arise-notes/pages/PagesView.tsx"), /inSubHub\(m\.sub, here\)/);
});

function chat() {
  const routes: { method: string; re: RegExp; handlers: any[] }[] = [];
  const add = (method: string) => (path: string, ...handlers: any[]) => { routes.push({ method, re: new RegExp(`^${path.replace(/:(\w+)/g, "([^/]+)")}$`), handlers }); };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), patch: add("PATCH"), delete: add("DELETE") };
  const users: Record<number, string> = { 1: "Dana", 2: "Marcus" };
  let clock = Date.parse("2026-12-13T15:00:00Z"), seq = 0;
  registerTeamChatRoutes(app, (_q: any, _s: any, next: any) => next(), {
    kv: memoryKV(), findUser: async (who) => { const id = Number(Object.entries(users).find(([, n]) => n.toLowerCase() === who.toLowerCase())?.[0]); return id ? { id, name: users[id] } : null; },
    familyOf: async () => null, notify: async () => {}, files: { put: async () => {}, url: async (p) => p }, ai: async () => "{}",
    aiMeter: (_q: any, _s: any, next: any) => next(), now: () => (clock += 1000), random: (n) => Uint8Array.from({ length: n }, () => (seq = (seq * 31 + 7) % 251)),
  });
  return async (user: number, method: string, url: string, body?: any) => {
    const [path, qs] = url.split("?");
    const r = routes.find((x) => x.method === method && x.re.test(path))!;
    let out: any;
    const res: any = { status() { return res; }, json(j: any) { out = j; return res; }, set() { return res; } };
    for (const h of r.handlers) { let next = false; await h({ user: { id: user, displayName: users[user] }, body: body ?? {}, query: Object.fromEntries(new URLSearchParams(qs || "")), params: {} }, res, () => { next = true; }); if (!next) break; }
    return out;
  };
}

test("Messenger: a sub hub has its own teams and chats; someone else's sub hub chat shows in their main hub", async () => {
  const call = chat();
  await call(1, "POST", "/api/team-chat/teams", { name: "Main team", hub: "life" });
  await call(1, "POST", `/api/team-chat/teams?sub=${SUB}`, { name: "Sub team", hub: "life" });
  await call(1, "POST", `/api/team-chat/chats?sub=${SUB}`, { who: "Marcus", hub: "life" });
  assert.deepEqual((await call(1, "GET", "/api/team-chat/state?hub=life")).teams.map((t: any) => t.name), ["Main team"]);
  const sub = await call(1, "GET", `/api/team-chat/state?hub=life&sub=${SUB}`);
  assert.deepEqual(sub.teams.map((t: any) => t.name), ["Sub team"]);
  assert.equal(sub.chats.length, 1);
  assert.equal((await call(1, "GET", "/api/team-chat/state?hub=life")).chats.length, 0);
  assert.equal((await call(2, "GET", "/api/team-chat/state?hub=life")).chats.length, 1, "Marcus isn't in Dana's sub hub");
  assert.notEqual(directChatId("life", 1, 2, SUB), directChatId("life", 1, 2));
  assert.ok(isConvId(directChatId("life", 1, 2, "h" + "a".repeat(24))));
});

test("the app sends which sub hub is open: Docs, Notes and Messenger; Drive and the hub's own Notes were already separate", () => {
  assert.match(read("client/src/lib/cloudDocs.ts"), /withSubHub\(path\)/);
  assert.match(read("client/src/lib/cloudDocs.ts"), /scopedAppId\(appName, openSubHub\(\)\)/);
  assert.match(read("client/src/components/arise-notes/api.ts"), /openSubHub\(\)/);
  assert.match(read("client/src/components/TeamChat.tsx"), /withSubHub\(`\/api\/team-chat/);
  assert.match(read("client/src/pages/HubSpacePage.tsx"), /markSubHub\(space\.id, !!space\.parent\)/);
});
