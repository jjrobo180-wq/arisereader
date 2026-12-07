// Docs, Slides, Sheets and Design open on prototype 2, "Greeting and actions" (the owner, Dec 6, 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { greetingFor } from "../shared/office/greeting";
const read = (p: string) => readFileSync(p, "utf8");

test("the greeting fits the time of day and uses the first name", () => {
  assert.equal(greetingFor(8, "Jermaine Robinson"), "Good morning, Jermaine");
  assert.equal(greetingFor(14, "J"), "Good afternoon, J");
  assert.equal(greetingFor(20, ""), "Good evening");
  assert.equal(greetingFor(2, "Ana"), "Good evening, Ana");
});

test("all four apps open on the greeting with four ways to start", () => {
  const g = read("client/src/components/office/OfficeGreeting.tsx");
  for (const id of ["blank", "templates", "ai", "import"]) assert.match(g, new RegExp(`id: "${id}"`));
  assert.match(g, /arise-ai-open/);
  assert.match(read("client/src/components/office/OfficeApp.tsx"), /<OfficeGreeting /);
  assert.match(read("client/src/components/office/DesignHome.tsx"), /<OfficeGreeting /);
  assert.ok(!read("client/src/components/office/DesignHome.tsx").includes('data-testid="design-hero"'));
});

test("recent files are a table with Name, Folder and Edited", () => {
  const s = read("client/src/components/office/OfficeApp.tsx");
  assert.match(s, /<span className="flex-1">Name<\/span><span className="w-40">Folder<\/span><span className="w-32">Edited<\/span>/);
  assert.match(s, /data-testid="office-row-folder"/);
});
