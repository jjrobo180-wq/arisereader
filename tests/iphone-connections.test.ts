// iPhone connections (Dec 30, 2026): it scrolls, shows On for anything connected anywhere, and there's one menu entry.
// Also Marquee's black task boxes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Apple Health counts as connected wherever it was asked for", async () => {
  const store = new Map<string, string>();
  (globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k), key: (i: number) => [...store.keys()][i] ?? null, get length() { return store.size; } };
  (globalThis as any).window = { location: { protocol: "https:" } };
  const { healthConnected, HEALTH_KEYS } = await import("../client/src/lib/iphoneConnections");
  assert.equal(healthConnected(), false);
  for (const k of HEALTH_KEYS) { store.clear(); store.set(k, "1"); assert.equal(healthConnected(), true, k); }
  store.clear(); store.set("arise_native_health_key:abc", "x"); assert.equal(healthConnected(), true);
  assert.ok(HEALTH_KEYS.includes("arise-lifescore-health"), "Life Score and Prevention connect through lib/lifeScoreHealth.ts");
});

test("connecting from anywhere is remembered, and the page checks again when it opens", () => {
  assert.match(readFileSync("client/src/lib/nativeHealth.ts", "utf8"), /localStorage\.setItem\("arise-apple-health-asked", "1"\)/);
  assert.match(readFileSync("client/src/lib/nativeCalendar.ts", "utf8"), /markCalendarOn\(\);\n  return toPhoneEvents/);
  const page = readFileSync("client/src/components/AppWalkthrough.tsx", "utf8");
  assert.match(page, /connectionsChecked\(hub\)/);
  assert.match(page, /visibilitychange/);
  // It scrolls: the list sits in a scroller with auto margins, not a centered flex box that cuts off the top.
  assert.match(page, /data-testid="iphone-setup-scroll"/);
  assert.match(page, /className="my-auto"/);
  assert.match(page, /Todo Super App uses Apple Health \(HealthKit\) only if you allow it/);
});

test("one iPhone connections entry in the menu, no separate Apple Health one", () => {
  const menu = readFileSync("client/src/components/HubMoreMenu.tsx", "utf8");
  assert.match(menu, /id: "iphone-setup"/);
  assert.doesNotMatch(menu, /id: "apple-health"/);
});

test("Marquee's to-dos on Home sit in the green banner with white words, by day and at night (Dec 31, 2026)", () => {
  const css = readFileSync("client/src/marquee.css", "utf8");
  assert.match(css, /\.mq-banner \{[^}]*background: #1c3a20; color: #ffffff;/);
  assert.match(css, /\.mq-next-row \{[^}]*color: #ffffff;/);
  assert.doesNotMatch(css, /--mq-task:/);
});
