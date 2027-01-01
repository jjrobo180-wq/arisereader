// Potty Training: every screen and sheet in the plugin's iOS look, day and night, with symbols in place of emoji in
// the controls, and the timer ring's words inside the ring (the owner, Jan 1, 2027).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (f: string) => readFileSync(`client/src/components/pro/potty/${f}`, "utf8");

test("the shared parts draw the iOS kit's colours, so every screen follows day and night", async () => {
  const theme = read("theme.tsx");
  assert.match(theme, /ink: "var\(--label, #1F2544\)"/);
  assert.match(theme, /line: "var\(--sep, #E3E8F1\)"/);
  assert.match(theme, /\.ios \.potty-app \.bg-white \{ background: var\(--card\) !important; \}/);
  const { stripEmoji } = await import("../client/src/components/pro/potty/theme");
  assert.equal(stripEmoji("🏠 Home"), "Home");
  assert.equal(stripEmoji("🗣️ You asked"), "You asked");
  assert.equal(stripEmoji("Not sure"), "Not sure");
});

test("the log sheet and the profile are iOS sheets: Cancel and Save on top, grouped rows, symbols for each kind", () => {
  const log = read("LogSheet.tsx"), app = read("PottyApp.tsx");
  assert.match(log, /<NativeSheet title=\{editing \? "Edit Entry" : `Log for \$\{kid\.name\}`\} onClose=\{onClose\} onDone=\{save\}/);
  assert.match(log, /const \{ Icon, color \} = kindLook\(k\)/);
  assert.doesNotMatch(log, /KINDS\[k\]\.emoji|🙋|🏠|🍽️/);
  assert.match(app, /<NativeSheet title=\{`\$\{k\.name\}'s Profile`\}[\s\S]*?doneLabel="Save"/);
  assert.match(app, /<IosSeg value=\{tab\} onChange=\{setTab\} label="Profile pages"/);
  assert.match(app, /return <IosPage accent=\{POTTY_ACCENT\} className="pt-form" testId="potty-setup">/);
  assert.doesNotMatch(app, /🚽✨|<Modal /);
});

test("lists and charts use the kinds' symbols and dots, not emoji", () => {
  assert.match(read("History.tsx"), /<KindIcon kind=\{e\.kind\} size=\{24\} \/>/);
  assert.doesNotMatch(read("History.tsx"), /KINDS\[e\.kind\]\.emoji/);
  assert.doesNotMatch(read("Agenda.tsx"), /\{l\.emoji\}|🚽 \{sitText/);
  assert.doesNotMatch(read("Simple.tsx"), /KINDS\[e\.kind\]\.emoji|🔔 Notify/);
});

test("the ring's centre fits inside the ring: the minutes big on their own line", () => {
  const ios = read("PottyIos.tsx");
  assert.match(ios, /data-testid="potty-interval">\{interval\} min<\/div>/);
  assert.match(ios, /maxWidth: 176/);
  assert.doesNotMatch(ios, />Every \{interval\} min</);
});

test("round two: no dark blocks, the child's screens in the new look, and the log sheet never scrolls sideways", () => {
  const theme = readFileSync("client/src/components/pro/potty/theme.tsx", "utf8");
  assert.doesNotMatch(theme, /tone === "night" \? "#1C1C1E"/, "the old dark block is a kit card");
  assert.match(theme, /\.pt-night \[class\*="text-white\/"\]/);
  const kid = readFileSync("client/src/components/pro/potty/KidMode.tsx", "utf8");
  // Jan 1, 2027: the sticker celebration is gone; the sit timer and the potty-time alert are left.
  assert.equal((kid.match(/bg="var\(--ptk-bg\)" className=\{kidClass\(\)\}/g) || []).length, 2, "sit timer and potty-time alert");
  assert.doesNotMatch(kid, /C\.night|#3B4A9A|#2E6FD8/);
  const log = readFileSync("client/src/components/pro/potty/LogSheet.tsx", "utf8");
  assert.match(log, /\.pt-form \{ overflow-x: hidden; overflow-x: clip; touch-action: pan-y; \}/);
  assert.doesNotMatch(readFileSync("client/src/components/pro/potty/Rewards.tsx", "utf8"), /!bg-white\/15|inset 0 0 0 1\.5px/);
});
