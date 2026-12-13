// Arise Business Hub Chat (Dec 12, 2026): each company is a team in Team Chat, and a channel can be shared between
// two companies with a one-time code (only owners and admins make or use one).
import test from "node:test";
import assert from "node:assert/strict";
import { registerTeamChatRoutes } from "../server/teamChat";
import { memoryKV } from "../server/podcastDirectory";

function harness() {
  const routes: { method: string; re: RegExp; keys: string[]; handlers: any[] }[] = [];
  const add = (method: string) => (path: string, ...handlers: any[]) => {
    const keys: string[] = [];
    routes.push({ method, re: new RegExp(`^${path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return "([^/]+)"; })}$`), keys, handlers });
  };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), patch: add("PATCH"), delete: add("DELETE") };
  const users: Record<number, string> = { 1: "Ana (A owner)", 2: "Ben (A member)", 3: "Cara (B owner)", 4: "Dev (A guest)" };
  // Company A: Ana (owner), Ben (member). Company B: Cara (owner). Dev is only a guest at A, so in no company team.
  const companies = [
    { id: "wacompanyaaaaaa", name: "Bright Cleaning", color: "#2f5bea", ownerId: 1, members: [{ id: 1, name: users[1], admin: true }, { id: 2, name: users[2], admin: false }] },
    { id: "wbcompanybbbbbb", name: "Supply Co", color: "#0f766e", ownerId: 3, members: [{ id: 3, name: users[3], admin: true }] },
  ];
  let clock = Date.parse("2026-12-12T15:00:00Z"), seq = 0;
  registerTeamChatRoutes(app, (_q: any, _s: any, next: any) => next(), {
    kv: memoryKV(), findUser: async () => null, familyOf: async () => null, notify: async () => {},
    businessOf: async (u) => companies.filter((c) => c.members.some((m) => m.id === u)),
    files: { put: async () => {}, url: async (p: string) => p }, ai: async () => "{}", aiMeter: (_q: any, _s: any, n: any) => n(),
    now: () => (clock += 1000), random: (n) => Uint8Array.from({ length: n }, () => (seq = (seq * 31 + 7) % 251)),
  } as any);
  return async function call(user: number, method: string, url: string, body?: any) {
    const [path, qs] = url.split("?");
    const r = routes.find((x) => x.method === method && x.re.test(path));
    if (!r) throw new Error(`no route ${method} ${path}`);
    const m = r.re.exec(path)!;
    const req: any = { user: { id: user, displayName: users[user] }, body: body ?? {}, query: Object.fromEntries(new URLSearchParams(qs || "")), params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])), path };
    let status = 200, out: any;
    const res: any = { status(s: number) { status = s; return res; }, json(j: any) { out = j; return res; }, set() { return res; } };
    for (const h of r.handlers) { let next = false; await h(req, res, () => { next = true; }); if (!next) break; }
    await new Promise((ok) => setTimeout(ok, 10));
    return { status, body: out };
  };
}

test("each company is a team with General and Announcements; guests and outsiders aren't in it", async () => {
  const call = harness();
  const a = await call(2, "GET", "/api/team-chat/state?hub=business");
  assert.deepEqual(a.body.teams.map((t: any) => [t.id, t.name, t.channels.map((c: any) => c.name)]), [["biz-wacompanyaaaaaa", "Bright Cleaning", ["General", "Announcements"]]]);
  assert.equal((await call(4, "GET", "/api/team-chat/state?hub=business")).body.teams.length, 0, "a guest has no company team");
  assert.equal((await call(2, "POST", "/api/team-chat/c/biz-wacompanyaaaaaa.general/messages", { text: "Morning!" })).status, 200);
  assert.equal((await call(3, "POST", "/api/team-chat/c/biz-wacompanyaaaaaa.general/messages", { text: "hi" })).status, 404, "another company can't post");
  assert.equal((await call(1, "DELETE", "/api/team-chat/teams/biz-wacompanyaaaaaa")).status, 403, "the company's team goes only with the workspace");
});

test("a channel shared between companies: a one-time code from an owner, entered by the other company's owner", async () => {
  const call = harness();
  await call(1, "GET", "/api/team-chat/state?hub=business");
  await call(3, "GET", "/api/team-chat/state?hub=business");
  assert.equal((await call(2, "POST", "/api/team-chat/teams/biz-wacompanyaaaaaa/channels/general/connect")).status, 403, "only owners and admins share a channel");
  const made = await call(1, "POST", "/api/team-chat/teams/biz-wacompanyaaaaaa/channels/general/connect");
  assert.match(made.body.code, /^[A-HJ-NP-Z2-9]{8}$/);
  assert.equal((await call(1, "POST", "/api/team-chat/connect", { code: made.body.code, teamId: "biz-wacompanyaaaaaa" })).status, 400, "not with your own company");
  const joined = await call(3, "POST", "/api/team-chat/connect", { code: made.body.code, teamId: "biz-wbcompanybbbbbb" });
  assert.deepEqual([joined.status, joined.body.conv], [200, "biz-wacompanyaaaaaa.general"]);
  assert.equal((await call(3, "POST", "/api/team-chat/connect", { code: made.body.code, teamId: "biz-wbcompanybbbbbb" })).status, 404, "a code works once");
  const b = await call(3, "GET", "/api/team-chat/state?hub=business");
  assert.deepEqual(b.body.teams.map((t: any) => [t.name, t.channels.map((c: any) => c.name)]), [["Supply Co", ["General", "Announcements"]], ["Bright Cleaning (shared)", ["General"]]]);
  assert.equal((await call(3, "POST", "/api/team-chat/c/biz-wacompanyaaaaaa.general/messages", { text: "Your order ships Monday" })).status, 200, "the partner talks in the shared channel");
  assert.equal((await call(3, "POST", "/api/team-chat/c/biz-wacompanyaaaaaa.announcements/messages", { text: "x" })).status, 404, "only in that channel");
  const msgs = await call(2, "GET", "/api/team-chat/c/biz-wacompanyaaaaaa.general/messages");
  assert.ok(JSON.stringify(msgs.body).includes("Your order ships Monday"), "and the company sees it");
  // Either side stops sharing.
  assert.equal((await call(3, "DELETE", "/api/team-chat/teams/biz-wacompanyaaaaaa/channels/general/partners/biz-wbcompanybbbbbb")).status, 200);
  assert.equal((await call(3, "POST", "/api/team-chat/c/biz-wacompanyaaaaaa.general/messages", { text: "still here?" })).status, 404);
});
