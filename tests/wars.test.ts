// The History plugins (shared/warList.ts): World War II, World War I, the Civil War, the Korean War and the Vietnam War,
// each its own plugin on one engine (shared/warEngine.ts), in a Plugin Store category of their own, in every hub.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addDays, eventId, makeWar } from "../shared/warEngine";
import { HISTORY_CATEGORY, WAR_LIST, firstYearOf, realTimeLine, warOfCheckin, warOfKey } from "../shared/warList";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

// A small made-up war, so the engine is tested apart from the real libraries.
const FAKE = makeWar({
  start: "1900-03-10", end: "1902-06-30",
  fronts: { land: "On land", sea: "At sea" },
  events: [
    { d: "1899-12-01", f: "land", t: "Talks fail", b: "The last talks end without a deal.", big: true },
    { d: "1900-03-10", f: "land", t: "The war begins", b: "The first shots are fired at dawn.", big: true },
    { d: "1900-12-01", f: "sea", t: "A fleet sails", b: "The fleet leaves harbor in the fog." },
    { d: "1901-12-01", f: "sea", t: "A hard battle", b: "Many are lost in the battle.", mature: true },
    { d: "1902-06-30", f: "land", t: "Peace is signed", b: "The treaty is signed in the capital.", big: true },
    { d: "1903-12-01", f: "land", t: "A memorial opens", b: "A memorial to the fallen opens." },
  ],
  phases: [{ from: "1900-03-10", to: "1901-03-09", title: "The first year", text: "A." }, { from: "1901-03-10", to: "1902-06-30", title: "The last year", text: "B." }],
  before: { title: "The road to war", text: "Before." }, after: { title: "After the war", text: "After." },
  prompts: { sea: ["At sea?"], any: ["Any?", "Other?"] },
});

test("the engine: war days, the road to war and the peace", () => {
  assert.equal(FAKE.DAYS, 843);
  assert.equal(FAKE.warDay("1900-03-10"), 1);
  assert.equal(FAKE.warDay("1899-12-01"), null);
  assert.equal(FAKE.dayLabel("1900-03-11"), "Day 2");
  assert.equal(FAKE.dayLabel("1899-12-01"), "Before the war");
  assert.equal(FAKE.dayLabel("1903-12-01"), "After the war");
  const dec1 = FAKE.sameDay("2026-12-01");
  assert.deepEqual(dec1.map((s) => [s.year, s.span]), [[1899, "before"], [1900, "war"], [1901, "war"], [1903, "after"]], "before and after only on a day with a story; every war year");
  assert.equal(dec1[0].phase.title, "The road to war");
  assert.equal(dec1[3].phase.title, "After the war");
  assert.equal(FAKE.storyOf("1899-11-30"), null, "no story before the war on a quiet day");
  assert.equal(FAKE.storyOf("1901-12-01", "family")!.events.length, 0, "family-friendly leaves out the hardest");
  assert.equal(FAKE.storyOf("1901-12-05")!.near!.ev.t, "A hard battle");
  assert.equal(FAKE.bestYear(dec1), 1899);
  assert.deepEqual(FAKE.frontsOn("2026-12-01").map((g) => g.label), ["On land", "At sea"]);
  assert.equal(FAKE.promptFor(FAKE.storyOf("1900-12-01")!), "At sea?");
  assert.ok(["Any?", "Other?"].includes(FAKE.promptFor(dec1[0])), "a story before the war still gets a question");
  assert.equal(FAKE.byId(eventId({ d: "1900-12-01", t: "A fleet sails" }))!.t, "A fleet sails");
});

test("the engine: day-by-day mode starts on Day 1 regardless of today's date", () => {
  assert.equal(FAKE.realTimeDate("2027-01-01", "2027-01-01"), "1900-03-10", "starting January 1 begins on Day 1 (March 10, 1900)");
  assert.equal(FAKE.realTimeDate("2027-01-01", "2027-01-02"), "1900-03-11", "next real day is Day 2");
  assert.equal(FAKE.realTimeDate("2027-01-01", "2027-01-10"), "1900-03-19", "10th day is Day 10");
  assert.equal(FAKE.realTimeDate("2027-01-01", "2030-01-01"), "1902-06-30", "stops at the end");
  assert.equal(FAKE.realTimeDate(FAKE.startFor("1900-12-01", "2027-01-01"), "2027-01-01"), "1900-12-01", "jump to any day");
  assert.equal(realTimeLine({ start: "1900-03-10" }), "Day 1 is March 10, 1900");
});

test("each war: its dates, and Day 1 line from its own start", () => {
  const want: Record<string, [string, string, string]> = {
    ww2: ["1939-09-01", "1945-09-02", "Day 1 is September 1, 1939"],
    ww1: ["1914-07-28", "1918-11-11", "Day 1 is July 28, 1914"],
    civilwar: ["1861-04-12", "1865-05-26", "Day 1 is April 12, 1861"],
    koreanwar: ["1950-06-25", "1953-07-27", "Day 1 is June 25, 1950"],
    vietnamwar: ["1955-11-01", "1975-04-30", "Day 1 is November 1, 1955"],
  };
  assert.deepEqual(WAR_LIST.map((w) => w.id), Object.keys(want));
  for (const w of WAR_LIST) {
    assert.deepEqual([w.start, w.end, realTimeLine(w)], want[w.id], w.id);
    assert.equal(firstYearOf(w, w.start.slice(5)), +w.start.slice(0, 4), `${w.id}: the first day is in the first year`);
    assert.match(w.color, /^#[0-9a-f]{6}$/);
  }
  assert.equal(new Set(WAR_LIST.map((w) => w.key)).size, 5);
  assert.equal(new Set(WAR_LIST.map((w) => w.checkin)).size, 5);
  assert.equal(warOfKey("wartime")!.id, "ww2", "World War II keeps its ids");
  assert.equal(warOfCheckin("custom:ww1")!.key, "ww1");
  // Setup cards show two distinct options: same calendar date vs Day 1, Day 2, Day 3…
  const ui = read("client/src/components/Wartime.tsx");
  assert.match(ui, /\["date", "Same date, every year"/);
  assert.match(ui, /\["real", "Day by day, from Day 1"/);
  assert.doesNotMatch(ui, /Real time, on today's date/);
  assert.match(ui, /Start on Day 1/);
  assert.match(ui, /Start over at Day 1 today/);
});

test("each war's library on the engine: real dates, known fronts, every day of the war in one stretch", async () => {
  const { warEngine } = await import("../shared/wars");
  for (const w of WAR_LIST) {
    const E = warEngine(w.id);
    assert.equal(E.START, w.start, w.id); assert.equal(E.END, w.end, w.id);
    assert.ok(E.EVENTS.length >= 100, `${w.id}: ${E.EVENTS.length} stories`);
    for (const ev of E.EVENTS) {
      assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(ev.d) && E.storyOf(ev.d), `${w.id} ${ev.d} ${ev.t}`);
      assert.ok(ev.f in E.FRONTS, `${w.id} ${ev.t}: front ${ev.f}`);
      assert.ok(ev.t.length > 3 && ev.b.length > 30, `${w.id} ${ev.t}`);
    }
    assert.equal(E.PHASES[0].from, w.start, w.id);
    assert.equal(E.PHASES[E.PHASES.length - 1].to, w.end, w.id);
    for (let i = 1; i < E.PHASES.length; i++) assert.equal(E.PHASES[i].from, addDays(E.PHASES[i - 1].to, 1), `${w.id}: ${E.PHASES[i].title}`);
    // Day-by-day mode starts on Day 1 (w.start), regardless of today's date, and advances one day at a time.
    assert.equal(E.realTimeDate("2027-01-01", "2027-01-01"), w.start, w.id);
    assert.equal(E.realTimeDate("2027-01-01", "2027-01-02"), addDays(w.start, 1), w.id);
    assert.equal(E.realTimeDate("2027-01-01", "2027-01-31"), addDays(w.start, 30), w.id);
    assert.equal(E.realTimeDate("2027-01-01", "2060-01-01"), w.end, w.id);
    // Every war year has every day of its war in it.
    for (let d = w.start; d <= w.end; d = addDays(d, 11)) assert.ok(E.storyOf(d)?.phase, `${w.id} ${d}`);
    assert.ok(E.milestones().length >= 10, w.id);
    assert.ok(E.milestones("family").every((e) => !e.mature), w.id);
    const s = E.sameDay("2026-11-11");
    assert.ok(s.length >= Math.min(3, +w.end.slice(0, 4) - +w.start.slice(0, 4)), w.id);
    for (const x of s) assert.ok(E.promptFor(x).endsWith("?"), w.id);
  }
});

test("in the Plugin Store: five plugins, premium, in a History category of their own, in every hub", async () => {
  const { PLUGINS, PLUGIN_CATEGORIES, PREMIUM_SHELVES, familyShareable, pluginOpens, pluginsFor } = await import("../shared/pluginStore");
  assert.ok(PLUGIN_CATEGORIES.life.includes(HISTORY_CATEGORY) && PLUGIN_CATEGORIES.work.includes(HISTORY_CATEGORY));
  assert.ok(PREMIUM_SHELVES.includes(HISTORY_CATEGORY));
  for (const hub of ["life", "work"] as const) {
    const history = pluginsFor(hub, { teacher: true }).filter((p) => p.category === HISTORY_CATEGORY);
    assert.deepEqual(history.map((p) => p.id), WAR_LIST.map((w) => `${hub}-${w.key}`), hub);
    assert.deepEqual(history.map((p) => p.name), WAR_LIST.map((w) => w.name), hub);
    for (const p of history) {
      assert.equal(p.tier, "premium", p.id); assert.equal(p.shelf, HISTORY_CATEGORY, p.id);
      assert.deepEqual(pluginOpens(p), hub === "life" ? { section: p.id.slice(5) } : { tab: p.id.slice(5) }, p.id);
    }
    assert.equal(pluginsFor(hub, { teacher: false }).filter((p) => p.category === HISTORY_CATEGORY).length, 5, `${hub}: not only for teachers`);
  }
  // FamilyHub uses LifeHub's plugins: every war can be shared there.
  for (const w of WAR_LIST) assert.ok(familyShareable(PLUGINS.find((p) => p.id === `life-${w.key}`)!), w.key);
  // Nothing else is in History.
  assert.equal(PLUGINS.filter((p) => p.category === HISTORY_CATEGORY).length, 10);
  const store = read("client/src/components/plugin-store/PluginStore.tsx");
  assert.match(store, /page: "history", name: HISTORY_CATEGORY/);
  assert.match(store, /if \(page === "history"\) return listing\(s, \[\{ items: historyPlugins \}\]\);/);
});

test("in every hub's menu, in a History group", async () => {
  const { MENU_GROUPS, menuGroupOf } = await import("../shared/menuGroups");
  assert.ok((MENU_GROUPS as readonly string[]).includes("History"));
  for (const w of WAR_LIST) for (const id of [w.key, `x:life-${w.key}`, `work-${w.key}`]) assert.equal(menuGroupOf(id, w.name), "History", id);
  assert.equal(menuGroupOf("history", "Today in history"), "Learn & read", "Today in history isn't a war");
});

test("every hub: a LifeHub and FamilyHub section, a WorkHub tab, its icon, its page", async () => {
  const { FAMILY_SECTIONS, TOGGLEABLE, ADD_ON_SECTIONS } = await import("../shared/familyHub");
  const { HUB_TABS, WORK_ADD_ON_TABS } = await import("../shared/teacherHub");
  const { HUB_GROUPS, SUB_LABELS } = await import("../shared/hubTabGroups");
  const life = read("client/src/pages/AriseTodo.tsx"), work = read("client/src/pages/TeacherHub.tsx"), members = read("client/src/components/family-hub/Members.tsx");
  for (const w of WAR_LIST) {
    for (const [name, list] of [["FAMILY_SECTIONS", FAMILY_SECTIONS], ["TOGGLEABLE", TOGGLEABLE], ["ADD_ON_SECTIONS", ADD_ON_SECTIONS], ["HUB_TABS", HUB_TABS], ["WORK_ADD_ON_TABS", WORK_ADD_ON_TABS]] as const)
      assert.ok((list as readonly string[]).includes(w.key), `${name}: ${w.key}`);
    assert.ok(HUB_GROUPS.some((g) => g.id === w.key && g.tabs.includes(w.key as never) && g.label === w.name), `WorkHub group ${w.key}`);
    assert.equal(SUB_LABELS[w.key as keyof typeof SUB_LABELS], w.name);
    if (w.id !== "ww2") {
      assert.match(life, new RegExp(`${w.key}: War\\w+Nav`), `LifeHub icon ${w.key}`);
      assert.match(work, new RegExp(`\\{ id: "${w.key}", label: "${w.name}"`), `WorkHub tab ${w.key}`);
      assert.match(members, new RegExp(`${w.key}: \\{ label: "${w.name}"`), `FamilyHub switch ${w.key}`);
    }
  }
  assert.match(life, /isWarKey\(shown\) \? <Wartime key=\{shown\} war=\{warOfKey\(shown\)!\.id\}/);
  assert.match(work, /isWarKey\(tab\) && tab !== "wartime" && <Wartime key=\{tab\} war=\{warOfKey\(tab\)!\.id\}/);
  assert.match(work, /\} else if \(isWarKey\(go\)\) \{/, "a reminder opens its war in WorkHub");
});

test("each war's own reminder, opening that war, in every hub", async () => {
  const { withWarCheckin, tickWarCheckin } = await import("../shared/wartime");
  const { checkinLink } = await import("../shared/notifyLinks");
  for (const w of WAR_LIST) {
    const on = withWarCheckin(undefined, "07:00", w);
    assert.deepEqual(on.custom.map((c) => [c.id, c.title]), [[w.checkin, w.checkinTitle]]);
    assert.equal(tickWarCheckin(on, "2027-01-01", w)!.log["2027-01-01"][w.checkin], "");
    assert.equal(checkinLink("/#/lifehub", `custom:${w.checkin}`), `/#/lifehub?go=${w.key}`);
  }
  const both = withWarCheckin(withWarCheckin(undefined, "07:00"), "08:00", warOfKey("ww1")!);
  assert.equal(both.custom.length, 2, "World War II's and World War I's reminders side by side");
  assert.equal(withWarCheckin(both, "", warOfKey("ww1")!).custom.map((c) => c.id).join(), "wartime");
  assert.match(read("shared/hubReminders.ts"), /warOfCheckin\(id\) \? `\$\{HUB_REMINDER_URL\}\?go=\$\{warOfCheckin\(id\)!\.key\}`/);
});

test("each war's widget, its screenshots, and its own profile on the account", async () => {
  const { premiumCard, premiumWidget, DAILY_KEYS } = await import("../shared/premiumWidgets");
  const { pluginShotUrls } = await import("../shared/pluginShotFiles");
  const { profileKey } = await import("../server/wartime");
  for (const w of WAR_LIST) {
    const def = premiumWidget(w.key)!;
    assert.ok(def, w.key); assert.equal(def.name, w.name); assert.equal(def.tint, w.color); assert.equal(def.symbol, w.symbol);
    assert.ok((DAILY_KEYS as readonly string[]).includes(w.key), `${w.key}: sent ahead a week`);
    const c = premiumCard(w.key, { hub: "life", today: "2026-11-11", now: 0, feeds: {} });
    assert.ok(c.title, w.key);
    for (const hub of ["life", "work"]) assert.ok(pluginShotUrls(`${hub}-${w.key}`).length, `${hub}-${w.key}`);
  }
  assert.ok(premiumCard("ww1", { hub: "life", today: "2026-11-11", now: 0, feeds: {} }).rows!.some((r) => r.t === "The Armistice" && r.d === "1918"), "November 11, 1918 on World War I's widget");
  assert.equal(profileKey(undefined, 7), "wartime_profile:7", "World War II's profile stays where it was");
  assert.equal(profileKey("ww2", 7), "wartime_profile:7");
  assert.equal(profileKey("ww1", 7), "wartime_profile:ww1:7");
  assert.equal(profileKey("nope", 7), "wartime_profile:7");
});

test("the profile route keeps each war's apart", async () => {
  const { registerWartimeRoutes } = await import("../server/wartime");
  const routes: Record<string, any> = {};
  const app: any = { get: (p: string, _a: any, fn: any) => { routes[`GET ${p}`] = fn; }, put: (p: string, _a: any, fn: any) => { routes[`PUT ${p}`] = fn; } };
  const store = new Map<string, string>();
  registerWartimeRoutes(app, (_q: any, _s: any, n: any) => n(), { getSetting: async (k) => store.get(k) ?? null, upsertSetting: async (k, v) => { store.set(k, v); } });
  const res = () => { const r: any = { body: null, set() { return r; }, status() { return r; }, json(b: any) { r.body = b; return r; } }; return r; };
  await routes["PUT /api/wartime/profile"]({ user: { id: 3 }, query: { war: "civilwar" }, body: { profile: { mode: "real", ready: true, setAt: 5 } } }, res());
  await routes["PUT /api/wartime/profile"]({ user: { id: 3 }, query: {}, body: { profile: { mode: "date", ready: true, setAt: 5 } } }, res());
  assert.deepEqual([...store.keys()].sort(), ["wartime_profile:3", "wartime_profile:civilwar:3"]);
  const r = res(); await routes["GET /api/wartime/profile"]({ user: { id: 3 }, query: { war: "civilwar" } }, r);
  assert.equal(r.body.profile.mode, "real");
});

test("Life on this day for every war: its own days, its own month pages", async () => {
  const { registerWartimeDayRoutes, inWarOf, daySystem } = await import("../server/wartimeDay");
  assert.ok(inWarOf("ww1", "1914-07-28") && !inWarOf("ww1", "1914-07-27") && inWarOf("vietnamwar", "1968-01-31"));
  assert.match(daySystem("koreanwar"), /one day of the Korean War/);
  const routes: Record<string, any> = {};
  const app: any = { get: (p: string, _a: any, fn: any) => { routes[p] = fn; } };
  const store = new Map<string, string>();
  const fetched: string[] = [];
  const PAGE = "==July 30, 1914 (Thursday)==\n*Russia ordered general mobilization.";
  registerWartimeDayRoutes(app, (_q: any, _s: any, n: any) => n(), { getSetting: async (k: string) => store.get(k) ?? null, upsertSetting: async (k: string, v: string) => { store.set(k, v); } }, {
    ask: async () => JSON.stringify({ headline: "Russia mobilizes", war: ["Russia mobilizes."], america: [], britain: [], world: [], culture: [], scene: "" }),
    fetch: (async (u: string) => { fetched.push(u); return new Response(JSON.stringify({ parse: { wikitext: PAGE } }), { status: 200 }); }) as any,
  });
  const call = async (query: any) => { let body: any, code = 200; const res: any = { set() { return res; }, status(c: number) { code = c; return res; }, json(b: any) { body = b; return res; } }; await routes["/api/wartime/day"]({ query, user: { role: "adult" } }, res); return { code, body }; };
  const a = await call({ date: "1914-07-30", war: "ww1" });
  assert.equal(a.body.life.headline, "Russia mobilizes");
  assert.ok(fetched.some((u) => u.includes("July%201914")));
  assert.ok(store.has("wartime_day:v1:ww1:family:1914-07-30"));
  assert.equal((await call({ date: "1914-07-30" })).code, 400, "not a day of World War II");
  assert.match((await call({ date: "1950-01-01", war: "koreanwar" })).body.message, /June 25, 1950 and July 27, 1953/);
});
