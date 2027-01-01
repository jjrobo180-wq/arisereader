// Switching light/dark always sticks (the owner, Jan 1, 2027: "I tried switching to dark mode on some themes and it
// never switched it actually refuses to switch sometimes"). Two hidden causes, both fixed:
// 1. Day or Dark picked once in the Plugin Store's menu kept the store that way for good, whatever the hub was in.
// 2. A theme picked in one hub stamped that hub's layout as the newest look with the light/dark it last SAVED, so
//    after switching in another hub (or another device) the old choice came back on every hub.
import { test } from "node:test";
import assert from "node:assert/strict";

const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k) };
(globalThis as any).window = { dispatchEvent: () => true, addEventListener: () => {}, matchMedia: () => ({ matches: false, addEventListener: () => {} }) };
(globalThis as any).Event = class { constructor(public type: string) {} };

test("a Day or Dark picked in the store gives way when the hub switches light/dark", async () => {
  const { parseStoreMode, storeModeValue, storeModeFor } = await import("../client/src/components/plugin-store/storeMode");
  const picked = storeModeValue("day", false); // Day picked while the hub was in Day
  assert.equal(parseStoreMode(picked, false), "day", "it holds while the hub stays as it was");
  assert.equal(storeModeFor(parseStoreMode(picked, true), true), "dark", "the hub switched to Night: the store is dark");
  assert.equal(parseStoreMode(storeModeValue("day", true), true), "day", "Day picked while the hub is at night still holds");
  assert.equal(parseStoreMode("day", true), null, "an old pick saved with no hub mode no longer overrides");
});

test("picking a theme carries light/dark as it is now, not as the hub last saved it", async () => {
  const { stampLook, withSharedLook, writeNight, readNight, writeNightAuto } = await import("../client/src/lib/sharedLook");
  // WorkHub's layout was last saved in Day.
  const work = { theme: "classic", menuLook: "classic", night: false, lookAt: "2026-12-01T00:00:00.000Z" };
  // Then Night is switched on in LifeHub.
  writeNight("life", true);
  assert.equal(readNight("work"), true);
  // A theme picked in WorkHub: its layout becomes the newest look.
  const stamped: any = stampLook(work, { ...work, menuLook: "marquee" });
  assert.equal(stamped.night, true, "the stamp carries Night");
  withSharedLook(stamped, "work");
  assert.equal(readNight("work"), true, "Night stays on (it went back to Day before)");
  assert.equal(readNight("life"), true);
  // With Automatic on, no Day or Night is stamped.
  writeNightAuto(true);
  assert.equal("night" in (stampLook(stamped, { ...stamped, menuLook: "classic" }) as any), false);
});
