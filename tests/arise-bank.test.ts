import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { feedBudget, findSubscriptions, isSpending, merchantKey, monthly, isBill, type BankTx } from "../shared/bankFeed";
import { emptyFamily } from "../shared/familyHub";
import { memoryMailStore } from "../server/ariseMail";
import { feedFor, finishLinks, startLink, syncItem, type BankDeps } from "../server/plaidBank";

const tx = (o: Partial<BankTx>): BankTx => ({ id: Math.random().toString(36).slice(2), accountId: "acc1", amount: 10, date: "2026-11-01", name: "Thing", merchant: "", category: "GENERAL_MERCHANDISE", detailed: "", pending: false, currency: "USD", ...o });

test("what counts as spending: no transfers, card payments, pay, rent or pending charges", () => {
  assert.equal(isSpending(tx({})), true);
  assert.equal(isSpending(tx({ amount: -50 })), false, "money in");
  assert.equal(isSpending(tx({ pending: true })), false);
  for (const c of ["TRANSFER_OUT", "LOAN_PAYMENTS", "INCOME", "RENT_AND_UTILITIES"]) assert.equal(isSpending(tx({ category: c })), false, c);
});

test("Budget & bills gets each bank charge once, in a category it already has or a new one", () => {
  const f = emptyFamily();
  const a = tx({ id: "g1", amount: 84.12, detailed: "FOOD_AND_DRINK_GROCERIES", category: "FOOD_AND_DRINK", merchant: "Kroger" });
  const b = tx({ id: "d1", amount: 22, category: "FOOD_AND_DRINK", detailed: "FOOD_AND_DRINK_RESTAURANT", merchant: "Chipotle" });
  const c = tx({ id: "s1", amount: 40, category: "GENERAL_MERCHANDISE", merchant: "Target" });
  const t = tx({ id: "t1", amount: 500, category: "TRANSFER_OUT" });
  const r = feedBudget(f, [a, b, c, t]);
  assert.deepEqual(r.added, ["g1", "d1", "s1"]);
  const byId = Object.fromEntries(r.family.expenses.map((e) => [e.id, e]));
  // Groceries and eating out both go in Food; Shopping is one of the starting categories (Dec 7, 2026).
  assert.equal(byId["bank-g1"].categoryId, "b-food");
  assert.equal(byId["bank-d1"].categoryId, "b-food");
  assert.equal(byId["bank-s1"].categoryId, "b-shopping");
  assert.equal(byId["bank-g1"].note, "Kroger");
  const again = feedBudget(r.family, [a, b]);
  assert.equal(again.family, r.family, "nothing twice");
});

test("Food and Gas fill in from the bank; a budget with Groceries or Gas & transport keeps using those", () => {
  const f = emptyFamily();
  assert.deepEqual(f.budget.slice(0, 2).map((b) => b.name), ["Food", "Gas"]);
  const gas = tx({ id: "gas1", amount: 45, category: "TRANSPORTATION", detailed: "TRANSPORTATION_GAS", merchant: "Shell" });
  const uber = tx({ id: "u1", amount: 18, category: "TRANSPORTATION", detailed: "TRANSPORTATION_TAXIS_AND_RIDE_SHARES", merchant: "Uber" });
  const r = feedBudget(f, [gas, uber]);
  const byId = Object.fromEntries(r.family.expenses.map((e) => [e.id, e]));
  assert.equal(byId["bank-gas1"].categoryId, "b-gas");
  assert.equal(byId["bank-u1"].categoryId, "b-bank-transport");
  const older = { ...f, budget: [{ id: "g", name: "Groceries", limit: 0 }, { id: "e", name: "Eating out", limit: 0 }, { id: "t", name: "Gas & transport", limit: 0 }] };
  const o = feedBudget(older, [gas, uber, tx({ id: "k", amount: 9, detailed: "FOOD_AND_DRINK_GROCERIES", category: "FOOD_AND_DRINK" }), tx({ id: "c", amount: 9, detailed: "FOOD_AND_DRINK_COFFEE", category: "FOOD_AND_DRINK" })]);
  assert.deepEqual(o.family.expenses.map((e) => e.categoryId).sort(), ["e", "g", "t", "t"]);
});

test("subscriptions: repeating charges of about the same amount, not groceries; stopped ones drop off", () => {
  const months = ["2026-08-14", "2026-09-14", "2026-10-14", "2026-11-14"];
  const list = [
    ...months.map((d) => tx({ date: d, amount: 15.49, merchant: "Netflix", name: "NETFLIX.COM 866-579", category: "ENTERTAINMENT" })),
    ...months.map((d) => tx({ date: d, amount: 80 + Math.random() * 40, merchant: "Kroger", detailed: "FOOD_AND_DRINK_GROCERIES", category: "FOOD_AND_DRINK" })),
    ...["2026-03-02", "2026-04-02", "2026-05-02"].map((d) => tx({ date: d, amount: 9.99, merchant: "Old Gym", category: "PERSONAL_CARE" })),
    tx({ date: "2025-12-01", amount: 99, merchant: "Amazon Prime", category: "GENERAL_SERVICES" }), tx({ date: "2026-11-30", amount: 99, merchant: "Amazon Prime", category: "GENERAL_SERVICES" }),
    ...["2026-11-01", "2026-11-03", "2026-11-20"].map((d) => tx({ date: d, amount: 30, merchant: "Shell", category: "TRANSPORTATION" })),
  ];
  const subs = findSubscriptions(list, "2026-12-05");
  assert.deepEqual(subs.map((s) => s.name).sort(), ["Amazon Prime", "Netflix"]);
  const n = subs.find((s) => s.name === "Netflix")!;
  assert.equal(n.frequency, "monthly");
  assert.equal(n.next, "2026-12-14");
  assert.equal(n.dueDay, 14);
  assert.equal(Math.round(monthly(subs.find((s) => s.name === "Amazon Prime")!) * 100) / 100, 8.25);
  assert.equal(merchantKey({ merchant: "", name: "NETFLIX.COM 866-579-7172 CA" }), "netflix");
  assert.equal(isBill(n, [{ name: "Netflix" }]), true);
});

function plaidDeps() {
  const calls: string[] = [];
  const store = memoryMailStore();
  let synced = false;
  const responses: Record<string, (b: any) => any> = {
    "/item/webhook/update": () => ({}),
    "/link/token/create": (b) => ({ link_token: "link-sandbox-1", hosted_link_url: `https://hosted.plaid.com/link/x?redirect=${encodeURIComponent(b.hosted_link?.completion_redirect_uri || "")}` }),
    "/link/token/get": () => ({ link_sessions: [{ finished_at: "2026-12-05T10:00:00Z", results: { item_add_results: [{ public_token: "public-1", institution: { name: "First Platypus Bank" } }] } }] }),
    "/item/public_token/exchange": () => ({ access_token: "access-sandbox-secret", item_id: "item1" }),
    "/accounts/get": () => ({ accounts: [{ account_id: "acc1", name: "Plaid Checking", mask: "0000", type: "depository", subtype: "checking", balances: { current: 110, available: 100, iso_currency_code: "USD" } }, { account_id: "acc2", name: "Plaid Credit Card", mask: "3333", type: "credit", subtype: "credit card", balances: { current: 410, limit: 2000 } }] }),
    "/transactions/sync": () => { const first = !synced; synced = true; return first ? { added: [
      { transaction_id: "t1", account_id: "acc1", amount: 12.5, date: "2026-12-01", name: "Starbucks", merchant_name: "Starbucks", pending: false, personal_finance_category: { primary: "FOOD_AND_DRINK", detailed: "FOOD_AND_DRINK_COFFEE" } },
      { transaction_id: "t2", account_id: "acc1", amount: -1500, date: "2026-12-01", name: "Payroll", pending: false, personal_finance_category: { primary: "INCOME" } },
    ], modified: [], removed: [], next_cursor: "c1", has_more: false } : { added: [], modified: [], removed: [{ transaction_id: "t1" }], next_cursor: "c2", has_more: false }; },
  };
  const deps: BankDeps = {
    store, key: Buffer.alloc(32, 3), appUrl: "https://arisetodo.com", getSetting: async () => null, saveSetting: async () => undefined, now: () => Date.parse("2026-12-05T12:00:00Z"),
    env: { PLAID_CLIENT_ID: "abc123abc123", PLAID_SECRET: "secret123secret123", PLAID_ENV: "sandbox" },
    fetch: (async (url: string, init: any) => { const route = new URL(url).pathname; calls.push(route); const body = JSON.parse(init.body); assert.equal(init.headers["PLAID-SECRET"], "secret123secret123"); return new Response(JSON.stringify(responses[route](body)), { status: 200 }); }) as any,
  };
  return { deps, calls, store };
}

test("connecting a bank: Plaid's hosted page, then the connection is picked up, balances and transactions come in, tokens kept encrypted", async () => {
  const { deps, calls, store } = plaidDeps();
  const { url } = await startLink(deps, 1, {});
  assert.match(url, /^https:\/\/hosted\.plaid\.com/);
  assert.match(decodeURIComponent(url), /arisetodo\.com\/bank-done\.html/, "on the web, Plaid sends people to the page that says to close it");
  assert.ok(!decodeURIComponent((await startLink(deps, 1, { app: true })).url).includes("bank-done"), "the iPhone app: no page to send them to");
  assert.equal((await finishLinks(deps, 1)).added, 1);
  const bank: any = await store.getJson("u/1/bank.json");
  assert.equal(bank.items[0].institution, "First Platypus Bank");
  assert.equal(bank.items[0].accounts.length, 2);
  assert.ok(!JSON.stringify(bank).includes("access-sandbox-secret"), "the access token is never kept as plain text");
  assert.deepEqual(bank.tx.map((t: any) => t.id).sort(), ["t1", "t2"]);
  // The Money feed: charges and pay (not moves between your own accounts), with the checking balance, only for hubs that have it on (LifeHub to start).
  const fed = await feedFor(deps, 1, "life");
  assert.deepEqual(fed.tx.map((t) => t.id).sort(), ["t1", "t2"]);
  assert.deepEqual(fed.cash, [{ id: "acc1", name: "Plaid Checking", mask: "0000", institution: "First Platypus Bank", amount: 100 }], "checking and savings only, the available balance");
  const off = await feedFor(deps, 1, "family");
  assert.equal(off.on, false);
  assert.equal(off.connected, true, "off for FamilyHub, but it says a bank is connected");
  assert.deepEqual(off.feedHubs, ["life"], "and which hubs it fills, so a hub Money moved to can take over");
  assert.deepEqual(off.cash, fed.cash, "the balances go to every hub, so Money in is never an old copy (Dec 14, 2026)");
  // A transaction the bank removes goes.
  await syncItem(deps, 1, "item1");
  assert.deepEqual(((await store.getJson("u/1/bank.json")) as any).tx.map((t: any) => t.id), ["t2"]);
  assert.ok(calls.includes("/link/token/create") && calls.includes("/transactions/sync"));
});

test("Arise Bank is a page of the Money plugin (no separate store plugin), with Plaid's page opened outside the app", async () => {
  const { officeAppPlugin } = await import("../shared/pluginStore");
  const { bundleOf, bundleMembers, parentOf } = await import("../shared/appBundles");
  for (const hub of ["work", "life"] as const) assert.equal(officeAppPlugin(hub, `${hub}-bank`), undefined);
  assert.equal(parentOf("arise-bank"), "moneyhub");
  assert.ok(bundleMembers(bundleOf("moneyhub")!).includes("arise-bank"));
  assert.match(readFileSync("client/src/pages/ProApps.tsx", "utf8"), /id === "bank"/);
  const app = readFileSync("client/src/components/bank/BankApp.tsx", "utf8");
  assert.match(app, /openOutside\(url\)/);
  assert.doesNotMatch(app, /cdn\.plaid\.com|link-initialize/, "no Plaid script loaded into the app (no remote code)");
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /useBankFeed\(space, token, setFamily, sync\.loaded && !sync\.recovery, !!data\.family\.sections\.money\)/);
});

// Refresh asks the bank for today's balances; the hourly check keeps Plaid's saved ones. A card below zero is a
// credit, not money owed (Dec 5, 2026).
test("a refresh tap gets live balances, and a card below zero shows as a credit", async () => {
  const { deps, calls, store } = plaidDeps();
  await startLink(deps, 1, {}); await finishLinks(deps, 1);
  calls.length = 0;
  await syncItem(deps, 1, "item1");
  assert.ok(!calls.includes("/accounts/balance/get"), "the background check doesn't ask the bank live");
  calls.length = 0;
  assert.ok((await syncItem(deps, 1, "item1", { live: true })).note, "no live balance here, and it says so");
  assert.equal(calls[0], "/accounts/balance/get");
  assert.ok(calls.includes("/accounts/get"), "if the live check fails, Plaid's saved balances still come in");
  assert.equal(((await store.getJson("u/1/bank.json")) as any).items[0].accounts.length, 2);
  const ui = readFileSync("client/src/components/bank/BankApp.tsx", "utf8");
  assert.match(ui, /Math\.max\(0, a\.current \?\? 0\)/);
  assert.match(ui, /\(a\.current \?\? 0\) < 0 \? "credit"/);
  assert.match(readFileSync("server/plaidBank.ts", "utf8"), /syncItem\(deps, u, String\(req\.params\.id\), \{ live: true, tz \}\)/);
});

// Refresh said "Up to date" while the balance stayed old (the owner, Dec 5, 2026): when the live balance can't be had,
// the old one still shows and the app says why.
test("a refresh that can't get a live balance says so", async () => {
  const { deps } = plaidDeps();
  await startLink(deps, 1, {}); await finishLinks(deps, 1);
  const r = await syncItem(deps, 1, "item1", { live: true });
  assert.match(String(r.note), /balance Plaid last saved/);
  assert.match(readFileSync("client/src/components/bank/BankApp.tsx", "utf8"), /say\(notes\.find\(Boolean\) \|\| "Up to date"\)/);
});

// A new Chime connection showed no charges (the owner, Dec 6, 2026): Plaid sends a new bank's history over minutes to
// hours, and the app asked only once. Now Plaid's webhook says when it's ready, the server checks again on its own
// until it is, and the app says it's still coming.
test("a new bank still sending its history: checked again by itself, Plaid's webhook set, and the app says so", async () => {
  const { deps, calls, store } = plaidDeps();
  const timers: { ms: number; fn: () => void }[] = [];
  deps.later = (ms, fn) => { timers.push({ ms, fn }); };
  let ready = false;
  const realFetch = deps.fetch!;
  deps.fetch = (async (url: string, init: any) => {
    const route = new URL(url).pathname;
    if (route === "/link/token/create") assert.equal(JSON.parse(init.body).webhook, "https://arisetodo.com/api/bank/webhook");
    if (route === "/transactions/sync" && !ready) { calls.push(route); return new Response(JSON.stringify({ added: [], modified: [], removed: [], next_cursor: "", has_more: false, transactions_update_status: "NOT_READY" })); }
    return realFetch(url, init);
  }) as any;
  await startLink(deps, 1, {});
  await finishLinks(deps, 1);
  let bank: any = await store.getJson("u/1/bank.json");
  assert.equal(bank.items[0].pulling, true);
  assert.equal(bank.tx.length, 0);
  assert.match(String((await syncItem(deps, 1, "item1")).note), /still sending your transactions/);
  assert.equal(timers[0].ms, 60_000, "checked again a minute later");
  ready = true;
  timers[0].fn();
  await new Promise((r) => setTimeout(r, 20));
  bank = await store.getJson("u/1/bank.json");
  assert.equal(bank.items[0].pulling, undefined);
  assert.deepEqual(bank.tx.map((t: any) => t.id).sort(), ["t1", "t2"]);
  assert.ok(!calls.includes("/item/webhook/update"), "a new connection already has the webhook");
  // A connection from before gets the webhook on its next check.
  delete bank.items[0].hook; await store.putJson("u/1/bank.json", bank);
  await syncItem(deps, 1, "item1");
  assert.ok(calls.includes("/item/webhook/update"));
  assert.equal(((await store.getJson("u/1/bank.json")) as any).items[0].hook, true);
  const server = readFileSync("server/plaidBank.ts", "utf8");
  assert.match(server, /app\.post\("\/api\/bank\/webhook"/);
  assert.match(server, /i\.pulling \? 120e3 : 3600e3/);
  const ui = readFileSync("client/src/components/bank/BankApp.tsx", "utf8");
  assert.match(ui, /data-testid="bank-pulling"/);
  assert.match(ui, /window\.setInterval\(/);
});

test("Money is one plugin with Budget & bills and Arise Bank, asks for pay and bills first, in the new look with pages", () => {
  const bundles = readFileSync("shared/appBundles.ts", "utf8");
  assert.match(bundles, /fixed: \["money", "arise-bank"\]/);
  const money = readFileSync("client/src/components/family-hub/Money.tsx", "utf8");
  assert.match(money, /arise-budget-setup-later/);
  assert.match(money, /askOften \? every : false/, "a one-off cost can be made recurring");
  const app = readFileSync("client/src/components/family-hub/BundleApp.tsx", "utf8");
  assert.match(app, /ModalPageCtx\.Provider/);
  assert.match(readFileSync("client/src/components/family-hub/ui.tsx", "utf8"), /createPortal\(<section aria-label=\{title\} className="modal-page/);
});

test("Money in is always the Bank app's own balance, in every hub, never an old copy (Dec 14, 2026)", async () => {
  const { cashBalances, cashName, syncCash } = await import("../shared/bankFeed");
  const items = [{ institution: "Chime", reconnect: false, accounts: [
    { id: "a1", type: "depository", name: "Chime account", mask: "4304", available: 1138.83, current: 3669.21 },
    { id: "c1", type: "credit", name: "Credit Builder", mask: "1111", available: 50, current: 20 },
  ] }];
  const cash = cashBalances(items);
  assert.deepEqual(cash.map((c) => c.amount), [1138.83], "the available balance, the one the Bank app shows");
  assert.equal(cashName(cash[0]), "Chime account ••4304", "not Chime Chime account");
  assert.equal(cashName({ ...cash[0], name: "Checking" }), "Chime Checking ••4304");
  // An old copy ($3,669.21) is replaced with the bank's number, and only one row is left for that account.
  const fam: any = { money: { onHand: [{ id: "bank-cash-a1-2026-12", name: "Chime Chime account ••4304", amount: 3669.21, month: "2026-12", bank: true },
    { id: "m1", name: "Cash in my wallet", amount: 40 }], incomeLog: [] } };
  const next = syncCash(fam, cash, "2026-12-14");
  assert.deepEqual(next.money.onHand.filter((o: any) => o.bank).map((o: any) => [o.name, o.amount]), [["Chime account ••4304", 1138.83]]);
  assert.ok(next.money.onHand.some((o: any) => o.id === "m1"), "money you typed in yourself stays");
  assert.deepEqual(syncCash(fam, [], "2026-12-14").money.onHand.filter((o: any) => o.bank), [], "no bank connected: no bank balance left behind");
  const src = readFileSync(new URL("../server/plaidBank.ts", import.meta.url), "utf8");
  assert.match(src, /if \(!bank\.items\.length \|\| !bank\.feedHubs\.includes\(hub\)\) return \{ on: false, tx: \[\], cash, /, "a hub the bank doesn't fill with charges still gets the balances");
  const bridge = readFileSync(new URL("../client/src/lib/bankBridge.tsx", import.meta.url), "utf8");
  assert.match(bridge, /if \(!j\.on\) \{ if \(Array\.isArray\(j\.cash\)\) \{ const cash = j\.cash; setFamily\(\(f\) => syncCash\(f, cash, today\)\); \} return; \}/);
  assert.match(readFileSync(new URL("../client/src/components/bank/BankApp.tsx", import.meta.url), "utf8"), /cashAmount\(a\)/, "the Bank app uses the same number");
});
