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

test("/introducing goes to /introducing/, and /introducing/ answers with the page, never a redirect loop", async () => {
  const { serveStatic } = await import("../server/static");
  const { mkdtempSync, mkdirSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const path = await import("node:path");
  const dir = mkdtempSync(path.join(tmpdir(), "intro-"));
  mkdirSync(path.join(dir, "introducing")); mkdirSync(path.join(dir, "assets"));
  writeFileSync(path.join(dir, "introducing", "index.html"), "<h1>Introducing</h1>");
  writeFileSync(path.join(dir, "index.html"), "app");
  // Express treats both addresses as one route, like the real server does.
  const handlers: any[] = [];
  const app: any = { get: (p: string, h: any) => handlers.push({ p, h }), use: () => {} };
  serveStatic(app, dir);
  const route = handlers.find((x) => x.p === "/introducing")!.h;
  const ask = (url: string) => new Promise<{ redirect?: string; file?: string }>((resolve) => route({ originalUrl: url, url }, { redirect: (_c: number, to: string) => resolve({ redirect: to }), sendFile: (f: string) => resolve({ file: f }) }));
  assert.deepEqual(await ask("/introducing"), { redirect: "/introducing/" });
  assert.deepEqual(await ask("/introducing?from=mail"), { redirect: "/introducing/?from=mail" });
  assert.deepEqual(await ask("/introducing/"), { file: path.join(dir, "introducing", "index.html") });
  assert.deepEqual(await ask("/introducing/?from=mail"), { file: path.join(dir, "introducing", "index.html") });
  const src = readFileSync("server/static.ts", "utf8");
  assert.ok(src.indexOf('app.get("/introducing"') < src.indexOf('app.use("/{*path}"'));
});
