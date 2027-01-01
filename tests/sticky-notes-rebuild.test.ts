// The sticky note, rebuilt (the owner, Jan 1, 2027): a Done that matches the other buttons, a menu that says what each
// thing does, "take off the screen" that keeps the note in the Notes plugin, pin to a plugin, and drag it (or its
// folded tab) anywhere.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanPageStickies, newSticky, notesOn, offScreen, placeSticky, placeWords, screenOf, shownOn } from "../shared/pageStickies";

const base = () => newSticky(cleanPageStickies({}), "/lifehub:tasks-", "a", 1, { w: 390, h: 844 });

test("taking a note off the screen keeps it; putting it back shows it again", () => {
  const off = offScreen(base(), "a", true, 2);
  assert.equal(off.notes.length, 1, "still kept");
  assert.equal(notesOn(off, "/lifehub:tasks-").length, 0, "not on the screen");
  assert.equal(placeWords(off.notes[0]), "Not on screen");
  const back = offScreen(off, "a", false, 3);
  assert.equal(notesOn(back, "/lifehub:tasks-").length, 1);
  assert.equal(cleanPageStickies(JSON.parse(JSON.stringify(off))).notes[0].off, true, "saved to the account");
});

test("a note pinned to a plugin shows on that plugin in every hub, and nowhere else", () => {
  const s = placeSticky(base(), "a", { kind: "plugin", key: "podster-", name: "Arise Podcasts" }, 2);
  assert.equal(notesOn(s, "/lifehub:podster-").length, 1);
  assert.equal(notesOn(s, "/familyhub:podster-").length, 1);
  assert.equal(notesOn(s, "/lifehub:tasks-").length, 0);
  assert.equal(placeWords(s.notes[0]), "On Arise Podcasts");
  const every = placeSticky(s, "a", { kind: "every" }, 3);
  assert.equal(every.notes[0].plugin, undefined);
  assert.equal(notesOn(every, "/workhub:notes-").length, 1);
  assert.equal(screenOf("/lifehub:podster-"), "podster-");
  assert.equal(shownOn({ page: "/x", plugin: "notes-" }, "/workhub:notes-"), true);
});

test("the note's buttons: a round Options chip and a Done chip the same shape, and a menu in words", () => {
  const ui = readFileSync("client/src/components/PageStickies.tsx", "utf8");
  assert.match(ui, /aria-label="Note options"/);
  assert.match(ui, /className=\{`\$\{chip\} px-3`\}.*data-testid="page-sticky-done"/);
  for (const words of ["Color", "Show on", "This page", "Every page", "Pin to a plugin…", "Fold to a small tab", "Take off the screen", "It stays in the Notes plugin", "Delete note"]) assert.ok(ui.includes(words), words);
  assert.doesNotMatch(ui, /<Palette|aria-label="Change color"/, "no unlabeled color button any more");
});

test("the folded tab can be dragged, and the whole top bar moves the note", () => {
  const ui = readFileSync("client/src/components/PageStickies.tsx", "utf8");
  assert.match(ui, /if \(n\.min\) return <div[^]*?<button type="button" onPointerDown=\{\(e\) => down\(e, "move"\)\}/);
  // The pill is a button itself, so a press on it must not be skipped as a press on a chip (Jan 1, 2027: "I can't
  // move this note thing and or remove it").
  assert.match(ui, /if \(mode === "move" && hit && hit !== e\.currentTarget\) return;/);
  assert.doesNotMatch(ui, /if \(mode === "move" && \(e\.target as HTMLElement\)\.closest\("button"\)\) return;/);
  assert.match(ui, /data-testid="page-sticky-folded-off"/, "× on the folded note takes it off the screen");
  assert.match(ui, /data-testid="page-sticky-bar"/);
});

test("the Notes plugin lists sticky notes in every hub, the ones taken off the screen too", () => {
  assert.match(readFileSync("client/src/components/family-hub/Notes.tsx", "utf8"), /<StickyNotesList \/>/);
  assert.match(readFileSync("client/src/components/teacher-hub/HubLifeScreens.tsx", "utf8"), /if \(which === "notes"\) return <Notes /);
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /useStickyPlugins\(sections\.map/);
  assert.match(readFileSync("client/src/pages/TeacherHub.tsx", "utf8"), /useStickyPlugins\(TAB_META\.filter/);
});
