// The Arise Plugin Store: the catalog matches the hubs, and adding or removing a plugin only
// switches what shows (never deletes anything).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PLUGINS, PLUGIN_CATEGORIES, connectionNeeds, isAddable, lifeInstalled, pluginOpens, pluginsFor, searchPlugins, setLifePlugin, setWorkPlugin, workInstalled,
} from "../shared/pluginStore";
import { HUB_TABS, emptyWorkspace } from "../shared/teacherHub";
import { ALWAYS_SHOWN } from "../shared/hubTabGroups";
import { WORK_BUILT_IN_TABS } from "../shared/teacherHub";
import { RETIRED_SECTIONS, TOGGLEABLE, emptyFamily } from "../shared/familyHub";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("every plugin has a unique id, a known category and real features", () => {
  const ids = new Set<string>();
  for (const p of PLUGINS) {
    assert.ok(!ids.has(p.id), `duplicate id ${p.id}`);
    ids.add(p.id);
    assert.ok(PLUGIN_CATEGORIES[p.hub].includes(p.category), `${p.id}: unknown category ${p.category}`);
    assert.ok(p.name && p.tagline && p.description, p.id);
    assert.ok(p.features.length >= 2, `${p.id}: needs features`);
    assert.match(p.color, /^#[0-9a-f]{6}$/i, p.id);
  }
});

test("WorkHub: every App Store screen is in the store, and no built-in or always-on tab is", () => {
  // Since Oct 12, 2026 WorkHub comes with Home, Calendar, Tasks, Notes and Goals (hidden or shown
  // in Settings); the rest are added from the App Store.
  const tabs = PLUGINS.flatMap((p) => (p.target.kind === "tab" ? [p.target.tab] : []));
  const optional = HUB_TABS.filter((t) => !ALWAYS_SHOWN.includes(t) && t !== "admin" && (!WORK_BUILT_IN_TABS.includes(t) || t === "goals" || t === "start"));
  // (Goals became built-in later but keeps its listing, shown as already added and never counted.
  // Getting started is built in too, and listed so it can be added back after it is removed.)
  assert.deepEqual([...tabs].sort(), [...optional].sort());
  for (const t of tabs) assert.ok(!ALWAYS_SHOWN.includes(t), t);
});

test("LifeHub: every section a family can switch off is in the store, except the built-in Calendar and Notes, Arise Feed (a theme) and retired apps", () => {
  const sections = PLUGINS.flatMap((p) => (p.target.kind === "section" ? [p.target.section] : []));
  // Health & fitness sections are retired (Cooked covers them) but their plugin entries stay, so old installs still clean up.
  assert.deepEqual([...sections].filter((s) => !RETIRED_SECTIONS.includes(s)).sort(), TOGGLEABLE.filter((s) => s !== "calendar" && s !== "notes" && s !== "feed" && !RETIRED_SECTIONS.includes(s)).sort());
});

test("adding and removing a WorkHub tab only changes that tab", () => {
  const ws = emptyWorkspace();
  const gradebook = PLUGINS.find((p) => p.id === "work-gradebook")!;
  assert.equal(workInstalled(gradebook, ws.visibleTabs), false, "App Store screens start off");
  const on = setWorkPlugin(ws.visibleTabs, gradebook, true);
  assert.equal(workInstalled(gradebook, on), true);
  assert.deepEqual({ ...on, gradebook: false }, ws.visibleTabs, "nothing else changed");
  assert.equal(workInstalled(gradebook, setWorkPlugin(on, gradebook, false)), false);
});

test("adding and removing a LifeHub section keeps the family's data", () => {
  const family = { ...emptyFamily(), bills: [{ id: "b1", name: "Rent", amount: 1000, dueDay: 1, category: "Home", autopay: false, paid: [] }] };
  const money = PLUGINS.find((p) => p.id === "life-money")!;
  const off = setLifePlugin(family, money, false);
  assert.equal(lifeInstalled(money, off), false);
  assert.equal(off.bills, family.bills, "the bills are kept");
  assert.equal(lifeInstalled(money, setLifePlugin(off, money, true)), true);
});

test("the WorkHub calendar is for teachers, and adding it also adds the Calendar section", () => {
  const layer = PLUGINS.find((p) => p.id === "life-workhub-calendar")!;
  assert.ok(!pluginsFor("life", { teacher: false }).includes(layer));
  assert.ok(pluginsFor("life", { teacher: true }).includes(layer));
  const family = { ...emptyFamily(), sections: { calendar: false } };
  const on = setLifePlugin(family, layer, true);
  assert.equal(on.layers.hub, true);
  assert.equal(on.sections.calendar, true);
  assert.equal(setLifePlugin(on, layer, false).sections.calendar, true, "removing the layer leaves the calendar");
});

test("connections open where they're set up, after the tab they live in", () => {
  const apple = PLUGINS.find((p) => p.id === "work-apple-reminders")!;
  assert.equal(isAddable(apple), false);
  assert.deepEqual(pluginOpens(apple), { tab: "tasks" });
  assert.equal(connectionNeeds(apple), null, "Tasks comes with every WorkHub, so there's nothing to add first");
  assert.equal(workInstalled(apple, { ...emptyWorkspace().visibleTabs, tasks: false }), false);
  const health = PLUGINS.find((p) => p.id === "life-apple-health")!;
  assert.equal(connectionNeeds(health)?.id, "life-health");
});

test("search matches names, categories and features", () => {
  const work = pluginsFor("work", { teacher: true });
  assert.ok(searchPlugins(work, "iep").some((p) => p.id === "work-meetings"));
  assert.ok(searchPlugins(work, "iphone calendar").some((p) => p.id === "work-calendar-feeds"));
  assert.equal(searchPlugins(work, "").length, work.length);
  assert.equal(searchPlugins(work, "zzzz").length, 0);
});

test("both hubs open the store and save through their own workspace", () => {
  const hub = read("client/src/pages/TeacherHub.tsx");
  assert.match(hub, /<PluginStore\s+hub="work"/);
  assert.match(hub, /setWorkPlugin\(prev\.visibleTabs, p, on\)/);
  const life = read("client/src/pages/AriseTodo.tsx");
  assert.match(life, /<PluginStore\s+hub="life"/);
  assert.match(life, /setFamily\(\(f\) => setLifePlugin\(f, p, on\)\)/);
});

test("every connection explains its setup steps before sending you anywhere", () => {
  for (const p of PLUGINS.filter((q) => q.target.kind === "connection")) {
    assert.ok((p.steps?.length ?? 0) >= 3, `${p.id}: needs setup steps`);
    assert.ok(p.needsNote, `${p.id}: needs a note`);
  }
  const store = read("client/src/components/plugin-store/PluginStore.tsx");
  assert.match(store, /setOpenId\(p\.id\); \}\} data-testid=\{`plugin-setup-/, "Set up opens the popup");
});

test("Start setup goes to the exact setup box of every connection", () => {
  const files: Record<string, string> = {
    '[data-testid="calendar-whose"]': "client/src/components/teacher-hub/HubCalendar.tsx",
    '[data-testid="apple-steps"]': "client/src/components/teacher-hub/HubApple.tsx",
    '[data-testid="hub-forwarding"]': "client/src/components/teacher-hub/HubInbox.tsx",
    '[data-plugin-anchor="apple-health"]': "client/src/components/family-hub/AppleHealth.tsx",
    '[data-plugin-anchor="email-forward"]': "client/src/components/family-hub/EmailForward.tsx",
    '[data-plugin-anchor="google"]': "client/src/components/teacher-hub/HubGoogle.tsx",
  };
  for (const p of PLUGINS.filter((q) => q.target.kind === "connection")) {
    assert.ok(p.anchor && files[p.anchor], `${p.id}: needs a known setup box`);
    const attr = p.anchor!.slice(1, -1).replace(/"/g, '"');
    assert.ok(read(files[p.anchor!]).includes(attr), `${p.id}: ${attr} is not in ${files[p.anchor!]}`);
  }
  assert.match(read("client/src/components/plugin-store/PluginStore.tsx"), /onOpen\(p\); if \(p\.anchor\) goToSetup\(p\.anchor\)/);
});

test("WorkHub's store lives in the main Hub screen, not the trial-ended screen", () => {
  const hub = read("client/src/pages/TeacherHub.tsx");
  const at = hub.indexOf("<PluginStore");
  assert.ok(at > hub.indexOf("function TeacherHubPage()"), "inside TeacherHubPage");
  assert.ok(hub.slice(hub.indexOf("function ReaderOnly("), hub.indexOf("export default function TeacherHub()")).indexOf("PluginStore") === -1, "not in ReaderOnly");
});

test("search ranks by name and category and doesn't match mid-word", () => {
  const life = pluginsFor("life", { teacher: false });
  const fit = searchPlugins(life, "fitness");
  const loose = life.filter((p) => [p.name, p.tagline, p.category, p.description, ...p.features].join(" ").toLowerCase().includes("fit"));
  assert.ok(fit.length > 0 && fit.length <= loose.length);
  assert.ok(fit.length < life.length / 3, `fitness should be tight, got ${fit.length} of ${life.length}`);
  const first = fit[0]!;
  assert.ok(/fit|health|workout|exercise|train/i.test([first.name, first.category, first.tagline].join(" ")), first.name);
  assert.equal(searchPlugins(life, "").length, life.length);
});

// ── Premium and Mini (November 2026) ──────────────────────────────────────────
import { MINI_SHELVES, PREMIUM_SHELVES, pluginTier } from "../shared/pluginStore";
import { GAME_SHELVES } from "../shared/arcade/hubArcade";

test("the gallery splits into Premium plugins and Mini plugins, and every plugin sits on exactly one shelf", () => {
  for (const [hub, teacher] of [["life", false], ["life", true], ["work", true], ["work", false]] as const) {
    const all = pluginsFor(hub, { teacher, arise: true });
    for (const p of all) {
      // A third kind since Dec 16, 2026: Arise Arcade's games, each its own plugin, on the game shelves.
      assert.ok(p.tier === "premium" || p.tier === "mini" || p.tier === "game", `${p.id}: no tier`);
      const shelves = p.tier === "premium" ? PREMIUM_SHELVES : p.tier === "game" ? GAME_SHELVES : MINI_SHELVES[hub];
      assert.ok(shelves.includes(p.shelf!), `${hub}: ${p.name} is on "${p.shelf}", which isn't a ${p.tier} shelf`);
    }
    const premium = new Set(all.filter((p) => p.tier === "premium").map((p) => p.name));
    for (const name of ["Arise Docs", "Arise Sheets", "Arise Slides", "Photo & File Storage", "Send Files to Your Devices", "Night Clock & Sleep Sounds"]) assert.ok(premium.has(name), `${hub}: ${name} is Premium`);
    if (hub === "life") for (const name of ["Cooked PT", "Arise Podcasts"]) assert.ok(premium.has(name), `${name} is Premium`);
    const mini = new Set(all.filter((p) => p.tier === "mini").map((p) => p.name));
    for (const name of ["Final Grade Calculator", "AI Gift Ideas", "GPA Calculator", "Widgets"]) assert.ok(mini.has(name), `${hub}: ${name} is Mini`);
    if (hub === "life") assert.ok(mini.has("Gifts & Dates"));
    // Premium stays a short shelf. Notetaker, Sites, Family Safety and Memories joined it on Dec 11, 2026, and Recipes and
    // Family Photos on Dec 14, and News, Today in history, What's trending and Dictionary on Dec 15, and Sports, Weather,
    // Study, Bible and Arise Video Editor on Dec 16, and Forms, PDF, Scan, Read Later, Bookings and Quit Coach on Dec 20 (the owner asked for them).
    // The ten goal plugins (Yearly, Savings, Habit, Reading, Fitness, OKRs, Milestones, Bucket List, Deadlines, Life Wheel) on Dec 29.
    assert.ok(premium.size < 80 && mini.size > 400, `${hub}: ${premium.size} premium, ${mini.size} mini`);
  }
});

test("Health Lite is gone from the gallery, even for anyone who had it; its tools are listed on their own", () => {
  for (const includeRetired of [false, true]) {
    const life = pluginsFor("life", { teacher: false, includeRetired });
    assert.ok(!life.some((p) => p.id === "life-healthlite"));
    assert.ok(!searchPlugins(life, "health lite").some((p) => p.id === "life-healthlite"));
  }
  const life = pluginsFor("life", { teacher: false });
  // Its tools went later too: every health & fitness plugin is gone, Cooked covers fitness and food.
  for (const id of ["life-health", "life-cycle", "life-pills", "life-mood", "life-sleep", "life-workouts", "life-meditate", "life-habits", "life-medical", "life-checkups", "life-pro-couch-5k", "life-ai-workout-plan"])
    assert.ok(!life.some((p) => p.id === id), id);
  // The all-in-one Health & Fitness app went too (Nov 29, 2026): each tracker is its own plugin, added together by the Health & Fitness pack.
  assert.ok(!life.some((p) => p.id === "life-cooked"));
  assert.ok(life.some((p) => p.id === "life-fit-food"));
  assert.ok(!read("client/src/components/DuoSetup.tsx").includes('"life-healthlite"'));
});

test("TTS Buddy is a Premium plugin in both hubs' galleries, and opens inside the hub", () => {
  for (const hub of ["life", "work"] as const) {
    const b = pluginsFor(hub, { teacher: true }).find((p) => p.id === `${hub}-buddy`);
    assert.ok(b, hub);
    assert.equal(b!.name, "Read-Aloud Worksheets"); assert.equal(b!.tier, "premium"); assert.equal(b!.shelf, "Learning apps");
    assert.deepEqual(b!.target, { kind: "officeApp", id: `${hub}-buddy`, href: "#/pro?app=buddy" });
    assert.equal(searchPlugins(pluginsFor(hub, { teacher: true }), "read-aloud")[0]?.name, "Read-Aloud Worksheets");
  }
});

test("search finds things by what people call them, best match first", () => {
  const life = pluginsFor("life", { teacher: false, arise: true });
  const top = (q: string) => searchPlugins(life, q)[0]?.name;
  assert.equal(top("final grade"), "Final Grade Calculator");
  assert.equal(top("gift dates"), "Gifts & Dates");
  assert.equal(top("gifts & dates"), "Gifts & Dates");
  assert.equal(top("docs"), "Arise Docs");
  assert.equal(top("podcast"), "Arise Podcasts");
  assert.equal(top("spreadsheet")?.endsWith("Sheets"), true);
  assert.ok(["Food Diary", "Food & Nutrition"].includes(top("calorie")!), top("calorie"));
  assert.equal(top("resume"), "Résumé Builder");
  // A plural finds the plain word, and "notes" isn't cut to "not".
  assert.ok(searchPlugins(life, "notes").every((p) => !/\bnot\b|nothing/i.test(p.name)));
  assert.ok(searchPlugins(life, "birthdays").some((p) => p.name === "Gifts & Dates"));
});

test("the gallery screen: Premium and Mini switch, shelves, grouped results, and a clear button", () => {
  const s = read("client/src/components/plugin-store/PluginStore.tsx");
  assert.match(s, /data-testid="plugin-tiers"/);
  assert.match(s, /\(\["all", "premium", "mini"\] as const\)/);
  assert.match(s, /data-testid="plugin-search-clear"/);
  assert.match(s, /data-testid=\{`plugin-results-\$\{t\}`\}/);
  assert.match(s, /includeRetired: true/);
  assert.match(s, /if \(category\) list = list\.filter\(\(p\) => p\.shelf === category\);/);
  assert.ok(!s.includes("PLUGIN_CATEGORIES"), "shelves, not the old category list, drive the chips");
});

test("FamilyHub's gallery offers only what makes sense to share", async () => {
  const { familyShareable, pluginsFor } = await import("../shared/pluginStore");
  const life = pluginsFor("life", { teacher: true, arise: true });
  const ok = (id: string) => familyShareable(life.find((p) => p.id === id)!);
  for (const id of ["life-chores", "life-trips", "life-kitchen", "life-kit-camping", "life-kit-family-games", "life-moneyhub", "life-pets", "life-assistant", "life-drop"]) assert.equal(ok(id), true, id);
  for (const id of ["life-ai-resume-bullets", "life-kit-sub-plans", "life-kit-iep-prep", "life-kit-bank-accounts", "life-kit-passwords-hint", "life-inspire", "life-work-notes", "life-links", "life-cookedpt", "life-kit-brain-breaks"]) assert.equal(ok(id), false, id);
  const shared = life.filter(familyShareable).length;
  assert.ok(shared > 150 && shared < life.length - 100, String(shared));
});

test("Arise Health & Fitness is one plugin per tracker (water, sleep, food, workouts…), and the bundle has them all", async () => {
  const { pluginsFor, pluginOpens, familyShareable, isAddable } = await import("../shared/pluginStore");
  const { FIT_GROUPS, FIT_PLUGINS } = await import("../shared/fitGroups");
  const life = pluginsFor("life", { teacher: false, arise: false });
  const fit = life.filter((p) => p.target.kind === "fitPart");
  assert.equal(fit.length, FIT_PLUGINS.length);
  assert.ok(fit.length >= 20);
  for (const name of ["Water Tracker", "Sleep Score", "Medicine Tracker", "Food Diary", "Workouts", "Yoga", "Step Counter", "Fasting Timer"]) assert.ok(fit.some((p) => p.name === name), name);
  // Every part of every tab belongs to exactly one plugin.
  const parts = fit.flatMap((p) => (p.target as any).parts as string[]);
  assert.deepEqual([...parts].sort(), FIT_GROUPS.flatMap((g) => g.parts.map((x) => x.id)).sort());
  for (const p of fit) { assert.equal(pluginOpens(p), null, "its own app, not a page of Health & Fitness"); assert.equal(familyShareable(p), false); assert.equal(isAddable(p), true); }
  // Not a premium plugin any more: the Health & Fitness pack in Bundles & packs names and adds every tracker.
  assert.ok(!life.some((p) => p.id === "life-cooked"));
  const { packsFor, templatePlugins } = await import("../shared/pluginStore");
  const pack = packsFor("life", { teacher: false }).find((t) => t.id === "life-pack-fitness")!;
  assert.deepEqual(templatePlugins(pack).map((p) => p.id), FIT_PLUGINS.map((f) => f.id));
  for (const f of FIT_PLUGINS) assert.ok(pack.description.includes(f.name), f.name);
  assert.doesNotMatch(`${pack.name} ${pack.tagline}`, /bundle/i);
  assert.ok(!packsFor("life", { teacher: false }).some((t) => t.id !== pack.id && t.plugins.some((id) => id === "life-cooked" || id.startsWith("life-fit-"))), "one pack for fitness");
});

test("each Health & Fitness tracker is its own app: added, opened and removed on its own", async () => {
  const { FIT_PLUGINS, setFitInstalled, fitBundleOn, allFitPlugins, fitPluginGroup, FIT_PLUGIN_BY_ID } = await import("../shared/fitGroups");
  const { pluginsFor, lifeInstalled } = await import("../shared/pluginStore");
  const { emptyFamily, cleanFamily } = await import("../shared/familyHub");
  const life = pluginsFor("life", { teacher: false, arise: false });
  const water = life.find((p) => p.id === "life-fit-water")!, sleep = life.find((p) => p.id === "life-fit-sleep")!;
  let f: any = { ...emptyFamily(), fitInstalled: setFitInstalled([], water.id, true) };
  assert.equal(lifeInstalled(water, f), true);
  assert.equal(lifeInstalled(sleep, f), false, "adding Water adds only Water");
  assert.equal(f.sections.cooked ?? false, false, "and not the combined Health & Fitness app");
  f = { ...f, fitInstalled: setFitInstalled(f.fitInstalled, sleep.id, true) };
  f = { ...f, fitInstalled: setFitInstalled(f.fitInstalled, water.id, false) };
  assert.deepEqual(f.fitInstalled, ["life-fit-sleep"]);
  // Saved and loaded again; nonsense is dropped.
  assert.deepEqual(cleanFamily({ ...emptyFamily(), fitInstalled: ["life-fit-sleep", "x", 5, "life-fit-sleep"] }).fitInstalled, ["life-fit-sleep"]);
  // The bundle is all of them, each its own app.
  assert.equal(fitBundleOn(allFitPlugins()), true);
  assert.equal(fitBundleOn(["life-fit-water"]), false);
  assert.equal(allFitPlugins().length, FIT_PLUGINS.length);
  // Each one opens with only its own screens: Sleep is sleep, sleep sounds and the smart alarm, nothing else.
  assert.deepEqual(fitPluginGroup(FIT_PLUGIN_BY_ID.get("life-fit-sleep")!).parts.map((p) => p.id), ["sleep", "sounds", "pillow"]);
  assert.equal(fitPluginGroup(FIT_PLUGIN_BY_ID.get("life-fit-water")!).label, "Water");
  // The hub wires it: its own menu item and its own screen.
  const { readFileSync } = await import("node:fs");
  const todo = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  assert.match(todo, /myTrackers\.map\(\(t\) => \(\{ id: `kit-fit:\$\{t\.id\}`/);
  assert.match(todo, /<FitTrackerInDuo id=\{kitOpen\.slice\(4\)\}/);
  assert.match(todo, /if \(p\.target\.kind === "fitPart"\) \{ closeApps\(\); setKitOpen\(`fit:\$\{p\.id\}`\)/);
});

test("the gallery's look (Dec 2, 2026): a tile for each group, shelves that page sideways, and tabs that are never cut off", () => {
  const s = read("client/src/components/plugin-store/PluginStore.tsx");
  assert.match(s, /data-testid="plugin-categories"/, "Browse by category");
  assert.match(s, /\{shelvesOf\("mini"\)\.map\(categoryTile\)\}/, "one tile per group");
  assert.match(s, /data-testid="plugin-shelf-pages"/, "columns of three rows that scroll sideways");
  assert.match(s, /\{t === "all" \? "Discover" : t === "premium" \? "Premium" : "Mini"\}/, "short tab names: nothing truncated");
});

test("on a computer the store opens on Today (prototype 1, Dec 3, 2026); phones open on Discover", () => {
  const s = read("client/src/components/plugin-store/PluginStore.tsx");
  // Title, tabs and search share one row on a computer; on a phone they stack as before.
  assert.match(s, /data-testid="plugin-store-toprow"/);
  // One compact bar (the owner, Dec 3: "the top banner part is thicker" than the prototype): back, title, tabs and
  // search on one line, then a thin line with Home / Packs / Added, the hub switch and sub-hubs. No separate rows.
  assert.match(s, /lg:flex lg:max-w-\[1280px\] lg:flex-wrap lg:items-center/);
  assert.match(s, /<div className="flex h-14 items-center gap-2 lg:contents">/);
  assert.match(s, /<div className="lg:contents" data-testid="plugin-store-toprow">/);
  assert.match(s, /lg:order-4 lg:ml-auto lg:min-w-\[170px\] lg:max-w-\[320px\] lg:flex-1/, "search on the right of the first line");
  assert.match(s, /Plugins you add go into[^]*?lg:hidden|lg:hidden">Plugins you add go into/, "the sub-hub note hides on a computer");
  // Smaller on a computer: plugin icons 44px, headings scaled down.
  assert.match(s, /h-14 w-14 rounded-\[0\.95rem\] lg:h-11 lg:w-11/);
  // Today: shown only on lg, the phone's spotlight hidden there, so each screen has one Plugin of the day.
  assert.match(s, /<div className="hidden lg:block">\{todaySection\(spotlight\)\}<\/div>/);
  // Phones open on Discover (design 1 of 5, Dec 19, 2026): the Plugin of the day, selling, collections, Premium, Arcade.
  assert.match(s, /lg:hidden">\{frontSwitch\(\)\}\{frontPage\(\) \?\? discoverPhone\(spotlight\)\}<\/div>/);
  for (const id of ["plugin-discover", "discover-sell", "discover-premium", "discover-collections", "discover-browse-all"]) assert.ok(s.includes(`data-testid="${id}"`), id);
  // The phone layout (phoneStore) opens on the same Discover, and its first chip says Discover.
  assert.match(s, /data-testid="phone-store-home">[^]*?: discoverPhone\(spotlight\)\}/);
  assert.match(s, /c\("discover", phoneStore \|\| wide \? "Discover" : "Today"/);
  // The phone's top card is the black Super app card with Arise Email (Dec 19, 2026), in place of the Plugin of the
  // day, and the Super app card is not shown a second time lower down.
  assert.match(s, /const topPick = useMemo\(\(\) => \(shop\.top \? findInStore\(live, shop\.top\) : undefined\) \?\? live\.find\(\(p\) => p\.id === DISCOVER_TOP\) \?\? live\.find\(\(p\) => p\.name === "Arise Email"\) \?\? premiumPick/);
  const phone = s.slice(s.indexOf("const discoverPhone = "), s.indexOf("const discoverDesktop = "));
  // "Picked collections" (design 15 of 20, Dec 29, 2026): the collections, then every section, then selling.
  assert.ok(phone.indexOf("{pickedCollections()}") > 0 && phone.indexOf("{pickedCollections()}") < phone.indexOf("{browseAll()}") && phone.indexOf("{browseAll()}") < phone.indexOf('data-testid="discover-sell"'));
  assert.ok(phone.includes('data-testid="discover-premium"') && phone.includes("{topPick.name}"), "the black card comes first, with Arise Email");
  assert.ok(!phone.includes("Plugin of the day</span>"), "no Plugin of the day card on the phone");
  assert.equal(s.split('data-testid="discover-premium"').length, 2, "one black card");
  // Selling on Arise is one thin row, design 8 "Icon row" (Dec 19, 2026): a dark tag tile, two short lines, an arrow,
  // the whole row a button to the seller page.
  const sell = s.slice(s.indexOf('data-testid="discover-sell"') - 400, s.indexOf('data-testid="discover-sell"') + 900);
  assert.ok(sell.includes('<button type="button" onClick={() => goSide({ view: "creators" })}') && sell.includes("<TagStrip") && sell.includes("<ChevronRightStrip"));
  assert.ok(sell.includes("Founders special: no Arise fee, limited time"));
  assert.doesNotMatch(s, /Made a great template\? Sell it here\./, "the big cream card is gone");
  for (const id of ["today-hero", "today-story", "today-picks", "today-quick"]) assert.ok(s.includes(`data-testid="${id}"`), id);
  // Honest labels: no made-up rankings or "new this week" claims the store has no data for.
  assert.doesNotMatch(s, /Top this week|New this week/);
  // One-tap adds use the same add as every other button (the hub can refuse it on the free plan).
  assert.match(s, /on \? setOpenId\(q\.id\) : toggle\(q, true\)/);
});

test("two layouts on a computer, Today and Sidebar (prototypes 1 and 2), switched from the header and remembered (Dec 3, 2026)", () => {
  const s = read("client/src/components/plugin-store/PluginStore.tsx");
  assert.match(s, /export type StoreLayout = "today" \| "sidebar";/);
  assert.match(s, /data-testid="store-layout-switch"/);
  assert.match(s, /data-testid=\{`store-layout-\$\{l\}`\}/);
  // Kept on this device, read safely (a private window throws).
  assert.match(s, /try \{ return localStorage\.getItem\(LAYOUT_KEY\) === "sidebar" \? "sidebar" : "today"; \} catch \{ return "today"; \}/);
  assert.match(s, /try \{ localStorage\.setItem\(LAYOUT_KEY, l\); \} catch/);
  // Only on a computer: phones always get the phone layout.
  assert.match(s, /const sidebarOn = wide && layout === "sidebar";/);
  assert.match(s, /matchMedia\?\.\("\(min-width: 1024px\)"\)/);
  // The sidebar replaces the tabs and chips; the content area is the sidebar view.
  assert.match(s, /: quietStore \? quietBody\(\) : sidebarOn \? sidebarView\(\) : <div className="space-y-9 lg:space-y-7">/);
  assert.match(s, /lg:p-0\.5 \$\{phoneStore \? "hidden" : sidebarOn \|\| quietStore \? "lg:hidden" : ""\}`\} role="group" aria-label="Kind of plugin"/); // a phone store has chips instead
  for (const k of ["discover", "premium", "tpl", "packs", "conn", "added"]) assert.ok(s.includes(`sideItem("${k}"`), k);
  assert.match(s, /shelvesOf\("mini"\)\.map\(\(sh\) => sideItem\(`shelf:\$\{sh\}`/);
  // Cards use the same Add / Added button as everywhere else.
  assert.match(s, /<Tile p=\{p\} \/><span className="shrink-0" onClick=\{\(e\) => e\.stopPropagation\(\)\}>\{action\(p\)\}<\/span>/);
});

test("on a phone the store's grid is two across, so no card is cut off at the right (Dec 12, 2026)", () => {
  const src = readFileSync(new URL("../client/src/components/plugin-store/PluginStore.tsx", import.meta.url), "utf8");
  assert.match(src, /className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4" data-testid="store-grid"/);
  assert.doesNotMatch(src, /"grid grid-cols-3 gap-4 xl:grid-cols-4"/);
});

test("the Dec 16 plugins are premium in every hub: Sports, Weather, Study, Bible and Arise Video Editor (the owner, Dec 16, 2026)", () => {
  for (const hub of ["life", "work"] as const) {
    const shown = pluginsFor(hub, { teacher: true, arise: true });
    for (const name of ["Sports", "Study", "Bible", "Arise Video Editor", ...(hub === "life" ? ["Weather"] : [])]) {
      const p = shown.find((x) => x.name === name && x.hub === hub);
      assert.ok(p, `${hub} ${name}`);
      assert.equal(pluginTier(p!), "premium", `${hub} ${name}`);
    }
  }
});

