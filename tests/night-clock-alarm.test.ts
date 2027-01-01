// Night Clock's wake-up alarm (Dec 31, 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanAlarm, nextAlarm, ringingNow, untilText } from "../shared/nightAlarm";

test("the next ring, on the days picked", () => {
  const a = cleanAlarm({ on: true, time: "06:30", days: [1, 2, 3, 4, 5] });
  const thu = new Date(2026, 11, 31, 22, 0); // Thursday night
  const n = nextAlarm(a, thu)!;
  assert.deepEqual([n.getDay(), n.getHours(), n.getMinutes()], [5, 6, 30]);
  const fri = new Date(2027, 0, 1, 7, 0);
  assert.equal(nextAlarm(a, fri)!.getDay(), 1); // skips the weekend
  assert.equal(nextAlarm({ ...a, on: false }, thu), null);
  assert.equal(untilText(n, thu), "in 8 hr 30 min");
});

test("it rings for up to 30 minutes, not after Stop, and not while snoozed", () => {
  const a = cleanAlarm({ on: true, time: "06:30", days: [5] });
  const t = new Date(2027, 0, 1, 6, 31);
  assert.equal(ringingNow(a, t, "", 0), true);
  assert.equal(ringingNow(a, new Date(2027, 0, 1, 7, 5), "", 0), false);
  assert.equal(ringingNow(a, t, "2027-01-01", 0), false);
  assert.equal(ringingNow(a, t, "", t.getTime() + 60_000), false);
});

test("wired: settings, the sunrise screen, and the alarm on the phone", () => {
  const s = readFileSync("client/src/pages/AmbientStandby.tsx", "utf8");
  for (const t of ['data-testid="standby-alarm-settings"', 'data-testid="standby-alarm"', 'data-testid="standby-snooze"', 'data-testid="standby-stop"', "scheduleAlarm(next)"]) assert.ok(s.includes(t), t);
  assert.match(readFileSync("client/src/pages/AmbientStandby.css", "utf8"), /@keyframes ambient-sunrise/);
});
