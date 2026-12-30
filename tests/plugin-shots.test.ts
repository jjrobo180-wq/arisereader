import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLUGINS } from "../shared/pluginStore";
import { pluginShots, shotLines } from "../shared/pluginShots";

test("every plugin in the gallery has App Store-style screenshots", () => {
  assert.ok(PLUGINS.length > 300);
  for (const p of PLUGINS) {
    const shots = pluginShots(p);
    assert.ok(shots.length >= 3 && shots.length <= 5, `${p.id} has ${shots.length}`);
    assert.equal(shots[0].layout, "cover");
    for (const s of shots) {
      assert.ok(s.caption.length > 2 && s.caption.length <= 48, `${p.id}: "${s.caption}"`);
      assert.ok(s.lines.every((l) => l.length <= 54), p.id);
    }
    // Each screen says something different.
    assert.equal(new Set(shots.map((s) => s.caption)).size, shots.length, p.id);
  }
});

test("screenshots come from what the plugin really does", () => {
  const p = { id: "x", name: "Meal Streaks", tagline: "Log meals and keep a streak", category: "Health", features: ["Log a meal in one tap", "Keep your streak alive", "Your week, recapped"], description: "Tap what you ate. See your streak, and a weekly recap of what works." };
  const shots = pluginShots(p);
  assert.deepEqual(shots.map((s) => s.caption), ["Log meals and keep a streak", "Log a meal in one tap", "Keep your streak alive", "Your week, recapped"]);
  assert.ok(shotLines(p).includes("Tap what you ate"));
  assert.equal(new Set(shots.slice(1).map((s) => s.layout)).size, 3);
});

test("the gallery page shows the screenshots in every hub", () => {
  const src = readFileSync(new URL("../client/src/components/plugin-store/PluginStore.tsx", import.meta.url), "utf8");
  assert.match(src, /<PluginShots plugin=\{open\}/);
});

// Real screenshots (Dec 11, 2026): taken from the real app by script/pluginShots/capture.mjs, listed in
// shared/pluginShotFiles.ts, served from arisetodo.com and left out of the To Do app (loaded from the server there).
import { existsSync, statSync } from "node:fs";
import { pluginsFor } from "../shared/pluginStore";
import { PLUGIN_SHOT_COUNT, pluginShotUrls } from "../shared/pluginShotFiles";

test("every plugin the store shows has real screenshots, and every file is there", () => {
  const shown = [...pluginsFor("life", { teacher: true, arise: true }), ...pluginsFor("work", { teacher: true, arise: true })];
  // Arise Tips (Dec 20, 2026) is new: its real screenshots are taken by script/pluginShots/capture.mjs once the
  // build with it is live. Until then the store shows its drawn App Store-style screenshots (shared/pluginShots.ts).
  // Haven City (Dec 21, 2026) too: its real screenshots are taken from the 3D city once it's live in the hubs.
  // The Road trip games (Dec 21, 2026) too: their real screenshots are taken once the build with them is live.
  const ROAD = ["mix", "songs", "lyrics", "movies", "people", "history", "facts", "roadside"].flatMap((m) => [`life-game-road-${m}`, `work-game-road-${m}`]);
  // Arise Pages (Dec 22, 2026) too: its real screenshots are taken once the build with it is live.
  const NOT_YET = new Set(["life-arise-tips", "work-arise-tips", "life-game-haven-city", "work-game-haven-city", "life-pages", "work-pages", ...ROAD]);
  const missing = shown.filter((p) => !pluginShotUrls(p.id).length && !NOT_YET.has(p.id)).map((p) => p.id);
  assert.deepEqual(missing, [], `no real screenshots: ${missing.join(", ")}`);
  for (const [key, n] of Object.entries(PLUGIN_SHOT_COUNT)) {
    assert.ok(n >= 1 && n <= 3, key);
    for (let i = 1; i <= n; i++) {
      const file = new URL(`../client/public/plugin-shots/${key}/${i}.webp`, import.meta.url);
      assert.ok(existsSync(file), `${key}/${i}.webp`);
      assert.ok(statSync(file).size < 150_000, `${key}/${i}.webp is small`);
    }
  }
  // The same plugin in both hubs shows the same pictures.
  const google = pluginShotUrls("work-google");
  assert.ok(google.length && google[0] === pluginShotUrls("life-google")[0]);
});

test("the store shows real screenshots first, and the iPhone app loads them from arisetodo.com", () => {
  const ui = readFileSync(new URL("../client/src/components/plugin-store/PluginShots.tsx", import.meta.url), "utf8");
  assert.match(ui, /const real = useMemo\(\(\) => pluginShotUrls\(plugin\.id\)/);
  assert.match(ui, /data-testid="plugin-shot-real"/);
  const main = readFileSync(new URL("../client/src/main.tsx", import.meta.url), "utf8");
  assert.match(main, /SERVER_FILES = \/\^\\\/\([^)]*plugin-shots/);
  assert.match(main, /img\[src\^="\/plugin-shots\/"\]/);
  const prune = readFileSync(new URL("../.github/scripts/prune_todo_bundle.sh", import.meta.url), "utf8");
  assert.match(prune, /plugin-store plugin-shots/);
});

test("The screenshots keep their full size and the whole picture, and the tab bar steps aside for a plugin's page (Dec 13, 2026)", () => {
  const ui = readFileSync(new URL("../client/src/components/plugin-store/PluginShots.tsx", import.meta.url), "utf8");
  assert.equal((ui.match(/<li key=\{[^}]+\} className="shrink-0 snap-start">/g) ?? []).length, 2, "neither kind of card can shrink");
  assert.ok(ui.includes("object-contain") && !ui.includes("object-cover"), "no screenshot is cropped");
  const css = readFileSync(new URL("../client/src/quiet-menu.css", import.meta.url), "utf8");
  assert.ok(css.includes('body:has([data-phone-store] .kb-sheet, [data-phone-store] [data-testid="kit-running"], [data-testid="plugin-detail"]) [data-phone-bar] { display: none !important; }'));
  const store = readFileSync(new URL("../client/src/components/plugin-store/PluginStore.tsx", import.meta.url), "utf8");
  assert.match(store, /className="sticky bottom-0 [^"]*" data-testid="plugin-detail-actions"/, "Add stays in view at the bottom of a plugin's page");
});
