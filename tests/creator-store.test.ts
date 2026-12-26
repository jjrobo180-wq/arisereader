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

// Dec 10, 2026: "the seller marketplace where users can sell their templates, or upload their templates - google
// sheets, pictures (all files), Microsoft excel sheets etc".
test("templates: files and a Google copy link, kept from everyone but the maker, buyers and the check", async () => {
  const { cleanGoogleLink, creatorFileProblem, publicDef, CREATOR_STORE_OPEN } = await import("../shared/creatorStore");
  assert.equal(CREATOR_STORE_OPEN, true);
  assert.equal(cleanGoogleLink("https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123/edit#gid=0"), "https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123/copy");
  for (const bad of ["https://docs.google.com.evil.io/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123/edit", "javascript:alert(1)", "https://drive.google.com/x"]) assert.equal(cleanGoogleLink(bad), "", bad);
  for (const ok of ["Budget.xlsx", "plan.PDF", "photo.heic", "deck.key", "pack.zip", "sheet.numbers"]) assert.equal(creatorFileProblem(ok, 1000), "", ok);
  for (const no of ["setup.exe", "run.sh", "page.html", "logo.svg", "app.apk", "noext"]) assert.ok(creatorFileProblem(no, 1000), no);
  assert.ok(creatorFileProblem("big.mp4", 51 * 1048576));

  const kv = createMemoryKv();
  const { app, run } = fakeApp();
  const signed: string[] = [];
  registerCreatorRoutes(app, ((_q: any, _s: any, n: any) => n()) as any, {
    kv, isAdmin: (req) => !!req.user?.isAdmin, stripeKey: async () => "sk_test",
    files: { uploadUrl: async (key) => `https://store.example/up/${key}`, downloadUrl: async (key, name) => { signed.push(key); return `https://store.example/dl/${key}?name=${name}`; } },
  });
  const maker = { id: 1, role: "parent" }, buyer = { id: 2, role: "parent" }, stranger = { id: 3, role: "teacher" }, kid = { id: 4, role: "student" }, admin = { id: 9, role: "teacher", isAdmin: true };
  await run("PUT", "/api/creator/me", maker, { body: { handle: "sheetsbyme" } });
  assert.equal((await run("POST", "/api/creator/upload-url", maker, { body: { name: "virus.exe", size: 100 } })).code, 400);
  const up = await run("POST", "/api/creator/upload-url", maker, { body: { name: "Budget 2027.xlsx", size: 20480 } });
  assert.match(up.body.key, /^u\/1\/[a-f0-9]{16}\.xlsx$/);
  assert.equal(up.body.url, `https://store.example/up/${up.body.key}`);
  assert.equal((await run("POST", "/api/creator/upload-url", kid, { body: { name: "a.pdf", size: 10 } })).code, 403, "not on student accounts");

  const def = { kind: "files", name: "Family Budget", tagline: "A monthly budget for the whole family", description: "Every bill, every paycheck and what's left, with totals for each month.", features: ["Monthly totals", "Bills list"], category: "Money & home",
    files: [{ key: up.body.key, name: "Budget 2027.xlsx", size: 20480 }, { key: "u/3/0123456789abcdef.pdf", name: "Someone else's.pdf", size: 10 }],
    link: "https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123/edit" };
  const made = await run("POST", "/api/creator/plugins", maker, { body: { def, price: 0 } });
  const id = made.body.plugin.id;
  assert.deepEqual(made.body.plugin.def.files.map((f: any) => f.name), ["Budget 2027.xlsx"], "only files from the maker's own folder");
  assert.equal(made.body.plugin.def.link, "https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123/copy");
  assert.equal((await run("POST", "/api/creator/plugins/:id/submit", maker, { params: { id } })).code, 200);
  assert.equal((await run("GET", "/api/creator/files/:id", stranger, { params: { id } })).code, 403, "not before it's theirs");
  const check = await run("GET", "/api/creator/files/:id", admin, { params: { id }, query: { pending: "1" } });
  assert.deepEqual(check.body.files.map((f: any) => f.name), ["Budget 2027.xlsx"]);
  await run("POST", "/api/creator/admin/:id/decide", admin, { params: { id }, body: { ok: true } });

  // Browsing shows the names and sizes, never where the files are or the Google link.
  const page = await run("GET", "/api/creator/plugins/:id", stranger, { params: { id } });
  assert.deepEqual(page.body.plugin.def.files, [{ key: "", name: "Budget 2027.xlsx", size: 20480 }]);
  assert.equal(page.body.plugin.def.link, undefined);
  assert.equal(page.body.plugin.def.linkKind, "Google Sheet");
  const gallery = await run("GET", "/api/creator/gallery", stranger, { query: {} });
  assert.ok(!JSON.stringify(gallery.body).includes(up.body.key) && !JSON.stringify(gallery.body).includes("/copy"));
  assert.deepEqual(publicDef(made.body.plugin.def).files?.[0].key, "");

  // Once someone has it: download links and the copy link.
  await run("POST", "/api/creator/plugins/:id/get", buyer, { params: { id } });
  const got = await run("GET", "/api/creator/files/:id", buyer, { params: { id } });
  assert.equal(got.code, 200);
  assert.equal(got.body.files[0].url, `https://store.example/dl/${up.body.key}?name=Budget 2027.xlsx`);
  assert.equal(got.body.link, "https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123/copy");
  assert.equal((await run("GET", "/api/creator/records/:id", buyer, { params: { id } })).body.kind, "files");
  // The maker's own editor still has everything.
  const mine = (await run("GET", "/api/creator/me", maker)).body.mine[0];
  assert.equal(mine.def.files[0].key, up.body.key);
});

// Dec 10, 2026: card checkout in place of credit packs ("lets do 1"), and the founders special: no Arise fee for a
// limited time, so the seller gets the price less the card company's fee.
test("buying by card: one checkout per template, bundle or tip, counted once, seller paid the founders way", async () => {
  const { sellerGets, cardFee, FOUNDERS_SPECIAL, priceLabel } = await import("../shared/creatorStore");
  assert.equal(FOUNDERS_SPECIAL, true);
  assert.deepEqual([cardFee(199), sellerGets(199), sellerGets(199, false), priceLabel(999), priceLabel(0)], [36, 163, 139, "$9.99", "Free"]);

  const kv = createMemoryKv();
  const { app, run } = fakeApp();
  const sessions = new Map<string, any>();
  let n = 0;
  const fakeFetch = (async (url: string, init: any) => {
    const path = new URL(url).pathname;
    if (path === "/v1/checkout/sessions" && init.method === "POST") {
      const form = new URLSearchParams(init.body);
      const id = `cs_test_${String(++n).padStart(8, "0")}`;
      sessions.set(id, { id, status: "open", payment_status: "unpaid", amount_total: Number(form.get("line_items[0][price_data][unit_amount]")), success: form.get("success_url"),
        metadata: { arise_user: form.get("metadata[arise_user]"), arise_buy: form.get("metadata[arise_buy]"), arise_tip_to: form.get("metadata[arise_tip_to]"), arise_cents: form.get("metadata[arise_cents]") } });
      return { ok: true, status: 200, json: async () => ({ id, url: `https://checkout.example/${id}` }) } as any;
    }
    if (path.startsWith("/v1/checkout/sessions/")) return { ok: true, status: 200, json: async () => sessions.get(path.split("/").pop()!) } as any;
    if (path === "/v1/accounts") return { ok: true, status: 200, json: async () => ({ id: "acct_1" }) } as any;
    if (path === "/v1/account_links") return { ok: true, status: 200, json: async () => ({ url: "https://connect.example/x" }) } as any;
    return { ok: true, status: 200, json: async () => ({}) } as any;
  }) as typeof fetch;
  registerCreatorRoutes(app, ((_q: any, _s: any, n2: any) => n2()) as any, { kv, fetch: fakeFetch, stripeKey: async () => "sk_test", isAdmin: (req) => !!req.user?.isAdmin, appUrl: "https://arisetodo.com" });
  const maker = { id: 1, role: "parent" }, buyer = { id: 2, role: "parent" }, admin = { id: 9, role: "teacher", isAdmin: true };
  await run("PUT", "/api/creator/me", maker, { body: { handle: "sheetsbyme" } });
  await run("POST", "/api/creator/payouts/setup", maker, { body: {} });
  const ids: string[] = [];
  for (const [i, price] of [[0, 199], [1, 299]] as const) {
    const made = await run("POST", "/api/creator/plugins", maker, { body: { def: { ...good, name: `Meal Streaks ${i}` }, price } });
    ids.push(made.body.plugin.id);
    await run("POST", "/api/creator/plugins/:id/submit", maker, { params: { id: made.body.plugin.id } });
    await run("POST", "/api/creator/admin/:id/decide", admin, { params: { id: made.body.plugin.id }, body: { ok: true } });
  }

  const co = await run("POST", "/api/creator/checkout", buyer, { body: { ids: [ids[0]] } });
  assert.match(co.body.url, /^https:\/\/checkout\.example\/cs_test_/);
  const sid = co.body.url.split("/").pop();
  assert.equal(sessions.get(sid).success, "https://arisetodo.com/bought/?session={CHECKOUT_SESSION_ID}");
  assert.equal(sessions.get(sid).amount_total, 199);
  // Not paid yet: nothing changes hands.
  assert.deepEqual((await run("POST", "/api/creator/checkout/settle", buyer, { body: {} })).body.owned, []);
  assert.equal((await run("GET", "/api/creator/records/:id", buyer, { params: { id: ids[0] } })).code, 403);
  Object.assign(sessions.get(sid), { status: "complete", payment_status: "paid" });
  assert.deepEqual((await run("POST", "/api/creator/checkout/settle", buyer, { body: {} })).body.owned, [ids[0]]);
  assert.deepEqual((await run("POST", "/api/creator/checkout/settle", buyer, { body: { session: sid } })).body.owned, [], "counted once");
  assert.equal((await run("GET", "/api/creator/records/:id", buyer, { params: { id: ids[0] } })).code, 200);
  assert.equal((await run("POST", "/api/creator/checkout", buyer, { body: { ids: [ids[0]] } })).code, 409, "already theirs");
  assert.equal((await run("POST", "/api/creator/checkout", maker, { body: { ids: [ids[1]] } })).code, 400, "not your own");
  // Someone else's checkout can't be claimed.
  const other = { id: 7, role: "parent" };
  assert.deepEqual((await run("POST", "/api/creator/checkout/settle", other, { body: { session: sid } })).body.owned, []);

  // A tip, by card.
  const tip = await run("POST", "/api/creator/checkout", buyer, { body: { tip: { handle: "sheetsbyme", cents: 300 } } });
  const tid = tip.body.url.split("/").pop();
  Object.assign(sessions.get(tid), { status: "complete", payment_status: "paid" });
  assert.equal((await run("POST", "/api/creator/checkout/settle", buyer, { body: {} })).body.tips, 1);
  const earn = (await run("GET", "/api/creator/me", maker)).body.earnings;
  assert.equal(earn.cents, sellerGets(199) + sellerGets(300), "founders special: the price less the card fee");
  assert.equal(earn.sales[0].tip, true);
  assert.equal((await run("GET", "/api/creator/me", maker)).body.founders, true);
});

// Dec 10, 2026: "upload their own icon, set their own exact pricing (free up to $199), create their marketplace profile
// page others can see, and paste links of their custom GPT (ChatGPT) to sell".
test("exact prices from free to $199, a custom GPT link, their own icon and a profile page", async () => {
  const S = await import("../shared/creatorStore");
  assert.deepEqual([0, 1, 49, 50, 1234, 19900, 19901, 99999, -5, NaN].map((n) => S.cleanPrice(n)), [0, 50, 50, 50, 1234, 19900, 19900, 19900, 0, 0]);
  assert.deepEqual(["", "0", "12", "12.5", "12,50", "$4.99", "199", "199.00"].map((t) => S.priceFromText(t)), [0, 0, 1200, 1250, 1250, 499, 19900, 19900]);
  for (const bad of ["abc", "1.234", "12345", "-3"]) assert.equal(S.priceFromText(bad), null, bad);
  assert.ok(S.priceProblem(20000) && S.priceProblem(25) && !S.priceProblem(0) && !S.priceProblem(50) && !S.priceProblem(19900));

  assert.equal(S.cleanGptLink("https://chat.openai.com/g/g-AbCdEf123-lesson-planner?model=gpt-4"), "https://chatgpt.com/g/g-AbCdEf123-lesson-planner");
  assert.equal(S.cleanTemplateLink("https://chatgpt.com/g/g-AbCdEf123"), "https://chatgpt.com/g/g-AbCdEf123");
  for (const bad of ["https://chatgpt.com.evil.io/g/g-AbCdEf123", "https://chatgpt.com/c/123", "http://evil.io/g/g-AbCdEf123", "javascript:alert(1)"]) assert.equal(S.cleanTemplateLink(bad), "", bad);
  assert.equal(S.googleLinkLabel("https://chatgpt.com/g/g-AbCdEf123"), "Custom GPT");
  const gpt = S.cleanCreatorDef({ kind: "files", name: "Lesson Planner GPT", tagline: "Plans a week of lessons in a minute", description: "A custom GPT that builds a full week of lesson plans from your standards.", features: ["Weekly plans", "Standards aligned"], link: "https://chatgpt.com/g/g-AbCdEf123" });
  assert.deepEqual([gpt.problems, gpt.def.linkKind, gpt.def.link], [[], "Custom GPT", "https://chatgpt.com/g/g-AbCdEf123"], "a GPT link alone is enough to list");
  assert.equal(S.publicDef(gpt.def).link, undefined, "the GPT link is only for people who bought it");

  const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  assert.equal(S.cleanIconImg(png), png);
  for (const bad of ["https://evil.io/x.png", "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=", "data:text/html;base64,PGI+", `data:image/png;base64,${"A".repeat(S.ICON_IMG_MAX)}`]) assert.equal(S.cleanIconImg(bad), "", bad.slice(0, 30));
  assert.equal(S.cleanCreatorDef({ kind: "checklist", name: "Chores", iconImg: png }).def.iconImg, png);
  assert.equal(S.cleanCreatorDef({ kind: "checklist", name: "Chores", iconImg: "https://evil.io/x.png" }).def.iconImg, undefined);
  assert.equal(S.cleanSite("yourname.com"), "https://yourname.com/");
  assert.equal(S.cleanSite("javascript:alert(1)"), "");
  assert.equal(S.cleanSite("localhost"), "");

  const kv = createMemoryKv();
  const { app, run } = fakeApp();
  registerCreatorRoutes(app, ((_q: any, _s: any, n: any) => n()) as any, { kv, isAdmin: (req) => !!req.user?.isAdmin, stripeKey: async () => "sk_test" });
  const maker = { id: 1, role: "parent" }, fan = { id: 2, role: "parent" };
  await run("PUT", "/api/creator/me", maker, { body: { handle: "plannerpro", bio: "Teacher in Denver" } });
  const page = await run("PUT", "/api/creator/me", maker, { body: { handle: "plannerpro", bio: "Teacher in Denver", about: "I make planners.\n\n\n\nAnd sheets.", avatar: png, site: "plannerpro.com", color: "#2563eb" } });
  assert.equal(page.code, 200);
  const seen = await run("GET", "/api/creator/c/:handle", fan, { params: { handle: "plannerpro" } });
  assert.deepEqual([seen.body.about, seen.body.avatar, seen.body.site, seen.body.color], ["I make planners.\n\nAnd sheets.", png, "https://plannerpro.com/", "#2563eb"]);
  await run("PUT", "/api/creator/me", maker, { body: { handle: "plannerpro", avatar: "https://evil.io/x.png", site: "javascript:alert(1)", color: "red" } });
  const again = await run("GET", "/api/creator/c/:handle", fan, { params: { handle: "plannerpro" } });
  assert.deepEqual([again.body.avatar, again.body.site, again.body.color, again.body.about], ["", "", S.CREATOR_COLORS[0], "I make planners.\n\nAnd sheets."]);

  const made = await run("POST", "/api/creator/plugins", maker, { body: { def: { ...gpt.def, iconImg: png }, price: 1234 } });
  assert.equal(made.body.plugin.price, 1234);
  assert.equal(made.body.plugin.def.iconImg, png);
  assert.equal((await run("PUT", "/api/creator/plugins/:id", maker, { params: { id: made.body.plugin.id }, body: { def: gpt.def, price: 30000 } })).body.plugin.price, 19900, "never above $199");
});
