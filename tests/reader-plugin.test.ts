// Arise Reader as a plugin in every hub (the owner, Dec 22, 2026: "The Collection", built to TestFlight).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  readerPages, isReaderPage, isToolTab, READER_TOOL_TABS, byPoints, classGlance, cleanStudents, countLines, filterRoster, greeting, helloName, isReaderPluginTab, needsToday,
  readerRole, shortSchool, studentStatus, waitingFor,
} from "../shared/readerPlugin";
import { ADMIN_SECTIONS, SETTINGS_SECTIONS } from "../client/src/lib/adminSections";
import { pluginsFor, pluginTier, pluginShelf } from "../shared/pluginStore";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
/** The Reader's own pages (HubReaderTools.tsx loads CSS, so its list is read as text). */
const READER_TABS = JSON.parse(/export const READER_TABS = (\[[^\]]+\])/.exec(read("client/src/components/teacher-hub/HubReaderTools.tsx"))![1]) as string[];

test("who the plugin is for", () => {
  assert.equal(readerRole({ role: "teacher" }), "staff");
  assert.equal(readerRole({ role: "student", isAdmin: true }), "staff");
  assert.equal(readerRole({ role: "parent" }), "parent");
  assert.equal(readerRole({ role: "personal" }), "none");
  assert.equal(readerRole(null), "none");
});

test("every page and every setting of the Reader is in the plugin (the owner, Dec 22, 2026)", () => {
  const teacher = readerPages({ role: "staff" }).map((p) => p.id);
  const admin = readerPages({ role: "staff", isAdmin: true }).map((p) => p.id);
  // Every item of the Reader page's own menu (pages/TeacherReader.tsx MENU).
  const menu = read("client/src/pages/TeacherReader.tsx").split("const MENU")[1].split("];")[0];
  const ids = [...menu.matchAll(/id: "([a-zA-Z]+)"/g)].map((m) => m[1]);
  assert.ok(ids.length >= 17, `menu read: ${ids.length}`);
  for (const id of ids) assert.ok(teacher.includes(id), `teacher page ${id}`);
  // Every admin console section and every part of its Settings, Banners included.
  // Settings is there part by part (below).
  for (const a of ADMIN_SECTIONS.filter((x) => x.id !== "settings")) assert.ok(admin.includes(`admin:${a.id}`), `admin ${a.id}`);
  for (const p of SETTINGS_SECTIONS) assert.ok(admin.includes(`settings:${p.id}`), `settings ${p.id}`);
  assert.ok(admin.includes("settings:banners"));
  assert.ok(!teacher.some((id) => id.startsWith("admin")), "only the admin has the console");
  // A parent's pages; Prizes only at a prize school.
  const parent = readerPages({ role: "parent", prizes: true }).map((p) => p.id);
  for (const id of ["reader", "children", "prizes", "leaderboard", "whatsnew"]) assert.ok(parent.includes(id), id);
  assert.ok(!readerPages({ role: "parent" }).some((p) => p.id === "prizes"));
  assert.equal(readerPages({ role: "none" }).length, 0);
  // The To Do iPhone app has no website-only pages.
  const app = readerPages({ role: "staff", isAdmin: true, app: true }).map((p) => p.id);
  assert.ok(admin.includes("adminlink:polls") && !app.includes("adminlink:polls"));
  // Every Reader tab is one of the Reader's own.
  for (const t of READER_TOOL_TABS) assert.ok(READER_TABS.includes(t), t);
  assert.ok(isToolTab("readerQuizzes") && !isToolTab("leaderboard"));
  assert.ok(isReaderPage("settings:banners", readerPages({ role: "staff", isAdmin: true })) && !isReaderPage("settings:banners", readerPages({ role: "staff" })));
});

test("names, greeting and school", () => {
  assert.equal(greeting(8), "Good morning");
  assert.equal(greeting(13), "Good afternoon");
  assert.equal(greeting(19), "Good evening");
  assert.equal(helloName("Mr. Robinson"), "Mr. Robinson");
  assert.equal(helloName("Dana Chase"), "Dana");
  assert.equal(helloName(""), "");
  assert.equal(shortSchool("Conservatory Green Middle School (Denver, CO)"), "Conservatory Green MS");
});

test("the class list, the glance and the top readers", () => {
  const kids = cleanStudents([
    { id: 1, displayName: "Maya", totalPoints: 312.44, quizzesTaken: 14, quizzesMastered: 13 },
    { id: 2, display_name: "Jordan", total_points: 268, quizzes_taken: 12, quizzes_mastered: 11 },
    { id: 3, username: "noah", totalPoints: 0, quizzesTaken: 0 },
    null, { id: "x" },
  ]);
  assert.deepEqual(kids.map((k) => k.name), ["Maya", "Jordan", "noah"]);
  assert.equal(kids[0].points, 312.4);
  assert.deepEqual(byPoints(kids).map((k) => k.id), [1, 2, 3]);
  const g = classGlance(kids);
  assert.deepEqual([g.students, g.reading, g.quizzes, g.passed, g.passRate, g.points], [3, 2, 26, 24, 92, 580]);
  const waiting = new Set([2]);
  assert.equal(studentStatus(kids[1], waiting), "waiting");
  assert.equal(studentStatus(kids[2], waiting), "nudge");
  assert.equal(studentStatus(kids[0], waiting), "track");
  assert.deepEqual(filterRoster(kids, "nudge", waiting).map((k) => k.id), [3]);
  assert.deepEqual(filterRoster(kids, "all", waiting, "jor").map((k) => k.id), [2]);
  assert.equal(filterRoster(kids, "top", waiting).length, 3);
});

test("Needs you today: three columns, a few cards each, the rest counted", () => {
  const cols = needsToday({
    joining: [{ id: 1, displayName: "Eli" }, { id: 2, username: "kai" }],
    gradeChanges: [{ id: 9, displayName: "Ava", oldGrade: "4", newGrade: "5" }, { id: 10, username: "lu", newGrade: "6" }],
    answers: [{ id: 5, studentName: "Sofia", bookTitle: "The Giver", status: "pending" }, { id: 6, studentName: "Old", status: "graded" }],
    answersPending: 7,
    books: [{ id: 3, studentName: "Jordan", bookTitle: "Holes" }],
  });
  assert.deepEqual(cols.map((c) => c.id), ["approve", "grade", "requests"]);
  assert.equal(cols[0].total, 4);
  assert.equal(cols[0].cards.length, 3);
  assert.equal(cols[0].more, 1);
  assert.deepEqual(cols[0].cards.map((c) => c.kind), ["join", "join", "grade-change"]);
  assert.equal(cols[0].cards[2].sub, "Grade 4 → 5");
  assert.equal(cols[1].total, 7, "the server's count, not just the answers sent");
  assert.equal(cols[1].cards.length, 1);
  assert.equal(cols[1].more, 6);
  assert.equal(cols[2].cards[0].sub, "“Holes”");
  assert.deepEqual(needsToday({}).map((c) => c.total), [0, 0, 0]);
});

test("the small line under each count", () => {
  const now = Date.parse("2026-12-22T15:00:00Z");
  assert.equal(waitingFor("2026-12-22T09:00:00Z", now), "today");
  assert.equal(waitingFor("2026-12-20T09:00:00Z", now), "2 days");
  assert.equal(waitingFor("nope", now), "");
  const l = countLines({ students: 28, approve: 3, grade: 7, books: 2, oldestApprove: "2 days", newestBook: "today" });
  assert.deepEqual(l, { students: "28 students", approve: "oldest 2 days", grade: "about 14 min", books: "new today" });
  assert.equal(countLines({ students: 1, approve: 0, grade: 0, books: 0 }).grade, "all graded");
  assert.equal(countLines({ students: 28, reading: 25, approve: 0, grade: 0, books: 0 }).students, "25 reading");
});

test("Arise Reader is a plugin in WorkHub and in LifeHub (FamilyHub is LifeHub)", () => {
  for (const hub of ["work", "life"] as const) {
    const p = pluginsFor(hub, { teacher: true }).find((x) => x.id === `${hub}-reader`);
    assert.ok(p, `${hub}: Arise Reader is offered`);
    assert.deepEqual(p!.target, { kind: "officeApp", id: `${hub}-reader`, href: "#/pro?app=reader" });
    assert.equal(pluginTier(p!), "premium");
    assert.equal(pluginShelf(p!), "Super apps");
    // Parents and people who don't teach see it too: it says what it needs inside.
    assert.ok(pluginsFor(hub, { teacher: false }).some((x) => x.id === `${hub}-reader`));
  }
});

test("the hubs open it inside, and it stays out of what To Do leaves out", () => {
  const pro = read("client/src/pages/ProApps.tsx");
  assert.ok(pro.includes('if (id === "reader")') && pro.includes("<ReaderPlugin />"));
  const src = read("client/src/components/reader-plugin/ReaderPlugin.tsx");
  // The To Do app leaves components/AdvisoryChallenge and pages/AriseReader out (script/todoBundle.mjs).
  assert.ok(!src.includes("@/components/AdvisoryChallenge") && !src.includes("pages/AriseReader") && !src.includes("pages/TeacherReader"));
  for (const id of ["reader-plugin-counts", "reader-plugin-col-", "reader-plugin-glance", "reader-plugin-top", "reader-plugin-roster", "reader-plugin-menu", "reader-plugin-admin", "reader-plugin-leaderboard", "reader-plugin-challenge"]) assert.ok(src.includes(id), id);
  // The admin console, English learners, Help, What's new and Para Team are the Reader's own pages.
  for (const from of ["teacher-hub/HubReader\"", "english/EnglishStaff", "reader/ReaderHelp", "pages/WhatsNew", "pages/ParaTeam"]) assert.ok(src.includes(from), from);
});
