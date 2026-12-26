// WorkHub menu: since Oct 12–13, 2026 each screen has its own place in the menu, and the Reader
// tools live on their own page (Arise Reader) rather than in the hub menu.
// Run: npx tsx --test tests/hub-tab-groups.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { HUB_GROUPS, SUB_LABELS, groupLabel, groupOf, groupTabs, openGroup, visibleGroups } from "../shared/hubTabGroups";
import { HUB_TABS } from "../shared/teacherHub";
import { ALWAYS_SHOWN } from "../shared/hubTabGroups";

const all = Object.fromEntries(HUB_TABS.map((t) => [t, true]));

const isReaderTool = (t: string) => t.startsWith("reader") && t !== "reader";

test("every hub screen is in exactly one menu place; the Reader tools are on the Reader page instead", () => {
  const listed = HUB_GROUPS.flatMap((g) => g.tabs);
  assert.deepEqual([...listed].sort(), HUB_TABS.filter((t) => !isReaderTool(t)).sort());
  assert.equal(new Set(listed).size, listed.length);
  assert.deepEqual(groupOf("iep").tabs, ["iep", "caseload", "minutes"]);
  assert.equal(groupOf("minutes").id, "iep", "Minutes and Caseload live inside IEP");
  assert.equal(groupOf("iep").label, "Case Manager");
  assert.equal(groupOf("reader").id, "arise", "one way out to the Reader page");
  for (const g of HUB_GROUPS) if (g.tabs.length > 1) for (const t of g.tabs) assert.ok(SUB_LABELS[t], `${t} has a button label`);
});

test("hidden screens leave the menu; Home always shows", () => {
  assert.equal(visibleGroups(all).length, HUB_GROUPS.length - 4, "every group shows but the removed ones (makeups, retakes, the old Email once Arise Email came, Dec 5, 2026, and Arise Reader, Dec 6, 2026)");
  assert.equal(visibleGroups(all).some((g) => g.id === "arise"), false, "Arise Reader is off every hub's menu");
  const hide = { ...all, notes: false };
  assert.deepEqual(groupTabs("tasks", hide), ["tasks"]);
  assert.equal(visibleGroups(hide).some((g) => g.id === "notes"), false);
  assert.equal(groupLabel("tasks", all), "Tasks");
  assert.equal(groupLabel("iep", all), "Case Manager");
  assert.equal(groupLabel("iep", { ...all, caseload: false, minutes: false }), "Case Manager");
  assert.equal(visibleGroups({ ...all, parents: false }).some((g) => g.id === "parents"), false);
  assert.ok(visibleGroups({ ...all, overview: false }).some((g) => g.id === "home"), "Home always shows");
  assert.ok(ALWAYS_SHOWN.includes("overview"));
});

test("tapping a menu place opens its screen; an admin's opens even if not added", () => {
  assert.equal(openGroup("iep", all, {}), "iep");
  assert.equal(openGroup("notes", all, {}), "notes");
  assert.equal(openGroup("home", all, {}), "overview");
  assert.equal(openGroup("gradebook", { ...all, gradebook: false }, {}), "overview", "a screen that isn't added falls back to Home");
  assert.equal(openGroup("gradebook", { ...all, gradebook: false }, {}, true), "gradebook", "admins see every screen");
});

test("removed screens (Makeup tests, Missing work & retakes) never show, even for an admin; renamed screens use their new names", async () => {
  const { isTabOn } = await import("../shared/teacherHub");
  for (const t of ["makeups", "retakes"] as const) {
    assert.equal(isTabOn(t, { [t]: true }, true), false);
    assert.equal(isTabOn(t, { [t]: true }, false), false);
  }
  assert.equal(groupOf("lessons").label, "Lesson Planning");
  assert.equal(groupOf("gradeplans").label, "Missing and Make up Work Plans");
  assert.equal(groupOf("behavior").label, "Student Behavior");
  const { pluginsFor } = await import("../shared/pluginStore");
  const names = pluginsFor("work", { teacher: true }).map((p) => p.name);
  for (const gone of ["Makeup tests", "Missing work & retakes", "LifeHub Notes", "Quiz Maker", "Quiz Builder"]) assert.ok(!names.includes(gone), gone);
  for (const now of ["Case Manager", "Lesson Planning", "Missing and Make up Work Plans", "Student Behavior", "Arise Quizzes"]) assert.ok(names.includes(now), now);
  assert.ok(!pluginsFor("life", { teacher: true }).some((p) => /^Quiz (Maker|Builder)$/.test(p.name)));
});

test("Arise Notes is gone from every hub's Plugin Store and menu (replaced by Arise Docs)", async () => {
  const { pluginsFor, PLUGINS } = await import("../shared/pluginStore");
  for (const hub of ["work", "life"] as const) {
    const names = pluginsFor(hub, { teacher: true }).map((p) => p.name);
    assert.ok(!names.includes("Arise Notes"), hub);
    assert.ok(names.includes("Arise Docs"), `${hub} still has Arise Docs`);
  }
  assert.ok(PLUGINS.filter((p) => /-arise-notes$/.test(p.id)).every((p) => p.retired));
  const { readFileSync } = await import("node:fs");
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /id !== "start" && id !== "arisenotes" && !parentOf\(id\)/);
  assert.match(readFileSync("client/src/pages/TeacherHub.tsx", "utf8"), /officeAppPlugin\("work", id\)\)\.filter\(\(p\): p is Plugin => !!p && !isConnection\(p\) && !p\.retired\)/);
});
