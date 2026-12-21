// The phone's Lilac menu, day and night (the owner, Dec 20, 2026: "Why does the menu section change colors randomly on
// day & night mode … it should be done immediately when switching to dark mode").
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lilacPalette } from "../shared/hubLayout";
import { switchesLook } from "../client/src/lib/instantTheme";

const read = (f: string) => readFileSync(f, "utf8");
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test("every Lilac colour (the default and any picked one) reads on its panel, day and night", () => {
  for (const pick of [undefined, "#e7e1fb", "#ffd6e0", "#c7f0d8", "#ffe9a8", "#bfe3ff", "#ff0000", "#000000", "#ffffff"]) {
    const p = lilacPalette(pick);
    assert.ok(contrast(p.ink, p.bg) >= 7, `day words on ${pick}`);
    assert.ok(contrast(p.muted, p.bg) >= 4.5, `day labels on ${pick}`);
    assert.ok(contrast(p.nightInk, p.night) >= 7, `night words on ${pick}`);
    assert.ok(contrast(p.nightMuted, p.night) >= 4.5, `night labels on ${pick}`);
    assert.ok(contrast(p.nightInk, p.nightActive) >= 4.5, `the open row at night on ${pick}`);
  }
});

test("Essentials, Pinned, the group names, counts, stars and badge take the Lilac colours, day and night", () => {
  const css = read("client/src/quiet-menu.css");
  const night = 'html:has([data-phone-look="lilac"][data-phone-night])';
  assert.ok(css.includes(".plm-lilac :is(.plm-group, .plm-pinned-head) { color: var(--lilac-ink); }"));
  assert.ok(css.includes(`${night} .plm-lilac :is(.plm-group, .plm-pinned-head) { color: var(--lilac-night-ink) !important; }`), "Essentials and Pinned were dark gray on the night panel");
  assert.ok(css.includes(`${night} .plm-lilac :is(.plm-group-count, .plm-badge, .plm-group svg) { color: var(--lilac-night-muted) !important; }`));
  assert.ok(css.includes('.plm-star:not([aria-pressed="true"]) { color: var(--lilac-night-muted) !important; }'));
  assert.ok(css.includes('.plm-star[aria-pressed="true"] { color: #e8b92a !important; }'), "a pinned star stays gold at night");
  // The heads are <div>s, so the night rule for the menu's buttons and links never reached them.
  assert.match(read("client/src/components/family-hub/PhoneLookMenu.tsx"), /<div className=\{`\$\{headClass\} plm-pinned-head`\} data-testid="phone-look-essentials">Essentials<\/div>/);
});

test("day ⇄ night switches at once: one frame with every transition off", () => {
  assert.equal(switchesLook("data-phone-night", null, ""), true);
  assert.equal(switchesLook("data-phone-night", "", null), true);
  assert.equal(switchesLook("data-lilac-off", null, ""), true);
  assert.equal(switchesLook("class", "min-h-screen", "min-h-screen todo-night"), true);
  assert.equal(switchesLook("class", "a todo-night", "a todo-night b"), false, "other class changes don't count");
  assert.equal(switchesLook("class", "plm-lilac-on", "plm-lilac-on theme-instant"), false, "its own class doesn't set it off again");
  assert.ok(read("client/src/index.css").includes("html.theme-instant *, html.theme-instant *::before, html.theme-instant *::after { transition: none !important; }"));
  assert.match(read("client/src/main.tsx"), /installInstantTheme\(\);/);
  assert.match(read("client/src/lib/lilacColor.ts"), /instantTheme\(\); \/\/ a new colour is painted at once/);
});
