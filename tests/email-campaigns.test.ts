// Emails to everyone, written with Ari (shared/emailCampaigns.ts, server/emailCampaigns.ts): who gets one, what's in
// it, and that nobody ever gets one twice or after they unsubscribed. The owner, Dec 30, 2026.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_AUDIENCE, bodyHtml, cleanAudience, cleanContent, emailHtml, emailText, notReady, readDraft, recipients, withName, type Reader } from "../shared/emailCampaigns";
import { ariEmail, emailSystem, registerEmailCampaignRoutes, stopToken } from "../server/emailCampaigns";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const NOW = Date.parse("2026-12-30T18:00:00Z"), ago = (d: number) => new Date(NOW - d * 86_400_000).toISOString();
const who = (id: number, x: Partial<Reader> = {}): Reader => ({ id, name: `Pat ${id}`, email: `p${id}@example.com`, role: "todo", enabled: true, confirmed: true, createdAt: ago(60), lastActiveAt: ago(1), tier: "free", ...x });
const none = { stopped: new Set<number>(), last: new Map<number, number>(), now: NOW };
const ids = (r: Reader[]) => r.map((p) => p.id);
const ADDRESS = "Arise\n12 Main St, Chicago, IL 60601";
const LETTER = cleanContent({ subject: "New widgets", preview: "One for every premium plugin", body: "Hi {name},\n\nThere are new widgets.", button: "See them", url: "https://arisetodo.com/#/lifehub?go=store" });

test("who gets one: never students, the unsubscribed, or accounts that are off; one for each address", () => {
  const people = [who(1), who(2, { role: "student" }), who(3, { enabled: false }), who(4, { confirmed: false }), who(5, { email: "" }), who(6), who(7, { email: "P1@example.com" }), who(8, { role: "teacher" }), who(9, { role: "admin" })];
  assert.deepEqual(ids(recipients(people, DEFAULT_AUDIENCE, { ...none, stopped: new Set([6]) })), [1, 8]);
  assert.deepEqual(ids(recipients(people, DEFAULT_AUDIENCE, { ...none, stopped: new Set([7]) })), [6, 8], "stopped on one account, stopped on that address");
  assert.deepEqual(ids(recipients(people, { ...DEFAULT_AUDIENCE, who: "teacher" }, none)), [8]);
  assert.equal(cleanAudience({ who: "student" }).who, "all"); assert.equal(cleanAudience({ who: "constructor" }).who, "all");
});

test("lists by plan, by when they were last here, and by when they last had one", () => {
  const people = [who(1, { tier: "paid" }), who(2, { tier: "trial" }), who(3), who(4, { createdAt: ago(3) }), who(5, { lastActiveAt: ago(30) }), who(6, { lastActiveAt: null, createdAt: ago(2) })];
  const get = (x: object, extra = {}) => ids(recipients(people, cleanAudience({ ...DEFAULT_AUDIENCE, ...x }), { ...none, ...extra }));
  assert.deepEqual(get({ plan: "paying" }), [1]); assert.deepEqual(get({ plan: "trial" }), [2]); assert.deepEqual(get({ plan: "free" }), [3, 4, 5, 6]);
  assert.deepEqual(get({ seen: "new" }), [4, 6]); assert.deepEqual(get({ seen: "quiet" }), [5], "someone who joined two days ago isn't 'away'");
  const last = new Map([[3, NOW - 2 * 86_400_000]]);
  assert.ok(!get({ restDays: 7 }, { last }).includes(3)); assert.ok(get({ restDays: 0 }, { last }).includes(3));
});

test("the email: escaped, names filled in, and always with the address and a way to stop", () => {
  const f = { name: "Jordan Lee", address: ADDRESS, stopUrl: "https://arisetodo.com/api/email/stop?u=1&t=x" };
  const html = emailHtml(LETTER, f);
  for (const t of ["Hi Jordan,", "Unsubscribe", "stop?u=1&amp;t=x", "12 Main St", "See them", "Todo Super App"]) assert.ok(html.includes(t), t);
  for (const t of ["Hi Jordan,", "Unsubscribe: https://", "12 Main St"]) assert.ok(emailText(LETTER, f).includes(t), t);
  assert.equal(withName("Hi {name}, see this", ""), "Hi there, see this"); assert.equal(withName("Hi {name},", "<b>x</b>"), "Hi there,");
  const bad = bodyHtml('## Big\n- one\n- **two**\n\n<img src=x onerror=alert(1)> [go](https://arisetodo.com) [no](javascript:alert(1))');
  assert.ok(!/<img|href="javascript/.test(bad)); assert.match(bad, /<h2/); assert.match(bad, /<strong>two<\/strong>/); assert.match(bad, /href="https:\/\/arisetodo\.com"/);
  assert.equal(cleanContent({ url: "javascript:alert(1)" }).url, "");
});

test("it can't go out without an address, or with a blank left in it", () => {
  assert.equal(notReady(LETTER, ADDRESS), "");
  assert.match(notReady(LETTER, ""), /mailing address/); assert.match(notReady({ ...LETTER, body: "Love, [your name]" }, ADDRESS), /blank/);
  assert.match(notReady({ ...LETTER, url: "" }, ADDRESS), /button/); assert.match(notReady({ ...LETTER, subject: "" }, ADDRESS), /subject/);
});

test("Ari knows the whole app: the guide, prices, what's new, every plugin; and reads a plugin's page before writing about it", async () => {
  const sys = emailSystem("• Now Playing");
  for (const t of ["Now Playing", "Free and Todo Super App Unlimited", "p-crm", "More than 100 widgets", "Never make up"]) assert.ok(sys.toLowerCase().includes(t.toLowerCase()), t);
  const asked: string[] = [];
  const out = await ariEmail({ ask: "write about the sales one" }, { whatsNew: "", ask: async (_s, u) => { asked.push(u); return asked.length === 1 ? '{"look":["p-crm"]}' : JSON.stringify({ reply: "Done.", email: { subject: "Meet CRM", preview: "x", body: "Hi {name},\n\nSee [this](https://evil.example/x).", button: "Open", url: "https://evil.example" } }); } });
  assert.equal(asked.length, 2); assert.match(asked[1], /p-crm: Arise CRM/);
  assert.equal(out.content!.subject, "Meet CRM"); assert.ok(!out.content!.body.includes("evil")); assert.match(out.content!.url, /^https:\/\/arisetodo\.com/);
  assert.deepEqual(readDraft("not json").content, null);
});

/** The routes on a pretend server: settings in a Map, emails in a list. */
function server(people: Reader[], send?: (to: string) => { sent: boolean; error?: string }) {
  const routes = new Map<string, Function[]>(), kept = new Map<string, string>(), out: { to: string; subject: string; html: string; o: any }[] = [], clock = { now: NOW };
  const add = (m: string) => (path: string, ...h: Function[]) => { routes.set(`${m} ${path}`, h); };
  const key = Buffer.alloc(32, 7);
  const deps = {
    getSetting: async (k: string) => kept.get(k) ?? "", saveSetting: async (k: string, v: string) => { kept.set(k, v); }, deleteSetting: async (k: string) => { kept.delete(k); },
    listSettings: async (p: string) => [...kept].filter(([k]) => k.startsWith(p)).map(([k, value]) => ({ key: k, value })),
    people: async () => people, emailConfigured: () => true, signKey: key, now: () => clock.now, wait: async () => {}, aiConfigured: () => false, whatsNew: async () => "",
    sendEmail: async (to: string, subject: string, html: string, o: any) => { const r = send?.(to) ?? { sent: true }; if (r.sent) out.push({ to, subject, html, o }); return r; },
  };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), delete: add("DELETE") };
  const api = registerEmailCampaignRoutes(app, ((_q: any, _s: any, n: any) => n()) as any, ((q: any, s: any, n: any) => (q.user?.isAdmin ? n() : s.status(403).json({ message: "no" }))) as any, deps as any);
  const call = async (what: string, x: any = {}) => {
    const h = routes.get(what)!, res: any = { code: 200, body: null, headersSent: false, set() { return res; }, type() { return res; }, status(c: number) { res.code = c; return res; }, json(b: any) { res.body = b; return res; }, send(b: any) { res.body = b; return res; }, redirect(_c: number, u: string) { res.code = 302; res.body = u; return res; } };
    const req = { user: { id: 99, isAdmin: true, email: "me@example.com", displayName: "Sam" }, query: {}, params: {}, body: {}, ...x };
    for (const f of h) { let went = false; await f(req, res, () => { went = true; }); if (!went) break; }
    return res;
  };
  const settle = async () => { for (let i = 0; i < 400; i++) await new Promise((r) => setImmediate(r)); };
  return { call, out, kept, api, clock, key, settle };
}
const P = "/api/admin/emails";
async function ready(s: ReturnType<typeof server>, audience: object = {}) {
  await s.call(`PUT ${P}/settings`, { body: { address: ADDRESS, replyTo: "me@example.com" } });
  return (await s.call(`POST ${P}`, { body: { content: LETTER, audience } })).body.campaign.id as string;
}

test("sending: only when the number agreed to is right; each person once, with unsubscribe headers", async () => {
  const s = server(Array.from({ length: 25 }, (_, i) => who(i + 1))), id = await ready(s);
  assert.equal((await s.call(`POST ${P}/:id/send`, { params: { id }, body: { people: 400 } })).code, 409); assert.equal(s.out.length, 0);
  assert.equal((await s.call(`POST ${P}/:id/send`, { params: { id }, body: { people: 25 } })).code, 200);
  await s.settle();
  assert.equal(s.out.length, 25); assert.equal(new Set(s.out.map((m) => m.to)).size, 25);
  assert.equal(s.out[0].o.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click"); assert.match(s.out[0].o.headers["List-Unsubscribe"], /^<https:\/\/arisetodo\.com\/api\/email\/stop/);
  assert.equal(new Set(s.out.map((m) => m.o.key)).size, 25); assert.equal(s.out[0].o.replyTo, "me@example.com");
  const c = (await s.call(`GET ${P}`)).body.campaigns[0]; assert.equal(c.status, "sent"); assert.equal(c.sent, 25);
  assert.equal((await s.call(`POST ${P}/:id/send`, { params: { id }, body: { people: 25 } })).code, 409, "never twice");
  assert.equal((await s.call(`POST ${P}/count`, { body: { audience: DEFAULT_AUDIENCE } })).body.people, 0, "and rested for a week");
});

test("the daily limit pauses it, and Keep going carries on without anyone twice; a bad address is skipped", async () => {
  let left = 12; const s = server(Array.from({ length: 20 }, (_, i) => who(i + 1)), (to) => (to === "p3@example.com" ? { sent: false, error: "Email API error 422: invalid" } : left-- > 0 ? { sent: true } : { sent: false, error: "Email API error 429: daily_quota_exceeded" }));
  const id = await ready(s); await s.call(`POST ${P}/:id/send`, { params: { id }, body: { people: 20 } }); await s.settle();
  let c = (await s.call(`GET ${P}`)).body.campaigns[0]; assert.equal(c.status, "paused"); assert.match(c.note, /limit/); assert.equal(c.sent, 12); assert.equal(c.failed, 1);
  left = 100; await s.call(`POST ${P}/:id/resume`, { params: { id } }); await s.settle();
  c = (await s.call(`GET ${P}`)).body.campaigns[0]; assert.equal(c.status, "sent"); assert.equal(c.sent, 19); assert.equal(new Set(s.out.map((m) => m.to)).size, s.out.length);
});

test("a scheduled one waits for its time, and can be taken off", async () => {
  const s = server([who(1), who(2)]), id = await ready(s), sendAt = new Date(NOW + 3_600_000).toISOString();
  await s.call(`POST ${P}/:id/send`, { params: { id }, body: { people: 2, sendAt } }); await s.api.tick(); await s.settle(); assert.equal(s.out.length, 0);
  await s.call(`POST ${P}/:id/stop`, { params: { id } }); s.clock.now += 7_200_000; await s.api.tick(); await s.settle(); assert.equal(s.out.length, 0, "off the schedule");
  await s.call(`POST ${P}/:id/send`, { params: { id }, body: { people: 2, sendAt: new Date(s.clock.now + 3_600_000).toISOString() } }); s.clock.now += 3_700_000; await s.api.tick(); await s.settle(); assert.equal(s.out.length, 2);
});

test("unsubscribing: signed links only, opening the page changes nothing, one tap does, and it lasts", async () => {
  const s = server([who(1), who(2)]), id = await ready(s), t = stopToken(s.key, 1);
  assert.equal((await s.call("POST /api/email/stop", { query: { u: "2", t } })).code, 400, "someone else's link");
  await s.call("GET /api/email/stop", { query: { u: "1", t, c: id } }); assert.equal((await s.call("GET /api/me/emails", { user: { id: 1 } })).body.on, true, "a mail scanner opening it");
  await s.call("POST /api/email/stop", { query: { u: "1", t, c: id } }); assert.equal((await s.call("GET /api/me/emails", { user: { id: 1 } })).body.on, false);
  assert.equal((await s.call(`POST ${P}/count`, { body: { audience: DEFAULT_AUDIENCE } })).body.people, 1);
  assert.equal((await s.call(`GET ${P}`)).body.campaigns[0].stops, 1);
  await s.call("PUT /api/me/emails", { user: { id: 1 }, body: { on: true } }); assert.equal((await s.call(`POST ${P}/count`, { body: { audience: DEFAULT_AUDIENCE } })).body.people, 2);
  assert.equal((await s.call("GET /api/email/go", { query: { c: id, to: "https://evil.example" } })).body, LETTER.url, "only ever where that email's button goes");
});

test("admins only, and wired up: its page, everyone's own switch in every hub", async () => {
  const s = server([who(1)]);
  for (const r of [`GET ${P}`, `POST ${P}`, `POST ${P}/ari`, `POST ${P}/:id/send`, `POST ${P}/:id/test`, `PUT ${P}/settings`]) assert.equal((await s.call(r, { user: { id: 1 } })).code, 403, r);
  const page = read("client/src/pages/TodoAdmin.tsx");
  for (const t of ["overview", "signups", "people", "emails", "notifications", "tips", "plugins", "releases"]) assert.ok(page.includes(`{ id: "${t}", label:`) && page.includes(`tab === "${t}"`), t);
  assert.match(page, /<AdminEmails api=\{api\} \/>/); assert.match(read("server/routes.ts"), /registerEmailCampaignRoutes\(app, authMiddleware, adminMiddleware/);
  assert.match(read("client/src/components/RemindersCard.tsx"), /News and tips by email/);
});
