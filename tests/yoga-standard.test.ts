// Yoga up to standard (Dec 31, 2026): Build a flow, a 30-day challenge, favorites and a daily reminder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanFit } from "../shared/fit";
import { CHALLENGE_ORDER, YOGA_FOCUS, buildFlow, builtMinutes, challengeDay, cleanYogaPlan } from "../shared/yogaPlus";
import { SESSION_BY_ID } from "../shared/fitSessions";

test("a built flow is about the length picked, opens with breath, ends in rest, and never does one side only", () => {
  for (const f of YOGA_FOCUS) for (const m of [10, 20, 30, 45]) {
    const x = buildFlow({ minutes: m, focus: f.id, level: "Intermediate", date: "2026-12-31" });
    assert.ok(Math.abs(builtMinutes(x) - m) <= 3, `${f.id} ${m}: ${builtMinutes(x)}`);
    assert.equal(x.phases[0].name, "Seated breathing");
    assert.equal(x.phases[x.phases.length - 1].name, "Final rest");
    const names = x.phases.map((p) => p.name);
    for (const n of names) if (/, left$/.test(n)) assert.ok(names.includes(n.replace(/left$/, "right")), `${f.id}: ${n}`);
  }
  assert.ok(buildFlow({ minutes: 20, focus: "hips", level: "Beginner", date: "2026-12-31" }).phases.length > 6);
});

test("the 30-day challenge counts days with a flow and picks the next one", () => {
  assert.equal(CHALLENGE_ORDER.length, 30);
  for (const id of CHALLENGE_ORDER) assert.ok(SESSION_BY_ID.has(id), id);
  const plan = { favs: [], challenge: { start: "2026-12-29" } };
  const c = challengeDay(plan, new Set(["2026-12-29", "2026-12-30"]), "2026-12-31")!;
  assert.deepEqual([c.day, c.done, c.flow], [3, 2, CHALLENGE_ORDER[2]]);
  assert.equal(challengeDay({ favs: [] }, new Set(), "2026-12-31"), null);
});

test("favorites, the challenge and the reminder are kept", () => {
  const y = cleanYogaPlan({ favs: ["yoga-hips", "yoga-hips", "bad"], challenge: { start: "2026-12-29" }, remind: { on: true, time: "06:30" } })!;
  assert.deepEqual(y.favs, ["yoga-hips"]);
  assert.equal(cleanFit({ yoga: y }).yoga?.remind?.time, "06:30");
});

test("wired: the Yoga screen has the builder, challenge, reminder and favorites", () => {
  const s = readFileSync("client/src/pages/fit/FitApps.tsx", "utf8");
  assert.match(s, /\{kind === "yoga" && <YogaExtras /);
  assert.match(s, /data-testid="fit-yoga-fav"/);
  const y = readFileSync("client/src/pages/fit/FitYogaPlus.tsx", "utf8");
  for (const t of ['testId="fit-yoga-build"', 'testId="fit-yoga-challenge-join"', 'testId="fit-yoga-remind"']) assert.ok(y.includes(t), t);
});
