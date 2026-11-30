// Arise Intelligence and money: it gets each month exactly as the Budget screen shows it (the same function,
// shared/moneyPlan.ts budgetScreen), answers for the month asked, says "over-planned" first, every dollar amount it says
// is checked against the data it was given, and it reads the account as it is right now before every message.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { picture, emptyAssistant, ASSISTANT_SYSTEM, type World } from "../shared/lifeAssistant";
import { emptyFamily } from "../shared/familyHub";
import { budgetScreen, editMonth, emptyMoney, type MoneyPlan, type PlanBill } from "../shared/moneyPlan";
import { madeUpAmounts, needsCareful, numbersIn } from "../server/lifeAssistant";

const now = new Date(2026, 10, 29, 20, 0);
const today = "2026-11-29";
const rent: PlanBill = { id: "rent", name: "Rent or mortgage", amount: 2120, dueDay: 1, category: "", autopay: false, paid: [] };
const car: PlanBill = { id: "car", name: "Car Payment", amount: 685, dueDay: 13, category: "", autopay: false, paid: [] };
const job = { id: "job", name: "Job", kind: "paycheck" as const, frequency: "monthly" as const, amount: 3000, days: [1], anchor: "" };
const world = (): World => {
  const family = emptyFamily();
  family.money = { ...emptyMoney(), setUp: true, sources: [job] } as MoneyPlan;
  family.bills = [rent, car] as any;
  family.budget = [{ id: "food", name: "Food", limit: 900 }];
  // December is its own month: a raise to $3,500 there only.
  family.money = editMonth({ money: family.money, bills: family.bills as PlanBill[], budget: family.budget }, "2026-12", (v) => ({ ...v, sources: v.sources.map((s) => ({ ...s, amount: 3500 })) })).money;
  return { tasks: [], lists: [], family, fit: null } as any;
};

test("the AI gets this month and next month exactly as the Budget screen shows them", () => {
  const w = world();
  const p = picture(w, { name: "Jay", now }, emptyAssistant());
  for (const [month, when] of [["2026-11", "this month"], ["2026-12", "next month"]] as const) {
    const screen = budgetScreen({ ...w.family, bills: w.family.bills as PlanBill[] }, month, today);
    assert.ok(p.text.includes(`Money in ${screen.label} (${when}), exactly as their Budget screen shows it:`), when);
    assert.ok(p.text.includes(`- ${screen.headline.label}: $${screen.headline.value}`), `${when} headline`);
  }
  // December uses December's own pay ($3,500), not November's.
  assert.match(p.text, /Money in December 2026 \(next month\)[^]*Coming in \$3500/);
  assert.match(p.text, /Bills \(2, \$2805 in all\): Rent or mortgage \$2120 due 2026-12-01; Car Payment \$685 due 2026-12-13/);
  // Other months are one look away.
  assert.match(p.more.money, /Money in January 2027 \(in 2 months\)/);
  assert.match(p.more.money, /Money in September 2026 \(2 months ago\)/);
});

test("over-planned is said first, in the screen's own words", () => {
  const w = world();
  w.family.budget = [{ id: "food", name: "Food", limit: 5000 }];
  const p = picture(w, { name: "Jay", now }, emptyAssistant());
  const screen = budgetScreen({ ...w.family, bills: w.family.bills as PlanBill[] }, "2026-11", today);
  assert.equal(screen.fourth.label, "Over-planned");
  assert.ok(p.text.includes(`- OVER-PLANNED by $${screen.fourth.value}`));
  assert.match(ASSISTANT_SYSTEM, /If that month is OVER-PLANNED\s+or SHORT, say so first/);
  assert.match(ASSISTANT_SYSTEM, /"December" is its own month/);
});

test("every dollar amount in an answer must be in what the AI was given", () => {
  const known = numbersIn("Left to spend this month: $1,234.50 · Bills $2120 and 685");
  assert.deepEqual(madeUpAmounts("You have $1,234.50 left; rent is $2,120 and the car $685.", known), []);
  assert.deepEqual(madeUpAmounts("You have $3,641 left this month.", known), ["$3,641"]);
  assert.equal(needsCareful("december money budget"), true);
  assert.equal(needsCareful("thats false"), true);
  assert.equal(needsCareful("how many calories do i have left"), true);
  assert.equal(needsCareful("tell me a joke"), false);
  const server = readFileSync("server/lifeAssistant.ts", "utf8");
  assert.match(server, /const unknown = madeUpAmounts\(answer\.reply, known\);/);
  assert.match(server, /max_tokens: opts\?\.careful \? 4000 : 1200/, "careful answers go to the smarter model (needsSmart: 2500+ tokens)");
  assert.match(server, /temperature: 0\.2/);
});

test("before every message: the account as it is this second, in every hub", () => {
  const ui = readFileSync("client/src/components/LifeAssistant.tsx", "utf8");
  assert.match(ui, /if \(syncNow\) \{ await syncNow\(\)\.catch\(\(\) => \{\}\); await new Promise/);
  assert.ok(ui.indexOf("await syncNow()") < ui.indexOf("const pic = picture("), "synced before the picture is made");
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /syncNow=\{sync\.syncNow\}/, "LifeHub and FamilyHub");
  assert.match(readFileSync("client/src/pages/TeacherHub.tsx", "utf8"), /syncNow=\{sync\.syncNow\}/, "WorkHub");
  for (const f of ["client/src/lib/useTodoCloud.ts", "client/src/components/teacher-hub/useHubWorkspace.ts"]) assert.match(readFileSync(f, "utf8"), /syncNow: \(\) => Promise\.race/, f);
  // The Budget screen and the AI use the same function.
  assert.match(readFileSync("client/src/components/family-hub/Money.tsx", "utf8"), /const screen = useMemo\(\(\) => budgetScreen\(/);
});
