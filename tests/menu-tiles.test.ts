// Every plugin in every hub's menu is a colored tile (the owner, Dec 2, 2026), drawn by one component with one color
// rule, on the computer and the phone, in WorkHub, LifeHub and FamilyHub.
// Run with: npx tsx --test tests/menu-tiles.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tileColor } from "../shared/appTileColor";

const read = (f: string) => readFileSync(f, "utf8");

test("every menu row draws its icon in a MenuTile", () => {
  const work = read("client/src/pages/TeacherHub.tsx");
  assert.match(work, /<MenuTile id=\{item\.id\}>\{GROUP_ICON\[item\.id\]\}<\/MenuTile>/, "WorkHub's menu places");
  assert.match(work, /<MenuTile id=\{groupOf\(t\)\.id\}>\{tabIcon\(t\)\}<\/MenuTile>/, "WorkHub's screens inside a place");
  assert.match(work, /<MenuTile id=\{a\.id\}><OfficeAppIcon/, "WorkHub's office apps");
  assert.doesNotMatch(work, /inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-white"/, "no small, different tiles left");
  const life = read("client/src/pages/AriseTodo.tsx");
  assert.match(life, /<MenuTile id=\{id\}><Icon className="h-4 w-4" \/><\/MenuTile>/, "LifeHub and FamilyHub's sections");
  assert.equal((life.match(/<MenuTile id=\{p\.id\}><OfficeAppIcon/g) || []).length, 2);
  const phone = read("client/src/components/family-hub/PhoneMenu.tsx");
  assert.equal((phone.match(/<MenuTile id=\{item\.id\} color=\{item\.color\}/g) || []).length, 3, "the phone menu and its editor");
  assert.doesNotMatch(phone, /bg-slate-100 text-slate-700 \[&_svg\]:h-5 \[&_svg\]:w-5">\{item\.icon\}/, "no grey icon squares left");
});

test("a plugin gets the same color every time, and a known page its own color", () => {
  assert.equal(tileColor({ id: "lessons" }), tileColor({ id: "lessons" }));
  assert.notEqual(tileColor({ id: "calendar" }), tileColor({ id: "tasks" }));
  assert.match(tileColor({ id: "some-new-plugin" }), /^linear-gradient/);
});

test("no menu row anywhere in WorkHub, LifeHub or FamilyHub draws a plain icon (every plugin kind is checked)", () => {
  // Every menu row: WorkHub's (data-hub-nav, hub-*) and LifeHub/FamilyHub's (life-section-*, lifehub-*). Its first
  // thing must be a colored tile.
  const ok = /^\s*(\{[^}]*\?\s*)?(<MenuTile|<LearningIcon|<span className="inline-flex h-7 w-7|\{inner\})/;
  const row = /<(button|a)\b(?=[^>]*?(data-hub-nav|data-testid=\{?[`"](life-section-|lifehub-(?!plugin-store)|hub-menu-|hub-office-|hub-kit-|hub-table-|hub-notes-|hub-sheets-|hub-drive|hub-drop|hub-learning-|hub-para)))/g;
  const bad: string[] = [];
  for (const f of ["client/src/pages/TeacherHub.tsx", "client/src/pages/AriseTodo.tsx"]) {
    const s = read(f);
    for (const m of s.matchAll(row)) {
      let i = m.index! + m[0].length, depth = 0;
      for (; i < s.length; i++) { const c = s[i]; if (c === "{") depth++; else if (c === "}") depth--; else if (c === ">" && depth === 0) break; }
      const body = s.slice(i + 1, i + 300);
      if (!ok.test(body)) bad.push(`${f}:${s.slice(0, m.index).split("\n").length}: ${body.trim().slice(0, 80)}`);
    }
  }
  assert.deepEqual(bad, []);
  const kinds = ["lifehub-office-app-", "lifehub-notes-app-", "lifehub-sheets-app-", "lifehub-drive-app", "lifehub-drop-app", "lifehub-kit-", "lifehub-fit-", "lifehub-table-", "life-section-"];
  const life = read("client/src/pages/AriseTodo.tsx");
  for (const k of kinds) assert.ok(life.includes(`data-testid={\`${k}`) || life.includes(`data-testid="${k}`), `the check sees LifeHub's ${k} rows`);
  assert.match(life, /<MenuTile id="app-store" color="#6a55dc"><ShoppingBag \/><\/MenuTile>Plugin Store/);
});

// The owner (Dec 12, 2026): "some plugins are colored some are not, some are half colored ... the plugins in search
// needs to be uniform and if 1 has color the rest should also have it". Search draws every app with MenuTile.
test("search: every app is a colored tile, the same rule as the menus, in every hub", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync("client/src/components/HubSearch.tsx", "utf8");
  assert.match(src, /<MenuTile id=\{searchTileId\(e\.id\)\} color=\{e\.color\} size=\{big \? "xl" : "lg"\}>\{e\.icon\}<\/MenuTile>/);
  assert.doesNotMatch(src, /e\.color \? "text-white" : "bg-slate-100/, "no grey app tiles");
  const { searchTileId } = await import("../shared/hubSearch");
  assert.equal(searchTileId("s-tasks"), "tasks");
  assert.equal(searchTileId("tab-teamchat"), "teamchat");
  assert.equal(searchTileId("store"), "app-store");
  assert.equal(searchTileId("notify"), "notifications");
  assert.equal(searchTileId("store-podster"), "podster");
  for (const id of ["home", "tasks", "calendar", "notes", "notifications", "settings", "customize", "passcode", "brief", "app-store"]) assert.match(tileColor({ id }), /^linear-gradient/);
  // Both hubs use this one search.
  for (const page of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(readFileSync(page, "utf8"), /<HubSearch entries=/);
});
