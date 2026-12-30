// The Accountability, Chores and Sleep widgets (native/widget-extension/DuoLife.swift) read what the app sends in
// "duo.life" (shared/lifeWidgets.ts). These keep the two in step and the widget bundle within WidgetKit's limit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanLifeWidgets } from "../shared/lifeWidgets";
import { FAMILY_SECTIONS } from "../shared/familyHub";
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const swift = read("native/widget-extension/DuoLife.swift");

test("every field the app sends has a decoding key in the Swift", () => {
  const sample = cleanLifeWidgets({
    date: "Sun, Dec 13",
    acct: { space: "s", done: 1, due: 2, rate: 50, week: [1], next: [{ title: "t", by: "6 PM", late: false }], partner: { name: "M", done: 1, due: 2, rate: 50 }, goals: [{ title: "g", who: "You", pct: 50, text: "x", onTrack: true }], review: 1 },
    chores: { done: 1, due: 2, board: [{ name: "Mia", points: 3, emoji: "" }], next: [{ title: "c", who: "Leo", points: 2 }], reward: { name: "r", have: 1, cost: 2 } },
    sleep: { score: 80, label: "Good", hours: "7h", bed: "11 PM", wake: "7 AM", week: [7], goalH: 8, debt: "1h", windDown: "10 PM", bedtime: "10:30 PM", tip: "t" },
  });
  const keys = new Set<string>();
  const walk = (v: unknown) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { keys.add(k); walk(x); } };
  walk(sample);
  const coding = new Set([...swift.matchAll(/enum CodingKeys: String, CodingKey \{ case ([^}]+) \}/g)].flatMap((m) => m[1].split(",").map((x) => x.trim())));
  for (const k of keys) assert.ok(coding.has(k), `DuoLife.swift decodes "${k}"`);
  assert.match(swift, /all\["duo\.life"\] as\? \[String: Any\], let raw = slot\["life"\]/);
});

test("three widgets, Small to Large and on the Lock Screen, each opening its own plugin", () => {
  const kinds = [...swift.matchAll(/kind: "(Arise\.duo\.life\.[a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(kinds, ["Arise.duo.life.accountability", "Arise.duo.life.chores", "Arise.duo.life.sleep"]);
  for (const s of [...swift.matchAll(/arisetodo:\/\/open\?s=([a-z-]+)/g)].map((m) => m[1])) assert.ok((FAMILY_SECTIONS as readonly string[]).includes(s), s);
  assert.equal((swift.match(/PremiumFill\(/g) || []).length >= 1, true, "Large and the Lock Screen (Dec 30, 2026)");
});

test("added to the To Do app's widgets, with the bundle at 10 or fewer", () => {
  const rb = read(".github/scripts/add_widget.rb");
  assert.match(rb, /native\/widget-extension\/DuoLife\.swift/);
  const line = rb.match(/elsif designs\.\(w\) then "([^"]+)"/)![1];
  const fromDesigns = line.split("\\n").length;
  const list = JSON.parse(read("arisetodo/ios-app/widgets.json")) as [string, string][];
  const others = list.filter(([id]) => !id.endsWith(".designs")).length;
  assert.ok(line.includes("DuoLifeWidgets().body"));
  assert.ok(fromDesigns + others <= 10, `${fromDesigns + others} entries in one WidgetBundle body`);
  assert.match(read("native/widget-extension/preview/RenderPreviews.swift"), /app == "duolife" \? ImageRenderer\(content: AnyView\(DuoLifeSheet\(\)\)\)/);
});
