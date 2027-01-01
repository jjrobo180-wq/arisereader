// Send Files up to standard (Dec 31, 2026): several files at once, and your other devices hear a file is waiting.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("several files, a notification to your own devices (can be turned off), and the notification opens Send Files", () => {
  const c = readFileSync("client/src/components/family-hub/DropApp.tsx", "utf8");
  assert.match(c, /type="file" multiple/);
  assert.match(c, /for \(const f of list\.slice\(0, 10\)\) await uploadOne\(f\);/);
  assert.match(c, /"x-drop-notify": tellDevices \? "on" : "off"/);
  assert.match(c, /data-testid="drop-notify"/);
  const s = readFileSync("server/dropApp.ts", "utf8");
  assert.match(s, /req\.headers\["x-drop-notify"\] !== "off"/);
  assert.match(s, /url: `\/#\/lifehub\?go=drop&code=\$\{code\}`/);
  assert.match(readFileSync("server/routes.ts", "utf8"), /notify: \(id, m\) => notifyUser\(id, m\),\n  \}\);/);
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /if \(go === "drop"\) \{ dismissOverlays\(\); closeApps\(\); setDropOpen\(true\); \}/);
});
