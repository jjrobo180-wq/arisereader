// Sleep made simple (the owner, Jan 1, 2027: "a user should be able to choose how to track their sleep and it should be
// explained correctly and easier and be one of the first things they see … this entire plugin looks messy"; he picked
// screen 1 of the prototype and asked to clean up the main screen).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SLEEP_TRACKS, cleanSleep } from "../shared/fitSleep";

test("the way you track is saved, and only real ways", () => {
  assert.equal(cleanSleep({ goalH: 8, nights: [], track: "watch" })?.track, "watch", "kept even before any night");
  assert.equal(cleanSleep({ goalH: 8, nights: [], track: "tap", schedule: { bed: "22:30", wake: "06:30" } })?.track, "tap");
  assert.equal(cleanSleep({ goalH: 8, nights: [{ bed: 0, wake: 1 }], track: "nope", schedule: { bed: "22:30", wake: "06:30" } })?.track, undefined);
  assert.deepEqual(SLEEP_TRACKS.map((t) => t.id), ["watch", "tap", "bed", "morning", "manual"]);
  for (const t of SLEEP_TRACKS) assert.ok(t.line.length > 20 && t.line.length < 90, `${t.id}: one plain sentence`);
  assert.deepEqual(SLEEP_TRACKS.filter((t) => t.tag).map((t) => t.tag), ["Most accurate", "Simple", "Smart alarm", "Least effort"]);
});

test("a new Sleep asks how to track first, and Change asks again", () => {
  const ui = readFileSync("client/src/pages/fit/QuietSleep.tsx", "utf8");
  assert.match(ui, /if \(!sleep\.track && !sleep\.nights\.length\) return <QpPage testId="quiet-sleep">/);
  assert.match(ui, /return onClose \? <QpHead title="Sleep" sub=\{wayLine\}/, "inside a hub, only the hub's title");
  assert.match(ui, /How do you want to track your sleep\?/);
  assert.match(ui, /Or type your nights in yourself/);
  assert.match(ui, /Tracking with \{way \? way\.short : "the Going to bed button"\}/);
  assert.match(ui, /data-testid="qs-way-change"/);
  assert.match(ui, /Your nights stay when you switch/);
  assert.match(ui, /if \(t === "morning"\) setPhoneGuessOn\(true\);/);
  assert.match(ui, /await connectHealth\(\); const n = await syncHealthSleep\(update\);/);
  assert.match(ui, /if \(t === "bed"\) lab\("pillow"\);/, "phone on the bed stays Premium");
});

test("the main screen is three pages and one button for your way", () => {
  const ui = readFileSync("client/src/pages/fit/QuietSleep.tsx", "utf8");
  assert.match(ui, /type Tab = "today" \| "week" \| "tonight";/);
  assert.doesNotMatch(ui, /trail="Sleep Score"/, "no second title");
  assert.doesNotMatch(ui, /sub=\{weekRead\(data\.sleep\)\}/);
  assert.match(ui, /way\?\.id === "tap" \|\| !way \? <QpButton kind="main" big wide onClick=\{start\} testId="qs-start">/);
  assert.match(ui, /way\.id === "manual" \? <QpButton kind="main" big wide onClick=\{\(\) => setSheet\("log"\)\} testId="qs-log-open">/);
  assert.match(ui, /\{tab === "week" && <>[\s\S]*data-testid="qs-week-stats"[\s\S]*<Trends [\s\S]*<Insights [\s\S]*<History /);
  assert.match(ui, /\{tab === "tonight" && <>[\s\S]*data-testid="qs-remind-setup"/);
  const last = ui.slice(ui.indexOf("function LastNight("), ui.indexOf("/** Hours slept per night"));
  assert.doesNotMatch(last, /sc\.parts\.map/, "the score's three bars are gone from last night");
});
