import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tapTarget } from "../client/src/lib/notificationTap";

test("a tapped notification opens its page even in a hard-refreshed tab", () => {
  const sw = readFileSync(new URL("../client/public/sw.js", import.meta.url), "utf8");
  assert.match(sw, /if \(!moved\) client\.postMessage\(\{ type: "arise-open", url: target \}\);/);
  for (const f of ["../client/src/main.tsx", "../client/src/notes/main.tsx"]) assert.match(readFileSync(new URL(f, import.meta.url), "utf8"), /listenForNotificationTaps\(\);/);
  const o = "https://arisetodo.com";
  assert.equal(tapTarget({ type: "arise-open", url: "https://arisetodo.com/app#/lifehub?go=money&focus=bank-review" }, o), "https://arisetodo.com/app#/lifehub?go=money&focus=bank-review");
  assert.equal(tapTarget({ type: "arise-open", url: "/app#/workhub" }, o), "https://arisetodo.com/app#/workhub");
  assert.equal(tapTarget({ type: "arise-open", url: "https://evil.example/x" }, o), null);
  assert.equal(tapTarget({ type: "other", url: "/x" }, o), null);
  assert.equal(tapTarget("nope", o), null);
});
