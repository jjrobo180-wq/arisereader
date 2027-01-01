// The program library (shared/fitPrograms.ts): 100 more programs, sorted by who they're for, goal,
// experience and length, each with instructions, and every exercise with its YouTube form video.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CATALOG_BY_ID, PROGRAMS, PROGRAM_BY_ID, PROGRAM_GOALS, repRange } from "../shared/fit";
import { PROGRAM_SPEC_ERRORS, parseItems } from "../shared/fitProgramKit";
import { MORE_PROGRAMS, filterPrograms, fmtReps, programFor, programGoal, programLength, programTag } from "../shared/fitPrograms";
import { videoFor } from "../shared/fitVideos";

test("300 more programs: 80 for women, 80 for men, 140 for anyone, ids and names unique", () => {
  assert.equal(MORE_PROGRAMS.length, 300);
  assert.equal(MORE_PROGRAMS.filter((p) => p.for === "Women").length, 80);
  assert.equal(MORE_PROGRAMS.filter((p) => p.for === "Men").length, 80);
  assert.equal(MORE_PROGRAMS.filter((p) => !p.for).length, 140);
  assert.equal(PROGRAM_BY_ID.size, PROGRAMS.length);
  assert.equal(new Set(PROGRAMS.map((p) => p.name)).size, PROGRAMS.length);
  for (const p of MORE_PROGRAMS) assert.ok(PROGRAMS.includes(p), p.id);
});

test("every line of every program reads, and every exercise is in the catalog with a video", () => {
  assert.deepEqual(PROGRAM_SPEC_ERRORS, []);
  for (const p of MORE_PROGRAMS) {
    assert.ok(p.days.length >= 1 && p.days.length <= 7, p.id);
    for (const d of p.days) {
      assert.ok(d.items.length >= 1, `${p.id} ${d.name}`);
      for (const it of d.items) {
        assert.ok(CATALOG_BY_ID.has(it.exId), `${p.id}: ${it.exId}`);
        assert.ok(videoFor(it.exId), `${p.id}: ${it.exId} has a video`);
        assert.ok(it.sets >= 1 && it.sets <= 10, `${p.id}: ${it.exId} sets`);
        assert.ok(it.rest >= 0 && it.rest <= 300, `${p.id}: ${it.exId} rest`);
        const r = repRange(it.reps);
        assert.ok(r.secs || r.hi === 99 || (r.lo >= 1 && r.hi <= 30), `${p.id}: ${it.exId} reps ${it.reps}`);
      }
    }
  }
});

test("every new program has instructions, a real blurb and sensible numbers", () => {
  for (const p of MORE_PROGRAMS) {
    assert.ok((p.how?.length ?? 0) >= 2, `${p.id} how`);
    assert.ok(p.blurb.length >= 60, `${p.id} blurb`);
    assert.ok(p.daysPerWeek >= 2 && p.daysPerWeek <= 6, `${p.id} days/week`);
    assert.ok([4, 6, 8, 10, 12, 16].includes(p.weeks), `${p.id} weeks`);
    assert.ok(PROGRAM_GOALS.includes(p.focus!), `${p.id} goal`);
  }
});

test("each category has programs in it", () => {
  for (const g of PROGRAM_GOALS) assert.ok(filterPrograms(PROGRAMS, { goal: g }).length >= 5, g);
  for (const l of ["Beginner", "Intermediate", "Advanced"] as const) assert.ok(filterPrograms(PROGRAMS, { level: l }).length >= 10, l);
  for (const l of ["short", "mid", "long"] as const) assert.ok(filterPrograms(PROGRAMS, { length: l }).length >= 10, l);
  for (const w of ["Women", "Men", "Anyone"] as const) assert.ok(filterPrograms(PROGRAMS, { who: w }).length >= 30, w);
  // The first programs are filed too.
  assert.equal(programGoal(PROGRAM_BY_ID.get("five-by-five")!), "Get stronger");
  assert.equal(programFor(PROGRAM_BY_ID.get("ppl")!), "Anyone");
  const w = filterPrograms(PROGRAMS, { who: "Women", goal: "Glutes & legs", level: "Beginner" });
  assert.ok(w.length >= 2 && w.every((p) => p.for === "Women" && p.level === "Beginner"));
  assert.equal(programLength(PROGRAM_BY_ID.get("w-glute-lab")!), "long");
});

test("program lines: notes, rests and times", () => {
  assert.deepEqual(parseItems("bulgarian-split-squat 3x8-10 90 | each leg; plank 3x45s"), [
    { exId: "bulgarian-split-squat", sets: 3, reps: "8-10", rest: 90, note: "each leg" },
    { exId: "plank", sets: 3, reps: "45s", rest: 90 },
  ]);
  assert.equal(fmtReps("1200s"), "20 min");
  assert.equal(fmtReps("45s"), "45 sec");
  assert.equal(fmtReps("150s"), "2:30 min");
  assert.equal(fmtReps("8-12"), "8-12");
  assert.equal(programTag(PROGRAM_BY_ID.get("w-glute-lab")!), "For women · Intermediate · Glutes & legs");
});

test("Programs is first under Train, above Build a workout, and the browser filters in the page", () => {
  const week = readFileSync(new URL("../client/src/pages/fit/FitWeek.tsx", import.meta.url), "utf8");
  assert.ok(week.includes('data-testid="fit-week-programs"') && !week.includes('["build", "Build a workout"'), "programs lead; building is in My workouts");
  assert.ok(week.indexOf('{ title: "Workout programs", items: [') < week.indexOf('["programs", "Workout programs"'));
  const train = readFileSync(new URL("../client/src/pages/fit/FitTrain.tsx", import.meta.url), "utf8");
  assert.match(train, /<ProgramBrowser programs=\{PROGRAMS\}/);
  assert.match(train, /testId="fit-program-how"/);
  const list = readFileSync(new URL("../client/src/pages/fit/FitProgramList.tsx", import.meta.url), "utf8");
  for (const l of ["Who it's for", "Goal", "Experience", "Length"]) assert.ok(list.includes(`label="${l}"`), l);
});

// Dec 12, 2026: "add 200 more different, quality, fill in every category". Every pairing of who it's for and
// goal has programs, and so does every pairing of who and level, and of who and length.
test("every category is filled: each goal, level and length for women, men and anyone", () => {
  const whos = ["Women", "Men", undefined] as const;
  for (const who of whos) {
    const mine = MORE_PROGRAMS.filter((p) => p.for === who);
    for (const g of PROGRAM_GOALS) assert.ok(mine.filter((p) => p.focus === g).length >= 5, `${who ?? "Anyone"} ${g}`);
    for (const l of ["Beginner", "Intermediate", "Advanced"] as const) assert.ok(mine.filter((p) => p.level === l).length >= 10, `${who ?? "Anyone"} ${l}`);
    for (const len of ["short", "mid", "long"] as const) assert.ok(mine.filter((p) => programLength(p) === len).length >= 8, `${who ?? "Anyone"} ${len}`);
  }
  // no two programs share the same days (no copies under a new name)
  const sig = (p: (typeof MORE_PROGRAMS)[number]) => p.days.map((d) => d.items.map((i) => i.exId).join(",")).join("|");
  assert.equal(new Set(MORE_PROGRAMS.map(sig)).size, MORE_PROGRAMS.length);
});
