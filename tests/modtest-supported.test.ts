// Modified tests, the supported way (Dec 3, 2026): the layout and supports of the modified Unit 4 test the owner's
// students did so well on, and the money and fraction problems that made the generated one unusable.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanWorksheet } from "../shared/lessonPlanner";
import { flattenSimpleMath, polishWorksheet, protectMoney, stripStepLabel, worksheetProblems } from "../shared/worksheetQuality";
import { cleanVisual, renderVisual } from "../shared/worksheetVisuals";
import { DEFAULT_STYLES, MOD_STYLES } from "../shared/modTests";
import { mathHtml, worksheetHtml } from "../client/src/lib/lessonExport";

const read = (p: string) => readFileSync(p, "utf8");

test("money keeps its dollar sign; real maths stays maths", () => {
  assert.equal(protectMoney("The regular price is $18. What is the discount price?"), "The regular price is \\$18. What is the discount price?");
  assert.equal(protectMoney("a $20 meal with a 15%-off coupon"), "a \\$20 meal with a 15%-off coupon");
  assert.equal(protectMoney("Subtract: $20 − $______ = $______"), "Subtract: \\$20 − \\$______ = \\$______");
  assert.equal(protectMoney("He sold $200 of shoes and $50 more"), "He sold \\$200 of shoes and \\$50 more");
  for (const m of ["$x - 0.10x$", "$0.8x$ dollars", "$2x+3$ when $x=4$", "$\\frac{1}{2}$ of a cup"]) assert.equal(protectMoney(m), m);
  assert.equal(protectMoney(protectMoney("costs $5 today")), "costs \\$5 today", "running it twice changes nothing");
  // Printed: the dollar sign shows, and the maths next to it is still typeset.
  const html = mathHtml(protectMoney("Half of $20 is $______ and $\\frac{1}{2}$ is half"));
  assert.match(html, /Half of \$20 is \$______ and /);
  assert.match(html, /katex/);
  const ws = polishWorksheet(cleanWorksheet({ title: "Unit 4 Test", subject: "Math", sections: [{ heading: "Sale", items: [{ kind: "short", prompt: "The discount price of a hat is $18. What is the regular price?", answer: "$22.50" }] }] })!);
  assert.match(ws.sections[0].items[0].prompt, /\\\$18\. What is the regular price\?/);
});

test("a supported test keeps its hints, steps, parts, answer boxes, toolbox and teacher notes", () => {
  const ws = cleanWorksheet({
    title: "Proportional Relationships & Percentages", spacious: true,
    toolbox: { title: "Percent Toolbox", facts: ["10% = divide by 10", "50% = half"], visual: { type: "tape", rows: [{ label: "100%", cells: Array(10).fill("10%") }] } },
    checklist: ["Did I fill in every blank?"], source: "Adapted from IM Grade 7 Unit 4. CC BY Open Up Resources.",
    sections: [{ heading: "Store Sale", items: [
      { part: "a", skill: "discount", kind: "short", prompt: "A T-shirt costs $20. It is 10% off. What is the sale price?", hint: "Off means subtract.", steps: ["10% of $20: 20 ÷ 10 = $______", "$20 − $______ = $______"], answerBox: "Sale price: $", answer: "18" },
      { part: "b", kind: "choice", prompt: "Which shows the sale price of x dollars?", choices: ["$x - 0.10x$", "$x + 0.10x$", "$10x$"], answer: "$x - 0.10x$" },
    ] }],
    teacherNotes: { summary: "Same skills, friendlier numbers.", rows: [{ n: "5a", original: "$18 shirt, 20% off → $14.40", modified: "$20 shirt, 10% off", answer: "$2; $18" }], supports: ["Hint box with each item"], scoring: "A point for each step." },
  })!;
  assert.equal(ws.spacious, true);
  const a = ws.sections[0].items[0];
  assert.deepEqual([a.part, a.skill, a.hint, a.steps?.length, a.answerBox], ["a", "discount", "Off means subtract.", 2, "Sale price: $"]);
  assert.equal(ws.toolbox?.facts.length, 2);
  assert.equal(ws.toolbox?.visual?.type, "tape");
  assert.equal(ws.teacherNotes?.rows[0].n, "5a");
  // Printed: one numbered block per problem with its skill, HINT and Step boxes, choices to circle, the answer box,
  // and the teacher's notes only with the key.
  const student = worksheetHtml(ws, { answers: false });
  assert.match(student, /class="pbar"><span class="pn">1<\/span><span class="pt">Store Sale<\/span><span class="sk">Skill: discount<\/span>/);
  assert.match(student, /<div class="hint"><b>HINT<\/b>/);
  assert.match(student, /<div><b>Step 1<\/b><span>10% of \$20: 20 ÷ 10 = \$______<\/span><\/div>/);
  assert.match(student, /<span class="ptag">b\.<\/span>/);
  assert.match(student, /class="abox"><span>Sale price: \$<\/span><span class="box"><\/span>/);
  assert.match(student, /Percent Toolbox/);
  assert.match(student, /Check yourself:/);
  assert.match(student, /Adapted from IM Grade 7 Unit 4/);
  assert.match(student, /<body class="spacious">/);
  assert.doesNotMatch(student, /modification notes/i, "the teacher's notes never print on the student's copy");
  const key = worksheetHtml(ws, { answers: true });
  assert.match(key, /Teacher answer key &amp; modification notes/);
  assert.match(key, /\$18 shirt, 20% off → \$14\.40/);
  assert.match(key, /<span class="box">18<\/span>/);
  assert.match(read("client/src/lib/lessonExport.ts"), /print-color-adjust: exact/, "the colored boxes print");
});

test("a bar model (tape) draws its boxes, shading and amounts", () => {
  const v = cleanVisual({ type: "tape", rows: [{ label: "Car", cells: ["50", "50"], after: "= 100 inches" }, { label: "Truck", cells: ["50", "50", "?"], shade: [2], after: "= ______ inches" }], note: "Half of the car is 50." })!;
  assert.equal(v.type, "tape");
  const svg = renderVisual(v);
  assert.equal((svg.match(/<rect /g) || []).length, 5);
  assert.match(svg, /fill="#fbcfe8"/);
  assert.match(svg, /= 100 inches/);
  assert.equal(cleanVisual({ type: "tape", rows: [] }), null);
});

test("the modified test is made the supported way, from the original PDF itself", () => {
  const server = read("server/lessonPlanner.ts");
  assert.match(server, /const SUPPORTED_TEST_RULES = `/);
  for (const rule of ["ONE SECTION PER PROBLEM", "\"hint\"", "\"steps\"", "\"tape\"", "\"toolbox\"", "\"teacherNotes\"", "Never put worked examples in the directions"]) assert.ok(server.includes(rule), rule);
  assert.match(server, /return \{ maxTokens: supported \? 14000 : 8000, system: `\$\{BASE\}\\n\$\{WORKSHEET_RULES\}\\n\$\{MODTEST_RULES\}\$\{supported \? `\\n\$\{SUPPORTED_TEST_RULES\}` : ""\}`,/);
  assert.match(server, /attachments = a\.mode === "modtest" && a\.makeKind === "test"\s*\? \[\.\.\.up\.attachments\.filter\(\(x\) => x\.startsWith\("data:application\/pdf"\)/);
  assert.ok(MOD_STYLES.some((s) => s.id === "friendlyNumbers"));
  assert.deepEqual(DEFAULT_STYLES.slice(0, 2), ["friendlyNumbers", "scaffolded"]);
});

test("a supported test reads plainly: arithmetic as text, money as money, steps without their own labels", () => {
  const f = (t: string, money?: boolean) => protectMoney(flattenSimpleMath(protectMoney(t), money));
  assert.equal(f("$10\\% = $ divide by 10", false), "10% = divide by 10");
  assert.equal(f("Find the scale factor: $6 \\div 3 = $______", false), "Find the scale factor: 6 ÷ 3 = ______");
  assert.equal(f("Lin's father pays for a $20$ meal."), "Lin's father pays for a \\$20 meal.");
  assert.equal(f("Subtract: $20 − $______ = $______"), "Subtract: \\$20 − \\$______ = \\$______");
  assert.equal(f("$0.5 \\times 100\\% = $ ______\\%", false), "0.5 × 100% = ______%");
  assert.equal(f("$c = \\frac{2}{3}l$", false), "$c = \\frac{2}{3}l$", "real maths stays maths");
  assert.equal(stripStepLabel("Step 1: Find the scale factor"), "Find the scale factor");
  assert.equal(stripStepLabel("Part 2: Discount price"), "Discount price");
  // The Unit 4 test made Dec 3, 2026 ("Unit 4 Test no.pdf"), as it printed: fixed when printed.
  const ws = polishWorksheet(cleanWorksheet({ title: "Unit 4 Test", spacious: true, sections: [{ heading: "Store Sale", items: [
    { part: "a", skill: "discount", kind: "short", prompt: "Worked example: 10% off 20 is 2 off. The regular price of a T-shirt is $20$. What is the discount price?", hint: "Find 10% of the regular price.", steps: ["Step 1: Discount amount: $20 \\times 10\\% = $ ______", "Step 2: Discount price: $20 - ______ = $______"], answerBox: "Sale price: $", answer: "18" },
  ] }] })!);
  const it = ws.sections[0].items[0];
  assert.match(it.prompt, /T-shirt is \\\$20\./);
  assert.equal(it.steps![0], "Discount amount: 20 × 10% = ______");
  assert.ok(!/Step \d/.test(it.steps!.join(" ")));
  // A worked example glued to the question goes back to the AI to take out.
  assert.ok(worksheetProblems(ws).some((p) => /worked example in its prompt/.test(p)));
});

test("the AI is told: no worked examples, plain arithmetic, money with its $, friendlier numbers, and a real example", () => {
  const server = read("server/lessonPlanner.ts");
  for (const rule of ['NEVER write "Worked example" anywhere', "Write arithmetic as plain text with the real signs", "Money always has its dollar sign", "never divide by a decimal like 0.9", '"heading": "Store Sale"', "Scaffolded: every problem gets a hint and 2 to 4 fill-in steps (no worked examples anywhere)."]) assert.ok(server.includes(rule), rule);
});
