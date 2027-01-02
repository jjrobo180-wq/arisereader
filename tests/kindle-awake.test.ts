// Keeping the Kindle awake (the owner, Jan 2, 2027: "is there a way to make or force the screen to always be on ...
// find other ways other than jail breaking"): the page asks the browser for a screen wake lock, there's an optional
// Tap zone for a clip-on auto-tapper, and the phone plugin explains the Sleep timer, ~ds and the rest.
// Run with: npx tsx --test tests/kindle-awake.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import express from "express";
import { KINDLE_CSS, KINDLE_JS, applyKindle, registerKindleRoutes } from "../server/kindle";
import { emptyFamily } from "../shared/familyHub";
import { cleanKindle, defaultKindle } from "../shared/kindleSettings";

const UA = "Mozilla/5.0 (X11; U; Linux armv7l like Android; en-us) AppleWebKit/531.2+ (KHTML, like Gecko) Version/5.0 Safari/533.2+ Kindle/3.0+";
const NOW = Date.parse("2027-01-02T19:00:00Z");

test("settings: the wake-lock ask is on, the tap zone off, and bad values are cleaned", () => {
  assert.deepEqual(defaultKindle().awake, { wakeLock: true, tapZone: false, tapAt: "bottom-right" });
  assert.deepEqual(cleanKindle({}).awake, { wakeLock: true, tapZone: false, tapAt: "bottom-right" });
  assert.deepEqual(cleanKindle({ awake: { wakeLock: false, tapZone: true, tapAt: "top-right" } }).awake, { wakeLock: false, tapZone: true, tapAt: "top-right" });
  assert.equal(cleanKindle({ awake: { tapAt: "middle" } }).awake.tapAt, "bottom-right");
});

test("the Kindle's script asks for a wake lock in 2011 JavaScript, and only when the page says so", () => {
  assert.match(KINDLE_JS, /navigator\.wakeLock\.request\("screen"\)/);
  assert.match(KINDLE_JS, /data-awake/);
  assert.match(KINDLE_JS, /visibilitychange/);
  assert.doesNotMatch(KINDLE_JS, /=>|\b(let|const|class)\s|`|fetch\(|classList|\.closest|Promise/);
  assert.doesNotMatch(KINDLE_CSS, /display:\s*(flex|grid)|calc\(|\bvw\b|\bvh\b|var\(--|\drem\b/);
});

async function open(settings: any) {
  const app = express();
  app.use(express.urlencoded({ extended: false }));
  const f: any = emptyFamily();
  const ws = { version: 2, lists: [{ id: "l1", name: "Home", color: "#123" }], tasks: [{ id: "t1", title: "Call the plumber", due: "2027-01-02", listId: "l1", done: false }], family: f };
  registerKindleRoutes(app, {
    signIn: async () => ({ status: 401, body: {} }), session: async (t) => (t === "tok" ? { user: { id: 7, displayName: "Sam" } } : null), endSession: async () => 0,
    link: { start: () => null, poll: () => ({ status: "expired" }) },
    read: { life: async () => ({ workspace: ws }), family: async () => ({ workspace: ws }), work: async () => ({ workspace: { tasks: [] } }) },
    changeLife: async () => null, changeFamily: async () => null, changeWork: async () => null, now: () => NOW,
    settings: async () => settings,
    extras: { weather: async () => null, history: async () => [], headlines: async () => [] },
  } as any);
  void applyKindle;
  const server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const go = async (path: string) => (await fetch(base + path, { headers: { "user-agent": UA, cookie: "arise_kindle=tok; arise_kindle_auto=America/Denver" } })).text();
  return { go, close: () => server.close() };
}

test("the Tap zone shows on the fridge screen only when it's on, in its own row, and isn't a link or button", async () => {
  const off = await open({});
  try {
    const t = await off.go("/kindle/fridge");
    assert.ok(!t.includes('class="tz'), "no tap zone by default");
    assert.match(t, /data-awake=""/, "the page asks to stay awake by default");
  } finally { off.close(); }
  const quiet = await open({ awake: { wakeLock: false } });
  try { assert.doesNotMatch(await quiet.go("/kindle/fridge"), /data-awake/); } finally { quiet.close(); }
  for (const [at, first] of [["bottom-right", false], ["bottom-left", false], ["top-right", true]] as const) {
    const k = await open({ awake: { tapZone: true, tapAt: at } });
    try {
      const t = await k.go("/kindle/fridge");
      const zone = /<div class="tz (l|r)" aria-hidden="true"><div class="sq">Tap<br>zone<\/div><\/div>/.exec(t);
      assert.ok(zone, `${at}: the tap zone shows`);
      assert.equal(zone![1], at === "bottom-left" ? "l" : "r");
      const inner = t.slice(t.indexOf("<!--in-->") + 9, t.indexOf("<!--out-->"));
      assert.equal(inner.startsWith('<div class="tz'), first, `${at}: at the ${first ? "top" : "bottom"}`);
      assert.ok(!t.slice(zone!.index, zone!.index + zone![0].length).match(/<a |<button|<form/), "nothing to press in it");
      const today = await k.go("/kindle");
      assert.ok(!today.includes('class="tz'), "only on the fridge screen");
    } finally { k.close(); }
  }
});

test("the phone plugin explains how to keep the Kindle awake, with both switches", () => {
  const src = readFileSync(new URL("../client/src/components/kindle/KindleApp.tsx", import.meta.url), "utf8");
  for (const words of ["Keep your Kindle awake", "Sleep timer", "~ds", "auto clicker", "Stay awake while charging", "Auto-Lock", 'testId="kindle-wakelock"', 'testId="kindle-tapzone"']) assert.ok(src.includes(words), words);
  assert.doesNotMatch(src, /jailbreak/i);
});
