// Launcher (MenuLook "launcher"), the owner, Dec 29, 2026: theme 3 of the canvas "Fun super app themes" ("a funner
// theme that sells the super app idea", "I want to be able to open the plugin menu on all these as well").
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { MENU_LOOKS, SETUP_LOOKS, cleanLayout, phoneLookOf } from "../shared/hubLayout";
import { folderPreview, launcherFolders, launcherNext } from "../shared/launcher";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("Launcher is a look people can pick, in Customize and in setup, and keeps itself at night", () => {
  assert.equal(MENU_LOOKS.find((l) => l.id === "launcher")?.label, "Arise OS", "renamed from Launcher on Dec 29, 2026");
  assert.ok(SETUP_LOOKS.some((l) => l.id === "launcher"));
  assert.equal(cleanLayout({ menuLook: "launcher" }).menuLook, "launcher");
  assert.equal(phoneLookOf("launcher", false), "launcher");
  assert.equal(phoneLookOf("launcher", true), "launcher");
  assert.ok(existsSync(new URL("../client/public/setup2/look-launcher.webp", import.meta.url)), "setup's picture");
  assert.ok(existsSync(new URL("../client/public/setup-looks/launcher.jpg", import.meta.url)));
});

test("the date card says what's next today", () => {
  const ev = [{ title: "Dentist", date: "2026-12-29", time: "14:00" }, { title: "Lunch", date: "2026-12-29", time: "12:00" }, { title: "Trip", date: "2026-12-29" }, { title: "Later", date: "2026-12-30", time: "09:00" }];
  assert.equal(launcherNext(ev, "2026-12-29", "13:00"), "Dentist at 2:00 PM");
  assert.equal(launcherNext(ev, "2026-12-29", "11:00"), "Lunch at 12:00 PM");
  assert.equal(launcherNext(ev, "2026-12-29", "15:00"), "Trip today");
  assert.equal(launcherNext([], "2026-12-29", "15:00"), null);
});

test("the App Library's folders: Essentials first, no empty ones, three icons and a count when there are more", () => {
  const f = launcherFolders(["tasks"], [{ group: "Money", items: ["a", "b"] }, { group: "Empty", items: [] }]);
  assert.deepEqual(f.map((x) => x.name), ["Essentials", "Money"]);
  assert.deepEqual(folderPreview([1, 2, 3, 4]), { icons: [1, 2, 3, 4], more: 0 });
  assert.deepEqual(folderPreview([1, 2, 3, 4, 5, 6]), { icons: [1, 2, 3], more: 3 });
});

test("Home, the dock and the App Library are in every hub", () => {
  assert.match(read("client/src/pages/AriseTodo.tsx"), /const launcherOn = phoneLook === "launcher" && shown === "home"/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /if \(phoneLook === "launcher" && noAppOverW\) \{/);
  const bar = read("client/src/components/family-hub/PhoneTabBar.tsx");
  assert.match(bar, /data-phone-bar="launcher"/);
  assert.match(bar, /aria-label="App Library"/);
  const menu = read("client/src/components/family-hub/PhoneLookMenu.tsx");
  assert.match(menu, /if \(look === "launcher"\) \{/);
  assert.match(menu, /aria-label="App Library" className="plm-panel plm-lb-panel"/);
  assert.match(menu, /data-testid="phone-look-folder-open"/);
});

test("hold a plugin to move it, on Arise OS's Home and in Simple's grid, saved as the hub's order", async () => {
  const { inOrder, mergeOrder } = await import("../client/src/lib/holdToMove");
  const items = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
  assert.deepEqual(inOrder(items, (x) => x.id, ["c", "a"]).map((x) => x.id), ["c", "a", "b", "d"]);
  assert.deepEqual(inOrder(items, (x) => x.id, undefined).map((x) => x.id), ["a", "b", "c", "d"]);
  assert.deepEqual(mergeOrder(["b", "a"], ["x", "a", "b"]), ["b", "a", "x"]);
  assert.match(read("client/src/components/launcher/LauncherHome.tsx"), /\{\.\.\.hold\.pressProps\(a\.id\)\}/);
  assert.match(read("client/src/components/family-hub/PhoneLookMenu.tsx"), /\{\.\.\.hold\.pressProps\(item\.id\)\}/);
  for (const hub of ["AriseTodo", "TeacherHub"]) assert.match(read(`client/src/pages/${hub}.tsx`), /onArrange=\{\(keys\) => setLayout\(\{ \.\.\.layout, drawerOrder: mergeOrder\(keys, layout\.drawerOrder\) \}\)\}/);
});

test("Arise OS's backgrounds: picked in the settings sheet, kept with the hub, shared like the look", async () => {
  const { WALLPAPERS, wallpaperOf, wallpaperVars } = await import("../shared/launcher");
  assert.ok(WALLPAPERS.length >= 6);
  assert.equal(wallpaperOf("nope").id, "midnight");
  assert.equal(wallpaperVars("sunset")["--wall-base"], "#3a1630");
  assert.equal(cleanLayout({ wallpaper: "ocean" }).wallpaper, "ocean");
  assert.equal(cleanLayout({ wallpaper: "<script>" }).wallpaper, undefined);
  assert.match(read("client/src/lib/sharedLook.ts"), /"lilacBg", "wallpaper"\]/);
  const bar = read("client/src/components/family-hub/PhoneTabBar.tsx");
  assert.match(bar, /aria-label="Settings"/, "a Settings button on the dock");
  assert.match(bar, /data-testid=\{id\("wallpapers"\)\}/);
});

test("Arise OS search opens as frosted glass over the Home Screen, with no second app grid", () => {
  const src = readFileSync("client/src/components/HubSearch.tsx", "utf8");
  assert.match(src, /os = false/);
  assert.match(src, /!typed && !os && <section>/, "the before-typing app grid is not shown in Arise OS");
  assert.match(src, /hub-search-os/);
  assert.match(readFileSync("client/src/launcher.css", "utf8"), /\.hub-search-os \{ background: var\(--wall-base/, "drawn on the wallpaper, not see-through");
  assert.match(src, /createPortal\(node, document\.body\)/, "drawn over the whole page");
  assert.match(src, /lockPageScroll\(\{ fixed: os \}\)/, "the page is pinned while searching");
  assert.match(src, /focus\(\{ preventScroll: true \}\)/);
  assert.match(src, /vv\.addEventListener\("scroll", pin\)/, "follows the part of the screen the keyboard leaves");
  for (const page of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"])
    assert.match(readFileSync(page, "utf8"), /<HubSearch [^\n]*os=\{phoneLook === "launcher"\}/, page);
});

test("Arise OS: the Plugin Store is at the top, and a jiggling plugin has an x to remove it (asking first)", () => {
  const home = readFileSync("client/src/components/launcher/LauncherHome.tsx", "utf8");
  assert.ok(home.indexOf('data-testid="launcher-plugin-store"') < home.indexOf('data-testid="home-greeting"'), "store above the date card");
  assert.match(home, /hold\.moving && a\.onRemove && hold\.dragKey !== a\.id && <button type="button" className="launch-x" aria-label=\{`Remove \$\{a\.label\}`\}/);
  assert.match(home, /<RemoveAsk item=\{asking\}/);
  assert.match(readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8"), /export function RemoveAsk/);
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /<LauncherHome [^\n]*apps=\{withRemove\(/, "LifeHub's plugins can be removed");
  assert.match(readFileSync("client/src/launcher.css", "utf8"), /\.launch-x \{ position: absolute;/);
});
