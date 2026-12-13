// Arise Business Hub, part 3 (Dec 12, 2026): comments with @mentions, the inbox, activity, who's viewing and one search.
import test from "node:test";
import assert from "node:assert/strict";
import { memoryBizDb } from "../server/business/db";
import { registerBusinessRoutes, startBusiness } from "../server/business/workspaces";
import { registerBusinessItemRoutes } from "../server/business/items";
import { registerBusinessInboxRoutes } from "../server/business/events";

function harness() {
  const routes = new Map<string, Function[]>();
  const add = (m: string) => (path: string, ...h: Function[]) => { routes.set(`${m} ${path}`, h); };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), patch: add("PATCH"), delete: add("DELETE") };
  const db = memoryBizDb();
  let clock = Date.parse("2026-12-12T12:00:00Z");
  const deps = { db, origin: "https://arisetodo.com", now: () => clock, people: async (ids: number[]) => new Map(ids.map((i) => [i, { name: ["", "Boss", "Ann", "Bo", "Cy"][i] || `P${i}`, email: `${i}@x.com` }])), sendInvite: async () => true };
  const pass = ((_q: any, _s: any, n: any) => n()) as any;
  registerBusinessRoutes(app, pass, deps); registerBusinessItemRoutes(app, pass, deps); registerBusinessInboxRoutes(app, pass, deps);
  async function call(user: number, method: string, path: string, body?: unknown, params: Record<string, string> = {}, query: Record<string, string> = {}) {
    const h = routes.get(`${method} ${path}`); assert.ok(h, `no route ${method} ${path}`);
    let status = 200, data: any;
    const res: any = { status(n: number) { status = n; return res; }, json(d: any) { data = d; return res; }, set() { return res; } };
    await h![h!.length - 1]({ user: { id: user }, body, params, query, headers: {}, ip: "10.0.0.1" }, res);
    return { status, data };
  }
  return { db, call, tick: (ms: number) => { clock += ms; } };
}
const W = "/api/business/workspaces/:id";

async function company(h: ReturnType<typeof harness>) {
  const ws = await startBusiness(h.db, 1, "Shop");
  for (const [u, role] of [[2, "member"], [3, "member"], [4, "guest"]] as const) {
    const inv = await h.call(1, "POST", `${W}/invites`, { link: true, role }, { id: ws.id });
    await h.call(u, "POST", "/api/business/invites/:code/accept", undefined, { code: inv.data.code });
  }
  return ws.id;
}

test("comments: @mentions reach the inbox of people who can open it; the rest are named back", async () => {
  const h = harness();
  const id = await company(h);
  const page = (await h.call(2, "POST", `${W}/items`, { kind: "page", title: "Opening checklist" }, { id })).data.item;
  const said = await h.call(3, "POST", `${W}/items/:oid/comments`, { body: "Can you check the alarm code? @Ann @Cy", mentions: [2, 4, 99] }, { id, oid: page.id });
  assert.equal(said.status, 200);
  assert.deepEqual(said.data.comments.map((c: any) => [c.author, c.body, c.mentions]), [[3, "Can you check the alarm code? @Ann @Cy", [2, 4]]], "only people in the company count as mentions");
  assert.deepEqual(said.data.cannotSee, [4], "the guest can't open it, so they're named back");
  const ann = await h.call(2, "GET", `${W}/inbox`, undefined, { id });
  assert.equal(ann.data.unread, 1);
  assert.match(ann.data.inbox[0].text, /^Bo mentioned you on “Opening checklist”/);
  assert.equal(ann.data.inbox[0].kind, "mention", "a mention, not also a comment notice, for the page's maker");
  assert.deepEqual((await h.call(4, "GET", `${W}/inbox`, undefined, { id })).data.inbox, [], "nothing for someone who can't open it");
  // A reply: the earlier commenter and the maker hear about it.
  await h.call(2, "POST", `${W}/items/:oid/comments`, { body: "Done" }, { id, oid: page.id });
  const bo = await h.call(3, "GET", `${W}/inbox`, undefined, { id });
  assert.match(bo.data.inbox[0].text, /^Ann commented on “Opening checklist”: Done/);
  // Reading.
  const read = await h.call(2, "POST", `${W}/inbox/read`, { all: true }, { id });
  assert.equal(read.data.unread, 0);
  // Viewers can't comment; the author edits; anyone who can edit resolves; full access deletes.
  const viewOnly = (await h.call(2, "POST", `${W}/items`, { kind: "doc", title: "Prices", general: "view" }, { id })).data.item;
  assert.equal((await h.call(3, "POST", `${W}/items/:oid/comments`, { body: "hi" }, { id, oid: viewOnly.id })).status, 403);
  const cid = said.data.comments[0].id;
  assert.equal((await h.call(2, "PATCH", `${W}/items/:oid/comments/:cid`, { body: "changed" }, { id, oid: page.id, cid })).status, 403);
  assert.equal((await h.call(2, "PATCH", `${W}/items/:oid/comments/:cid`, { resolved: true }, { id, oid: page.id, cid })).data.comments[0].resolved, true);
  assert.equal((await h.call(1, "DELETE", `${W}/items/:oid/comments/:cid`, undefined, { id, oid: page.id, cid })).data.comments.length, 1);
});

test("sharing puts a line in the inbox; activity shows only what I can open; edits in a row are one line", async () => {
  const h = harness();
  const id = await company(h);
  const priv = (await h.call(2, "POST", `${W}/items`, { kind: "doc", title: "Raises", general: "none" }, { id })).data.item;
  const open = (await h.call(2, "POST", `${W}/items`, { kind: "page", title: "Menu" }, { id })).data.item;
  await h.call(2, "PATCH", `${W}/items/:oid`, { html: "<p>a</p>", baseVersion: 1 }, { id, oid: open.id });
  h.tick(60_000);
  await h.call(2, "PATCH", `${W}/items/:oid`, { html: "<p>b</p>", baseVersion: 2 }, { id, oid: open.id });
  const mine = await h.call(2, "GET", `${W}/items/:oid/activity`, undefined, { id, oid: open.id });
  assert.deepEqual(mine.data.activity.map((a: any) => a.verb), ["edited", "created"], "two edits a minute apart are one line");
  const bo = await h.call(3, "GET", `${W}/activity`, undefined, { id });
  assert.ok(!bo.data.activity.some((a: any) => a.objectId === priv.id), "nothing about a doc Bo can't open");
  assert.ok(bo.data.activity.some((a: any) => a.verb === "joined"), "people joining show for people in the company");
  assert.deepEqual((await h.call(4, "GET", `${W}/activity`, undefined, { id })).data.activity, [], "a guest sees only their shared items' activity");
  await h.call(2, "POST", `${W}/items/:oid/shares`, { to: { userId: 3 }, level: "view" }, { id, oid: priv.id });
  const inbox = await h.call(3, "GET", `${W}/inbox`, undefined, { id });
  assert.deepEqual(inbox.data.inbox.map((n: any) => [n.kind, n.text, n.objectId]), [["share", "Ann shared “Raises” with you", priv.id]]);
});

test("who's viewing, and one search over what I can open, people and teams", async () => {
  const h = harness();
  const id = await company(h);
  const page = (await h.call(2, "POST", `${W}/items`, { kind: "page", title: "Closing up", html: "<p>Lock the back door and set the alarm.</p>" }, { id })).data.item;
  await h.call(2, "POST", `${W}/items`, { kind: "doc", title: "Secret alarm codes", general: "none" }, { id });
  assert.deepEqual((await h.call(2, "POST", `${W}/items/:oid/presence`, {}, { id, oid: page.id })).data.viewing, []);
  assert.deepEqual((await h.call(3, "POST", `${W}/items/:oid/presence`, {}, { id, oid: page.id })).data.viewing, [2]);
  h.tick(60_000);
  assert.deepEqual((await h.call(3, "POST", `${W}/items/:oid/presence`, {}, { id, oid: page.id })).data.viewing, [], "gone after 45 seconds without a word");
  const found = await h.call(3, "GET", `${W}/search`, undefined, { id }, { q: "alarm" });
  assert.deepEqual(found.data.items.map((i: any) => i.title), ["Closing up"], "the private doc isn't found by someone who can't open it");
  assert.match(found.data.items[0].snippet, /set the alarm/);
  assert.deepEqual((await h.call(1, "GET", `${W}/search`, undefined, { id }, { q: "alarm" })).data.items.map((i: any) => i.title).sort(), ["Closing up", "Secret alarm codes"]);
  assert.deepEqual((await h.call(3, "GET", `${W}/search`, undefined, { id }, { q: "ann" })).data.people, [{ userId: 2, name: "Ann" }]);
  assert.deepEqual((await h.call(4, "GET", `${W}/search`, undefined, { id }, { q: "ann" })).data.people, [], "a guest can't search the directory");
});

test("the hub has an Inbox tab with a badge, one search, and comments and who's viewing on every page", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (p: string) => readFileSync(p, "utf8");
  const hub = read("client/src/pages/BusinessHub.tsx");
  assert.match(hub, /data-testid="biz-inbox-open"/, "the inbox is the bell at the top");
  assert.match(hub, /data-testid="biz-unread"/, "unread count on the tab");
  assert.match(hub, /<BizSearch /);
  const page = read("client/src/components/business/BizPage.tsx");
  assert.match(page, /api\.presence\(ws\.id, oid\)/, "who's viewing, said while the page is open");
  assert.match(page, /<BizComments /);
  assert.match(page, /\["activity", "Activity"\]/, "the page's history has its activity");
  assert.match(read("client/src/components/business/BizComments.tsx"), /can't open this page, so they weren't told/);
});
