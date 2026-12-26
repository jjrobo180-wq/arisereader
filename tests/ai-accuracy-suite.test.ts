// Arise Intelligence accuracy suite: sample data with known answers, checked on every build. If any number, date or
// status the assistant is given (or shows on a fact card) goes wrong, this fails CI.
//   • what's due tomorrow (and the day it falls on)
//   • whether rent is paid
//   • how many calories are left today
//   • December's budget, as its own month
// For each: the picture the AI reads says it right, the fact card under the answer says it right, the fact check
// accepts the right answer and catches a wrong one.
import test from "node:test";
import assert from "node:assert/strict";
import { picture, emptyAssistant, factCards, readAnswer, cleanShow, dayLabel, ASSISTANT_SYSTEM, type World, type ATask } from "../shared/lifeAssistant";
import { emptyFamily } from "../shared/familyHub";
import { emptyFit } from "../shared/fit";
import { budgetScreen, editMonth, emptyMoney, type MoneyPlan, type PlanBill } from "../shared/moneyPlan";
import { knownFacts, madeUpFacts } from "../server/factCheck";
import { needsCareful, sourceOf, withSource } from "../server/lifeAssistant";

const now = new Date(2026, 10, 29, 20, 0); // Sunday, Nov 29, 2026, 8 pm
const today = "2026-11-29";
const task = (p: Partial<ATask>): ATask => ({ id: "a", title: "T", notes: "", listId: "", due: "", time: "", priority: "normal", repeat: "none", done: false, createdAt: "", assignee: "", ...p });

function world(): World {
  const family = emptyFamily();
  const rent: PlanBill = { id: "rent", name: "Rent", amount: 1800, dueDay: 1, category: "", autopay: false, paid: ["2026-11"] };
  const phone: PlanBill = { id: "phone", name: "Phone", amount: 85, dueDay: 3, category: "", autopay: true, paid: [] };
  const job = { id: "job", name: "Job", kind: "paycheck" as const, frequency: "monthly" as const, amount: 4000, days: [1], anchor: "" };
  family.money = { ...emptyMoney(), setUp: true, sources: [job] } as MoneyPlan;
  family.bills = [rent, phone] as any;
  family.budget = [{ id: "food", name: "Groceries", limit: 600 }];
  family.expenses = [{ id: "x1", categoryId: "food", amount: 212.4, date: "2026-11-20", note: "Costco" }];
  // December is its own month: a $500 bonus there only.
  family.money = editMonth({ money: family.money, bills: family.bills as PlanBill[], budget: family.budget }, "2026-12", (v) => ({ ...v, sources: v.sources.map((s) => ({ ...s, amount: 4500 })) })).money;
  family.events = [{ id: "dent", title: "Dentist", date: "2026-11-30", time: "09:15", endTime: "10:00", location: "Main St", notes: "", repeat: "none", color: "", reminder: "" } as any];
  const tasks = [
    task({ id: "water", title: "Pay the water bill", due: "2026-11-30", time: "17:00" }),
    task({ id: "late", title: "Return library books", due: "2026-11-25" }),
    task({ id: "done", title: "Call mom", due: "2026-11-29", done: true, completedAt: "2026-11-29T10:00:00" }),
  ];
  const fit = emptyFit();
  fit.profile = { ...fit.profile, kcalGoal: 2000 };
  fit.foods = [
    { id: "f1", date: today, meal: "breakfast", name: "Oatmeal", kcal: 350, p: 12, c: 60, f: 6, servings: 1 },
    { id: "f2", date: today, meal: "lunch", name: "Chicken wrap", kcal: 550, p: 38, c: 45, f: 18, servings: 2 },
  ];
  return { tasks, lists: [], family, fit };
}
const pic = () => picture(world(), { name: "Jay", now }, emptyAssistant());
const refFor = (p: ReturnType<typeof pic>, kind: string, id: string) => Object.entries(p.refs).find(([, r]) => r.kind === kind && r.id === id)?.[0] ?? "";
const billRef = (p: ReturnType<typeof pic>, id: string) => Object.entries(p.refs).find(([, r]) => r.kind === "item" && r.key === "bills" && r.id === id)?.[0] ?? "";

test("due tomorrow: the picture, the card and the fact check all say Monday, Nov 30 at 5 pm", () => {
  const p = pic();
  assert.match(p.text, /due tomorrow 1\b/);
  assert.match(p.text, /Pay the water bill · due 2026-11-30 17:00/);
  const t = refFor(p, "task", "water");
  const [card] = factCards([t], p.refs, world(), today);
  assert.equal(card.title, "Pay the water bill");
  assert.equal(card.lines[0], "Due Tomorrow at 5:00 PM");
  assert.deepEqual(card.open, ["tasks"]);
  const late = factCards([refFor(p, "task", "late")], p.refs, world(), today)[0];
  assert.equal(late.tone, "bad");
  assert.match(late.lines[0], /^Overdue · was due Wed, Nov 25$/);
  const known = knownFacts(p.text, today);
  assert.deepEqual(madeUpFacts("Pay the water bill is due tomorrow, Nov 30 at 5 PM.", known), []);
  // The coming week can always be named; a date past it that's nowhere in their data is caught.
  assert.deepEqual(madeUpFacts("Pay the water bill is due Dec 18 at 5 PM.", known), ["Dec 18"]);
  assert.deepEqual(madeUpFacts("It's due tomorrow at 6 PM.", known), ["6 PM"]);
  assert.equal(dayLabel("2026-12-03", today), "Thu, Dec 3");
});

test("rent: paid this month, on the picture and on its card; the phone bill is late", () => {
  const p = pic();
  assert.match(p.text, /Money in November 2026 \(this month\)[^]*Rent \$1800 PAID/);
  const rent = factCards([billRef(p, "rent")], p.refs, world(), today)[0];
  assert.ok(rent, "the rent card is built");
  assert.equal(rent.title, "Rent");
  assert.equal(rent.lines[1], "Paid");
  assert.equal(rent.tone, "ok");
  const phone = factCards([billRef(p, "phone")], p.refs, world(), today)[0];
  // Due Nov 3 and not marked paid: late, as the Budget screen says (the same billStatus).
  assert.equal(phone.lines[1], "Late");
  assert.equal(phone.tone, "bad");
  assert.equal(phone.lines[0], "$85 · due Tue, Nov 3");
  assert.ok(phone.lines.includes("Autopay"));
});

test("calories left: 2,000 goal, 1,450 eaten, 550 left, everywhere", () => {
  const p = pic();
  assert.match(p.text, /Food today: 1450 of 2000 kcal, so 550 kcal left/);
  const card = factCards(["food:today"], p.refs, world(), today)[0];
  assert.deepEqual(card.lines.slice(0, 2), ["1,450 of 2,000 kcal", "550 kcal left"]);
  const known = knownFacts(p.text, today);
  assert.equal(known.numbers.has("550.00"), true);
  assert.deepEqual(madeUpFacts("You have 550 calories left today.", known), []);
});

test("December's budget is December's own (with its bonus), on the picture and the card, and a wrong amount is caught", () => {
  const w = world();
  const p = pic();
  const dec = budgetScreen({ ...w.family, bills: w.family.bills as PlanBill[] }, "2026-12", today);
  const nov = budgetScreen({ ...w.family, bills: w.family.bills as PlanBill[] }, "2026-11", today);
  assert.notEqual(dec.headline.value, nov.headline.value, "December isn't November");
  assert.ok(p.text.includes(`Money in December 2026 (next month), exactly as their Budget screen shows it:\n- ${dec.headline.label}: $${dec.headline.value}`));
  assert.match(p.text, /Money in December 2026 \(next month\)[^]*Coming in \$4500/);
  const card = factCards(["money:2026-12"], p.refs, w, today)[0];
  assert.equal(card.title, "Money in December 2026");
  assert.equal(card.lines[0], `${dec.headline.label}: $${Math.round(dec.headline.value).toLocaleString("en-US")}`.replace(/\$-/, "$"));
  const known = knownFacts(p.text, today);
  assert.deepEqual(madeUpFacts(`In December you'll have $${dec.headline.value} ${dec.headline.label.toLowerCase()}.`, known), []);
  assert.deepEqual(madeUpFacts(`In December you'll have $${dec.headline.value + 137} left.`, known), [`$${dec.headline.value + 137}`]);
  // The groceries budget card: $212.40 of $600 this month.
  const cat = Object.entries(p.refs).find(([, r]) => r.kind === "item" && r.key === "budget")?.[0];
  if (cat) assert.deepEqual(factCards([cat], p.refs, w, today)[0].lines, ["Spent $212.40 of $600 this month", "$387.60 left"]);
});

test("an answer names its cards; unknown or broken refs never make a card", () => {
  const a = readAnswer(JSON.stringify({ reply: "Here it is.", actions: [], show: ["t1", "money:2026-12", "food:today", "t1", "rm -rf", "e1;", "x".repeat(40)] }));
  assert.deepEqual(a.show, ["t1", "money:2026-12", "food:today"]);
  assert.deepEqual(cleanShow("$2"), ["$2"]);
  assert.match(ASSISTANT_SYSTEM, /"show": \[/);
  const p = pic();
  assert.deepEqual(factCards(["t99", "goal7"], p.refs, world(), today), []);
  const e = factCards([refFor(p, "event", "dent")], p.refs, world(), today)[0];
  assert.deepEqual(e.lines, ["Tomorrow · 9:15 AM–10:00 AM", "Main St"]);
  // A card follows the data: checked off after the answer, the card says Done.
  const w2 = world();
  w2.tasks = w2.tasks.map((t) => (t.id === "water" ? { ...t, done: true } : t));
  assert.equal(factCards([refFor(p, "task", "water")], p.refs, w2, today)[0].lines[0], "Done");
});

test("factual questions get the careful model, and web facts name their source", () => {
  for (const q of ["When is my dentist appointment?", "What's due tomorrow?", "Who was the 16th president?", "Is rent paid?", "How many calories do I have left?"]) assert.equal(needsCareful(q), true, q);
  assert.equal(sourceOf("Lakers 112, Celtics 108 (final). https://www.espn.com/nba/game/123"), "espn.com");
  assert.equal(sourceOf("Sunny, high 54°F.\n(Open-Meteo)"), "Open-Meteo");
  assert.equal(withSource("The Lakers won 112-108.", "Lakers 112 ... https://www.espn.com/x"), "The Lakers won 112-108.\n\nSource: espn.com");
  assert.equal(withSource("Per ESPN.com, the Lakers won.", "https://www.espn.com/x"), "Per ESPN.com, the Lakers won.");
});
