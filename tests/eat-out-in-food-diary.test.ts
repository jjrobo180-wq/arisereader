// Eat Out inside Food Diary, in the diary's own look (the owner, Jan 1, 2027: "add this into the food diary plugin but
// make it match the other pages and look in the diary plugin, none of the ai looking purple").
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = readFileSync("client/src/pages/fit/EatOutIos.tsx", "utf8");
const diary = readFileSync("client/src/pages/fit/FoodDiaryIos.tsx", "utf8");
const app = readFileSync("client/src/pages/fit/FitApp.tsx", "utf8");

test("Food Diary has an Eat Out page", () => {
  assert.match(diary, /\{ id: "eat", label: "Eat Out", testId: "fd-tab-eat" \}/);
  assert.match(diary, /\{tab === "eat" && <EatOutIos data=\{data\} update=\{update\} say=\{say\} \/>\}/);
});

test("the Eat Out plugin on its own shows the same page, in the diary's green", () => {
  assert.match(app, /case "eat": if \(embed && inline\) return <IosPage accent=\{FOOD_ACCENT\} testId="eat-out-plugin"><IosLarge title="Eat Out" \/><EatOutIos/);
});

test("the page is built from the diary's kit, with none of the AI look", () => {
  assert.match(page, /from "@\/components\/ios\/IosKit"/);
  const code = page.split("\n").filter((l) => !l.startsWith("//")).join("\n");
  assert.doesNotMatch(code, /Sparkles|violet|purple|#6d5|fit-accent|PlusTag/);
  for (const id of ["near", "chains", "match"]) assert.match(page, new RegExp(`\\["${id}", "`));
  assert.match(page, /What should I order\?/);
  assert.match(page, /isPlusError\(e\)\) ask\("eat-out"\)/, "asking what to order stays Premium");
  assert.match(page, /logFood\(update, \{ name: logName/);
});
