// Plugin Maker (the owner, Dec 22, 2026: prototypes 3 and 2): build your own plugin, then use it or sell it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  BLOCK_INFO, BLOCK_TYPES, MAKER_ICONS, MAKER_TEMPLATES, THEMES, calc, chartBars, cleanMakerStore, cleanRecords, cleanSpec, dayAdd, dueOf, fromTemplate,
  makerProblems, makerText, newBlock, noEmoji, statValue, streak, type MakerRecord,
} from "../shared/pluginMaker";
import { cleanCreatorDef, toKitDef, CREATOR_KINDS, KIND_INFO } from "../shared/creatorStore";
import { pluginsFor, pluginTier, pluginShelf } from "../shared/pluginStore";
import { KIT_ICONS } from "../client/src/components/plugin-kit/kitIcons";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const EMOJI = /\p{Extended_Pictographic}/u;
const today = "2026-12-22";

test("every block, icon and template is drawn with real icons, and no emoji anywhere", () => {
  for (const t of BLOCK_TYPES) assert.ok(KIT_ICONS[BLOCK_INFO[t].icon], `${t}: ${BLOCK_INFO[t].icon}`);
  for (const i of MAKER_ICONS) assert.ok(KIT_ICONS[i], i);
  for (const t of MAKER_TEMPLATES) {
    assert.ok(KIT_ICONS[t.icon], t.icon);
    assert.ok(!EMOJI.test(JSON.stringify(t)), `${t.tid} has an emoji`);
  }
  for (const f of ["client/src/components/plugin-maker/MakerApp.tsx", "client/src/components/plugin-maker/MakerRun.tsx", "shared/pluginMaker.ts"]) {
    const src = read(f).replace(/\\p\{Extended_Pictographic\}[^/]*/g, "");
    assert.ok(!EMOJI.test(src.replace(/★/g, "")), `${f} has an emoji`);
  }
  assert.equal(noEmoji("Plant 🌿 Care"), "Plant Care");
  assert.equal(cleanSpec({ name: "🌵 Cactus club", blocks: [{ type: "checklist", title: "Water 💧", items: ["Soak 🚿 it"] }] }).blocks[0].items![0], "Soak it");
});

test("every template opens as a ready plugin that can be sold as it is", () => {
  assert.ok(MAKER_TEMPLATES.length >= 18);
  const ids = new Set<string>();
  for (const t of MAKER_TEMPLATES) {
    assert.ok(!ids.has(t.tid)); ids.add(t.tid);
    const s = fromTemplate(t.tid, 1);
    assert.equal(s.blocks.length, t.blocks.length, `${t.tid} kept every block`);
    assert.equal(s.actions.length, t.actions.length, `${t.tid} kept its buttons`);
    assert.equal(s.from, t.tid);
    assert.deepEqual(makerProblems(s), [], `${t.tid} is ready to sell`);
    // Charts and numbers point at blocks that are there.
    for (const b of s.blocks) {
      if (b.type === "chart") assert.ok(s.blocks.some((x) => x.id === b.source), `${t.tid}: chart source`);
      if (b.type === "stats") assert.equal(b.stats!.length, t.blocks.find((x) => x.id === b.id)!.stats!.length, `${t.tid}: stats kept`);
    }
  }
  const blank = fromTemplate(null);
  assert.equal(blank.blocks.length, 0);
  assert.ok(makerProblems(blank).includes("at least one block"));
  // Every kind of block can be added fresh.
  for (const type of BLOCK_TYPES) assert.equal(newBlock(type, fromTemplate("plant-care").blocks).type, type);
});

test("a plugin is cleaned: limits, looks, layouts and references", () => {
  const s = cleanSpec({ name: "x".repeat(99), theme: { id: "nope", accent: "red", font: "comic", corners: "round" }, layout: "weird",
    blocks: [...Array(30)].map(() => ({ type: "notes" })), actions: [{ label: "Go", kind: "add", block: "missing" }, { label: "Share", kind: "share" }] });
  assert.equal(s.name.length, 40);
  assert.equal(s.blocks.length, 24);
  assert.equal(s.theme.id, "violet"); assert.equal(s.theme.accent, THEMES[0].accent); assert.equal(s.theme.font, "sans"); assert.equal(s.theme.corners, "round");
  assert.equal(s.layout, "stack");
  assert.deepEqual(s.actions.map((a) => a.kind), ["share"], "a button for a block that isn't there is dropped");
  assert.equal(cleanSpec({ blocks: [{ type: "script" }, { type: "list", fields: [{ label: "A", type: "javascript" }] }] }).blocks.length, 1);
  assert.equal(cleanSpec({ blocks: [{ type: "list", fields: [{ label: "A", type: "javascript" }] }] }).blocks[0].fields![0].type, "text");
  const calendar = cleanSpec({ blocks: [{ type: "calendar", fields: [{ label: "What" }] }] }).blocks[0];
  assert.ok(calendar.dateField && calendar.fields!.some((f) => f.key === calendar.dateField && f.type === "date"), "a calendar always has a date");
  const links = cleanSpec({ blocks: [{ type: "links", links: [{ label: "Go", url: "javascript:alert(1)" }, { label: "Ok", url: "example.com" }] }] }).blocks[0];
  assert.deepEqual(links.links!.map((l) => l.url), ["https://example.com/"]);
  assert.ok(makerProblems(cleanSpec({ name: "Links here", blocks: [{ type: "links" }] })).some((p) => /Links/.test(p)), "links can't be sold");
});

test("a calculator's math is read, never run", () => {
  assert.equal(calc("round(b * (1 + t / 100) / max(p, 1), 2)", { b: 100, t: 20, p: 3 }), 40);
  assert.equal(calc("2^3 + 10 % 4", {}), 10);
  assert.equal(calc("sqrt(abs(-16))", {}), 4);
  assert.equal(calc("a / b", { a: 1, b: 0 }), null);
  for (const bad of ["alert(1)", "a; b", "constructor", "a +", "process.exit()", ""]) assert.equal(calc(bad, { a: 1, b: 2 }), null, bad);
  assert.equal(cleanSpec({ blocks: [{ type: "calculator", inputs: [{ key: "a", label: "A" }], formula: "a*2; window" }] }).blocks[0].formula, "a*2 window");
});

test("due dates, streaks, numbers and charts", () => {
  const s = fromTemplate("plant-care", 1);
  const list = s.blocks.find((b) => b.id === "plants")!;
  const recs: MakerRecord[] = cleanRecords([
    { id: "a", b: "plants", v: { f0: "Monstera", f2: 7, f3: dayAdd(today, -7) }, at: 1 },
    { id: "b", b: "plants", v: { f0: "Cactus", f2: 14, f3: dayAdd(today, -5) }, at: 1 },
    { id: "c", b: "plants", v: { f0: "Pothos", f2: 5, f3: dayAdd(today, -9) }, at: 1 },
    ...[0, -1, -2].map((n) => ({ id: `d${n}`, b: "water", d: dayAdd(today, n), v: { n: 2 }, at: 1 })),
  ]);
  assert.equal(dueOf(list, recs[0], today)!.inDays, 0);
  assert.equal(dueOf(list, recs[1], today)!.inDays, 9);
  assert.equal(dueOf(list, recs[2], today)!.inDays, -4);
  const stats = s.blocks[0].stats!;
  assert.deepEqual(stats.map((x) => statValue(x, s.blocks, recs, today)), [3, 2, 3]);
  assert.equal(streak(recs, s.blocks.find((b) => b.id === "water")!, dayAdd(today, 1)), 3, "yesterday's streak still counts until today ends");
  const chart = chartBars({ id: "c", type: "chart", title: "", source: "water" }, s.blocks, recs, today);
  assert.equal(chart.length, 7); assert.equal(chart[6].label, "Today"); assert.equal(chart[6].value, 2);
  // A list with a choice field charts by that choice.
  const bills = fromTemplate("bill-tracker", 1);
  const byBill = chartBars(bills.blocks.find((b) => b.type === "chart")!, bills.blocks, cleanRecords([{ id: "x", b: "bills", v: { f0: "Rent", f1: 1200 }, at: 1 }]), today);
  assert.equal(byBill.length, 7);
  const mood = fromTemplate("mood-journal", 1);
  const moods = chartBars(mood.blocks.find((b) => b.type === "chart")!, mood.blocks, cleanRecords([{ id: "m1", b: "mood", v: { f0: "Good" }, at: 1 }, { id: "m2", b: "mood", v: { f0: "Good" }, at: 2 }, { id: "m3", b: "mood", v: { f0: "Low" }, at: 3 }]), today);
  assert.deepEqual(moods, [{ label: "Good", value: 2 }, { label: "Low", value: 1 }], "a choice field charts by choice");
});

test("what people keep is cleaned: sizes, photos, keys", () => {
  const big = "data:image/webp;base64," + "A".repeat(100_000);
  const ok = "data:image/webp;base64,AAAA";
  const r = cleanRecords([{ id: "1", b: "p", v: { f0: "x", "bad key": 1, n: Infinity }, img: big, at: 1 }, { id: "2", b: "p", v: {}, img: ok, at: 2 }, { id: "2", b: "p", v: {}, at: 3 }, { id: "3", b: "p", v: {}, img: "javascript:1", at: 4 }]);
  assert.equal(r.length, 3);
  assert.deepEqual(r[0].v, { f0: "x" });
  assert.equal(r[0].img, undefined, "too big");
  assert.equal(r[1].img, ok);
  assert.equal(r[2].img, undefined);
  const store = cleanMakerStore({ plugins: [fromTemplate("plant-care")], records: { nope: [{ id: "a", b: "x", v: {} }] }, listed: { nope: "u-12345678" } });
  assert.equal(store.plugins.length, 1);
  assert.deepEqual(store.records, {}); assert.deepEqual(store.listed, {});
});

test("selling goes through the Marketplace as kind maker, with the plugin inside", () => {
  assert.ok(!(CREATOR_KINDS as readonly string[]).includes("maker"), "the Marketplace's own maker doesn't offer it (it stays as it was)");
  assert.ok(KIND_INFO.maker.label);
  const spec = fromTemplate("savings-jar", 1);
  const { def, problems } = cleanCreatorDef({ kind: "maker", name: spec.name, tagline: spec.tagline, description: "Watch your vacation fund fill up, a little at a time, every week.", features: ["A goal ring", "A list of money in"], category: "Money & home", icon: spec.icon, color: spec.theme.accent, maker: spec });
  assert.deepEqual(problems, []);
  assert.equal(def.kind, "maker");
  assert.equal(def.icon, "PiggyBank");
  assert.equal(def.color, spec.theme.accent);
  assert.equal(def.maker!.blocks.length, spec.blocks.length);
  assert.equal(toKitDef("u-1234567890", def).type, "checklist");
  // A web address hidden in a block is caught.
  const sneaky = { ...spec, blocks: [...spec.blocks, { id: "n1", type: "notes", title: "Visit spam.com" }] };
  assert.ok(cleanCreatorDef({ kind: "maker", name: "Jar", tagline: "A savings jar", description: "x".repeat(40), features: ["a", "b"], maker: sneaky }).problems.some((p) => /web addresses/.test(p)));
  assert.ok(makerText(spec).includes("Vacation fund"));
});

test("Plugin Maker is a plugin in every hub, and the hubs and the store are wired to it", () => {
  for (const hub of ["work", "life"] as const) {
    const p = pluginsFor(hub, { teacher: true }).find((x) => x.id === `${hub}-plugin-maker`);
    assert.ok(p, `${hub}: Plugin Maker is offered`);
    assert.deepEqual(p!.target, { kind: "officeApp", id: `${hub}-plugin-maker`, href: "#/pro?app=plugin-maker" });
    assert.equal(pluginTier(p!), "premium");
    assert.equal(pluginShelf(p!), "Super apps");
  }
  const pro = read("client/src/pages/ProApps.tsx");
  assert.ok(pro.includes('if (id === "plugin-maker")') && pro.includes("<MakerApp />"));
  const store = read("client/src/components/plugin-store/PluginStore.tsx");
  assert.ok(store.includes("<MadeByPeople") && store.includes("openId={marketOpen}"), "approved ones are right in the store");
  const shelf = read("client/src/components/plugin-store/CreatorShelf.tsx");
  assert.ok(shelf.includes('kind === "maker" && maker') && shelf.includes("creator-maker-preview"), "the Marketplace opens and previews them");
  const server = read("server/creatorStore.ts");
  assert.ok(server.includes('p.def.kind === "maker"') && server.includes("cleanMakerRecords"), "their records are kept the Plugin Maker way");
  const app = read("client/src/components/plugin-maker/MakerApp.tsx");
  for (const id of ["maker-templates", "maker-start-blank", "maker-studio", "maker-library", "maker-block-settings", "maker-look", "maker-layout", "maker-sell", "maker-submit", "maker-check"]) assert.ok(app.includes(id), id);
  // Made plugins are settings, never code: nothing in the maker runs what a plugin brings.
  for (const f of ["client/src/components/plugin-maker/MakerApp.tsx", "client/src/components/plugin-maker/MakerRun.tsx", "shared/pluginMaker.ts"]) {
    const src = read(f);
    assert.ok(!/\beval\(|new Function\(|dangerouslySetInnerHTML/.test(src), `${f} runs nothing`);
  }
});

test("reminders: once a day at the block's time, only when there's something to say", async () => {
  const { dueMakerReminders, reminderText, hasMakerReminders, makerUrl } = await import("../shared/pluginMaker");
  const spec = fromTemplate("plant-care", 1);
  const plants = spec.blocks.find((b) => b.id === "plants")!;
  assert.deepEqual(plants.remind, { time: "09:00" }, "Plant Care reminds at 9 by default");
  const recs = cleanRecords([
    { id: "a", b: "plants", v: { f0: "Monstera", f2: 7, f3: dayAdd(today, -7) }, at: 1 },
    { id: "b", b: "plants", v: { f0: "Cactus", f2: 14, f3: dayAdd(today, -2) }, at: 1 },
    { id: "c", b: "plants", v: { f0: "Pothos", f2: 5, f3: dayAdd(today, -6) }, at: 1 },
  ]);
  assert.equal(reminderText(plants, recs, today), "Monstera and Pothos: water today.");
  assert.equal(reminderText(plants, recs.filter((r) => r.id === "b"), today), "", "nothing due, nothing sent");
  const store = { plugins: [spec], records: { [spec.id]: recs }, listed: {} };
  assert.ok(hasMakerReminders(store));
  const at = (hm: string) => Date.parse(`${today}T${hm}:00-06:00`);
  assert.equal(dueMakerReminders(store, at("08:59"), "America/Chicago").length, 0, "not before its time");
  const due = dueMakerReminders(store, at("09:01"), "America/Chicago");
  assert.equal(due.length, 1);
  assert.equal(due[0].title, "Plant Care · My plants");
  assert.equal(due[0].url, makerUrl(spec.id));
  assert.equal(due[0].key, `mk:${spec.id}:plants:${today}`);
  assert.equal(dueMakerReminders(store, at("09:05"), "America/Chicago", { [due[0].key]: 1 }).length, 0, "once a day");
  assert.equal(dueMakerReminders(store, at("09:40"), "America/Chicago").length, 0, "the window closes");
  // A tracker short of its goal, a checklist with items left, a countdown the day before.
  const habit = cleanSpec({ blocks: [{ id: "w1aaa", type: "tracker", title: "Water", unit: "glasses", goal: 8, remind: { time: "15:00" } }, { id: "c1aaa", type: "checklist", title: "Packing", items: ["A", "B"], remind: { time: "15:00" } }, { id: "d1aaa", type: "countdown", title: "Trip", events: [{ label: "Trip day", date: dayAdd(today, 1) }], remind: { time: "15:00" } }] });
  const hb = cleanRecords([{ id: "d", b: "w1aaa", d: today, v: { n: 3 }, at: 1 }, { id: "t-c1aaa-0", b: "c1aaa", v: { tick: true }, at: 1 }]);
  assert.deepEqual(habit.blocks.map((b) => reminderText(b, hb, today)), ["3 of 8 glasses so far today.", "1 left on Packing.", "Tomorrow: Trip day."]);
  assert.ok(cleanSpec({ blocks: [{ type: "stats", remind: { time: "09:00" } }, { type: "notes", remind: { time: "25:00" } }] }).blocks.every((b) => !b.remind), "only blocks that can, at a real time");
});

test("reminders and the admin's note are wired to the server and the hub", () => {
  const push = read("server/pushNotifications.ts");
  assert.ok(push.includes("sendDueMakerReminders(now)") && push.includes("export function setMakerSource") && push.includes("export async function notifyAdmins"));
  const store = read("server/creatorStore.ts");
  assert.ok(store.includes("deps.notifyAdmins?.(") && store.includes('"A plugin to check"'));
  assert.ok(read("client/src/pages/AriseTodo.tsx").includes('app === "plugin-maker" && params.get("maker")'));
  const app = read("client/src/components/plugin-maker/MakerApp.tsx");
  assert.ok(app.includes("takeMakerToOpen()") && app.includes("maker-remind"));
});
