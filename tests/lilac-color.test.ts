// Lilac is back, with a background colour people can pick, and plain gray in Arise Email and Messages (Dec 13, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LILAC_DEFAULT, LILAC_SWATCHES, cleanLayout, contrast, lilacPalette, setLilacBg } from "../shared/hubLayout";

const read = (f: string) => readFileSync(f, "utf8");

test("Lilac is lilac again by default, in day and night", () => {
  const p = lilacPalette(undefined);
  assert.equal(p.bg, "#e7e1fb"); assert.equal(p.night, "#17132a"); assert.equal(p.ink, "#2a1f5a");
  assert.deepEqual(lilacPalette(LILAC_DEFAULT), p);
  assert.deepEqual(lilacPalette("nonsense"), p);
  const css = read("client/src/quiet-menu.css");
  assert.match(css, /:root \{ --lilac-bg: #e7e1fb; --lilac-ink: #2a1f5a;[^}]*--lilac-night: #17132a;/);
  assert.match(css, /\[data-quiet-page\]\[data-quiet-look="lilac"\] \{ background: var\(--lilac-bg\) !important; \}/);
  assert.match(css, /\[data-quiet-night\]\[data-quiet-look="lilac"\]\[data-quiet-page\] \{ background: var\(--lilac-night\) !important; \}/);
  assert.match(css, /\.plm-lilac \{ background: var\(--lilac-bg\) !important; color: var\(--lilac-ink\);/);
  assert.match(css, /\[data-phone-look="lilac"\] \{ background: var\(--lilac-bg\) !important; \}/);
});

test("any background colour stays soft by day and deep at night, with text that reads on it", () => {
  const picks = [...LILAC_SWATCHES.map((w) => w.hex), "#000000", "#ffffff", "#ff0000", "#00ff00", "#0000ff", "#ffff00", "#123456", "#8a2be2", "#808080"];
  for (const hex of picks) {
    const p = lilacPalette(hex);
    for (const v of Object.values(p)) assert.match(v, /^#[0-9a-f]{6}$/, `${hex}: ${v}`);
    assert.ok(contrast(p.ink, p.bg) >= 7, `${hex}: day text ${contrast(p.ink, p.bg).toFixed(1)}`);
    assert.ok(contrast(p.muted, p.bg) >= 4.5, `${hex}: day labels ${contrast(p.muted, p.bg).toFixed(1)}`);
    assert.ok(contrast(p.nightInk, p.night) >= 7, `${hex}: night text ${contrast(p.nightInk, p.night).toFixed(1)}`);
    assert.ok(contrast(p.nightInk, p.nightActive) >= 4.5, `${hex}: night picked row ${contrast(p.nightInk, p.nightActive).toFixed(1)}`);
    assert.ok(contrast(p.nightMuted, p.night) >= 4.5, `${hex}: night labels`);
    assert.ok(contrast("#ffffff", p.bg) < 1.45, `${hex}: the white page still stands on a soft colour, not a loud one`);
  }
});

test("the colour is saved with the hub, shared between the hubs, and picked in Customize › Look under Lilac", () => {
  const l = setLilacBg({} as any, "#DBE9FB");
  assert.equal(l.lilacBg, "#dbe9fb");
  assert.match(read("shared/hubLayout.ts"), /\.\.\.\(typeof r\.lilacBg === "string" && \/\^#\[0-9a-f\]\{6\}\$\/i\.test\(r\.lilacBg\) \? \{ lilacBg: r\.lilacBg\.toLowerCase\(\) \} : \{\}\)/);
  assert.match(read("client/src/lib/sharedLook.ts"), /"sideMark", "lilacBg"\] as const/);
  const extras = read("client/src/components/HubCustomizeExtras.tsx");
  assert.match(extras, /\{o\.id === "lilac" && on && <LilacBgPicker value=\{layout\.lilacBg \?\? LILAC_DEFAULT\}/);
  assert.match(extras, /<input type="color"/);
  for (const page of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const s = read(page);
    assert.match(s, /useLilacColor\(layout\.lilacBg\);/, page);
    assert.match(s, /useNativeBackdrop\(hubRootRef, \[night, layout\.theme, layout\.menuLook, layout\.lilacBg,/, page);
  }
  void cleanLayout;
});

test("Arise Email and Messages show plain gray instead of the Lilac colour while they're open", () => {
  assert.match(read("client/src/components/mail/MailApp.tsx"), /export default function MailApp\(\) \{\n  useLilacOff\(\);/);
  assert.match(read("client/src/components/TeamChat.tsx"), /export default function TeamChat\([^)]*\) \{\n  useLilacOff\(\);/);
  const lib = read("client/src/lib/lilacColor.ts");
  assert.match(lib, /setAttribute\("data-lilac-off", ""\)/);
  assert.match(lib, /BACKDROP_REFRESH/, "the iPhone's strips above and below follow");
  assert.match(read("client/src/quiet-menu.css"), /html\[data-lilac-off\] \{ --lilac-bg: #f7f7f5 !important;[^}]*--lilac-night: #202020 !important;/);
});
