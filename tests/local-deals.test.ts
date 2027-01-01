// Arise Local's deals, coupons and savings (Dec 13, 2026; shared/localDeals.ts, server/local.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  AUTO_HIDE_REPORTS, cleanCouponInput, cleanDealInput, cleanReport, couponLabel, couponScore, daysLeft, dealSaves, endingSoon, endsText,
  offText, rankCoupons, rankDeals, savingsSummary, type Coupon, type Deal,
} from "../shared/localDeals";
import { cleanLocalData } from "../shared/local";
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const TODAY = "2026-12-13";

test("a deal is posted only by the business, with real prices and a real end date", () => {
  const base = { owner: true, business: "Taco Spot", title: "Two tacos and a drink", price: "9", was: "$15", expires: "2026-12-20", cat: "food" };
  const ok = cleanDealInput(base, TODAY);
  assert.ok("deal" in ok);
  if ("deal" in ok) { assert.equal(ok.deal.price, 900); assert.equal(ok.deal.was, 1500); assert.equal(dealSaves(ok.deal), 600); assert.equal(offText(ok.deal), "40% off"); }
  assert.match((cleanDealInput({ ...base, owner: false }, TODAY) as any).error, /Only the business/);
  assert.match((cleanDealInput({ ...base, was: "8" }, TODAY) as any).error, /usual price has to be more/);
  assert.match((cleanDealInput({ ...base, price: "", was: "" }, TODAY) as any).error, /percent off/);
  assert.match((cleanDealInput({ ...base, expires: "2026-12-01" }, TODAY) as any).error, /already passed/);
  assert.match((cleanDealInput({ ...base, pctOff: 99 }, TODAY) as any).error, /1 to 95/);
  const pct = cleanDealInput({ ...base, price: "", was: "40", pctOff: 25 }, TODAY);
  assert.ok("deal" in pct && dealSaves(pct.deal) === 1000);
  const url = cleanDealInput({ ...base, url: "tacospot.com", code: " taco 5 " }, TODAY);
  assert.ok("deal" in url && url.deal.url === "https://tacospot.com/" && url.deal.code === "TACO5");
  assert.ok(!("deal" in cleanDealInput({ ...base, url: "javascript:alert(1)" }, TODAY) && (cleanDealInput({ ...base, url: "javascript:alert(1)" }, TODAY) as any).deal.url));
});

test("coupon codes: cleaned, ranked by how sure we are they work, ended ones out", () => {
  assert.ok("coupon" in cleanCouponInput({ store: "Shoe Store", code: "save20", what: "20% off orders over $50" }, TODAY));
  assert.match((cleanCouponInput({ store: "Shoe Store", code: "", what: "x off" }, TODAY) as any).error, /Add the code/);
  assert.ok(couponScore(9, 1) > couponScore(1, 0), "9 of 10 beats 1 of 1");
  assert.equal(couponScore(0, 0), 0);
  assert.equal(couponLabel({ works: 3, fails: 1 }), "Worked for 3 of 4");
  const c = (id: string, works: number, fails: number, expires?: string): Coupon => ({ id, kind: "coupon", store: "s", code: "C", what: "w", works, fails, postedBy: "", createdAt: `2026-12-0${id.length}`, ...(expires ? { expires } : {}) });
  assert.deepEqual(rankCoupons([c("a", 1, 0), c("bb", 9, 1), c("ccc", 5, 5), c("dddd", 50, 0, "2026-12-01")], TODAY).map((x) => x.id), ["bb", "ccc", "a"]);
});

test("deals: ended and not-yet-started ones hidden; nearest, ending soon, biggest savings, newest", () => {
  const d = (id: string, p: Partial<Deal>): Deal => ({ id, kind: "deal", business: "b", cat: "food", title: "t", terms: "", expires: "2026-12-30", postedBy: "b", createdAt: "2026-12-01", ...p });
  const list = [d("near", { km: 1, price: 900, was: 1000 }), d("far", { km: 9, price: 100, was: 2000, expires: "2026-12-14" }), d("old", { expires: "2026-12-10" }), d("later", { starts: "2026-12-20" }), d("new", { createdAt: "2026-12-12", pctOff: 10, km: 4 })];
  assert.deepEqual(rankDeals(list, TODAY, "near").map((x) => x.id), ["near", "new", "far"]);
  assert.equal(rankDeals(list, TODAY, "ending")[0].id, "far");
  assert.equal(rankDeals(list, TODAY, "saves")[0].id, "far");
  assert.equal(rankDeals(list, TODAY, "new")[0].id, "new");
  assert.equal(daysLeft("2026-12-14", TODAY), 1);
  assert.equal(endsText("2026-12-13", TODAY), "Ends today");
  assert.equal(endsText("2026-12-14", TODAY), "Ends tomorrow");
  assert.equal(endsText("2026-12-01", TODAY), "Ended");
});

test("yours: saved offers, what you saved, totals, and what's ending soon, kept with your Local data", () => {
  const data = cleanLocalData({ trips: [], saved: [],
    offers: [{ id: "x1", kind: "deal", title: "Tacos", where: "Taco Spot", expires: "2026-12-15", savedAt: "" }, { id: "x2", kind: "coupon", title: "20% off", where: "Shoes", code: "SAVE20", savedAt: "" }, { id: 5, kind: "bad" }],
    used: [{ id: "x1", kind: "deal", title: "Tacos", where: "Taco Spot", saved: 600, date: "2026-12-10" }, { id: "y", kind: "own", title: "", where: "Shoes", saved: 1250, date: "2026-11-02" }, { id: "z", kind: "own", where: "Old", saved: 100, date: "2025-05-01" }] });
  assert.equal(data.offers.length, 2);
  const s = savingsSummary(data.used, TODAY);
  assert.deepEqual([s.total, s.month, s.year, s.count], [1950, 600, 1850, 3]);
  assert.equal(s.top[0].where, "Shoes");
  assert.deepEqual(endingSoon(data.offers, TODAY).map((o) => o.id), ["x1"]);
  assert.deepEqual(cleanLocalData({}).offers, []);
});

test("reports: three hide it until the admin looks; the server checks words, owners and admins", () => {
  assert.equal(AUTO_HIDE_REPORTS, 3);
  assert.equal(cleanReport({ kind: "deal", id: "nope" }), null);
  assert.deepEqual(cleanReport({ kind: "coupon", id: "0F8FAD5B-D9CB-469F-A165-70867728950E" }), { kind: "coupon", id: "0f8fad5b-d9cb-469f-a165-70867728950e", reason: "No reason given" });
  const srv = read("server/local.ts");
  for (const r of ['app.get("/api/local/deals"', 'app.post("/api/local/deals"', 'app.post("/api/local/coupons"', 'app.post("/api/local/coupons/:id/vote"', 'app.post("/api/local/report"', 'app.get("/api/local/moderation"', 'app.post("/api/local/moderation"']) assert.ok(srv.includes(r), r);
  assert.match(srv, /const isAdmin = \(req: any\) => !!req\.user\?\.isAdmin;/);
  assert.match(srv, /if \(!isAdmin\(req\)\) q = q\.eq\("user_id", u\);/, "only the poster or the admin takes one down");
  assert.match(srv, /wordsOk\(out\.deal\.title, out\.deal\.terms, out\.deal\.business\)/);
  assert.match(srv, /ready: false, message: NOT_READY/, "says so plainly before the tables exist");
  const sql = read("migrations/arise_local_deals.sql");
  for (const t of ["local_deals", "local_coupons", "local_coupon_votes", "local_reports"]) assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security;`), t);
});

test("Local in the quiet look, with a Deals tab", () => {
  const app = read("client/src/components/local/LocalApp.tsx");
  // Layout D and A (the owner's pick, Dec 31, 2026): the iOS kit; the Map, Plans and Deals pages keep the quiet look inside it.
  assert.match(app, /<IosPage accent=\{LOCAL_ACCENT\} testId="local-app">/);
  assert.match(app, /<IosTabs value=\{tab\}/);
  assert.match(app, /className="local-app"/);
  assert.match(app, /\{ id: "deals", label: "Deals" \}/);
  assert.match(app, /<LocalDeals where=\{where\}/);
  assert.doesNotMatch(app, /font-black|className="l-tabs"/);
  assert.match(read("client/src/components/local/local.css"), /--l-text: var\(--q-text, #37352f\)/);
  assert.match(read("client/src/components/local/LocalDeals.tsx"), /from "@\/components\/quiet-plugin\/QuietKit"/);
});
