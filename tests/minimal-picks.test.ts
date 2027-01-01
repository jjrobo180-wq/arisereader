// The owner's picks from the minimal prototypes (Dec 31, 2026): Potty Training 5 (Timeline), Document Sign 2 + 5
// (Focus, then Timeline), Personal Trainer Hub 4 + 5 (Tiles, then Timeline).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Potty Training opens on the week strip and today's timeline", () => {
  const s = readFileSync("client/src/components/pro/potty/Simple.tsx", "utf8");
  assert.match(s, /<PottyTimeline kidName=\{kid\.name\}/);
  assert.doesNotMatch(s, /<Panel tone="night" className="text-center">/);
  assert.match(readFileSync("client/src/components/pro/potty/PottyTimeline.tsx", "utf8"), /data-testid="potty-timeline"/);
});

test("Document Sign opens on what needs you, then the latest as a timeline", () => {
  const s = readFileSync("client/src/components/sign/SignApp.tsx", "utf8");
  assert.match(s, /<SignFocus inbox=\{inbox\}/);
  const f = readFileSync("client/src/components/sign/SignFocus.tsx", "utf8");
  for (const t of ['data-testid="sign-focus-open"', 'data-testid="sign-timeline"', "You're all caught up"]) assert.ok(f.includes(t), t);
});

test("Personal Trainer Hub opens on the next session, four tiles and today's timeline", () => {
  const s = readFileSync("client/src/pages/trainer/TrainerApp.tsx", "utf8");
  assert.match(s, /<TrainerToday token=\{token\} data=\{data\}/);
  for (const t of ['"tr-tile-add"', '"tr-tile-program"', '"tr-tile-message"', '"tr-tile-book"', 'data-testid="tr-timeline"']) assert.ok(s.includes(t), t);
});
