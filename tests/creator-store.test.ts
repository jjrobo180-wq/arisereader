import test from "node:test";
import assert from "node:assert/strict";
import { registerCreatorRoutes } from "../server/creatorStore";
import { createMemoryKv } from "../server/fitKv";
import { bundlePrice, cleanCreatorDef, creatorCut, packOfProduct, shelf, toKitDef, type CreatorPlugin } from "../shared/creatorStore";
import { cleanKit } from "../shared/pluginKit";

const good = { kind: "checklist", name: "Meal Streaks", tagline: "Log a meal in one tap, keep a streak", description: "Tap off each meal you planned and keep your streak going all week long.", features: ["One tap per meal", "A weekly streak"], items: ["Breakfast", "Lunch", "Dinner"], icon: "Flame", color: "#16a34a", category: "Kitchen" };

test("a plugin someone makes is data the Kit's tools run, checked before review", () => {
  const { def, problems } = cleanCreatorDef(good);
  assert.deepEqual(problems, []);
  const kit = toKitDef("u-abcdef123456", def);
  assert.equal(kit.type, "checklist");
  assert.deepEqual((kit as any).items, ["Breakfast", "Lunch", "Dinner"]);
  assert.deepEqual(cleanCreatorDef({ kind: "cards", name: "x" }).problems.slice(0, 2), ["a name", "a one-line tagline"]);
  assert.ok(cleanCreatorDef({ ...good, description: "Get the full version at mysite.com, it's great and has more." }).problems.some((p) => /web addresses/.test(p)));
  const sneaky = cleanCreatorDef({ ...good, icon: "<img onerror>", color: "javascript:", kind: "script", extra: "x" }).def;
  assert.deepEqual([sneaky.icon, sneaky.color, sneaky.kind, "extra" in sneaky], ["ListChecks", "#6e5ae0", "checklist", false]);
  const list = toKitDef("u-abcdef123456", cleanCreatorDef({ ...good, kind: "list", fields: [{ label: "Item" }, { label: "Cost", type: "money" }] }).def) as any;
  assert.deepEqual([list.fields.map((f: any) => f.key), list.sumField], [["f0", "f1"], "f1"]);
  assert.equal(cleanKit([{ id: "r1", plugin: "u-abcdef123456", date: "", data: { f0: "x" } }]).length, 1, "records of made plugins are kept");
  assert.equal(creatorCut(299), 209);
  assert.deepEqual(bundlePrice([299, 199, 99]), { full: 597, price: 418, off: 0.3 });
  assert.equal(packOfProduct("com.arisereader.arisetodo.credits.1000")?.credits, 1000);
  assert.equal(packOfProduct("com.arisereader.arisetodo.allaccess.monthly"), null);
  const p = (id: string, price: number, buyers: number, at: number): CreatorPlugin => ({ id, owner: 1, handle: "a", def: cleanCreatorDef(good).def, price, status: "live", createdAt: at, updatedAt: at, publishedAt: at, buyers, ratingSum: 0, ratingCount: 0, reports: [] });
  const all = [p("u-a1a1a1a1a1", 0, 5, 0), p("u-b2b2b2b2b2", 199, 50, 0), p("u-c3c3c3c3c3", 99, 1, 9e9)];
  assert.deepEqual(shelf(all, "paid").map((x) => x.id), ["u-b2b2b2b2b2", "u-c3c3c3c3c3"]);
  assert.deepEqual(shelf(all, "free").map((x) => x.id), ["u-a1a1a1a1a1"]);
  assert.equal(shelf(all, "new")[0].id, "u-c3c3c3c3c3");
});

function fakeApp() {
  const routes = new Map<string, any[]>();
  const add = (method: string) => (path: any, ...handlers: any[]) => { routes.set(`${method} ${path}`, handlers); };
  const app: any = new Proxy({}, { get: (_t, prop: string) => (["get", "post", "put", "delete"].includes(prop) ? add(prop.toUpperCase()) : () => app) });
  const run = async (method: string, path: string, user: any, o: { params?: any; query?: any; body?: any } = {}) => {
    const res: any = { code: 200, body: null, set: () => res, status: (c: number) => { res.code = c; return res; }, json: (b: any) => { res.body = b; return res; } };
    const req: any = { params: o.params ?? {}, query: o.query ?? {}, body: o.body, user };
    for (const h of routes.get(`${method} ${path}`)!) { let next = false; await h(req, res, () => { next = true; }); if (!next) break; }
    return res;
  };
  return { app, run };
}

test("make, check, sell, buy with credits, rate, report, tip and get paid", async () => {
  const kv = createMemoryKv();
  const stripeCalls: string[] = [];
  const paid = new Set<string>();
  const fakeFetch = (async (url: string, init: any) => {
    stripeCalls.push(`${init.method} ${new URL(url).pathname}`);
    const path = new URL(url).pathname;
    const body = path === "/v1/checkout/sessions" ? { id: "cs_test_12345678", url: "https://checkout.example/x" }
      : path.startsWith("/v1/checkout/sessions/") ? { id: "cs_test_12345678", status: paid.has("cs") ? "complete" : "open", payment_status: paid.has("cs") ? "paid" : "unpaid", metadata: { arise_user: "2", arise_credits: "1000" } }
      : path === "/v1/accounts" ? { id: "acct_1" } : path === "/v1/account_links" ? { url: "https://connect.example/x" }
      : path.startsWith("/v1/accounts/") ? { payouts_enabled: true } : path === "/v1/transfers" ? { id: "tr_1" } : {};
    return { ok: true, status: 200, json: async () => body } as any;
  }) as typeof fetch;
  let t = 1_000_000;
  const { app, run } = fakeApp();
  registerCreatorRoutes(app, ((_q: any, _s: any, n: any) => n()) as any, { kv, fetch: fakeFetch, stripeKey: async () => "sk_test", isAdmin: (req) => !!req.user?.isAdmin, now: () => (t += 1000) });
  const maker = { id: 1, role: "parent" }, buyer = { id: 2, role: "parent" }, other = { id: 3, role: "teacher" }, kid = { id: 4, role: "student" }, admin = { id: 9, role: "teacher", isAdmin: true };

  assert.equal((await run("GET", "/api/creator/me", kid)).code, 403, "students can't buy or sell");
  assert.equal((await run("POST", "/api/creator/plugins", maker, { body: { def: good, price: 199 } })).code, 400, "a creator name comes first");
  await run("PUT", "/api/creator/me", maker, { body: { handle: "@Jamie.Cooks", bio: "Home cook" } });
  assert.equal((await run("PUT", "/api/creator/me", other, { body: { handle: "jamie.cooks" } })).code, 409);
  const made = await run("POST", "/api/creator/plugins", maker, { body: { def: good, price: 199 } });
  const id = made.body.plugin.id;
  assert.match(id, /^u-[a-f0-9]{12}$/);
  assert.equal(made.body.plugin.handle, "jamie.cooks");

  // Selling needs payouts set up; then it goes to Arise's check, and only shows once approved.
  assert.match((await run("POST", "/api/creator/plugins/:id/submit", maker, { params: { id } })).body.message, /payouts/);
  assert.equal((await run("POST", "/api/creator/payouts/setup", maker, { body: {} })).body.url, "https://connect.example/x");
  assert.equal((await run("POST", "/api/creator/plugins/:id/submit", maker, { params: { id } })).body.plugin.status, "review");
  assert.equal((await run("GET", "/api/creator/gallery", buyer)).body.plugins.length, 0);
  assert.equal((await run("POST", "/api/creator/admin/:id/decide", maker, { params: { id }, body: { ok: true } })).code, 403);
  assert.equal((await run("GET", "/api/creator/admin/queue", admin)).body.plugins.length, 1);
  await run("POST", "/api/creator/admin/:id/decide", admin, { params: { id }, body: { ok: true } });
  const g = await run("GET", "/api/creator/gallery", buyer);
  assert.deepEqual(g.body.plugins.map((p: any) => [p.def.name, p.price, p.owned]), [["Meal Streaks", 199, false]]);

  // Buying: not enough credits, then a card pack (counted once), then the plugin.
  assert.equal((await run("POST", "/api/creator/plugins/:id/get", buyer, { params: { id } })).code, 402);
  assert.equal((await run("GET", "/api/creator/records/:id", buyer, { params: { id } })).code, 403);
  assert.equal((await run("POST", "/api/credits/checkout", buyer, { body: { pack: "1000" } })).body.url, "https://checkout.example/x");
  assert.equal((await run("POST", "/api/credits/confirm", buyer, { body: { session: "cs_test_12345678" } })).code, 409);
  paid.add("cs");
  assert.equal((await run("GET", "/api/credits", buyer)).body.credits, 1000, "a checkout that never came back is counted on the next look");
  assert.equal((await run("POST", "/api/credits/confirm", buyer, { body: { session: "cs_test_12345678" } })).body.credits, 1000, "and only once");
  assert.equal((await run("POST", "/api/credits/confirm", other, { body: { session: "cs_test_12345678" } })).code, 403);
  const bought = await run("POST", "/api/creator/plugins/:id/get", buyer, { params: { id } });
  assert.deepEqual(bought.body, { owned: true, credits: 801 });
  assert.equal((await run("POST", "/api/creator/plugins/:id/get", buyer, { params: { id } })).body.credits, 801, "buying twice costs nothing");

  // What they keep in it follows them; another account can't read it.
  await run("PUT", "/api/creator/records/:id", buyer, { params: { id }, body: { records: [{ id: "r1", plugin: id, date: "", data: { done0: true } }, { id: "r2", plugin: "water-log", date: "", data: {} }] } });
  const rec = await run("GET", "/api/creator/records/:id", buyer, { params: { id } });
  assert.deepEqual(rec.body.records.map((r: any) => r.id), ["r1"]);
  assert.equal(rec.body.kit.type, "checklist");

  // Ratings only from people who have it; tips; earnings and a payout.
  assert.equal((await run("POST", "/api/creator/plugins/:id/review", other, { params: { id }, body: { stars: 5 } })).code, 403);
  await run("POST", "/api/creator/plugins/:id/review", buyer, { params: { id }, body: { stars: 4, text: "Finally stuck with it" } });
  const page = await run("GET", "/api/creator/plugins/:id", buyer, { params: { id } });
  assert.deepEqual([page.body.plugin.rating, page.body.plugin.buyers, page.body.reviews[0].handle], [4, 1, "someone"]);
  assert.equal("uid" in page.body.reviews[0], false, "reviewers' account numbers aren't shown");
  await run("POST", "/api/creator/c/:handle/follow", buyer, { params: { handle: "jamie.cooks" }, body: { on: true } });
  const tip = await run("POST", "/api/creator/c/:handle/tip", buyer, { params: { handle: "jamie.cooks" }, body: { credits: 500 } });
  assert.equal(tip.body.credits, 301);
  const cp = await run("GET", "/api/creator/c/:handle", buyer, { params: { handle: "jamie.cooks" } });
  assert.deepEqual([cp.body.followers, cp.body.following, cp.body.plugins.length], [1, true, 1]);
  const pay = await run("GET", "/api/creator/payouts", maker);
  assert.deepEqual([pay.body.ready, pay.body.cents], [true, creatorCut(199) + creatorCut(500)]);
  assert.equal((await run("POST", "/api/creator/payouts/withdraw", maker)).code, 400, "payouts start at $10");

  // Reports: three hide it until an admin looks; blocking hides a creator's plugins from you.
  for (const u of [buyer, other, { id: 5, role: "parent" }]) await run("POST", "/api/creator/plugins/:id/report", u, { params: { id }, body: { reason: "spam" } });
  assert.equal((await run("GET", "/api/creator/gallery", other)).body.plugins.length, 0);
  await run("POST", "/api/creator/admin/:id/decide", admin, { params: { id }, body: { ok: true } });
  assert.equal((await run("GET", "/api/creator/gallery", other)).body.plugins.length, 1);
  await run("POST", "/api/creator/block/:uid", other, { params: { uid: "1" }, body: {} });
  assert.equal((await run("GET", "/api/creator/gallery", other)).body.plugins.length, 0);

  // A change to a listed plugin waits for the check; buyers keep the listed version until then.
  await run("PUT", "/api/creator/plugins/:id", maker, { params: { id }, body: { def: { ...good, name: "Meal Streaks Pro" }, price: 299 } });
  assert.equal((await run("GET", "/api/creator/plugins/:id", buyer, { params: { id } })).body.plugin.def.name, "Meal Streaks");
  await run("POST", "/api/creator/admin/:id/decide", admin, { params: { id }, body: { ok: true } });
  assert.deepEqual(((b) => [b.def.name, b.price])((await run("GET", "/api/creator/plugins/:id", buyer, { params: { id } })).body.plugin), ["Meal Streaks Pro", 299]);
  // Taken down: gone from the gallery, kept by people who have it.
  await run("DELETE", "/api/creator/plugins/:id", maker, { params: { id } });
  assert.equal((await run("GET", "/api/creator/gallery", buyer)).body.plugins.length, 0);
  assert.equal((await run("GET", "/api/creator/records/:id", buyer, { params: { id } })).code, 200);
  assert.ok(stripeCalls.includes("POST /v1/checkout/sessions"));
});

test("a creator's bundle: their paid plugins at once, 30% off three", async () => {
  const kv = createMemoryKv();
  const { app, run } = fakeApp();
  registerCreatorRoutes(app, ((_q: any, _s: any, n: any) => n()) as any, { kv, fetch: (async () => ({ ok: true, status: 200, json: async () => ({ id: "acct_1", url: "https://x.example/y" }) })) as any, stripeKey: async () => "sk_test", isAdmin: (req) => !!req.user?.isAdmin });
  const maker = { id: 1, role: "parent" }, buyer = { id: 2, role: "parent" }, admin = { id: 9, role: "teacher", isAdmin: true };
  await run("PUT", "/api/creator/me", maker, { body: { handle: "maker" } });
  await run("POST", "/api/creator/payouts/setup", maker, { body: {} });
  const ids: string[] = [];
  for (const [name, price] of [["Meal Streaks", 299], ["Water Streaks", 199], ["Sleep Streaks", 99]] as const) {
    const id = (await run("POST", "/api/creator/plugins", maker, { body: { def: { ...good, name }, price } })).body.plugin.id;
    await run("POST", "/api/creator/plugins/:id/submit", maker, { params: { id } });
    await run("POST", "/api/creator/admin/:id/decide", admin, { params: { id }, body: { ok: true } });
    ids.push(id);
  }
  await kv.set("creator:wallet:2", { credits: 1000, log: [] });
  assert.equal((await run("POST", "/api/creator/c/:handle/bundle", buyer, { params: { handle: "maker" }, body: { ids: ids.slice(0, 1) } })).code, 400, "a bundle is 2 or more");
  const b = await run("POST", "/api/creator/c/:handle/bundle", buyer, { params: { handle: "maker" }, body: { ids } });
  assert.deepEqual([b.body.price, b.body.saved, b.body.credits, b.body.owned.length], [418, 179, 582, 3]);
  assert.equal((await run("GET", "/api/creator/payouts", maker)).body.cents, creatorCut(418));
  assert.equal((await run("POST", "/api/creator/c/:handle/bundle", buyer, { params: { handle: "maker" }, body: { ids } })).code, 400, "nothing charged twice");
});
