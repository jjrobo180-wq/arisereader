// Sticky notes on any page (Dec 13, 2026, the owner: "add any sticky note on any page anywhere on arisetodo app and
// website iPad etc and then resize and edit"). shared/pageStickies.ts, components/PageStickies.tsx.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EVERY_PAGE, STICKY_MAX, STICKY_MIN, changeSticky, cleanPageStickies, movedTo, newSticky, notesOn, pageKey, placeOn, removeSticky, resizedTo } from "../shared/pageStickies";

const PHONE = { w: 390, h: 844 }, IPAD = { w: 1024, h: 1366 };

test("a page is its address and the hub's screen, without ids that don't change the screen", () => {
  assert.equal(pageKey("/app", "#/lifehub?task=abc&go=tasks"), "/lifehub?go=tasks");
  assert.equal(pageKey("/app", "#/pro?app=local"), "/pro?app=local");
  assert.equal(pageKey("/app", "#/lifehub", "calendar-"), "/lifehub:calendar-");
  assert.equal(pageKey("/teams/", ""), "/teams");
  assert.notEqual(pageKey("/app", "#/workhub", "tasks-"), pageKey("/app", "#/workhub", "notes-"));
});

test("notes: added to a page, edited, moved, resized, folded, on every page, and deleted", () => {
  let s = cleanPageStickies(null);
  assert.equal(s.button, true);
  s = newSticky(s, "/lifehub:tasks-", "a", 1, PHONE);
  s = newSticky(s, "/lifehub:calendar-", "b", 2, PHONE);
  assert.deepEqual(notesOn(s, "/lifehub:tasks-").map((n) => n.id), ["a"]);
  s = changeSticky(s, "a", { text: "Call the dentist", color: "#bfdbfe" }, 3);
  s = changeSticky(s, "a", { ...movedTo(100, 200, PHONE), ...resizedTo(300, 260) }, 4);
  const a = s.notes.find((n) => n.id === "a")!;
  assert.deepEqual([a.text, a.color, a.w, a.h], ["Call the dentist", "#bfdbfe", 300, 260]);
  assert.deepEqual(resizedTo(9999, 1), { w: STICKY_MAX.w, h: STICKY_MIN.h }, "inside the limits");
  s = changeSticky(s, "b", { page: EVERY_PAGE }, 5);
  assert.deepEqual(notesOn(s, "/pro?app=local").map((n) => n.id), ["b"], "a note on every page shows everywhere");
  assert.deepEqual(notesOn(s, "/lifehub:tasks-").map((n) => n.id), ["a", "b"]);
  s = changeSticky(s, "a", { min: true }, 6);
  assert.equal(placeOn(s.notes.find((n) => n.id === "a")!, PHONE).height, 36, "folded to a small tab");
  s = removeSticky(s, "a");
  assert.deepEqual(s.notes.map((n) => n.id), ["b"]);
  // Saved and read back the same; anything bad is thrown away.
  const back = cleanPageStickies(JSON.parse(JSON.stringify({ ...s, notes: [...s.notes, { id: "x", page: "<script>", text: "" }, { id: "y", page: "/a", w: 5, h: 99999, x: 7, color: "red" }] })));
  assert.deepEqual(back.notes.map((n) => n.id), ["b", "y"]);
  const y = back.notes[1];
  assert.deepEqual([y.w, y.h, y.x, y.color], [STICKY_MIN.w, STICKY_MAX.h, 0.98, "#fde68a"]);
});

test("a note put on a computer or an iPad shows whole on a phone", () => {
  const n = { x: 0.9, y: 0.95, w: 500, h: 600 };
  const p = placeOn(n, PHONE);
  assert.ok(p.left >= 4 && p.left + p.width <= PHONE.w - 4, JSON.stringify(p));
  assert.ok(p.top >= 4 && p.top + p.height <= PHONE.h - 4, JSON.stringify(p));
  assert.ok(p.width <= PHONE.w - 16);
  const i = placeOn({ x: 0.5, y: 0.5, w: 300, h: 200 }, IPAD);
  assert.deepEqual([i.left, i.top, i.width, i.height], [512, 683, 300, 200], "same spot, as a share of the screen");
});

test("on every page of the app, in both hubs' Add menus, saved to the account", () => {
  const app = readFileSync("client/src/App.tsx", "utf8");
  assert.match(app, /stickiesHere && user && !isStudent && !isReaderApp\(\) && <Suspense fallback=\{null\}><PageStickies \/><\/Suspense>/);
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const s = readFileSync(f, "utf8");
    assert.match(s, /key: "page-sticky", label: "Sticky note here", detail: "On this page, anywhere"/, f);
    assert.match(s, /useStickyScreen\(`\$\{(shown|tab)\}-\$\{kitOpen \?\? ""\}`\)/, f);
  }
  const ui = readFileSync("client/src/components/PageStickies.tsx", "utf8");
  assert.match(ui, /useAppData<Stickies>\("page-stickies", cleanPageStickies\)/);
  assert.match(ui, /aria-label="Drag to resize the note"/);
  // Jan 1, 2027: "Show on" in the note's menu (This page, a plugin, Every page) replaced the globe button.
  assert.match(ui, /pick\("Every page", <Globe size=\{16\} \/>, on\("every"\), \(\) => onPlace\(\{ kind: "every" \}\)/);
  assert.match(ui, /New sticky note here/);
});

// "The sticky note doesn't show on LifeHub, only WorkHub" (Dec 13, 2026): the hubs are on the full-screen list for the
// site's pop-ups, but sticky notes show there too. Only games and pages for someone else's visitors leave them off.
test("sticky notes show in LifeHub, FamilyHub, To Do and Cooked, not in games or on a trainer's site", async () => {
  const app = readFileSync("client/src/App.tsx", "utf8");
  assert.match(app, /const inGame = useFullscreenGameRoute\(\);\n  const stickiesHere = useStickiesAllowed\(\);/, "the hook runs before any early return");
  const src = app.slice(app.indexOf("const NO_STICKY_ROUTES"), app.indexOf("function useStickiesAllowed"));
  const stickiesAllowedOn = new Function(`${src.replace(/export const/g, "const").replace(/: string/g, "")}; return stickiesAllowedOn;`)() as (h: string) => boolean;
  for (const h of ["#/lifehub", "#/familyhub", "#/to-do", "#/family", "#/fit", "#/talk", "#/hub", "#/lifehub?go=tasks", ""]) assert.equal(stickiesAllowedOn(h), true, h);
  for (const h of ["#/games", "#/paintball-arena", "#/present", "#/t/coach-sam", "#/c/abc", "#/buddy/x"]) assert.equal(stickiesAllowedOn(h), false, h);
});

test("the note button can be dragged anywhere and stays where it's let go (Dec 31, 2026)", async () => {
  const { tabSpot, cleanPageStickies } = await import("../shared/pageStickies");
  const screen = { w: 390, h: 844 };
  assert.deepEqual(tabSpot(346, 400, screen), { tabX: 1, tabY: 0.5 }, "let go by the right edge: back flat against it");
  const mid = tabSpot(100, 100, screen);
  assert.ok(mid.tabX > 0.25 && mid.tabX < 0.35); assert.ok(mid.tabY > 0.13 && mid.tabY < 0.15);
  assert.equal(tabSpot(-50, -50, screen).tabX, 0); assert.equal(tabSpot(-50, -50, screen).tabY, 0.03);
  assert.equal(cleanPageStickies({}).tabX, 1, "starts on the right edge");
  assert.equal(cleanPageStickies({ tabX: 0.4, tabY: 0.2 }).tabX, 0.4);
  const { readFileSync } = await import("node:fs");
  const ui = readFileSync("client/src/components/PageStickies.tsx", "utf8");
  assert.match(ui, /if \(!s\.moved\) \{ onTap\(\); return; \}/, "a tap without moving opens the menu");
  assert.match(ui, /onMoved=\{\(spot\) => setData\(\(d\) => \(\{ \.\.\.d, \.\.\.spot \}\)\)\}/, "saved to the account");
});
