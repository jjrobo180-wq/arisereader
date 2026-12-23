import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The owner (Dec 23, 2026), Arise Mail → Notifications: "I can't see what's selected it's whited out". Mail's stylesheet
// clears every button's background, so the switches' colour must not come from a class alone.
test("notification switches show on and off, even inside Arise Mail", () => {
  const src = readFileSync(new URL("../client/src/components/PluginNotify.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../client/src/components/mail/mail.css", import.meta.url), "utf8");
  assert.match(css, /\.amail button \{[^}]*background: none/, "why: Mail clears button backgrounds");
  assert.match(src, /role="switch"[\s\S]{0,400}style=\{\{ background: on \? "#34c759" : "#d1d1d6" \}\}/, "the track colour is inline");
});

test("the Add button under 'Never notify me about' shows inside Arise Mail too", () => {
  const src = readFileSync(new URL("../client/src/components/PluginNotify.tsx", import.meta.url), "utf8");
  assert.match(src, /style=\{\{ background: "#111827", color: "#ffffff" \}\} data-testid="notify-add"/);
});
