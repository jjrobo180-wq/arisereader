import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

// Every icon a public page points at has to be a real file, or the browser logs an error and shows no icon.
const root = path.resolve("client/public");
const pages = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const p = path.join(dir, name);
  return statSync(p).isDirectory() ? pages(p) : p.endsWith(".html") ? [p] : [];
});

test("every page's icon links point at files that exist", () => {
  const missing: string[] = [];
  for (const page of pages(root)) {
    const html = readFileSync(page, "utf8");
    for (const m of html.matchAll(/<link[^>]+rel="(?:icon|shortcut icon|apple-touch-icon)"[^>]*>/g)) {
      const href = /href="(\/[^"?#]*)/.exec(m[0])?.[1];
      if (href && !existsSync(path.join(root, href))) missing.push(`${path.relative(root, page)} -> ${href}`);
    }
  }
  assert.deepEqual(missing, []);
});
