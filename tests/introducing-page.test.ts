// The Introducing page at arisetodo.com/introducing (Dec 13, 2026): a static page in client/public/introducing/ with its
// photo beside it, served as itself (never the app's catch-all page) at /introducing/ and /introducing.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

test("the page and its photo are in the site's public files, and the page loads the photo by name", () => {
  assert.ok(existsSync("client/public/introducing/index.html"));
  assert.ok(existsSync("client/public/introducing/jermaine-robinson.jpg"));
  assert.match(readFileSync("client/public/introducing/index.html", "utf8"), /jermaine-robinson\.jpg/);
});

test("/introducing and /introducing/ open that page, before the app's catch-all", () => {
  const src = readFileSync("server/static.ts", "utf8");
  const page = src.indexOf('app.get("/introducing/", (_req, res) => res.sendFile(path.resolve(distPath, "introducing", "index.html")))');
  const bare = src.indexOf('app.get("/introducing", (req, res) => {');
  const catchAll = src.indexOf('app.use("/{*path}"');
  assert.ok(page > 0 && bare > 0 && page < catchAll && bare < catchAll);
  assert.match(src, /res\.redirect\(301, `\/introducing\/\$\{q \? `\?\$\{q\}` : ""\}`\)/, "keeps the photo's relative link working");
});
