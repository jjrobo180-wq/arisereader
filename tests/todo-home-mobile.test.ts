import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const home = readFileSync(new URL("../client/public/educator.html", import.meta.url), "utf8");

test("the homepage has its own phone layout (Tiles), hidden on desktop", () => {
  assert.match(home, /<div class="tl" id="m-top">/);
  assert.match(home, /<style id="tiles-mobile">\.tl\{display:none\}@media \(max-width:700px\)/);
  assert.match(home, /<script id="tiles-mobile-js">/);
  const block = home.slice(home.indexOf("<!--tl-start-->"), home.indexOf("<!--tl-end-->"));
  assert.ok(block.length > 0);
  assert.doesNotMatch(block, /\{\{|sc-for|href="#"/);
  for (const f of ["Meal tracking", "Workouts", "Arise Bank", "Docs", "Sheets", "Slides", "Mail", "Messenger"]) assert.ok(block.includes(f), f);
  assert.ok(block.includes("575+ plugins"));
  assert.ok(block.includes('href="/app#/signin?create"'));
  assert.ok(block.includes("data-app-link"));
  assert.ok(block.includes("Example prices"));
  assert.ok(block.includes('href="/iphone-duo/"'));
});
