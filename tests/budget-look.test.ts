// Budget & bills looks like the rest of the LifeHub (November 2026): the LifeHub's own page header and
// white cards, one quiet summary card instead of a dark banner, sentence-case labels, one segmented
// control for the tabs, and only the class names the hub's looks and night mode know how to recolor.
// Run with: npx tsx --test tests/budget-look.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const money = readFileSync(new URL("../client/src/components/family-hub/Money.tsx", import.meta.url), "utf8");
const main = money.slice(0, money.indexOf("// ───────── Dialogs ─────────"));

// Layout B (the owner's pick, Dec 31, 2026) replaced the LifeHub header look: Apple's large title, tabs under it, then
// the dashboard: left to spend, the debt-free date, upcoming bills and six months of spending.
test("the budget is layout B: a large title with the month, and Budget, Bills, Debts and Spending under it", () => {
  assert.match(main, /<IosLarge title="Budget & bills"/);
  assert.match(main, /const TABS: \[Tab, string\]\[\] = \[\["overview", "Budget"\], \["bills", "Bills"\], \["debts", "Debts"\], \["spending", "Spending"\]\];/);
  assert.doesNotMatch(main, /<h1 /, "no hand-made header of its own");
  for (const id of ["budget-summary", "budget-debt-free", "budget-upcoming", "budget-history"]) assert.match(main, new RegExp(`testId="${id}"`));
  assert.match(main, /payoffPlan\(debts, family\.money\.debtExtra \?\? 0, debtMethod\)/, "the debt-free date is the Debts page's own plan");
  assert.match(main, /monthsBack\(plan, family\.bills as PlanBill\[\], family\.expenses, month\)/, "six real months of spending");
});

test("no dashboard-template decoration: no gradients, glass, sparkles or emoji", () => {
  assert.doesNotMatch(money, /bg-gradient-to|from-\[#1d1838\]|bg-white\/10|ring-white\/15|Sparkles/);
  assert.doesNotMatch(money, /[\u{1F300}-\u{1FAFF}]/u, "no emoji");
});

test("labels are sentence case: the budget's cards carry no shouting eyebrows", () => {
  assert.doesNotMatch(main, /<Panel eyebrow=/);
  assert.doesNotMatch(main, /uppercase/);
});

test("a bill's icon comes from its name", async () => {
  const src = money.slice(money.indexOf("export function billLook"), money.indexOf("/** \"August 2028\""));
  assert.match(src, /rent\|mortgage/); assert.match(src, /electric\|power/); assert.match(src, /netflix\|spotify/);
});
