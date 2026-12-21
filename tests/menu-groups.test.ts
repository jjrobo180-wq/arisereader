// The Plugins menu in groups in every hub (the owner, Dec 7, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { groupMenu, menuGroupOf } from "../shared/menuGroups";

test("each plugin lands in a group by what it's for", () => {
  const cases: [string, string, string][] = [
    ["workouts", "Workouts", "Health & fitness"], ["pills", "Medicine", "Health & fitness"], ["cookedpt", "Cooked PT", "Health & fitness"],
    ["moneyhub", "Money", "Money"], ["messenger", "Arise Messenger", "Messages & mail"], ["mail", "Arise Email", "Messages & mail"],
    ["tasks", "Tasks", "Plan & organize"], ["calendar", "Calendar", "Plan & organize"], ["chores", "Chores", "Home & family"],
    ["x:sheet-potty", "Potty Training", "Home & family"], ["x:sheet-meal", "AI Meal Planner", "Home & family"], ["podster", "Arise Podcasts", "Learn & read"],
    ["stepquizzes", "Step quizzes", "Fun"], ["family", "Family & settings", "Tools & settings"], ["store", "Plugin Store", "Tools & settings"], ["para", "Para Team", "Work & school"], ["x:sleep-tips", "Better sleep tips", "Health & fitness"], ["tips", "Tip calculator", "Money"],
  ];
  for (const [id, label, want] of cases) assert.equal(menuGroupOf(id, label), want, label);
  const g = groupMenu([{ id: "tasks", l: "Tasks" }, { id: "workouts", l: "Workouts" }, { id: "notes", l: "Notes" }], (x) => x.id, (x) => x.l);
  assert.deepEqual(g.map((x) => [x.group, x.items.map((i) => i.id)]), [["Health & fitness", ["workouts"]], ["Plan & organize", ["tasks", "notes"]]]);
});

test("every hub's menu, phone and computer, shows the groups", () => {
  assert.match(readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8"), /grouped\(plugins/);
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(readFileSync(f, "utf8"), /groupMenu\(sortByUse\(/, f);
});

test("Pinned: a star puts a plugin on top of the menu, 20 at most, in every hub", async () => {
  const { togglePin, MAX_PINS } = await import("../shared/menuGroups");
  assert.equal(MAX_PINS, 20);
  let pins: string[] = [];
  for (let i = 0; i < 20; i++) pins = togglePin(pins, `p${i}`)!;
  assert.equal(togglePin(pins, "one-more"), null, "the 21st doesn't fit");
  assert.deepEqual(togglePin(pins, "p3")!.length, 19, "a second tap unpins");
  assert.match(readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8"), /phone-look-pinned/);
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(readFileSync(f, "utf8"), /usePinnedPlugins\(/, f);
});

// The owner's iPhone (Dec 8, 2026, a screen recording): tapping a group lit it up but never opened it. The open groups
// were read back from the device's storage right after saving, and the iPhone's storage was full, so the save failed and
// every tap put the group straight back to closed. Now they're kept in memory first; and a full storage makes room
// (client/src/lib/roomyStorage.ts). Taps are plain clicks again: acting on the finger lift sent the phone's own tap on
// to whatever was under the finger next (the search popped up).
test("menu groups open even when the device can't save, and taps are plain clicks in every hub", async () => {
  const store = new Map<string, string>();
  (globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: () => { throw new Error("QuotaExceededError"); }, removeItem: (k: string) => store.delete(k) };
  const events: string[] = [];
  (globalThis as any).window = { addEventListener() {}, removeEventListener() {}, dispatchEvent: (e: Event) => { events.push(e.type); return true; } };
  const head = readFileSync("client/src/components/family-hub/MenuGroupHead.tsx", "utf8");
  assert.match(head, /let openNow: Set<string> \| null = null;/);
  assert.match(head, /const next = new Set\(current\(\)\);/);
  assert.doesNotMatch(head, /const next = read\(\);/, "never read back from storage to decide");
  assert.match(head, /pinsNow\.set\(hub, next\);/);
  for (const f of ["client/src/components/family-hub/PhoneLookMenu.tsx", "client/src/pages/TeacherHub.tsx", "client/src/pages/AriseTodo.tsx", "client/src/components/family-hub/MenuGroupHead.tsx"]) {
    assert.doesNotMatch(readFileSync(f, "utf8"), /tapProps|onPointerUp: \(e: RPointerEvent\)/, f);
  }
  assert.match(readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8"), /aria-expanded=\{on\} onClick=\{\(\) => toggleGroup\(group\)\}/);
  assert.match(readFileSync("client/src/main.tsx", "utf8"), /^\/\/ Very first[^\n]*\nimport "\.\/lib\/roomyStorageBoot";/m);
});

test("a full device storage makes room: plugin copies the server has go first, biggest first, never unsent changes", async () => {
  const { roomToFree, saveWithRoom } = await import("../client/src/lib/roomyStorage");
  const m = new Map<string, string>([
    ["arise-app-data:1:notes", "x".repeat(40)],
    ["arise-app-data:1:sheets", JSON.stringify({ data: "y".repeat(30), unsent: true })],
    ["arise-app-data:1:meals", "z".repeat(20)],
    ["arise-hub-look", "quiet"],
  ]);
  const used = () => [...m].reduce((n, [k, v]) => n + k.length + v.length, 0);
  const CAP = used() + 10; // nearly full
  const area = { get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, getItem: (k: string) => m.get(k) ?? null, removeItem: (k: string) => { m.delete(k); } };
  const set = (k: string, v: string) => { const before = m.get(k); m.set(k, v); if (used() > CAP) { if (before === undefined) m.delete(k); else m.set(k, before); throw new Error("QuotaExceededError"); } };
  assert.deepEqual(roomToFree(area, "x"), ["arise-app-data:1:notes", "arise-app-data:1:meals"], "biggest first, the unsent one stays");
  saveWithRoom(area, "arise-menu-groups-open", () => set("arise-menu-groups-open", JSON.stringify(["Work & school"])));
  assert.equal(m.get("arise-menu-groups-open"), '["Work & school"]');
  assert.ok(!m.has("arise-app-data:1:notes"), "the biggest copy made room");
  assert.ok(m.has("arise-app-data:1:sheets"), "unsent changes are never removed");
  assert.ok(m.has("arise-hub-look"), "settings are never removed");
  assert.throws(() => saveWithRoom(area, "big", () => set("big", "q".repeat(5000))), /QuotaExceededError/, "nothing left to remove: the first error");
});

test("Tasks, Calendar and Notes get their own section, in that order, and leave the groups", async () => {
  const { splitMenuEssentials, isEssential } = await import("../shared/menuGroups");
  const ids = ["budget", "notes", "x:habits", "calendar", "tasks", "meals"];
  const { essentials, rest } = splitMenuEssentials(ids, (x) => x);
  assert.deepEqual(essentials, ["tasks", "calendar", "notes"]);
  assert.deepEqual(rest, ["budget", "x:habits", "meals"]);
  assert.equal(isEssential("x:notes"), true);
  assert.equal(isEssential("notes-pro"), false);
  // A hub without Calendar still gets Tasks and Notes.
  assert.deepEqual(splitMenuEssentials(["notes", "tasks"], (x) => x).essentials, ["tasks", "notes"]);
  // Every hub's menu uses it: LifeHub and FamilyHub, WorkHub, and the phone menu.
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx", "client/src/components/family-hub/PhoneLookMenu.tsx"]) {
    assert.match(readFileSync(f, "utf8"), /splitMenuEssentials\(/, f);
  }
  // Hubs you make (and their sub-hubs) open in the same two pages, so they get it too, now and later.
  const spacePage = readFileSync("client/src/pages/HubSpacePage.tsx", "utf8");
  assert.match(spacePage, /<TeacherHub/);
  assert.match(spacePage, /<AriseTodo/);
});

test("the ⋯ menu on a menu row sits on the screen, so a narrow side menu never cuts it off (Dec 12, 2026)", () => {
  const src = readFileSync("client/src/components/hub-pieces/AppItemMenu.tsx", "utf8");
  assert.match(src, /setPlace\(\{ position: "fixed", left, top, width: w \}\)/);
  assert.match(src, /Math\.max\(edge, Math\.min\(b\.right - w, window\.innerWidth - w - edge\)\)/, "kept inside the window");
  assert.ok(!/className="absolute right-0 top-full z-\[80\]/.test(src), "no longer hangs off the row inside the side menu");
});

test("a hovered menu row shows its ⋯ and its star, not the × and arrows (Dec 12–13, 2026)", () => {
  const css = readFileSync("client/src/quiet-menu.css", "utf8");
  assert.match(css, /\.quiet-pinrow:is\(:hover, :focus-within\) \.group\\\/navitem > \[data-item-menu\],/);
  assert.match(css, /\.quiet-pinrow \.group\\\/navitem > \[data-item-menu\]:has\(\[aria-expanded="true"\]\) \{ display: flex !important; \}/);
  assert.match(css, /\.quiet-pinrow:is\(:hover, :focus-within\) \.menu-star \{ display: inline-flex; \}/, "the star shows on hover again (Dec 13, 2026)");
  assert.match(readFileSync("client/src/components/hub-pieces/AppItemMenu.tsx", "utf8"), /data-item-menu=""/);
  // Tasks, Calendar and Notes rows get the same treatment.
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /essentials\.map\(\(k\) => <div key=\{`ess-\$\{k\}`\} className="quiet-pinrow">/);
});

// "I want to be able to star a plugin so that it will show up separately in the menu… all hubs, all profiles, all
// themes, period" (the owner, Dec 13, 2026).
test("stars: on every row, in Pinned, in the Classic menu too, and saved with the hub", () => {
  const life = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  const work = readFileSync("client/src/pages/TeacherHub.tsx", "utf8");
  const phone = readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8");
  const hook = readFileSync("client/src/components/family-hub/MenuGroupHead.tsx", "utf8");
  // Tasks, Calendar and Notes can be starred too, and a starred one shows in Pinned.
  assert.match(life, /className="quiet-pinrow">\{renderSectionItems\(\[k\], true\)\}<PinStar on=\{menuPins\.includes\(k\)\}[^\n]*\n[\s\S]*?const pinned = menuPins\.filter\(\(k\) => lifeMenuKeys\.includes\(k\) && k !== "home"\)/);
  assert.match(work, /const pinned = menuPins\.map\(\(id\) => rows\.find/);
  assert.match(phone, /const pinned = pins\.map\(\(id\) => list\.find/);
  assert.match(phone, /essentials\.map\(\(item\) => <Fragment key=\{`ess-\$\{item\.id\}`\}>\{starred\(item,/);
  // The Classic menu gets a Pinned list too, in both kinds of hub.
  assert.match(life, /data-testid="classic-pinned"/);
  assert.match(work, /data-testid="classic-pinned"/);
  // Saved with the hub's layout, so they're the same on every device and the iPhone app.
  assert.match(life, /usePinnedPlugins\([^\n]*\{ pins: layout\.menuPins, save: \(pins\) => setLayout\(\{ \.\.\.layout, menuPins: pins \}\) \}\)/);
  assert.match(work, /usePinnedPlugins\([^\n]*\{ pins: layout\.menuPins, save: \(pins\) => setLayout\(\{ \.\.\.layout, menuPins: pins \}\) \}\)/);
  assert.match(hook, /synced\?: \{ pins\?: string\[\]; save: \(pins: string\[\]\) => void \}/);
});

test("a hub's layout keeps its stars", async () => {
  const { cleanLifeLayout } = await import("../shared/lifeLayout");
  assert.deepEqual(cleanLifeLayout({ menuPins: ["tasks", "x:habits", 4, "notes"] }).menuPins, ["tasks", "x:habits", "notes"]);
  assert.equal(cleanLifeLayout({}).menuPins, undefined);
});

// No "More" (the owner, Dec 20, 2026: "it should be a real category - go through the plugin store and pre make categories
// just in case a user adds the plugins"): every plugin in the Plugin Store, in every hub, has a real group.
test("every Plugin Store plugin, in every hub, has a real group, never More", async () => {
  const { PLUGINS } = await import("../shared/pluginStore");
  const { MENU_GROUPS } = await import("../shared/menuGroups");
  assert.ok(!(MENU_GROUPS as readonly string[]).includes("More"));
  const seen = new Set<string>();
  for (const p of PLUGINS as readonly { id: string; name: string }[]) {
    for (const id of [`x:${p.id}`, p.id, p.id.replace(/^(life|work)-/, "")]) {
      const g = menuGroupOf(id, p.name);
      assert.ok((MENU_GROUPS as readonly string[]).includes(g), `${p.name}: ${g}`);
      seen.add(g);
    }
  }
  // The ones that used to fall into More now land where they belong.
  const cases: [string, string, string][] = [
    ["x:life-pro-meds", "Medication Schedule", "Health & fitness"], ["x:work-pro-kanban", "Kanban Boards", "Work & school"],
    ["x:life-pro-invoice", "Invoice Maker", "Money"], ["x:life-arcade", "Arise Arcade", "Games"], ["x:life-memories", "Arise Memories", "Home & family"],
    ["x:life-ai-flashcards", "Flashcards", "Learn & read"], ["x:life-pro-mind-map", "Mind Map", "Plan & organize"], ["x:life-sites", "Arise Website Maker", "Creators & media"],
    ["x:life-pro-bookstore", "Book Store", "Learn & read"], ["x:life-pro-passwords", "Password Generator", "Tools & settings"], ["x:life-ai-email-rewrite", "Email Helper", "Messages & mail"],
  ];
  for (const [id, label, want] of cases) assert.equal(menuGroupOf(id, label), want, label);
  assert.ok(seen.size >= 10, "the plugins spread over the groups");
});
