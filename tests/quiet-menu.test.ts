import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanLayout, quietMenu, MENU_LOOKS } from "../shared/hubLayout";

// Design #19, the quiet side menu (the owner, Dec 3, 2026): every hub (WorkHub, LifeHub, FamilyHub and every hub of
// your own), everyone's default, old and new accounts; the menu before it stays as the Classic menu style.
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const work = read("client/src/pages/TeacherHub.tsx");
const life = read("client/src/pages/AriseTodo.tsx");
const css = read("client/src/quiet-menu.css");

test("quiet is everyone's default, and Classic is kept when picked", () => {
  assert.equal(quietMenu(cleanLayout({})), true, "a new account");
  assert.equal(quietMenu(cleanLayout({ deskSide: "left", theme: "classic" })), true, "an old account that never picked");
  assert.equal(quietMenu(cleanLayout({ menuLook: "classic" })), false);
  assert.equal(quietMenu(cleanLayout({ menuLook: "quiet" })), true);
  assert.equal(quietMenu(cleanLayout({ menuLook: "nonsense" })), true);
  // The owner kept Quiet, Lilac panel, Spaces rail and Simple list (Dec 6, 2026); Simple list went on Dec 8, 2026.
  // Spotlight came on Dec 25, 2026, White ("simple") and Launcher on Dec 29, 2026.
  assert.deepEqual(MENU_LOOKS.map((m) => m.id), ["quiet", "lilac", "rail", "side", "spotlight", "simple", "launcher", "classic"]);
  for (const id of ["lilac", "rail", "side"]) {
    assert.equal(cleanLayout({ menuLook: id }).menuLook, id, id);
    assert.equal(quietMenu(cleanLayout({ menuLook: id })), true, `${id} is a quiet style`);
  }
  // Mac Finder, iPad, Menu on the right and Side hubs went: a layout still on one is on Quiet.
  for (const id of ["finder", "ipad", "right", "list"]) {
    assert.equal(cleanLayout({ menuLook: id }).menuLook, undefined, id);
    assert.equal(quietMenu(cleanLayout({ menuLook: id })), true, id);
  }
  assert.match(read("client/src/lib/sharedLook.ts"), /if \(typeof out\.menuLook === "string" && !MENU_LOOKS\.some\(\(m\) => m\.id === out\.menuLook\)\) out\.menuLook = "quiet";/);
});

test("Customize has the Menu style choice in every hub, and it carries across hubs", () => {
  const extras = read("client/src/components/HubCustomizeExtras.tsx");
  // Listed under Theme (Customize › Look), first, in every hub: ThemePicker draws them.
  const theme = extras.slice(extras.indexOf("export function ThemePicker"), extras.indexOf("export function DeskSidePicker"));
  assert.match(theme, /<MenuLookPicker layout=\{layout\} setLayout=\{setLayout\} dark=\{dark\} \/>/);
  // One grid of the same cards: the older themes are drawn there too, not by the big look picker.
  assert.ok(!theme.includes("<LookPicker"), "no separate picker for the older themes");
  assert.match(extras, /<ThemePreview colors=\{themeColors\(t\)\} \/>/);
  assert.match(read("client/src/lib/sharedLook.ts"), /"menuClose", "menuLook", "sideMark", "lilacBg", "wallpaper"\]/);
});

test("the stylesheet and its font load with the app", () => {
  assert.match(read("client/src/main.tsx"), /import "\.\/quiet-menu\.css";/);
  assert.match(read("client/index.html"), /family=Inter:/);
});

test("WorkHub: wide screen, sidebar menu, not Classic", () => {
  assert.match(work, /const quiet = wideScreen && deskSidebar && !deskCompact && !osOn && quietMenu\(layout\);/);
  assert.match(work, /data-quiet-menu=\{quiet \? "work" : undefined\}/);
  assert.match(work, /\{!quiet && !phoneLook && <header/); // and no phone header in a phone look (tests/phone-looks.test.ts)
  assert.match(work, /rows\.sort\(\(a, b\) => a\.label\.localeCompare\(b\.label/);
  for (const id of ["quiet-search", "quiet-ask-ai", "quiet-workspace", "quiet-page-head", "quiet-admin"]) assert.ok(work.includes(`data-testid="${id}"`), id);
});

test("LifeHub, FamilyHub and your own hubs: the same layout", () => {
  assert.match(life, /const quiet = wideLife && \(dsk === "left" \|\| dsk === "right"\) && !osOn && quietMenu\(layout\)/);
  assert.match(life, /data-quiet-menu=\{quiet \? "life" : undefined\}/);
  assert.match(life, /\{!quiet && !phoneLook && <header/);
  assert.ok(!life.includes("<HubBanner ")); // gone Dec 7, 2026: the hub line shows where you are
  assert.match(life, /renderSectionItems\(\["home"\], true\)[\s\S]*groupMenu\(sortByUse\(lifeMenuKeys/); // Home, then the plugins A–Z or by use, in groups (Dec 7, 2026) // A–Z, or by use (tests/menu-sort.test.ts)
  for (const id of ["quiet-search", "quiet-ask-ai", "quiet-workspace", "quiet-page-head"]) assert.ok(life.includes(`data-testid="${id}"`), id);
  assert.match(life, /bellFor\("quiet-row", "Notifications"\)/);
});

test("the prototype's colors and sizes", () => {
  for (const v of ["#f7f7f5", "#37352f", "#6b6a66", "#ebebea", "min-height: 32px", "font: 700 40px/1.15"]) assert.ok(css.includes(v), v);
});

test("each extra style has its look, in every hub", () => {
  for (const id of ["finder", "ipad", "lilac", "right", "rail", "list"]) assert.ok(css.includes(`[data-quiet-look="${id}"]`), id);
  assert.match(work, /data-quiet-look=\{quiet \? layout\.menuLook \?\? "quiet" : undefined\}/);
  assert.match(life, /data-quiet-look=\{quiet \? layout\.menuLook \?\? "quiet" : undefined\}/);
});

test("quiet styles show the hub a little smaller, and Home's widgets go quiet too", () => {
  assert.match(css, /\[data-quiet-page\] \{ zoom: 0\.9; \}/);
  assert.match(css, /height: calc\(100vh \/ 0\.9\)/);
  assert.match(css, /\[data-quiet-page\] main :is\(section, article, div\)\[class\*="shadow"\] \{ box-shadow: none !important; \}/);
});

test("a menu style is a theme of its own: never mixed with another theme", async () => {
  const { setTheme, setMenuLook } = await import("../shared/hubLayout");
  assert.equal(cleanLayout({ theme: "x-corkboard" }).theme, "classic", "the quiet default replaces an old theme");
  assert.equal(cleanLayout({ theme: "x-corkboard", menuLook: "finder" }).theme, "classic");
  assert.equal(cleanLayout({ theme: "desktop", menuLook: "classic" }).theme, "desktop");
  const themed = setTheme(cleanLayout({}), "tile" as any);
  assert.equal(themed.menuLook, "classic", "picking a theme brings the Classic menu back");
  const styled = setMenuLook(themed, "ipad");
  assert.deepEqual([styled.menuLook, styled.theme], ["ipad", "classic"]);
  const extras = read("client/src/components/HubCustomizeExtras.tsx");
  assert.match(extras, /MENU_LOOKS\.filter\(\(o\) => o\.id !== "classic"\)/, "no separate Classic menu card: the Classic theme is it");
  assert.match(extras, /const on = now === "classic" && \(layout\.theme \|\| "classic"\) === o\.id;/);
});

test("only the owner's list is offered; anyone on a hidden theme goes back to Quiet", async () => {
  const { SHOWN_THEMES } = await import("../shared/hubLayout");
  assert.deepEqual([...SHOWN_THEMES], ["classic", "desktop", "tile"]); // Board Columns went on Dec 6, 2026
  for (const id of ["desktop", "tile", "classic"]) assert.equal(cleanLayout({ theme: id, menuLook: "classic" }).theme, id, id);
  assert.equal(quietMenu(cleanLayout({ theme: "x-t-board", menuLook: "classic" })), true, "Board Columns goes back to Quiet");
  const hidden = cleanLayout({ theme: "x-corkboard", menuLook: "classic" });
  assert.equal(quietMenu(hidden), true);
  assert.equal(hidden.theme, "classic");
  const extras = read("client/src/components/HubCustomizeExtras.tsx");
  assert.match(extras, /\{ id: "classic", label: "Original" \}, \{ id: "desktop", label: "Desktop" \}, \{ id: "tile", label: "Tile" \},\n\];/);
});

test("the menu says Hubs, and each hub's sub-hubs open under it", () => {
  for (const page of [work, life]) assert.ok(page.includes('<div className="quiet-label quiet-spaces-label">Hubs</div>'));
  const sw = read("client/src/components/HubSwitch.tsx");
  assert.ok(sw.includes("<span>New hub</span>") && !sw.includes("New space"));
  assert.ok(sw.includes('data-testid={`hub-subs-${root}`}') && sw.includes('className="quiet-row quiet-sub"'));
  assert.ok(css.includes(".quiet-hub-toggle"));
});

test("the Inbox panel opens beside the side menu and matches the quiet styles", () => {
  const bell = read("client/src/components/NotificationBell.tsx");
  assert.match(bell, /if \(label && rect && !mobile\) \{/);
  assert.match(bell, /left: Math\.round\(rect\.right \+ 10\)/);
  const skins = read("client/src/components/notifSkins.ts");
  assert.match(skins, /if \(quietLookNow\(\)\) return "quiet";/);
  assert.match(read("client/src/components/notifSkins.css"), /\.hub-notif\[data-skin="quiet"\] \{/);
});

test("the Plugin Store in a quiet style: design 9 home, design 1 pages, the hub menu beside it", () => {
  const store = read("client/src/components/plugin-store/PluginStore.tsx");
  assert.match(store, /const quietStore = \(wide && !!quietLook\) \|\| phoneStore;/); // on a phone too, in a phone look (tests/phone-looks.test.ts)
  assert.match(store, /const body = !query\.trim\(\) && sideSel === "discover" \? quietHome\(\) : sidebarView\("main"\);/);
  // The hubs strip and its switch are gone (the owner, Dec 12, 2026): the hub's own menu sits beside the store.
  assert.ok(!store.includes('data-testid="quiet-store-nav-switch"') && !store.includes('data-testid="quiet-store-strip"') && store.includes('data-testid="quiet-store-chips"'));
  assert.match(work, /onHome=\{\(\) => \{ setStore\(false\); closeApps\(\); setTab\("overview"\); \}\}/);
  assert.match(life, /onHome=\{\(\) => \{ setStore\(false\); setSection\("home"\); \}\}/);
  // Except "Hide the menu": that widens the store instead of closing it and going Home (the owner, Dec 20, 2026).
  const keep = 'onClickCapture={quiet && store ? (e) => { if (!(e.target as HTMLElement).closest?.("[data-testid=\\"hub-menu-hide\\"]")) setStore(false); } : undefined}';
  assert.ok(work.includes(keep) && life.includes(keep));
  const storeSrc = read("client/src/components/plugin-store/PluginStore.tsx");
  assert.match(storeSrc, /\|\| document\.querySelector<HTMLElement>\("\.hub-menu-rail"\)\?\.getBoundingClientRect\(\)\.right/);
  assert.match(css, /\[data-quiet-store\] \{/);
});

test("each sub-hub has a ⋯ menu (edit, share, move, archive, delete) and can be dragged into order", () => {
  const sw = read("client/src/components/HubSwitch.tsx");
  for (const t of ["Edit name and color", "Share", "Move up", "Move down", '"Unarchive" : "Archive"', '"Delete" : "Leave"']) assert.ok(sw.includes(t), t);
  assert.match(sw, /draggable=\{!archived\}/);
  assert.match(sw, /onDrop=\{drag && drag !== k\.id \? \(e\) => \{ e\.preventDefault\(\); moveTo\(root, drag, k\.id\);/);
  const lib = read("client/src/lib/hubSpaces.tsx");
  assert.match(lib, /setMenu: async \(menu: HubMenuPrefs\)/);
  assert.match(lib, /"\/api\/app-data\/hub-menu"/);
  assert.match(lib, /useState<"new" \| "mine" \| "join">\(manage \? "mine" : "new"\)/);
  assert.ok(css.includes(".quiet-sub-menu"));
});

test("dark mode for every quiet style: hub, store and Inbox", () => {
  for (const page of [work, life]) assert.ok(page.includes('data-quiet-night={quiet && night ? "" : undefined}'));
  for (const id of ["finder", "ipad"]) assert.ok(css.includes(`[data-quiet-night][data-quiet-look="${id}"] { --qn-page:`), id);
  // Lilac panel on a computer: the plain neutral dark, not violet (the owner, Dec 12, 2026).
  assert.ok(!css.includes('[data-quiet-night][data-quiet-look="lilac"] { --qn-page:'), "lilac takes the neutral night colors");
  assert.match(css, /\[data-quiet-night\]\[data-quiet-look\] \{\n  --qn-page: #191919;/);
  assert.ok(css.includes('[data-quiet-store][data-quiet-night] {') && !css.includes('[data-quiet-store="lilac"][data-quiet-night]'));
  assert.ok(read("client/src/components/plugin-store/PluginStore.tsx").includes('data-quiet-night={quietStore && night ? "" : undefined}'));
  assert.ok(read("client/src/components/notifSkins.css").includes('.hub-notif[data-skin="quiet"][data-quiet-night]'));
});

test("quiet store: the sub-hubs are tabs in the header, as everywhere else (the hubs strip went, Dec 12, 2026)", () => {
  const store = read("client/src/components/plugin-store/PluginStore.tsx");
  assert.ok(store.includes('{subKids.length > 0 && <div className="mb-2 lg:order-[9] lg:mb-0" data-testid="plugin-store-subhubs">'));
  assert.ok(store.includes("onClick={on ? undefined : () => openStoreIn(t.href)}"));
});

test("the quiet store keeps its look after a hub or sub-hub switch (the look is watched, not read once)", () => {
  const src = readFileSync("client/src/components/plugin-store/PluginStore.tsx", "utf8");
  assert.match(src, /new MutationObserver\(check\)/);
  assert.match(src, /attributeFilter: \["data-quiet-look", "data-phone-look"\]/);
  assert.doesNotMatch(src, /const quietLook = useMemo\(/);
});

// LifeHub's computer menu only counted sections, so plugins that open as apps stayed A–Z under Most recent and Most
// used (the owner, Dec 5, 2026): their opens count too.
test("opening an app plugin from the computer menu counts toward Most recent and Most used", () => {
  const life = read("client/src/pages/AriseTodo.tsx");
  assert.match(life, /if \(raw\.startsWith\("x:"\)\) return <div key=\{`use-\$\{raw\}`\} className="contents" onClickCapture=\{\(\) => noteMenuOpen\(useHub, quietLabel\(raw\)\)\}>\{lifeExtraRow\(raw\)\}<\/div>;/);
  assert.match(life, /sortByUse\(lifeMenuKeys(?:\.flatMap\(\(k\) => \(k === "x:games" \? installedGames\.map\(\(p\) => `x:game:\$\{p\.id\}`\) : \[k\]\)\))?\.filter\(\(k\) => k !== "home"(?: && !isMenuEssential\(k\))?\)[^\n]*quietLabel, menuUse, layout\.menuSort\)/);
});

test("Side hubs shows its strip of hubs on a computer too, in every hub (Dec 8, 2026)", () => {
  for (const page of [life, read("client/src/pages/TeacherHub.tsx")]) assert.match(page, /\{\(phoneLook === "side" \|\| \(quiet && layout\.menuLook === "side"\)\) && <PhoneSideRail current=/);
  assert.match(css, /\[data-quiet-look="side"\] \{ padding-left: 64px; \}/);
  assert.match(css, /\[data-quiet-look="side"\] aside\[data-quiet-menu\] nav\[aria-label="Switch app"\],/);
  assert.ok(!MENU_LOOKS.find((m) => m.id === "side")!.detail.includes("On a computer, the Quiet menu"));
});

test("the computer's side menu: Lilac's colour (lilac again since Dec 13, 2026), one left edge, and it never slides sideways (Dec 12, 2026)", () => {
  assert.ok(css.includes('[data-quiet-page][data-quiet-look="lilac"] { background: var(--lilac-bg) !important; }'), "the menu around the page is Lilac's colour");
  assert.ok(!/^\[data-quiet-look="lilac"\] \{ background/m.test(css), "the gray is for the page only, so the notifications panel (which also carries the look) stays white by day and dark at night (Dec 13, 2026)");
  assert.ok(!/hub-notif\[data-skin="quiet"\]\[data-quiet-look="lilac"\] \{[^}]*--nf-(ink|hover|chip)/.test(read("client/src/components/notifSkins.css")), "the notifications panel is plain white / plain dark");
  assert.match(css, /aside\[data-quiet-menu\], aside\[data-quiet-menu="work"\] > div, aside\[data-hub-side\][^{]*\{\n  overflow-x: hidden !important; overscroll-behavior-x: none;/);
  assert.match(css, /aside\[data-quiet-menu\] button\.quiet-group > svg \{ order: -1; width: 14px; height: 14px; margin: 0 3px; \}/);
  for (const page of [work, life]) assert.ok(page.includes("onScroll={keepMenuStill}"));
});

test("the bell row says Notifications, and the pop-up opens its settings from the top (Dec 13, 2026)", () => {
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const s = readFileSync(f, "utf8");
    assert.ok(!s.includes('"Inbox")'), f);
    assert.match(s, /bellFor\(cls, "Notifications"\)/, f);
  }
  const bell = readFileSync("client/src/components/NotificationBell.tsx", "utf8");
  assert.match(bell, /aria-label="Notification settings" title="Notification settings" data-testid="notif-settings-top"/);
});
