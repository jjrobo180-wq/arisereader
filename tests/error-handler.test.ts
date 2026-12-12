import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("server crashes show a plain message, not their own words", () => {
  const src = readFileSync("server/index.ts", "utf8");
  const handler = src.slice(src.indexOf("app.use((err: any"), src.indexOf("serveStatic(app)"));
  assert.match(handler, /status < 500 && err\.message \? err\.message : "Something went wrong on our side\. Try again\."/);
  assert.doesNotMatch(handler, /err\.message \|\| "Internal Server Error"/);
});
