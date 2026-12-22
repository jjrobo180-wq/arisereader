// arisereader.com's sign-in, for teachers and parents: Arise Reader is now a plugin in the Todo Super App,
// shown with a drawing of the hub (design 2 of the five sign-in directions, Dec 22, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const s = readFileSync("client/src/pages/SignIn.tsx", "utf8");

test("the old 'Teachers open Arise WorkHub' line is gone; the page says Reader moved into the hub", () => {
  assert.doesNotMatch(s, /Teachers open Arise WorkHub/);
  assert.match(s, /const readerAdult = adult && !onTodo;/);
  assert.match(s, /\{readerAdult \? <ReaderMovedPanel \/> : \(/);
  assert.match(s, /Your reading tools now sit next to everything else\./);
  assert.match(s, /Arise Reader is now a plugin in the Todo Super App\./);
  assert.match(s, /Arise Reader is now a plugin in your hub\. Sign in and you'll find it there\./);
});

test("the form comes first and the hub drawing sits beside it; arisetodo.com and students keep their page", () => {
  assert.match(s, /readerAdult \? "lg:order-1" : "lg:order-2"/);
  assert.match(s, /lg:grid-cols-\[440px_minmax\(0,1fr\)\]/);
  assert.match(s, /PLUGINS<\/div>/);
  assert.match(s, /<BookOpen size=\{15\}\/> Arise Reader/);
  assert.match(s, /Your Work and Life hubs, for anyone/, "arisetodo.com's wording stays");
});
