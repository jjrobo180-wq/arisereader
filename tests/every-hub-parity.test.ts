// Every hub gets every hub feature (the owner, Dec 11, 2026: "I can star a plugin in LifeHub but not in any other
// hub"). Run with: npx tsx --test tests/every-hub-parity.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanNotify, defaultNotify } from "../shared/todoNotify";
import { dueFamilyReminders, dueTodoReminders } from "../shared/todoReminders";
import { cleanLifeLayout } from "../shared/lifeLayout";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const life = read("client/src/pages/AriseTodo.tsx"), work = read("client/src/pages/TeacherHub.tsx"), css = read("client/src/quiet-menu.css");

test("the star fits on plugin rows too (they come wrapped in a 'contents' box), on a computer", () => {
  assert.match(css, /\.plm-pinrow > \.contents > \*, \.quiet-pinrow > \.contents > \* \{ flex: 1 1 0%; min-width: 0; width: auto; \}/);
  assert.match(css, /\.quiet-pinrow \.whitespace-nowrap, \.plm-pinrow \.whitespace-nowrap \{ min-width: 0; overflow: hidden; text-overflow: ellipsis; \}/);
  // The row that needs it: a plugin's row inside the quiet menu's pin row.
  assert.match(life, /if \(raw\.startsWith\("x:"\)\) return <div key=\{`use-\$\{raw\}`\} className="contents"/);
});

test("Pin from the ⋯ menu in every hub, and LifeHub and FamilyHub have WorkHub's ⋯ on each plugin", () => {
  assert.match(life, /\{ label: menuPins\.includes\(id\) \? "Unpin" : "Pin to the top", onPick: \(\) => toggleMenuPin\(id\) \}/);
  assert.match(life, /\{ label: menuPins\.includes\(key\) \? "Unpin" : "Pin to the top", onPick: \(\) => toggleMenuPin\(key\) \}/);
  assert.match(life, /label: "Remove from menu", danger: true, onPick: \(\) => removeFromMenu\(id\)/);
  assert.match(work, /\{ label: menuPins\.includes\(item\.id\) \? "Unpin" : "Pin to the top", onPick: \(\) => toggleMenuPin\(item\.id\) \}/);
  assert.match(work, /actions=\{\[\{ label: menuPins\.includes\(k\) \? "Unpin" : "Pin to the top", onPick: \(\) => toggleMenuPin\(k\) \}/);
});

test("Google & Apple Reminders in LifeHub's and FamilyHub's ⋯, like WorkHub's", () => {
  assert.match(work, /googleApple: \(\) => setLinksOpen\(true\)/);
  assert.match(life, /googleApple: \(\) => setLinksOpen\(true\),/);
  assert.match(life, /<GoogleCard token=\{token\} bridge=\{tasksBridge\} status=\{google\.status\} check=\{google\.check\} \/>/);
  assert.match(life, /<AppleRemindersCard token=\{token\} check=\{async \(\) => \{ await pullReminders\(true\); return 0; \}\} \/>/);
});

test("an accent colour in LifeHub and FamilyHub, kept with each hub's layout", () => {
  assert.equal(cleanLifeLayout({ accent: "#15803D" }).accent, "#15803d");
  assert.equal(cleanLifeLayout({ accent: "red" }).accent, undefined);
  assert.equal(cleanLifeLayout({}).accent, undefined, "the usual purple until someone picks");
  assert.match(life, /data-life-accent=\{layout\.accent \? "" : undefined\}/);
  assert.match(life, /data-testid="life-accent"/);
  assert.match(css, /\[data-life-accent\] \[data-testid="life-add-button"\],/);
});

test("vacation mode in LifeHub and FamilyHub: nothing is sent, on the server or the iPhone, until it's over", () => {
  assert.deepEqual(defaultNotify().vacation, { on: false, until: "" });
  assert.deepEqual(cleanNotify({ vacation: { on: true, until: "2026-12-20" } }).vacation, { on: true, until: "2026-12-20" });
  assert.deepEqual(cleanNotify({ vacation: { on: true, until: "soon" } }).vacation, { on: true, until: "" });
  const noon = Date.parse("2026-12-15T19:00:00Z"); // noon in Denver
  const ws = (vacation: unknown) => ({ family: { notify: { ...defaultNotify(), todoNudge: { on: true, times: ["12:00"] }, vacation } }, tasks: [{ id: "t1", title: "Call", done: false, due: "2026-12-15" }], lists: [] });
  const on = dueTodoReminders(ws({ on: true, until: "" }), noon, "America/Denver");
  assert.equal(on.length, 0, "LifeHub on vacation sends nothing");
  assert.equal(dueTodoReminders(ws({ on: true, until: "2026-12-14" }), noon, "America/Denver").length, dueTodoReminders(ws({ on: false, until: "" }), noon, "America/Denver").length, "back after the last day off");
  assert.equal(dueFamilyReminders(ws({ on: true, until: "" }), noon, "America/Denver").length, 0, "FamilyHub on vacation sends nothing");
  const server = read("server/pushNotifications.ts");
  assert.match(server, /else if \(only === "todo" \|\| \/#\\\/\(lifehub\|familyhub\)\\b\/\.test/);
  assert.match(server, /if \(onVacation\(cleanNotify\(notify\), today\)\) return 0;/);
  assert.match(read("client/src/components/family-hub/NotificationSettings.tsx"), /data-testid="life-vacation"/);
});

test("full plugin names: a row's tools take no room until hovered, and the menu can be dragged to any width, in every hub", async () => {
  assert.match(css, /\.quiet-pinrow \.group\\\/navitem > :not\(:first-child\) \{ display: none !important; \}/);
  assert.match(css, /\.quiet-pinrow \.menu-star:not\(\[aria-pressed="true"\]\) \{ display: none; \}/);
  assert.match(life, /\{quiet && <QuietMenuResizer \/>\}/);
  assert.match(work, /\{quiet && <QuietMenuResizer \/>\}/);
  assert.match(life, /lg:w-\[var\(--quiet-menu-w,260px\)\]/);
  assert.match(work, /md:grid-cols-\[var\(--quiet-menu-w,260px\)_minmax\(0,1fr\)\]/);
  const r = read("client/src/components/QuietMenuResizer.tsx");
  assert.match(r, /return <span ref=\{ref\} role="separator"/, "a span: WorkHub styles each div in its menu as the menu body");
  (globalThis as any).localStorage = { getItem: () => null, setItem: () => {} };
  const { clampWidth, MENU_WIDTH } = await import("../client/src/components/QuietMenuResizer");
  assert.equal(clampWidth(50), MENU_WIDTH.min); assert.equal(clampWidth(9999), MENU_WIDTH.max); assert.equal(clampWidth(333.4), 333);
});

test("the menu doesn't jump: a hovered row's tools fit in the row and its name stays on one line, in every hub", () => {
  // Both hubs' rows sit in .quiet-pinrow, so one set of rules covers LifeHub, FamilyHub and WorkHub.
  assert.match(css, /\.quiet-pinrow \.group\\\/navitem > :not\(:first-child\), \.quiet-pinrow \.menu-star \{ max-height: 28px; align-self: center; \}/);
  assert.match(css, /\.quiet-pinrow \.group\\\/navitem > span\.flex-col > button \{ height: 14px !important; \}/);
  assert.match(css, /\.quiet-pinrow \.group\\\/navitem > :first-child \* \{ white-space: nowrap; \}/);
  assert.match(life, /className="quiet-pinrow"/);
  assert.match(work, /className="quiet-pinrow"/);
});
