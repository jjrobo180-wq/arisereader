// Famous Quotes & Life Lessons (shared/legends.ts; was Drake Quotes, the owner's pick "3B · Quiet list"; Dec 29, 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  LEGENDS, LEGEND_FIELDS, LEGEND_TOPICS, QUOTES, addOwn, cleanLegends, emptyLegends, planLegendNotifications, peopleIn, quoteOfDay, quotesBy, removeOwn,
  searchLegends, toggleSaved, notifyFromLabel,
} from "../shared/legends";
import { PLUGINS, familyShareable, pluginsFor, searchPlugins } from "../shared/pluginStore";

test("every person and quote is complete, sourced and unique", () => {
  assert.ok(LEGENDS.length >= 25 && QUOTES.length >= 100);
  assert.equal(new Set(LEGENDS.map((p) => p.id)).size, LEGENDS.length);
  assert.equal(new Set(QUOTES.map((q) => q.id)).size, QUOTES.length);
  for (const f of LEGEND_FIELDS) assert.ok(peopleIn(f.id).length >= 5, f.id);
  for (const p of LEGENDS) { assert.ok(p.story.length >= 2, p.id); assert.ok(quotesBy(p.id).length >= 2, p.id); }
  for (const q of QUOTES) {
    assert.ok(q.text.trim() && q.source.trim() && q.lesson.trim(), q.id);
    assert.ok(q.year >= 1950 && q.year <= 2026, q.id);
    assert.ok(LEGEND_TOPICS.some((t) => t.id === q.topic), q.id);
  }
  // Drake's quotes keep their ids, so quotes saved before the rename stay saved.
  assert.ok(QUOTES.some((q) => q.id === "q-grammy-sport" && q.person === "drake"));
});

test("the quote of the day goes round the pool and follows the filters", () => {
  const days = Array.from({ length: 60 }, (_, i) => `2027-01-${String((i % 28) + 1).padStart(2, "0")}`);
  assert.ok(new Set(days.slice(0, 28).map((d) => quoteOfDay(d).id)).size >= 25);
  for (const d of days) {
    assert.equal(quoteOfDay(d, { person: "kobe-bryant" }).person, "kobe-bryant");
    assert.equal(LEGENDS.find((p) => p.id === quoteOfDay(d, { field: "athletes" }).person)?.field, "athletes");
    assert.equal(quoteOfDay(d, { topic: "business" }).topic, "business");
  }
});

test("a week of daily notifications at the chosen hour, with who said it", () => {
  const n = { on: true, hour: 8, topic: "all" as const, field: "founders" as const, person: "" };
  const plan = planLegendNotifications(n, new Date(2027, 0, 1, 9, 0));
  assert.equal(plan.length, 7);
  assert.equal(plan[0].at.getDate(), 2);
  for (const p of plan) { assert.equal(p.at.getHours(), 8); assert.ok(p.title && p.title !== "Famous Quotes"); assert.match(p.body, /Tap for the lesson\.$/); }
  assert.equal(planLegendNotifications({ ...n, on: false }, new Date()).length, 0);
  assert.equal(notifyFromLabel(n), "Founders and owners");
  assert.equal(notifyFromLabel({ ...n, person: "oprah" }), "Oprah Winfrey");
});

test("saved data is cleaned, and saving, adding and searching work", () => {
  const bad = cleanLegends({ saved: ["x", 4], own: [{ id: "o", text: " hi " }], notify: { on: true, hour: 99, topic: "nope", field: "nope", person: "nobody" } });
  assert.deepEqual(bad.notify, { ...emptyLegends().notify, on: true });
  let d = toggleSaved(emptyLegends(), QUOTES[0].id);
  assert.deepEqual(d.saved, [QUOTES[0].id]);
  d = addOwn(d, { id: "mine", text: "Keep going", source: "", topic: "work" }, "2027-01-01");
  assert.equal(d.own.length, 1);
  assert.equal(removeOwn(d, "mine").own.length, 0);
  assert.ok(searchLegends(d, "serena").people.some((p) => p.id === "serena-williams"));
  assert.ok(searchLegends(d, "Stanford").quotes.length >= 3);
});

test("the store calls it Famous Quotes & Life Lessons in every hub, and the app is wired up", () => {
  for (const hub of ["life", "work"] as const) {
    const e = PLUGINS.find((x) => x.id === `${hub}-drake`);
    assert.equal(e?.name, "Famous Quotes & Life Lessons", hub);
    assert.match(e!.description, /No song lyrics/);
    assert.ok(searchPlugins(PLUGINS.filter((x) => x.hub === hub), "famous quotes").some((x) => x.id === `${hub}-drake`), hub);
  }
  assert.match(readFileSync("client/src/pages/ProApps.tsx", "utf8"), /import\("@\/components\/legends\/LegendsApp"\)/);
  const app = readFileSync("client/src/components/legends/LegendsApp.tsx", "utf8");
  assert.match(app, /useAppData<LegendsData>\("drake", cleanLegends\)/);
  assert.match(app, /scheduleLegends\(data\.notify\)/);
  const css = readFileSync("client/src/components/legends/legends.css", "utf8");
  for (const c of css.match(/#[0-9a-f]{6}\b/gi) ?? []) { const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); assert.ok(Math.max(r, g, b) - Math.min(r, g, b) <= 12, `${c} is a grey`); }
  assert.match(readFileSync("client/src/lib/legendsNotify.ts", "utf8"), /arise-drake-count/);
  assert.match(readFileSync("client/src/lib/nativeReminders.ts", "utf8"), /arise-drake-count/);
  assert.match(readFileSync("client/src/lib/legendsTaps.ts", "utf8"), /go=pro&app=drake/);
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(readFileSync(f, "utf8"), /installReminderTaps\(\); installLegendsTaps\(\);/, f);
});

test("offered in LifeHub, FamilyHub and WorkHub (Dec 31, 2026)", () => {
  for (const hub of ["life", "work"] as const) assert.ok(pluginsFor(hub, { teacher: true }).some((p) => p.id === `${hub}-drake`), hub);
  assert.ok(familyShareable(PLUGINS.find((p) => p.id === "life-drake")!), "FamilyHub");
  assert.match(readFileSync("client/src/pages/ProApps.tsx", "utf8"), /<LegendsApp inline onClose=\{onClose\} \/>/);
});
