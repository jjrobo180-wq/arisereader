// Dec 1, 2026: a study guide from IEP → Modified tests printed math as code ($\frac{12}{4}=3$), numbered questions
// twice ("1. 1. Jada…"), printed the choices twice, showed teacher words ("Practice C (fading help)"), asked about a
// double number line with none drawn, and had a score line. These checks keep any worksheet from looking like that.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkPercentAnswers, choicesInPrompt, cleanPrompt, fractionsToMath, percentAnswer, polishWorksheet, worksheetProblems, wrapBareLatex } from "../shared/worksheetQuality";
import { cleanVisual, renderVisual } from "../shared/worksheetVisuals";
import { classTests, cleanModTests, isOriginal, newModTest, readiness } from "../shared/modTests";

const bad: any = { title: "Unit 4 Test", subject: "Math", instructions: "Study guide.", sections: [{
  heading: "Scaling with fractions (fading help)", directions: "What to know: divide", passage: "Worked example: each bread needs \\frac{1}{2} cup, so $3\\div\\frac{1}{2}=6$.",
  items: [
    { kind: "work", prompt: "1. 1. Jada brought 36 clementines for 16 people.", answer: "2.25", lines: 6, space: "large" },
    { kind: "work", prompt: "Practice A (hint: write as division): Each loaf needs 2/5 cup butter. You have 8/5 cups.", answer: "4" },
    { kind: "choice", prompt: "3. Which expression is equivalent to $3(2x + 4)$? (Choose A–D.)\nA. $6x + 4$\nB. $6x + 12$\nC. $3(2x) + 4$\nD. $2x + 12$", choices: ["A. $6x + 4$", "B. $6x + 12$", "C. $3(2x) + 4$", "D. $2x + 12$"], answer: "B" },
    { kind: "work", prompt: "Review 2. Which is equivalent to $5(x+2)$? Show steps and choose from: A. $5x+2$ B. $5x+10$ C. $x+10$ D. $25x+2$", answer: "B" },
    { kind: "short", prompt: "Practice C (fading help): What is 35% of 240? Show steps.", answer: "80" },
    { kind: "short", prompt: "5. Double number line: 48 is what percent of 80? Fill the blank ticks on the double number line.", answer: "60%" },
  ] }] };

test("a worksheet is cleaned: one number per question, no teacher words, choices once, maths as maths", () => {
  const ws = polishWorksheet(bad, "studyGuide");
  const items = ws.sections[0].items;
  assert.equal(items[0].prompt, "Jada brought 36 clementines for 16 people.");
  assert.equal(items[0].lines, 2, "a work box and a short answer line, not a page of both");
  assert.equal(items[1].prompt, "(Hint: write as division) Each loaf needs $\\frac{2}{5}$ cup butter. You have $\\frac{8}{5}$ cups.");
  assert.equal(items[2].prompt, "Which expression is equivalent to $3(2x + 4)$?");
  assert.deepEqual(items[2].choices, ["$6x + 4$", "$6x + 12$", "$3(2x) + 4$", "$2x + 12$"]);
  assert.equal(items[3].kind, "choice", "choices written into the question become real choices");
  assert.equal(items[3].prompt, "Which is equivalent to $5(x+2)$? Show steps.");
  assert.equal(items[4].prompt, "What is 35% of 240? Show steps.");
  assert.equal(items[4].answer, "84", "a wrong percent answer on the key is corrected");
  assert.equal(ws.sections[0].heading, "Scaling with fractions");
  assert.match(ws.sections[0].passage!, /needs \$\\frac\{1\}\{2\}\$ cup/);
  assert.equal(ws.score, false, "no score line on a study guide");
  assert.deepEqual(polishWorksheet(ws, "studyGuide"), ws, "cleaning twice changes nothing");
  assert.equal(polishWorksheet(bad, "test").score, undefined, "a test keeps its score line");
});

test("what only the AI can fix is listed for it", () => {
  const problems = worksheetProblems(polishWorksheet(bad, "studyGuide"));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /Question 6 asks about a number line but has no "visual"/);
  assert.deepEqual(worksheetProblems(polishWorksheet({ ...bad, sections: [{ ...bad.sections[0], items: bad.sections[0].items.slice(0, 5) }] })), []);
});

test("the small pieces", () => {
  assert.equal(cleanPrompt("6b. 24 is 120% of what number?"), "24 is 120% of what number?");
  assert.equal(cleanPrompt("Practice B (harder, hint: percent >100%): 45 is 125% of what number?"), "(Hint: percent >100%) 45 is 125% of what number?");
  assert.equal(cleanPrompt("Review the table, then answer."), "Review the table, then answer.");
  assert.equal(fractionsToMath("Due 11/30/2026: use 3/4 cup and 2 1/3 cups ($\\frac{1}{2}$ stays)"), "Due 11/30/2026: use $\\frac{3}{4}$ cup and $2\\frac{1}{3}$ cups ($\\frac{1}{2}$ stays)");
  assert.equal(wrapBareLatex("that is 3\\times10=30 apples"), "that is $3\\times10=30$ apples");
  assert.equal(choicesInPrompt("Point A. is on the line"), null);
  assert.equal(percentAnswer("14 is 50% of what number?"), 28);
  assert.equal(percentAnswer("18 is what percentage of 30?"), 60);
  assert.equal(percentAnswer("What is 150% of 26?"), 39);
  assert.equal(checkPercentAnswers({ title: "", instructions: "", sections: [{ heading: "", items: [{ prompt: "What is 25% of 80?", answer: "$0.25 \\times 80 = 20$" }] }] }).fixed, 0);
});

test("a double number line can be drawn, with boxes for the blanks", () => {
  const v = cleanVisual({ type: "double-number-line", topLabel: "Percent", bottomLabel: "Amount", top: ["0%", "25%", "", "100%"], bottom: ["0", "", "40", "80"] });
  assert.ok(v && v.type === "double-number-line");
  const svg = renderVisual(v!, {});
  assert.match(svg, /Double number line/);
  assert.match(svg, /<rect /, "a blank is a box to write in");
  assert.equal(cleanVisual({ type: "double-number-line", top: ["0"] }), null);
});

test("printing renders maths in worked examples and cleans every worksheet", () => {
  const ex = readFileSync("client/src/lib/lessonExport.ts", "utf8");
  assert.match(ex, /\$\{s\.passage \? passageHtml\(s\.passage/);
  assert.match(ex, /const ws = polishWorksheet\(raw\);/);
  assert.match(ex, /break-before: avoid/);
});

test("worksheets are written by OpenAI's most capable model, checked, then fixed once if needed", async () => {
  const lp = await import("../server/lessonPlanner");
  assert.equal(lp.bestModels({})[0], "gpt-6.2-astra");
  assert.equal(lp.bestModels({ OPENAI_WORKSHEET_MODEL: "gpt-7" })[0], "gpt-7");
  assert.ok(lp.bestModels({}).includes("gpt-4.1"), "falls back to a model every account has");
  const prompt = { system: "s", user: "u", maxTokens: 100 };
  let asked = "";
  const fixedWs = { ...bad, sections: [{ ...bad.sections[0], items: bad.sections[0].items.map((it: any, i: number) => (i === 5 ? { ...it, visual: { type: "double-number-line", top: ["0%", "", "100%"], bottom: ["0", "48", "80"] } } : it)) }] };
  const out = await lp.checkedWorksheet(bad, prompt, { mode: "modtest", makeKind: "studyGuide" } as any, async (_s, u) => { asked = u; return JSON.stringify(fixedWs); });
  assert.match(asked, /Fix ONLY these problems/);
  assert.ok(out.sections[0].items[5].visual, "the number line came back");
  assert.equal(out.score, false);
  const src = readFileSync("server/lessonPlanner.ts", "utf8");
  assert.match(src, /sheet \|\| a\.mode === "modify" \? askBest : ask/, "Modify for students too");
});

test("a test can be for several classes, and the practice test or study guide is enough to start", () => {
  const t = newModTest({ id: "t1", classKey: "b1", classTitle: "Block 1", classes: [{ key: "b1", title: "Block 1" }, { key: "b3", title: "Block 3" }], date: "2026-12-04", title: "Unit 4 Test", students: ["A", "B"], now: "x" });
  assert.equal(t.classTitle, "Block 1 + Block 3");
  assert.deepEqual(classTests([t], "b3", "2026-12-01").map((x) => x.id), ["t1"], "it shows in both classes");
  const old = cleanModTests([{ id: "o", date: "2026-12-04", classKey: "b2", classTitle: "Block 2", title: "Quiz" }])[0];
  assert.deepEqual(old.classes, [{ key: "b2", title: "Block 2" }], "tests saved before keep their class");
  const withGuide = cleanModTests([{ ...t, files: [{ id: "f", role: "guide", name: "guide.pdf", path: "p", addedAt: "" }] }])[0];
  assert.equal(withGuide.files[0].role, "guide");
  assert.ok(isOriginal(withGuide.files[0]));
  assert.equal(readiness(withGuide).word, "Original added, make the copy");
  const page = readFileSync("client/src/components/teacher-hub/HubModTests.tsx", "utf8");
  assert.match(page, /data-testid="modtest-add-class"/);
  assert.match(page, /practiceFiles: prac\.files/);
  assert.match(readFileSync("server/lessonPlanner.ts", "utf8"), /The ORIGINAL STUDY GUIDE the class got/);
});

test("a worksheet for paper: plain numbers, write and copy not type and paste, no teacher notes, lines for writing", async () => {
  const { paperWords, unwrapPlainNumbers } = await import("../shared/worksheetQuality");
  const ws = polishWorksheet({ title: "December $2$, $2026$ Classwork", subject: "ELA", instructions: "Respond in complete sentences. There are no right or wrong answers.", sections: [{ heading: "Article", passage: "How the Garden Changed Town\nBy Jordan Park\n\nIn $2018$, students asked.", items: [
    { kind: "work", prompt: "Mina thinks it would be (type here) because (type here)", answer: "x", space: "medium" },
    { kind: "choice", prompt: "Whose point of view is it? (Highlight one choice.)", choices: ["First", "Third", "Second", "None"], answer: "Third" },
    { kind: "short", prompt: "The article is written by (paste the author's name here).", answer: "Jordan Park", lines: 1 },
    { kind: "work", prompt: "Highlight task (teacher: students may use highlighters)\nPaste a sentence that shows it.", answer: "x", space: "large" },
  ] }] } as any);
  assert.equal(ws.title, "December 2, 2026 Classwork");
  assert.equal(ws.instructions, "Respond in complete sentences.", "not true when some questions have an answer");
  assert.match(ws.sections[0].passage!, /^How the Garden Changed Town\nBy Jordan Park\n\nIn 2018, students/);
  const [a, b, c, d] = ws.sections[0].items;
  assert.equal(a.prompt, "Mina thinks it would be __________ because __________");
  assert.deepEqual([a.kind, a.lines, a.space], ["short", 5, undefined], "lines to write on, not a Show your work box");
  assert.equal(b.prompt, "Whose point of view is it? (Circle one choice.)");
  assert.deepEqual([c.kind, c.prompt], ["blank", "The article is written by __________."]);
  assert.equal(d.prompt, "Highlight task\nCopy a sentence that shows it.");
  assert.equal(unwrapPlainNumbers("costs $4 and $5"), "costs $4 and $5");
  assert.equal(unwrapPlainNumbers("$\\frac{1}{2}$ and $25\\%$"), "$\\frac{1}{2}$ and 25%");
  assert.equal(paperWords("Type your answer"), "Write your answer");
});

test("a passage is one box, with the article's title and byline", async () => {
  const src = readFileSync("client/src/lib/lessonExport.ts", "utf8");
  assert.match(src, /export function passageHtml/);
  assert.match(src, /<div class="ptitle">/);
});

test("every worksheet maker uses the best model", () => {
  const best = readFileSync("server/bestModel.ts", "utf8");
  assert.match(best, /BEST_WORKSHEET_MODELS = \["gpt-6\.2-astra", "gpt-6-astra", "gpt-6\.2-sol", "gpt-4\.1"\]/);
  assert.match(best, /max_completion_tokens: maxTokens \+ \(effort === "low" \? 4_000 : 12_000\), reasoning_effort: effort/);
  assert.match(best, /effort: "low" \| "medium" = "medium"/, "medium unless a maker asks for quick (online quizzes)");
  assert.match(readFileSync("server/spedExemplar.ts", "utf8"), /bestModels\(process\.env, process\.env\.SPED_EXEMPLAR_MODEL\)/, "Exemplar Maker and ELA comic worksheets");
  assert.match(readFileSync("server/ariseMathPrep.ts", "utf8"), /askBestJson\(\{ system: ask\.system/, "Math Prep");
  assert.match(readFileSync("server/accountability.ts", "utf8"), /askBestJson\(\{ system, content: user/, "Accountability worksheets and quizzes");
  const asks = readFileSync("server/todoAsks.ts", "utf8");
  assert.match(asks, /\{ best: isWorksheetAsk\(started\.ask\) \}/, "@arise make a worksheet");
});

test("the best model is tried first, and one this account can't use is passed over", async () => {
  const { askBestJson, bestModels } = await import("../server/bestModel");
  const tried: string[] = [];
  const fake: any = async (_u: string, init: any) => {
    const body = JSON.parse(init.body);
    tried.push(body.model);
    if (body.model === "gpt-6.2-astra") return new Response("{}", { status: 404 });
    assert.ok(body.max_completion_tokens && body.temperature === undefined, "a thinking model gets room to think and no temperature");
    return new Response(JSON.stringify({ choices: [{ message: { content: "{\"ok\":true}" }, finish_reason: "stop" }] }), { status: 200 });
  };
  assert.equal(await askBestJson({ system: "s", content: "u", maxTokens: 100, label: "t", fetchImpl: fake }), "{\"ok\":true}");
  assert.deepEqual(tried, ["gpt-6.2-astra", "gpt-6-astra"]);
  assert.equal(bestModels({}, "gpt-9")[0], "gpt-9");
});

test("the Worksheet maker is one box: type what you want, add your worksheet, and it's kept when you ask for changes", async () => {
  const page = readFileSync("client/src/components/teacher-hub/HubWorksheet.tsx", "utf8");
  assert.match(page, /What do you want\?/);
  assert.match(page, /data-testid="ws-ask"/);
  assert.match(page, /mode: "worksheet", request,/);
  assert.match(page, /request = steps && !asksSteps\(ask\)/, "step by step adds to their words, never replaces them");
  assert.doesNotMatch(page.slice(page.indexOf("export function WorksheetMaker"), page.indexOf("function StudentPackets")), /How many questions|Copy an example/, "no more pickers");
  const lp = await import("../server/lessonPlanner");
  assert.equal(lp.keepsOriginal("make it easier for my level 1 readers"), true);
  assert.equal(lp.keepsOriginal("here's my worksheet"), true);
  assert.equal(lp.keepsOriginal("make a new quiz like this one"), false);
  const a = lp.cleanAsk({ mode: "worksheet", request: "Keep it, bigger spaces", topic: "x" });
  const kept = lp.lessonPrompt(a, "1. What is 2+2?\n2. What is 3+3?");
  assert.match(kept.system, /Keep rules/);
  assert.match(kept.user, /Do exactly this, nothing more and nothing less/);
  assert.match(kept.user, /KEEP it, changed only the way they asked/);
  const fresh = lp.lessonPrompt(lp.cleanAsk({ mode: "worksheet", request: "12 problems on adding fractions, grade 5", topic: "x" }), "");
  assert.doesNotMatch(fresh.system, /Keep rules/);
});

test("a kept page that lost its questions or story is sent back to be fixed", async () => {
  const { keptProblems, originalQuestionCount } = await import("../shared/worksheetQuality");
  const orig = `1. How do you feel about writing?\n2. What do you do well?\n3. What do you want help with?\n"That class was great," Mina said as they walked down the hall toward the art room together.\n"No way," Carlos said, shrugging his shoulders at the idea of working alone all day.\nMina laughed and said you could draw all morning and then go outside in the afternoon.\nCarlos frowned and said he liked structure and a schedule with many people around him.\nThey paused at the door and Mina asked what would happen if Carlos did both of them.\n4. Mina's point of view\n5. Carlos's point of view`;
  assert.equal(originalQuestionCount(orig), 5);
  const newStory: any = { title: "x", instructions: "", sections: [{ heading: "Read", passage: "Sam went to the zoo.", items: [{ prompt: "What did Sam see?", answer: "lions" }] }] };
  const problems = keptProblems(orig, newStory);
  assert.equal(problems.length, 3);
  assert.match(problems[0], /has 5 numbered questions and yours has 1/);
  const keptWs: any = { title: "x", instructions: "", sections: [{ heading: "Read", passage: orig.split("\n").slice(3, 8).join("\n"), items: ["How do you feel about writing?", "What do you do well?", "What do you want help with?", "Mina's point of view", "Carlos's point of view"].map((p) => ({ prompt: p, answer: "x" })) }] };
  assert.deepEqual(keptProblems(orig, keptWs), []);
  const lp = readFileSync("server/lessonPlanner.ts", "utf8");
  assert.match(lp, /checkedWorksheet\(out\.worksheet, prompt, a, askBest, example\)/);
});

test("a study guide explains (not a worksheet), and each line of an example has its own row", async () => {
  const lp = await import("../server/lessonPlanner");
  assert.match(lp.STUDY_GUIDE_RULES, /It is NOT a worksheet: it explains/);
  assert.match(lp.STUDY_GUIDE_RULES, /What it means:[\s\S]*How to do it:[\s\S]*Example:[\s\S]*Watch out:[\s\S]*Key words:/);
  assert.match(lp.STUDY_GUIDE_RULES, /at most ONE "Try it" question/);
  const mod = lp.lessonPrompt(lp.cleanAsk({ mode: "modtest", makeKind: "studyGuide", topic: "Unit 4" }), "1. 7.5 is 25% of what?");
  assert.match(mod.user + mod.system, /It is NOT a worksheet/);
  const typed = lp.lessonPrompt(lp.cleanAsk({ mode: "worksheet", request: "create a study guide on percents for 6th grade", topic: "x" }), "");
  assert.match(typed.system, /They asked for a study guide\. It is NOT a worksheet/);
  const plain = lp.lessonPrompt(lp.cleanAsk({ mode: "worksheet", request: "12 problems on percents", topic: "x" }), "");
  assert.doesNotMatch(plain.system, /They asked for a study guide/);
  // How it prints: labels as headings, steps as steps, each maths line in its own row with room.
  const { passageHtml } = await import("../client/src/lib/lessonExport");
  const html = passageHtml("What it means: A percent is a part out of 100.\nHow to do it:\n1. Change the percent to a fraction.\n2. Divide.\nExample: 7.5 ounces is 25% of a full bottle.\nChange 25% to a fraction: $25\\% = \\frac{1}{4}$\nDivide: $7.5 \\div \\frac{1}{4} = 30$\nWatch out: divide, don't multiply.");
  assert.match(html, /<div class="plabel">What it means<\/div><div class="pline">A percent is a part out of 100\.<\/div>/);
  assert.match(html, /<div class="pstep"><span class="pnum">1<\/span>/);
  assert.equal((html.match(/class="pline pmath"/g) || []).length, 2, "each maths line its own row");
  assert.match(html, /<div class="plabel warn">Watch out<\/div>/);
  const css = readFileSync("client/src/lib/lessonExport.ts", "utf8");
  assert.match(css, /\.passage \.pline\.pmath \{ margin: 9px 0; line-height: 2; \}/);
});
