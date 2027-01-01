// Workout programs on a page of their own, with real photos and Pause / Switch / End (the owner, Jan 1, 2027);
// Linked accounts (was Arise Bank); messages never tint the strip behind the clock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pauseProgram, runningProgram, startProgram, cleanFit, emptyFit } from "../shared/fit";
const read = (p: string) => readFileSync(p, "utf8");

test("a paused program isn't followed; resume keeps its place; switching starts the new one fresh", () => {
  const d = { program: { id: "upper-lower", started: "2026-12-14", done: ["u1@2026-12-15"] } };
  const p = pauseProgram(d, true, new Date("2027-01-01T10:00:00Z"));
  assert.equal(runningProgram(p), undefined);
  assert.equal(p.program!.paused, "2027-01-01T10:00:00.000Z");
  const r = pauseProgram(p, false);
  assert.deepEqual(r.program, d.program, "resume picks up where it left off");
  assert.deepEqual(startProgram(r, "five-by-five", new Date("2027-01-02T00:00:00Z")).program, { id: "five-by-five", started: "2027-01-02T00:00:00.000Z", done: [] });
  assert.equal(cleanFit({ ...emptyFit(), program: { ...d.program, paused: "2027-01-01" } } as any).program?.paused, "2027-01-01", "kept when saved");
});

test("Workout programs is its own page, with the program you're on and Pause, Switch and End", () => {
  const train = read("client/src/pages/fit/FitTrain.tsx"), list = read("client/src/pages/fit/FitProgramList.tsx");
  assert.match(train, /if \(goto === "programs"\) return <div data-testid="fit-programs-page">/);
  for (const id of ["fit-program-now-pause", "fit-program-now-switch", "fit-program-now-end"]) assert.ok(list.includes(id), id);
  assert.match(train, /fit-program-pause/);
  assert.match(list, /<ProgramPhoto p=\{p\} size=\{64\} \/>/, "a real photo beside each program");
  assert.match(read("client/src/pages/fit/fitArt.tsx"), /images\.pexels\.com\/photos/);
});

test("the bank page is Linked accounts, and a message never colors the strip behind the clock", () => {
  assert.match(read("client/src/components/family-hub/BundleApp.tsx"), /id === "arise-bank" \? "Linked accounts"/);
  assert.match(read("client/src/components/bank/BankApp.tsx"), /<h2>Linked accounts<\/h2>/);
  assert.match(read("client/src/lib/clockStrip.ts"), /if \(isMessage\(el, win\)\) continue;/);
});
