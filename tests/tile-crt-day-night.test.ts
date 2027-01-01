// Tile and Old Computer by day and at night (the owner, Jan 1, 2027: "The themes Tile and Old Computer are dark-only
// themes by design. Make a day mode with lighter elements and backgrounds etc., and then use the dark version as night
// mode"). Both follow the app's Day / Night / Automatic switch like every other look, in every hub.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CRT_DAY, CRT_NIGHT, HUB_THEMES, TILE_DAY, TILE_NIGHT, hasDayAndNight, hubThemeOf, hubThemeVars, type ThemePalette } from "../shared/appThemes";

const read = (p: string) => readFileSync(p, "utf8");
const lum = (hex: string) => {
  const v = parseInt(hex.slice(1), 16);
  const f = (c: number) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f((v >> 16) & 255) + 0.7152 * f((v >> 8) & 255) + 0.0722 * f(v & 255);
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const PALETTES: [string, ThemePalette, ThemePalette][] = [["Tile", TILE_DAY, TILE_NIGHT], ["Old Computer", CRT_DAY, CRT_NIGHT]];
const NIGHT = (t: string) => `.hub-theme-${t}:where(.todo-night, .hub-night)`;
const DAY = (t: string) => `.hub-theme-${t}:not(:where(.todo-night, .hub-night))`;

test("both themes have a day palette and a night one, and are no longer dark only", () => {
  for (const [id, day, night] of [["tile", TILE_DAY, TILE_NIGHT], ["crt", CRT_DAY, CRT_NIGHT]] as const) {
    const t = HUB_THEMES.find((x) => x.id === id)!;
    assert.ok(t && hasDayAndNight(t), `${id} changes with day and night`);
    assert.equal(t.look, undefined, `${id} is not a look, so the hub root carries its night class with it`);
    assert.equal(hubThemeVars(t, false)["--hub-bg"], day.bg);
    assert.equal(hubThemeVars(t, true)["--hub-bg"], night.bg);
    assert.equal(hubThemeVars(t, false)["--hub-text"], day.text);
    assert.equal(hubThemeVars(t, true)["--hub-text"], night.text);
    assert.ok(lum(day.bg) > 0.6 && lum(day.surface) > 0.6, `${id}'s day page and cards are light`);
    assert.ok(lum(night.bg) < 0.02 && lum(night.surface) < 0.02, `${id}'s night is its old dark look`);
  }
  // A theme with one set of colors keeps it in both modes.
  assert.equal(hubThemeVars(hubThemeOf("classic"), true), hubThemeOf("classic").vars);
  // The night palettes are the colors the two themes always had.
  assert.deepEqual([TILE_NIGHT.bg, TILE_NIGHT.surface, TILE_NIGHT.text, TILE_NIGHT.accent], ["#0a0a0a", "#141414", "#ffffff", "#f2600c"]);
  assert.deepEqual([CRT_NIGHT.bg, CRT_NIGHT.surface, CRT_NIGHT.text, CRT_NIGHT.border], ["#0a0f0a", "#0d140d", "#33ff33", "#1f4d1f"]);
});

test("every word color reads on the page and on the cards, by day and at night (WCAG AA)", () => {
  for (const [name, day, night] of PALETTES) {
    // By day everything passes AA for body text, the words on the accent too.
    for (const bg of [day.bg, day.surface]) for (const k of ["text", "soft", "faint", "accentText"] as const) {
      assert.ok(contrast(day[k], bg) >= 4.5, `${name} day ${k} ${day[k]} on ${bg}: ${contrast(day[k], bg).toFixed(2)}`);
    }
    assert.ok(contrast(day.soft, day.surface2) >= 4.5, `${name} day soft words on a hovered row`);
    assert.ok(contrast(day.onAccent, day.accent) >= 4.5, `${name} day words on the accent`);
    // At night the old look is kept as it was: its body text passes AA; the faintest words and the words on Tile's
    // orange are at least 3:1 (large or bold text), as they always were.
    for (const bg of [night.bg, night.surface]) {
      for (const k of ["text", "soft", "accentText"] as const) assert.ok(contrast(night[k], bg) >= 4.5, `${name} night ${k} on ${bg}`);
      assert.ok(contrast(night.faint, bg) >= 4, `${name} night faint on ${bg}`);
    }
    assert.ok(contrast(night.onAccent, night.accent) >= 3, `${name} night words on the accent`);
    // Lines are visible by day (3:1 for Old Computer's drawn borders; Tile's are a light step, like its tiles).
    if (name === "Old Computer") assert.ok(contrast(day.border, day.bg) >= 3);
  }
});

test("hubThemes.css paints each theme's day and night with those palettes, and nothing of its colors is left unscoped", () => {
  const css = read("client/src/pages/hubThemes.css");
  for (const [t, day, night] of [["tile", TILE_DAY, TILE_NIGHT], ["crt", CRT_DAY, CRT_NIGHT]] as const) {
    const has = (sel: string, decl: string) => assert.ok(css.split("\n").some((l) => l.startsWith(sel) && l.includes(decl)), `${sel} … ${decl}`);
    has(`${NIGHT(t)} { color-scheme: dark; background: ${night.bg}; }`, "");
    has(`${DAY(t)} { color-scheme: light; background: ${day.bg}; color: ${day.text}; }`, "");
    has(`${DAY(t)} .bg-white, ${DAY(t)} .hover\\:bg-white:hover {`, `background-color: ${day.surface}; color: ${day.text};`);
    has(`${NIGHT(t)} .bg-white, ${NIGHT(t)} .hover\\:bg-white:hover {`, `background-color: ${night.surface};`);
    has(`${DAY(t)} .text-slate-900,`, `{ color: ${day.text}; }`);
    has(`${DAY(t)} .text-slate-500,`, `{ color: ${day.soft}; }`);
    has(`${DAY(t)} .text-slate-300,`, `{ color: ${day.faint}; }`);
    has(`${NIGHT(t)} .text-slate-900,`, `{ color: ${night.text}; }`);
    has(`${DAY(t)} input,`, `color: ${day.text}`);
    has(`${DAY(t)}.bg-slate-100,`, `background-color: ${day.bg}; color: ${day.text};`); // WorkHub's root
    has(`${NIGHT(t)}.bg-slate-100,`, `background-color: ${night.bg};`);
  }
  // Only the shapes are the theme's in both modes: every selector that gives a color is a day or a night one.
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, "").split("}").map((r) => r.split("{")).filter((r) => r.length === 2);
  for (const [sel, body] of rules) {
    if (!/hub-theme-(tile|crt)/.test(sel)) continue;
    const colors = body.split(";").map((d) => d.trim()).filter((d) => /^(color|background|background-color|border-color|color-scheme)\s*:/.test(d) && !/:\s*transparent$/.test(d));
    if (!colors.length) continue;
    for (const one of sel.split(/,(?![^(]*\))/).map((s) => s.trim())) {
      if (one.endsWith("::before") && !one.includes(":not(")) continue; // the scanlines, lighter by day below
      assert.match(one, /hub-theme-(tile|crt):(where|not\(:where)\(\.todo-night, \.hub-night\)/, `unscoped color: ${one}`);
    }
  }
  assert.doesNotMatch(css, /^\.hub-theme-(tile|crt) \{ color-scheme: dark/m, "no always-dark root any more");
});

test("the dark palette, Tasks, the notification panel, the backdrop and Customize follow the mode too", () => {
  // darkPalette.css is for night: Tile and Old Computer are in it only through the hubs' night classes now (the note
  // cards keep their dark words on paper in every mode).
  const dark = read("client/src/components/teacher-hub/darkPalette.css");
  const left = dark.split("\n").filter((l) => /\.hub-theme-(tile|crt) /.test(l));
  assert.ok(left.every((l) => l.includes(".note-card")), left.join("\n"));
  // Tasks: Tile's white page by day, its black at night, never night by itself.
  const views = read("client/src/components/teacher-hub/TaskDesigns.tsx"), parts = read("client/src/components/teacher-hub/TaskDesignParts.tsx");
  assert.match(views, /const night = useNight\(given\.hubKey === "work" \? "work" : "life"\);/);
  assert.match(parts, /export const TILE_DAY_TOKENS: Tokens = \{ bg: "#ffffff", card: "#f2f2f2", ink: "#111111"/);
  // The notification panel: a day skin for each, on <html data-hub-night> (set by useHubLook).
  const skins = read("client/src/components/notifSkins.css");
  assert.match(skins, /html:not\(\[data-hub-night="1"\]\) \.hub-notif\[data-skin="tile"\] \{\n\s*--nf-bg: #ffffff;[^}]*--nf-ink: #111111;/);
  assert.match(skins, /html:not\(\[data-hub-night="1"\]\) \.hub-notif\[data-skin="crt"\] \{\n\s*--nf-bg: #f7f2e2;[^}]*--nf-ink: #1a4a17;/);
  for (const [ink, bg] of [["#111111", "#ffffff"], ["#44525c", "#ffffff"], ["#44525c", "#f2f2f2"], ["#1a4a17", "#f7f2e2"], ["#2f6a2a", "#f7f2e2"], ["#a0281c", "#f6dcd4"]]) assert.ok(contrast(ink, bg) >= 4.5, `${ink} on ${bg}`);
  // The backdrop remembered for the iPhone's strips is the mode's page, dark only at night.
  const look = read("client/src/components/HubLook.tsx");
  assert.match(look, /const plain = hubThemeVars\(hubThemeOf\(themeId\), night\)\["--hub-bg"\];/);
  assert.match(look, /look \? !!look\.dark : night\);/);
  // Customize's small picture shows the day colors, not a dark one.
  assert.match(read("client/src/components/HubCustomizeExtras.tsx"), /hardShadow: t\.shadow === "hard", dark: false \};/);
  // Every hub puts its night class on the root with the theme's class, so NIGHT/DAY work in LifeHub, FamilyHub and WorkHub.
  assert.match(read("client/src/pages/AriseTodo.tsx"), /\$\{night && !hubLook\.look \? "todo-night" : ""\} \$\{layout\.theme && layout\.theme !== "classic" \? `hub-theme-\$\{layout\.theme\}` : ""\}/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /\$\{night && !hubLook\.look \? "hub-night" : ""\} \$\{layout\.theme && layout\.theme !== "classic" \? `hub-theme-\$\{layout\.theme\}` : ""\}/);
  // The hub's name in the Tile bar on a phone is dark on the white page by day.
  assert.ok(read("client/src/pages/hubThemes.css").includes(`${DAY("tile")} .tile-hubline > button { color: #111111 !important; }`));
});
