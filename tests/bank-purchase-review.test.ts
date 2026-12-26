// New purchases (the owner, Dec 11, 2026): "Arise money plugin isn't updating for spending even after I refresh it the
// bank ... everytime I make a purchase I want a notification that I can click on to confirm or deny to merge it and
// apply it to the right spending category - and also to refresh it."
// Run with: npx tsx --test tests/bank-purchase-review.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BANK_REVIEW_FOCUS, confirmCharge, opensBankReview, denyCharge, pendingEntryId, suggestedFor, syncMoney, whereInMoney, type BankTx } from "../shared/bankFeed";
import { emptyFamily, type Family } from "../shared/familyHub";
import { memoryMailStore } from "../server/ariseMail";
import { REFRESH_LOOKS_MS, whenFor, answerReview, feedFor, finishLinks, queueForReview, reviewList, startLink, syncItem, type BankDeps } from "../server/plaidBank";

const NOW = Date.parse("2026-12-11T20:00:00Z");
const ptx = (id: string, o: Record<string, unknown> = {}) => ({ transaction_id: id, account_id: "acc1", amount: 12.5, date: "2026-12-11", name: "STARBUCKS 123", merchant_name: "Starbucks", pending: false, personal_finance_category: { primary: "FOOD_AND_DRINK", detailed: "FOOD_AND_DRINK_COFFEE" }, ...o });
const tx = (o: Partial<BankTx>): BankTx => ({ id: Math.random().toString(36).slice(2), accountId: "acc1", amount: 10, date: "2026-12-11", name: "Thing", merchant: "", category: "GENERAL_MERCHANDISE", detailed: "", pending: false, currency: "USD", ...o });

/** A Plaid that sends what `next` holds on the next /transactions/sync; `refresh` decides /transactions/refresh. */
function bank(refresh: "ok" | "off" = "ok") {
  const calls: string[] = [];
  const sent: { u: number; title: string; body: string; url: string }[] = [];
  const timers: { ms: number; fn: () => void }[] = [];
  const store = memoryMailStore();
  const plaid = { next: [ptx("old1", { date: "2026-12-01" })] as any[], removed: [] as string[] };
  const responses: Record<string, (b: any) => any> = {
    "/item/webhook/update": () => ({}),
    "/link/token/create": () => ({ link_token: "l", hosted_link_url: "https://hosted.plaid.com/link/x" }),
    "/link/token/get": () => ({ link_sessions: [{ finished_at: "2026-12-05T10:00:00Z", results: { item_add_results: [{ public_token: "p", institution: { name: "Chime" } }] } }] }),
    "/item/public_token/exchange": () => ({ access_token: "access-secret", item_id: "item1" }),
    "/accounts/get": () => ({ accounts: [{ account_id: "acc1", name: "Checking", mask: "0000", type: "depository", subtype: "checking", balances: { current: 110, available: 100 } }] }),
    "/accounts/balance/get": () => ({ accounts: [{ account_id: "acc1", name: "Checking", mask: "0000", type: "depository", subtype: "checking", balances: { current: 90, available: 80 } }] }),
    "/transactions/sync": () => { const added = plaid.next; const removed = plaid.removed.map((id) => ({ transaction_id: id })); plaid.next = []; plaid.removed = []; return { added, modified: [], removed, next_cursor: `c${calls.length}`, has_more: false }; },
    "/item/get": () => ({ item: { item_id: "item1" }, status: { transactions: { last_successful_update: "2026-12-11T13:12:00Z", last_failed_update: null } } }),
    "/transactions/refresh": () => { if (refresh === "off") throw Object.assign(new Error("off"), { off: true }); return { request_id: "r" }; },
  };
  const deps: BankDeps = {
    store, key: Buffer.alloc(32, 3), appUrl: "https://arisetodo.com", getSetting: async () => null, saveSetting: async () => undefined, now: () => NOW,
    env: { PLAID_CLIENT_ID: `client${refresh}${Math.random()}`, PLAID_SECRET: "secret123secret123", PLAID_ENV: "sandbox" },
    later: (ms, fn) => { timers.push({ ms, fn }); },
    notify: async (u, m) => { sent.push({ u, ...m }); },
    fetch: (async (url: string, init: any) => {
      const route = new URL(url).pathname; calls.push(route);
      try { return new Response(JSON.stringify(responses[route](JSON.parse(init.body))), { status: 200 }); }
      catch { return new Response(JSON.stringify({ error_type: "INVALID_REQUEST", error_code: "PRODUCT_NOT_ENABLED", error_message: "the requested product is not enabled" }), { status: 400 }); }
    }) as any,
  };
  return { deps, calls, sent, timers, plaid, store };
}
async function connected(refresh: "ok" | "off" = "ok") {
  const b = bank(refresh);
  await startLink(b.deps, 1, {});
  await finishLinks(b.deps, 1);
  b.calls.length = 0;
  b.timers.length = 0;
  return b;
}

test("a refresh tap asks Plaid for the newest purchases, and looks again by itself until they're in", async () => {
  const { deps, calls, timers } = await connected();
  const r = await syncItem(deps, 1, "item1", { live: true });
  assert.equal(calls[0], "/accounts/balance/get");
  assert.ok(calls.includes("/transactions/refresh"), "Plaid is asked to get new purchases from the bank now");
  assert.deepEqual(timers.map((t) => t.ms), REFRESH_LOOKS_MS);
  assert.match(String(r.note), /sending Plaid your newest purchases now/);
  // The hourly check doesn't ask.
  calls.length = 0;
  await syncItem(deps, 1, "item1");
  assert.ok(!calls.includes("/transactions/refresh"));
});

test("without Plaid's on-demand refresh, the tap says when purchases do come, and asks again after 10 minutes", async () => {
  const { deps, calls } = await connected("off");
  const r = await syncItem(deps, 1, "item1", { live: true, tz: "America/Denver" });
  assert.match(String(r.note), /no new purchases yet\. Plaid last got purchases from Chime today at 6:12 AM\./);
  assert.match(String(r.note), /a few times a day/);
  assert.match(String(r.note), /on-demand refresh isn't turned on/);
  calls.length = 0;
  await syncItem(deps, 1, "item1", { live: true });
  assert.ok(!calls.includes("/transactions/refresh"));
  // Turned on in Plaid: the next tap 10 minutes on asks again.
  deps.now = () => NOW + 11 * 60_000;
  calls.length = 0;
  await syncItem(deps, 1, "item1", { live: true });
  assert.ok(calls.includes("/transactions/refresh"));
});

test("each new purchase sends one notification that opens Money's list; history and money in don't", async () => {
  const { deps, sent, plaid } = await connected();
  assert.equal(sent.length, 0, "a new connection's history isn't alerted");
  plaid.next = [ptx("p1", { pending: true, amount: 23.4, merchant_name: "Chipotle" }), ptx("pay", { amount: -900, personal_finance_category: { primary: "INCOME" } }), ptx("move", { amount: 50, personal_finance_category: { primary: "TRANSFER_OUT" } })];
  await syncItem(deps, 1, "item1");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].title, "New purchase: $23.40");
  assert.match(sent[0].body, /Chipotle\. Tap to confirm/);
  assert.equal(sent[0].url, "/#/lifehub?go=money&focus=bank-review");
  // The pending charge posts (with a tip): the same purchase, not a second alert, and the list shows the posted one.
  plaid.removed = ["p1"];
  plaid.next = [ptx("p1-posted", { amount: 27.4, merchant_name: "Chipotle", pending_transaction_id: "p1" })];
  await syncItem(deps, 1, "item1");
  assert.equal(sent.length, 1);
  const list = await reviewList(deps, 1);
  assert.deepEqual(list.items.map((i) => [i.key, i.tx.id, i.tx.amount]), [["p1", "p1-posted", 27.4]]);
  // Two at once: one notification for both.
  plaid.next = [ptx("a"), ptx("b", { amount: 7.5 })];
  await syncItem(deps, 1, "item1");
  assert.equal(sent[1].title, "2 new purchases: $20.00");
});

test("purchase alerts can be turned off; the list still fills", async () => {
  const { deps, sent, plaid, store } = await connected();
  const b: any = await store.getJson("u/1/bank.json");
  b.alerts = false; await store.putJson("u/1/bank.json", b);
  plaid.next = [ptx("n1")];
  await syncItem(deps, 1, "item1");
  assert.equal(sent.length, 0);
  assert.equal((await reviewList(deps, 1)).items.length, 1);
});

test("deny: off the list, and never sent to Money again (nor the posted charge it becomes); confirm: off the list", async () => {
  const { deps, plaid } = await connected();
  plaid.next = [ptx("d1", { pending: true }), ptx("c1")];
  await syncItem(deps, 1, "item1");
  assert.ok((await feedFor(deps, 1, "life")).tx.some((t) => t.id === "d1"), "it counts right away");
  await answerReview(deps, 1, "d1", "deny");
  await answerReview(deps, 1, "c1", "confirm");
  assert.equal((await reviewList(deps, 1)).items.length, 0);
  plaid.removed = ["d1"];
  plaid.next = [ptx("d1-posted", { pending_transaction_id: "d1" })];
  await syncItem(deps, 1, "item1");
  const fed = (await feedFor(deps, 1, "life")).tx.map((t) => t.id);
  assert.ok(!fed.includes("d1") && !fed.includes("d1-posted"));
  assert.ok(fed.includes("c1"));
});

test("only recent purchases are queued, each once", () => {
  const b = { review: [] as { key: string; at: string }[], noticed: [] as string[], denied: ["no"] };
  const out = queueForReview(b, [tx({ id: "x" }), tx({ id: "old", date: "2026-11-20" }), tx({ id: "no" }), tx({ id: "in", amount: -5 })], NOW);
  assert.deepEqual(out.map((t) => t.id), ["x"]);
  assert.deepEqual(queueForReview(b, [tx({ id: "x" })], NOW), []);
});

function money(): Family {
  const f = emptyFamily();
  return { ...f, money: { ...f.money, setUp: true } };
}

test("confirm moves the charge to the category picked and the bank's syncing leaves it there, also when it posts", () => {
  const pending = tx({ id: "p9", pending: true, amount: 30, category: "FOOD_AND_DRINK", detailed: "FOOD_AND_DRINK_RESTAURANT", merchant: "Chipotle" });
  let f = syncMoney(money(), { tx: [pending], pendingIds: ["p9"] }, "2026-12-11").family;
  assert.equal(whereInMoney(f, pending), "b-food");
  assert.equal(suggestedFor(f, pending), "b-food");
  assert.equal(confirmCharge(f, pending, "b-food"), f, "already there: nothing changes");
  f = confirmCharge(f, pending, "b-shopping");
  assert.equal(whereInMoney(f, pending), "b-shopping");
  const spent = () => f.expenses.filter((e) => e.id.startsWith("bank-")).reduce((s, e) => s + e.amount, 0);
  assert.equal(spent(), 30);
  f = syncMoney(f, { tx: [pending], pendingIds: ["p9"] }, "2026-12-11").family;
  assert.equal(spent(), 30, "not added again");
  const posted = tx({ id: "p9-posted", pendingId: "p9", amount: 30, category: "FOOD_AND_DRINK", detailed: "FOOD_AND_DRINK_RESTAURANT", merchant: "Chipotle" });
  f = syncMoney(f, { tx: [posted], pendingIds: [] }, "2026-12-12").family;
  assert.equal(spent(), 30, "the posted charge isn't counted on top");
  assert.equal(whereInMoney(f, posted), "b-shopping");
});

test("confirm before the charge is in Money adds it where it was put; deny takes it out", () => {
  const t = tx({ id: "q1", amount: 18, category: "TRANSPORTATION", detailed: "TRANSPORTATION_TAXIS_AND_RIDE_SHARES", merchant: "Uber" });
  let f = money();
  const to = suggestedFor(f, t);
  assert.equal(to, "b-bank-transport", "a new category, suggested like the bank sync would");
  f = confirmCharge(f, t, to);
  assert.ok(f.budget.some((b) => b.id === "b-bank-transport"), "the new category is added");
  assert.equal(whereInMoney(f, t), "b-bank-transport");
  f = syncMoney(f, { tx: [t], pendingIds: [] }, "2026-12-11").family;
  assert.equal(f.expenses.filter((e) => e.id.startsWith("bank-")).length, 1);
  f = denyCharge(f, t);
  assert.equal(whereInMoney(f, t), null);
  assert.equal(f.expenses.filter((e) => e.id.startsWith("bank-")).length, 0);
  const p = tx({ id: "r1", pending: true });
  const g = syncMoney(money(), { tx: [p], pendingIds: ["r1"] }, "2026-12-11").family;
  assert.ok(g.expenses.some((e) => e.id === pendingEntryId("r1")));
  assert.equal(denyCharge(g, p).expenses.some((e) => e.id === pendingEntryId("r1")), false);
});

test("the app: Money's list to confirm or deny (where the notification opens), a refresh, a notice on the web, and the feed waits for the hub", () => {
  const card = readFileSync("client/src/components/bank/BankReview.tsx", "utf8");
  assert.match(card, /focus="bank-review"/);
  assert.match(card, /confirmCharge\(f, t, to\)/);
  assert.match(card, /denyCharge\(f, t\)/);
  assert.match(card, /Check for new purchases/);
  assert.match(readFileSync("client/src/components/family-hub/Money.tsx", "utf8"), /<BankReview family=\{family\}/);
  const hub = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  assert.match(hub, /<BankReviewBanner hidden=\{bankReview\} open=\{\(\) => setBankReview\(true\)\}/);
  assert.match(readFileSync("client/src/lib/bankBridge.tsx", "utf8"), /if \(!token \|\| !ready\) return;/);
  const server = readFileSync("server/plaidBank.ts", "utf8");
  assert.match(server, /app\.get\("\/api\/bank\/review"/);
  assert.match(server, /app\.post\("\/api\/bank\/review\/:key"/);
  assert.match(readFileSync("server/routes.ts", "utf8"), /notify: \(u, m\) => notifyUser\(u, m\)/);
});

test("tapping a purchase notification or the hub notice opens the confirm or deny pop-up, on any Money tab", () => {
  // The link the server sends is the one the app opens the pop-up for, and nothing else opens it.
  const q = new URLSearchParams("/#/lifehub?go=money&focus=bank-review".split("?")[1]);
  assert.equal(opensBankReview(q.get("go"), q.get("focus")), true);
  assert.equal(opensBankReview("money", "bill:abc"), false);
  assert.equal(opensBankReview("money", null), false);
  assert.equal(opensBankReview("chores", BANK_REVIEW_FOCUS), false);
  const hub = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  // In the "?go=" handler, after the section opens; and the pop-up is drawn by the hub itself, not inside Money
  // (money is a page of the Money bundle, so its panel isn't there on the Arise Bank tab).
  const handler = hub.slice(hub.indexOf("const params = new URLSearchParams(hash.slice(q + 1));"), hub.indexOf("// A premium plugin (Potty Training's timer"));
  assert.match(handler, /if \(opensBankReview\(go, focus\)\) setBankReview\(true\);/);
  assert.match(hub, /\{user && bankReview && <BankReviewSheet family=\{family\} setFamily=\{setFamily\} say=\{setMessage\} onClose=\{\(\) => setBankReview\(false\)\} \/>\}/);
  const card = readFileSync("client/src/components/bank/BankReview.tsx", "utf8");
  const sheet = card.slice(card.indexOf("export function BankReviewSheet"), card.indexOf("const SEEN = "));
  assert.match(sheet, /<Modal title=\{title\} eyebrow="From your bank" onClose=\{onClose\}>/);
  assert.match(sheet, /<ReviewItems family=\{family\}/);
  assert.match(sheet, /useEffect\(\(\) => \{ void load\(\); \}, \[load\]\)/);
  // The Money page's panel and the pop-up share one list, so Confirm and Deny do the same in both.
  assert.match(card.slice(card.indexOf("export default function BankReview("), card.indexOf("export function BankReviewSheet")), /<ReviewItems family=\{family\}/);
  assert.match(readFileSync("server/plaidBank.ts", "utf8"), /\?go=money&focus=\$\{BANK_REVIEW_FOCUS\}`/);
});

test("when Plaid last got purchases, in the person's own time", () => {
  assert.equal(whenFor("2026-12-11T13:12:00Z", NOW, "America/Denver"), "today at 6:12 AM");
  assert.equal(whenFor("2026-12-10T23:40:00Z", NOW, "America/Denver"), "yesterday at 4:40 PM");
  assert.equal(whenFor("2026-12-09T15:05:00Z", NOW, "America/Denver"), "on Dec 9 at 8:05 AM");
  assert.match(whenFor("2026-12-11T13:12:00Z", NOW, "Not/AZone"), /at/);
  assert.match(readFileSync("client/src/components/bank/BankApp.tsx", "utf8"), /JSON\.stringify\(\{ tz: timeZone\(\) \}\)/);
});

test("each purchase stacks: name, date and amount on top, category and buttons below, so nothing overlaps", () => {
  const card = readFileSync("client/src/components/bank/BankReview.tsx", "utf8");
  const list = card.slice(card.indexOf("function ReviewItems"), card.indexOf("function useCheck"));
  assert.match(list, /<li key=\{key\} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0" data-testid="bank-review-item">/);
  assert.doesNotMatch(list, /sm:flex-row/);
  assert.match(list, /\{tx\.merchant \|\| tx\.name \|\| "Purchase"\}/);
  assert.match(list, /shrink-0 whitespace-nowrap text-right[^"]*" data-testid="bank-review-amount"/);
});
