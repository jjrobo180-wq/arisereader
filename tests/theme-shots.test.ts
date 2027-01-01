// The theme picker shows each theme as it really is (the owner, Jan 1, 2027: "I don't want an ai generated preview I
// want the actual look of the theme"): a screenshot of the real app, a phone's on a phone and a computer's on a
// computer, by day and by night.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { THEME_SHOTS, themeShot } from "../shared/themeShots";
import { MENU_LOOKS } from "../shared/hubLayout";

test("every theme in the picker has all four screenshots", () => {
  const picked = [...MENU_LOOKS.map((m) => m.id).filter((id) => id !== "classic" && id !== "quiet"), "classic", "desktop", "tile"];
  for (const id of picked) {
    assert.ok(THEME_SHOTS.includes(id), id);
    for (const dev of ["phone", "desk"] as const) for (const night of [false, true]) {
      const f = `client/public${themeShot(id, dev, night)}`;
      assert.ok(existsSync(f) && statSync(f).size > 4000, f);
    }
  }
});

test("the picker shows the screenshot, the computer's on a wide screen", () => {
  const ui = readFileSync("client/src/components/HubCustomizeExtras.tsx", "utf8");
  assert.match(ui, /\{THEME_SHOTS\.includes\(o\.id\) \? <ThemeShot id=\{o\.id\} \/> : <MenuLookPreview/);
  assert.match(ui, /\{THEME_SHOTS\.includes\(o\.id\) \? <ThemeShot id=\{o\.id\} \/> : <ThemePreview/);
  assert.match(ui, /<source media="\(min-width: 1024px\)" srcSet=\{themeShot\(id, "desk", night\)\}/);
  assert.match(ui, /<img src=\{themeShot\(id, "phone", night\)\}/);
});

test("each theme is shot at its moment, sharp: Lilac, Spaces rail and Spotlight with the menu open", async () => {
  const { THEME_MENU_OPEN } = await import("../shared/themeShots");
  assert.deepEqual([...THEME_MENU_OPEN], ["lilac", "rail", "spotlight"]);
  assert.match(readFileSync("script/themeShots/capture.mjs", "utf8"), /const MOMENT = \{ lilac: "menu", rail: "menu", spotlight: "menu" \};/);
  assert.ok(statSync("client/public/theme-shots/lilac-phone-day.webp").size > 30000, "a sharp phone shot");
});
