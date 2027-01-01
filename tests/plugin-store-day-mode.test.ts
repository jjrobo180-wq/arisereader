import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The owner, Dec 31, 2026: "take the plugin store the new one and make a day mode- rn its a black background so I will
// make that dark mode but I need a white background". Dark is the black look as it was; Day is white with black type
// and a black main button. The posters stay dark in both.
const css = readFileSync("client/src/components/plugin-store/pluginStore.css", "utf8");
const store = readFileSync("client/src/components/plugin-store/PluginStore.tsx", "utf8");
const kit = readFileSync("client/src/components/plugin-store/StorePosters.tsx", "utf8");

const vars = (selector: RegExp) => {
  const body = css.match(selector)?.[1] ?? "";
  return Object.fromEntries([...body.matchAll(/(--st-[a-z-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
};
const dark = vars(/\[data-plugin-store\] \{ (--st-page[^}]*)\}/);
const day = vars(/\[data-plugin-store\]\[data-store-mode="day"\] \{ ([^}]*)\}/);

const lum = (hex: string) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return v[0] * 0.2126 + v[1] * 0.7152 + v[2] * 0.0722; };
const ratio = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

test("with nothing picked the store follows the hub's night mode; a pick wins", async () => {
  const { storeModeFor } = await import("../client/src/components/plugin-store/storeMode");
  assert.equal(storeModeFor(null, false), "day");
  assert.equal(storeModeFor(null, true), "dark");
  assert.equal(storeModeFor("day", true), "day");
  assert.equal(storeModeFor("dark", false), "dark");
});

test("Dark keeps today's colors and Day is the white set from the specs", () => {
  assert.equal(dark["--st-page"], "#0b0b0d");
  assert.equal(dark["--st-text"], "#ffffff");
  assert.equal(dark["--st-primary"], "#ffffff");
  assert.equal(day["--st-page"], "#ffffff");
  assert.equal(day["--st-text"], "#111111");
  assert.equal(day["--st-primary"], "#111111");
  assert.equal(day["--st-on-primary"], "#ffffff");
  assert.deepEqual(Object.keys(day).sort(), Object.keys(dark).sort(), "every color has a Day value");
  // The Marketplace and templates (drawn with --s-*) turn white too.
  assert.match(css, /\[data-store-mode="day"\] \{ --s-bg: #ffffff !important;[^}]*--s-text: #111111 !important;/);
});

test("every word in Day mode reads at 4.5:1 or better", () => {
  for (const ground of ["--st-page", "--st-surface", "--st-field", "--st-raised", "--st-menu"]) {
    for (const ink of ["--st-text", "--st-sub", "--st-muted", "--st-body"]) assert.ok(ratio(day[ink], day[ground]) >= 4.5, `${ink} on ${ground}: ${ratio(day[ink], day[ground]).toFixed(2)}`);
  }
  assert.ok(ratio(day["--st-on-primary"], day["--st-primary"]) >= 4.5);
  for (const ink of ["--st-text", "--st-sub", "--st-muted"]) assert.ok(ratio(dark[ink], dark["--st-page"]) >= 4.5, `dark ${ink}`);
});

test("the store's parts use the mode colors; only posters keep white letters", () => {
  for (const hard of ["bg-[#0b0b0d]", "bg-[#1b1b20]", "bg-[#2a2a30]", "bg-[#232328]", "bg-[#1f1f25]", "text-[#c4c4cd]", "text-[#a9a9b2]", "text-[#dcdce2]", "border-[#2c2c33]", "ring-offset-[#0b0b0d]"]) {
    assert.ok(!store.includes(hard) && !kit.includes(hard), hard);
  }
  assert.match(store, /data-plugin-store data-store-mode=\{storeMode\}/);
  assert.match(store, /colorScheme: storeMode === "day" \? "light" : "dark"/);
  // The main button is the mode's color; the + on a poster stays white in both.
  assert.match(kit, /export const whiteBtn = `[^`]*store-primary/);
  assert.match(kit, /\$\{on \? "bg-black\/55 text-white" : "store-white"\}/);
  assert.match(css, /\.store-primary\.store-primary\.store-primary\.store-primary \{ background: var\(--st-primary\) !important; color: var\(--st-on-primary\) !important; \}/);
});

test("Day or Dark is picked in the store's menu, in every hub, and kept on the device", () => {
  for (const id of ["store-mode-${m ?? \"hub\"}", "store-modes"]) assert.ok(store.includes(id), id);
  assert.match(store, /\[\[null, "Same as the hub", SunMoon\], \["day", "Day", Sun\], \["dark", "Dark", MoonMode\]\]/);
  assert.match(store, /onClick=\{\(\) => setHubsOn\(\(o\) => !o\)\} aria-haspopup="menu"/, "the menu opens even where there's no other hub to pick");
  assert.match(store, /localStorage\.setItem\(STORE_MODE_KEY, storeModeValue\(m, night\)\)/);
  for (const page of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const src = readFileSync(page, "utf8");
    assert.match(src.slice(src.indexOf("<PluginStore\n") >= 0 ? src.indexOf("<PluginStore\n") : src.indexOf("&& <PluginStore")), /night=\{night\}/, page);
  }
});
