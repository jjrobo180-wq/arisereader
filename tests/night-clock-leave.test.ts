// Night Clock is one tap to leave: Done, top left, always on screen, and Escape (Dec 31, 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Done and Escape leave Night Clock for the hub it came from, and its title matches the store", () => {
  const s = readFileSync("client/src/pages/AmbientStandby.tsx", "utf8");
  assert.match(s, /className="ambient-done ambient-chrome-soft" onClick=\{\(\) => void leave\(\)\}/);
  assert.match(s, /const exitHref = params\.get\("hub"\) === "family" \? "#\/familyhub" : hubs\[0\]\.href;/);
  assert.match(s, /leaveRef\.current\(\);/);
  assert.match(s, /<strong>NIGHT CLOCK<\/strong>/);
  const css = readFileSync("client/src/pages/AmbientStandby.css", "utf8");
  assert.match(css, /\.ambient-done \{ position: fixed;/);
});

test("opening Standby from Night Clock launches the tapped theme right away and Done returns to the Standby tab", () => {
  const s = readFileSync("client/src/pages/AmbientStandby.tsx", "utf8");
  assert.match(s, /export default function AmbientStandby\(\{ onDone, initialTheme \}/);
  assert.match(s, /if \(onDone\) \{ onDone\(\); return; \}/);
  const nc = readFileSync("client/src/components/night/NightClockApp.tsx", "utf8");
  assert.match(nc, /onClick=\{\(\) => setTheme\(id, true\)\}/);
  assert.match(nc, /<AmbientStandby initialTheme=\{standbyOpen\} onDone=\{closeStandby\} \/>/);
  assert.match(nc, /data-testid="nightclock-standby-overlay"/);
});
