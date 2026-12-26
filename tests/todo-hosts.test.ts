// todosuperapp.com and arisetodo.com are one site (Dec 20, 2026): every "is this the To Do site?" check knows both.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { isTodoHostName, isTodoRedirectHost, TODO_HOST_RE } from "../shared/todoHosts";

test("both addresses, with or without www and a port, are the To Do site; others aren't", () => {
  for (const h of ["arisetodo.com", "www.arisetodo.com", "todosuperapp.com", "WWW.TodoSuperApp.com", "todosuperapp.com:443"]) assert.ok(isTodoHostName(h), h);
  for (const h of ["arisereader.com", "todosuperapp.com.evil.com", "eviltodosuperapp.com", "", null]) assert.ok(!isTodoHostName(h as any), String(h));
  assert.ok(TODO_HOST_RE.test("todosuperapp.com") && TODO_HOST_RE.test("www.arisetodo.com") && !TODO_HOST_RE.test("xtodosuperapp.com"));
});

test("no check names arisetodo.com alone", () => {
  const bare = execSync(`grep -rnE 'host (===|!==) "(www\\.)?arisetodo\\.com"|domain === "arisetodo\\.com"|/\\^\\(www\\\\\\.\\)\\?arisetodo\\\\\\.com\\$/' server client/src || true`).toString().trim();
  assert.equal(bare, "", bare);
  assert.ok(readFileSync("server/index.ts", "utf8").includes("if (!isTodoHostName(host)) return next();"));
  assert.ok(readFileSync("server/static.ts", "utf8").includes("if (isTodoHostName(host) && !isAppEntry(requested)) {"));
  assert.ok(readFileSync("client/src/App.tsx", "utf8").includes("const onTodoDomain = isTodoHostName(domain) ||"));
  // The page head names the tab "Todo Super App" and uses the To Do icon on both addresses.
  const head = readFileSync("client/index.html", "utf8");
  assert.equal((head.match(/\/\^\(www\\\.\)\?\(arisetodo\|todosuperapp\)\\\.com\$\/i\.test\(window\.location\.hostname\)/g) || []).length, 2);
  assert.ok(!/\/\^\(www\\\.\)\?arisetodo\\\.com\$\//.test(head));
});

test("todosuperapp.com sends everyone to arisetodo.com, the same page, before anything else answers", () => {
  for (const h of ["todosuperapp.com", "www.todosuperapp.com", "TodoSuperApp.com:443"]) assert.ok(isTodoRedirectHost(h), h);
  for (const h of ["arisetodo.com", "www.arisetodo.com", "arisereader.com", "", undefined]) assert.ok(!isTodoRedirectHost(h as any), String(h));
  const server = readFileSync("server/index.ts", "utf8");
  assert.ok(server.includes('res.redirect(req.method === "GET" || req.method === "HEAD" ? 301 : 308, `https://arisetodo.com${req.originalUrl || "/"}`);'));
  assert.ok(server.indexOf("isTodoRedirectHost(req.headers.host)") < server.indexOf("app.use(nativeAppCors);"), "first, before any other answer");
});
