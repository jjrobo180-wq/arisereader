// Drake Quotes (shared/drakeQuotes.ts; the owner's pick "3B · Quiet list", Dec 28, 2026).
// Run with: npx tsx --test tests/drake-quotes.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DRAKE_QUOTES, DRAKE_STORY, DRAKE_TOPICS, addOwn, cleanDrake, emptyDrake, hourLabel, planDrakeNotifications, quoteOfDay, quotesIn, removeOwn, searchDrake, toggleSaved } from "../shared/drakeQuotes";
import { PLUGINS, searchPlugins } from "../shared/pluginStore";

test("every quote has where and when he said it, a topic and a lesson; ids are unique", () => {
  assert.ok(DRAKE_QUOTES.length >= 25);
  assert.equal(new Set(DRAKE_QUOTES.map((q) => q.id)).size, DRAKE_QUOTES.length);
  for (const q of DRAKE_QUOTES) {
    assert.ok(q.text.length > 10 && q.source && q.year >= 2009 && q.year <= 2026 && q.lesson, q.id);
    assert.ok(DRAKE_TOPICS.some((t) => t.id === q.topic), q.id);
  }
  for (const t of DRAKE_TOPICS) assert.ok(quotesIn(t.id).length >= 2, `${t.id} has quotes`);
  assert.ok(DRAKE_STORY.some((m) => m.year === "2024" && /Kendrick/.test(m.title)) && DRAKE_STORY.some((m) => m.year === "2026" && /Iceman/.test(m.title)));
});

test("no song lyrics: quotes come from interviews, speeches, statements and posts", () => {
  for (const q of DRAKE_QUOTES) assert.match(q.source, /interview|speech|GQ|FADER|Rolling Stone|Complex|XXL|AllHipHop|Maclean's|CBC|Twitter|Rap Radar|Statement|On stage/i, q.id);
  const src = readFileSync("shared/drakeQuotes.ts", "utf8");
  assert.match(src, /No song lyrics/);
  assert.match(src, /Not affiliated with or endorsed by Drake/);
});

test("the day's quote is the same everywhere on a day, moves on the next, and keeps to the chosen topic", () => {
  assert.equal(quoteOfDay("2026-12-28").id, quoteOfDay("2026-12-28").id);
  const week = Array.from({ length: 7 }, (_, i) => quoteOfDay(`2026-12-${String(21 + i).padStart(2, "0")}`).id);
  assert.ok(new Set(week).size >= 6, "a different quote most days");
  for (let i = 1; i <= 9; i++) assert.equal(quoteOfDay(`2027-01-0${i}`, "loyalty").topic, "loyalty");
});

test("the morning notifications: a week ahead at the chosen hour, none when off", () => {
  const now = new Date(2026, 11, 28, 9, 30);
  assert.deepEqual(planDrakeNotifications({ on: false, hour: 8, topic: "all" }, now), []);
  const plan = planDrakeNotifications({ on: true, hour: 8, topic: "work" }, now);
  assert.equal(plan.length, 7);
  assert.equal(plan[0].day, "2026-12-29", "8 AM today has passed, so tomorrow first");
  assert.ok(plan.every((p) => p.at.getHours() === 8 && p.quote.topic === "work" && p.body.includes("Tap for the lesson")));
  assert.equal(planDrakeNotifications({ on: true, hour: 12, topic: "all" }, now)[0].day, "2026-12-28", "noon today is still ahead");
  assert.equal(hourLabel(8), "8:00 AM");
  assert.equal(hourLabel(12), "12:00 PM");
});

test("saving, your own quotes and search", () => {
  let d = emptyDrake();
  d = toggleSaved(d, "q-grammy-won");
  assert.deepEqual(d.saved, ["q-grammy-won"]);
  d = addOwn(d, { id: "dq-1", text: "  Keep going.  ", source: "Me", topic: "work" }, "2026-12-28T10:00:00Z");
  assert.equal(d.own[0].text, "Keep going.");
  d = toggleSaved(d, "dq-1");
  assert.equal(addOwn(d, { id: "x", text: "   ", source: "", topic: "" }, "").own.length, 1, "empty ones are not added");
  const back = cleanDrake(JSON.parse(JSON.stringify(d)));
  assert.deepEqual(back.saved, ["dq-1", "q-grammy-won"]);
  assert.equal(back.own.length, 1);
  assert.deepEqual(cleanDrake({ saved: ["nope", 3], notify: { on: true, hour: 99, topic: "bad" } }), { saved: [], own: [], notify: { on: true, hour: 8, topic: "all" } });
  assert.ok(searchDrake(back, "degrassi").moments.length >= 1);
  assert.ok(searchDrake(back, "Grammy").quotes.length >= 3);
  assert.ok(searchDrake(back, "keep going").quotes.some((q) => q.id === "dq-1"));
  d = removeOwn(d, "dq-1");
  assert.deepEqual(d.saved, ["q-grammy-won"]);
});

test("a free plugin in every hub that opens full screen", () => {
  for (const hub of ["life", "work"] as const) {
    const p = PLUGINS.find((x) => x.id === `${hub}-drake`);
    assert.ok(p, `${hub}-drake`);
    assert.equal(p!.target.kind === "officeApp" && p!.target.href, "#/pro?app=drake");
    assert.notEqual(p!.category, "Premium");
    for (const q of ["drake", "drizzy", "quotes"]) assert.ok(searchPlugins(PLUGINS.filter((x) => x.hub === hub), q).some((x) => x.id === p!.id), `${hub}: ${q}`);
  }
  const pro = readFileSync("client/src/pages/ProApps.tsx", "utf8");
  assert.match(pro, /if \(id === "drake"\) return .*<DrakeQuotesApp onClose=\{onClose\} \/>/);
  const app = readFileSync("client/src/components/drake/DrakeQuotesApp.tsx", "utf8");
  assert.match(app, /useAppData<DrakeData>\("drake", cleanDrake\)/);
  assert.match(app, /scheduleDrake\(data\.notify\)/);
  const css = readFileSync("client/src/components/drake/drake.css", "utf8");
  assert.match(css, /\.dq-root \{[^}]*position: fixed; inset: 0; z-index: 700;/);
  assert.doesNotMatch(css.replace(/#[0-9a-f]{3,6}/gi, (h) => (/^#(?:([0-9a-f])\1\1|([0-9a-f]{2})\2\2)$/i.test(h) || /^#(1c1c1e|2c2c2e|2e2e33|f5f5f7|f2f2f5|e3e3e8|6e6e76|8a8a92|a1a1a6|98989d|b4b4bc|5a5a60|f5f5f7|111113)$/i.test(h) ? "" : "COLOR")), /COLOR/, "greys only");
  assert.match(readFileSync("client/src/lib/nativeReminders.ts", "utf8"), /arise-drake-count/, "the hubs' reminders leave its room");
});

test("tapping the morning quote opens Drake Quotes, in every hub", () => {
  const taps = readFileSync("client/src/lib/drakeTaps.ts", "utf8");
  assert.match(taps, /go=pro&app=drake/);
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(readFileSync(f, "utf8"), /installReminderTaps\(\); installDrakeTaps\(\);/, f);
});
