// Study (shared/study.ts, components/study/StudyApp.tsx): Quizlet-style sets in every hub.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  cleanStudy, dueToday, emptyStudy, filterSets, formatTime, learnCounts, learnQuestion, learnQueue, matchTiles, newCard, newSet,
  parseTerms, sampleSet, testLabel, toggleDue, updateCard, whenLabel, MATCH_PAIRS, type StudySet,
} from "../shared/study";
import { FAMILY_SECTIONS, TOGGLEABLE } from "../shared/familyHub";
import { HUB_TABS } from "../shared/teacherHub";
import { PLUGINS } from "../shared/pluginStore";

let n = 0;
const id = () => `id${++n}`;
const set = (over: Partial<StudySet> = {}): StudySet => ({ ...sampleSet(id, "2026-12-01"), ...over });

test("saved data is read back safely", () => {
  assert.deepEqual(cleanStudy(null), emptyStudy());
  const raw = { sets: [{ id: "a", name: "X", cards: [{ id: "c1", term: "t", def: "d", known: true }, { id: "c1", term: "dup" }, { id: "bad id!", term: "x" }], testDate: "nope" }, { id: "a" }], todos: "x", done: {} };
  const d = cleanStudy(raw);
  assert.equal(d.sets.length, 1);
  assert.equal(d.sets[0].cards.length, 1);
  assert.equal(d.sets[0].testDate, "");
  assert.deepEqual(d.todos, []);
});

test("a pasted list becomes terms, the way Quizlet and spreadsheets copy them", () => {
  assert.deepEqual(parseTerms("Cell\tSmallest unit of life\nAtom - Smallest unit of matter\nPi: 3.14\n\nLonely"), [
    { term: "Cell", def: "Smallest unit of life" }, { term: "Atom", def: "Smallest unit of matter" }, { term: "Pi", def: "3.14" }, { term: "Lonely", def: "" },
  ]);
});

test("Due today: new sets to start, reviews before a test, and a Learn round the day before", () => {
  const today = "2026-12-16";
  const fresh = set({ id: "s1", name: "Fresh" });
  const soon = set({ id: "s2", name: "Soon", testDate: "2026-12-17", studiedAt: "2026-12-15" });
  const done = set({ id: "s3", name: "Done", studiedAt: "2026-12-10" });
  done.cards = done.cards.map((c) => ({ ...c, known: true }));
  const data = { sets: [fresh, soon, done], todos: [{ id: "t1", title: "Practice test", setId: "s2", day: today, done: false }], done: {} };
  const due = dueToday(data, today);
  assert.deepEqual(due.map((d) => d.title), ["Start Fresh", "Learn round: Soon", "Practice test"]);
  assert.equal(due[1].mode, "learn");
  const after = toggleDue(data, due[0], today);
  assert.ok(dueToday(after, today)[0].done);
  assert.equal(testLabel(soon, today), "Test tomorrow");
  assert.equal(whenLabel(done, today), "6 days ago");
  assert.deepEqual(filterSets([fresh, soon, done], "soon", today).map((s) => s.id), ["s2"]);
});

test("Learn asks the cards still being learned first, with one right answer among the choices", () => {
  const s = set();
  s.cards[0] = { ...s.cards[0], known: true };
  s.cards[1] = { ...s.cards[1], seen: true, misses: 3 };
  const q = learnQueue(s, false, 5);
  assert.equal(q.length, s.cards.length - 1);
  assert.equal(q[0], s.cards[1].id);
  const question = learnQuestion(s, s.cards[2].id, 5)!;
  assert.equal(question.options.length, 4);
  assert.equal(question.options.filter((o) => o === question.answer).length, 1);
  assert.deepEqual(learnCounts(s), { mastered: 1, familiar: 1, fresh: s.cards.length - 2 });
  const d = updateCard({ sets: [s], todos: [], done: {} }, s.id, s.cards[2].id, { known: true }, "2026-12-16");
  assert.equal(d.sets[0].studiedAt, "2026-12-16");
  assert.ok(d.sets[0].cards[2].known && d.sets[0].cards[2].seen);
});

test("Match deals up to six pairs and keeps a readable time", () => {
  const tiles = matchTiles(set(), 9);
  assert.equal(tiles.length, MATCH_PAIRS * 2);
  assert.equal(new Set(tiles.map((t) => t.pair)).size, MATCH_PAIRS);
  assert.equal(matchTiles({ cards: [newCard("a", "x", "y")] }, 1).length, 2);
  assert.equal(formatTime(28400), "28.4s");
  assert.equal(formatTime(65200), "1:05.2");
  assert.equal(newSet("z", "2026-12-16").cards.length, 0);
});

test("Study is a plugin in every hub, saved to the account", () => {
  assert.ok(FAMILY_SECTIONS.includes("study") && TOGGLEABLE.includes("study"));
  assert.ok((HUB_TABS as readonly string[]).includes("study"));
  for (const p of ["life-study", "work-study"]) assert.ok(PLUGINS.some((x) => x.id === p), p);
  const app = readFileSync(new URL("../client/src/components/study/StudyApp.tsx", import.meta.url), "utf8");
  assert.match(app, /useAppData<StudyData>\("study", cleanStudy\)/);
  assert.match(app, /useHubTasks\(\)/);
  const life = readFileSync(new URL("../client/src/components/family-hub/lifeApps.tsx", import.meta.url), "utf8");
  assert.match(life, /study: \(p\) => <StudyApp /);
  const work = readFileSync(new URL("../client/src/pages/TeacherHub.tsx", import.meta.url), "utf8");
  assert.match(work, /tab === "study" && <StudyApp /);
  const members = readFileSync(new URL("../client/src/components/family-hub/Members.tsx", import.meta.url), "utf8");
  assert.match(members, /study: \{ label: "Study"/);
});
