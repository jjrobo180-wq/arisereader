// Potty Training, simpler and smarter (the owner, Jan 1, 2027: "Get rid of the ai voice, get rid of the stickers…
// the look is just not what I'm looking for which is matching the rest of the plugin, I'm also confused about the
// timer, there's no stop button. Also when a person tracks food, the timer should start on its own… make it better,
// simpler"). Run with: npx tsx --test tests/potty-simpler.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AFTER_DRINK_MIN, AFTER_MEAL_MIN, cleanData, isWin, timerAfter, timerWhy, winsSincePrize, type Entry } from "../shared/pro/potty";

const read = (f: string) => readFileSync(`client/src/components/pro/potty/${f}`, "utf8");
const now = new Date(2027, 0, 1, 15, 0).getTime(), min = 60_000;
const at = (o: Partial<Parameters<typeof timerAfter>[1]> = {}) => ({ kid: "k", at: now, now, interval: 90, current: null, ...o });

test("the timer starts by itself: a trip starts the usual gap, eating and drinks bring the next try to 20 minutes after", () => {
  assert.deepEqual(timerAfter("pee", at()), { kid: "k", endAt: now + 90 * min, minutes: 90, why: "since the last trip" });
  assert.equal(timerAfter("acc-pee", at())!.why, "after the accident");
  assert.deepEqual(timerAfter("food", at()), { kid: "k", endAt: now + AFTER_MEAL_MIN * min, minutes: 20, why: "after eating" });
  assert.equal(timerAfter("drink", at())!.endAt, now + AFTER_DRINK_MIN * min);
  assert.equal(timerAfter("night-dry", at())!.minutes, 10);
  // Eating never puts a sooner try off; it does bring a later one closer.
  const soon = { kid: "k", endAt: now + 10 * min, minutes: 90 };
  assert.equal(timerAfter("food", at({ current: soon })), soon);
  const later = { kid: "k", endAt: now + 80 * min, minutes: 90 };
  assert.equal(timerAfter("food", at({ current: later }))!.endAt, now + 20 * min);
  // Something logged for long ago, and notes, leave it alone.
  assert.equal(timerAfter("food", at({ at: now - 45 * min, current: later })), later);
  assert.equal(timerAfter("note", at({ current: later })), later);
  assert.equal(timerWhy({ kid: "k", endAt: 0, minutes: 90, why: "since the last trip" }), "every 90 min");
  assert.equal(timerWhy({ kid: "k", endAt: 0, minutes: 20, why: "after eating" }), "after eating");
});

test("the page: a Stop button under the timer, Ate and Drank one tap away, and Settings' switch for the timer", () => {
  const ios = read("PottyIos.tsx"), app = read("PottyApp.tsx");
  assert.match(ios, /testId="potty-stop"/); assert.match(ios, /testId="potty-restart"/);
  assert.match(ios, /\["food", "Ate", Utensils/); assert.match(ios, /\["drink", "Drank", CupSoda/);
  assert.match(ios, /\{kid\.name\} · \{timerWhy\(t\)\}/);
  assert.match(app, /const next = data\.autoTimer \? timerAfter\(kind,/);
  assert.match(app, /title="Timer Starts by Itself"/);
  assert.match(app, /if \(a === "stop"\) \{ set\(\(d\) => \(\{ \.\.\.d, timer: null \}\)\)/);
  assert.equal(cleanData({}).autoTimer, true); assert.equal(cleanData({ autoTimer: false }).autoTimer, false);
  assert.equal(cleanData({ timer: { kid: "k", endAt: 5, minutes: 20, why: "after eating" } }).timer?.why, "after eating");
});

test("no voice and no stickers: nothing speaks, a win is a short line, and rewards count wins by themselves", () => {
  const theme = read("theme.tsx"), kid = read("KidMode.tsx"), app = read("PottyApp.tsx"), rewards = read("Rewards.tsx");
  assert.doesNotMatch(theme, /speakCharacterAI|speechSynthesis/);
  assert.match(theme, /export function say\(_text: string, _on\?: boolean\) \{ \/\* no voice \*\/ \}/);
  assert.doesNotMatch(kid, /say\(|STICKERS|Celebrate|Confetti|🚽|💧|💩|🪑|💦|⏰|🫧/);
  assert.doesNotMatch(app, /Celebrate|title="Voice"|stickers: \[\.\.\.d\.stickers/);
  assert.match(app, /data-testid="potty-toast"/);
  assert.doesNotMatch(rewards, /\.stickers|Sticker collection|Pick a sticker/);
  assert.equal(cleanData({ voice: true }).voice, false);
  const kidRow = { id: "k", tryStickers: false, goal: 5 } as any;
  assert.equal(isWin("pee", kidRow), true); assert.equal(isWin("try", kidRow), false); assert.equal(isWin("try", { tryStickers: true }), true);
  const logs = [{ id: "1", kid: "k", at: 1, kind: "pee" }, { id: "2", kid: "k", at: 5, kind: "poop" }, { id: "3", kid: "k", at: 6, kind: "acc-pee" }] as Entry[];
  assert.equal(winsSincePrize(logs, [], kidRow), 2);
  assert.equal(winsSincePrize(logs, [{ kid: "k", at: 2 }], kidRow), 1, "a prize starts the count again");
});

test("the log sheet: the plugin's symbols in a grid, the rarer kinds behind More, edge to edge with no grey frame", () => {
  const log = read("LogSheet.tsx");
  assert.match(log, /const MAIN: Kind\[\] = \["pee", "poop", "both", "try", "acc-pee", "food", "drink", "dry"\];/);
  assert.match(log, /data-testid="potty-kind-more"/);
  assert.match(log, /rootClass="pt-sheet"/);
  assert.match(log, /\.pt-sheet \.arise-sheet > \.overflow-y-auto \{ padding-left: 0; padding-right: 0; \}/);
  assert.match(log, /The next potty try moves to/);
});
