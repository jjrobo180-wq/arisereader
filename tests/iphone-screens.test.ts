// The owner, Dec 26, 2026: "I am SO SICK OF SEEING TWO TONES … make sure that the color of the page/plugin goes all the
// way to the top of the phone … FIX IT FOR GOOD! CHECK IT FOR GOOD!", plugins drawn in a box ("the box around it should
// not exist, it should just blend in") and the podcast feed cut off by the bottom bar ("I can't see the whole podcast").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { gradientTop, isDark, over, parseColor, toHex } from "../client/src/lib/clockStrip";
import { qpSurfaces } from "../client/src/components/quiet-plugin/qpSurfaces";
import { MENU_LOOKS, SHOWN_THEMES } from "../shared/hubLayout";

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("the strip reads every way a browser writes a color", () => {
  assert.deepEqual(parseColor("rgb(242, 242, 245)"), [242, 242, 245, 1]);
  assert.deepEqual(parseColor("rgba(0, 0, 0, 0.4)"), [0, 0, 0, 0.4]);
  assert.deepEqual(parseColor("rgba(0, 0, 0, 0)"), [0, 0, 0, 0]);
  assert.deepEqual(parseColor("transparent"), [0, 0, 0, 0]);
  assert.deepEqual(parseColor("#18181b"), [24, 24, 27, 1]);
  assert.deepEqual(parseColor("color(srgb 1 1 1)"), [255, 255, 255, 1]);
  assert.equal(toHex(parseColor("color(srgb 0.5 0.5 0.5 / 0.5)")!), "#808080");
  // oklch white and black (newer stylesheets): within a step of the real color.
  assert.equal(toHex(parseColor("oklch(1 0 0)")!), "#ffffff");
  assert.equal(toHex(parseColor("oklch(0% 0 0)")!), "#000000");
  assert.equal(parseColor("url(x.png)"), null);
});

test("see-through layers are mixed with what's below them, as the screen shows them", () => {
  // A sheet's 40% black backdrop over a white page: the strip is the same dimmed grey.
  assert.equal(toHex(over([0, 0, 0, 0.4], [255, 255, 255, 1])), "#999999");
  assert.equal(toHex(over([255, 255, 255, 1], [0, 0, 0, 1])), "#ffffff");
  assert.ok(isDark([24, 24, 27, 1]) && !isDark([242, 242, 245, 1]));
});

test("a gradient at the top gives the strip its top color", () => {
  assert.equal(toHex(gradientTop("linear-gradient(rgb(35, 35, 38) 0%, rgb(20, 20, 22) 100%)", 0.5)!), "#232326");
  assert.equal(toHex(gradientTop("linear-gradient(to top, rgb(0, 0, 0), rgb(255, 255, 255))", 0.5)!), "#ffffff");
  // Across: the color under that spot.
  assert.equal(toHex(gradientTop("linear-gradient(to right, rgb(0, 0, 0), rgb(255, 255, 255))", 0)!), "#000000");
  assert.equal(toHex(gradientTop("linear-gradient(to right, rgb(0, 0, 0), rgb(255, 255, 255))", 1)!), "#ffffff");
  assert.equal(gradientTop("url(photo.jpg)", 0.5), null, "a picture shows itself under the clock");
});

test("the strip behind the clock copies what's below it, over everything, in Todo Super App", () => {
  const css = read("client/src/todo-app.css");
  assert.match(css, /html\.todo-edge body::after \{ content: ""; position: fixed; inset: 0 0 auto; height: var\(--sat\); background-color: inherit; z-index: 2147483600; pointer-events: none; \}/);
  assert.match(css, /html\.todo-edge\.clock-painted body::after \{ background: var\(--clock-strip\) !important; \}/);
  assert.doesNotMatch(css, /::after \{ display: none; \}/, "never hidden: a sheet's dimmed backdrop is copied instead");
  const main = read("client/src/main.tsx");
  assert.match(main, /html\.classList\.add\("todo-edge"\);[^\n]*\n[^\n]*\n\s+void import\("\.\/lib\/clockStrip"\)\.then\(\(m\) => m\.installClockStrip\(\)\)/);
  const strip = read("client/src/lib/clockStrip.ts");
  for (const part of ["elementsFromPoint", "pointer-events:auto!important", "linear-gradient(to right", "contentDocument", "StatusBar", "MutationObserver", '"scroll"'])
    assert.ok(strip.includes(part), part);
  assert.match(strip, /if \(pinned\(el\)\) return r\.top <= y && \(r\.width >= vw \* 0\.6 \|\| r\.height >= vh \* 0\.5\);/, "headers, full-screen pages, sheets and side panels count");
  assert.match(strip, /\n  return pageTop\(el, win\) <= stripH \+ 2;\n/, "what starts at the top counts, however wide; cards scrolling under don't");
  // No look forces the strip to a color of its own any more.
  for (const f of readdirSync(new URL("../client/src", import.meta.url), { recursive: true }) as string[]) {
    if (!f.endsWith(".css") || f === "todo-app.css") continue;
    assert.doesNotMatch(read(`client/src/${f}`), /body::after/, f);
  }
  // The clock's text follows the strip, not the guesses made around the app.
  assert.match(read("client/src/lib/nativeBackdrop.ts"), /if \(document\.documentElement\.classList\.contains\("clock-painted"\)\) return;\n\s+void nativeCall\(\/statusbar\/i/);
});

test("the check runs the iPhone app only in the check, never in the App Store build", () => {
  assert.match(read("client/src/lib/nativeApp.ts"), /window\.location\.protocol === "capacitor:" \|\| \(import\.meta as any\)\.env\?\.VITE_IPHONE_CHECK === "1"/);
  for (const f of readdirSync(new URL("../.github/workflows", import.meta.url)) as string[]) {
    const src = read(`.github/workflows/${f}`);
    if (f === "iphone-screens.yml") { assert.match(src, /VITE_IPHONE_CHECK: "1"/); continue; }
    assert.doesNotMatch(src, /VITE_IPHONE_CHECK/, f);
  }
});

test("the check covers every look people can pick, day and night, and the sign-in screens", () => {
  const wf = read(".github/workflows/iphone-screens.yml");
  for (const id of [...MENU_LOOKS.map((l) => l.id), ...SHOWN_THEMES.filter((t) => t !== "classic")]) assert.ok(wf.includes(`"${id}"`), id);
  assert.match(wf, /\["day","night"\]/);
  const script = read("script/iphoneScreens.ts");
  for (const part of ["signin", "setup", "chrome", "life-sections", "family", "work-tabs", "life-plugins", "work-plugins"]) assert.ok(script.includes(`"${part}"`), part);
  assert.match(script, /viewport: \{ width: W, height: H \}, screen: \{ width: W, height: H \}/);
  assert.match(script, /if \(dist\(a, b1\) > 9\)/, "the strip and what's below it, column by column");
});

test("plugins have no box of their own: they sit on the hub's page", () => {
  const css = read("client/src/components/quiet-plugin/qp.css");
  assert.match(css, /background: none; border-radius: 0; padding: 4px 2px 28px;/);
  // White page: the usual soft grey surfaces. Grey page (Spotlight): white cards and buttons, like Settings.
  assert.equal(qpSurfaces([255, 255, 255], false), null);
  const grey = qpSurfaces([242, 242, 245], false) as Record<string, string>;
  assert.equal(grey["--q-card"], "#ffffff");
  assert.equal(grey["--q-raised"], "#ffffff");
  // A dark page without the hub's night colors (a dark theme): light words on steps lighter than the page.
  const dark = qpSurfaces([10, 10, 10], false) as Record<string, string>;
  assert.equal(dark["--q-text"], "#e3e3e1");
  assert.equal(dark["--q-bg"], "#0a0a0a");
  assert.equal(qpSurfaces([25, 25, 25], true), null, "night: the hub's own night colors");
  assert.match(read("client/src/components/quiet-plugin/QuietKit.tsx"), /style=\{fit\.style \|\| style \? \{ \.\.\.fit\.style, \.\.\.style \} : undefined\}/);
});

test("the podcast feed fits above the bottom bar in a hub on a phone", () => {
  const src = read("client/src/components/family-hub/earshot/EarshotPlayer.tsx");
  assert.match(src, /const room = Math\.round\(bar\.getBoundingClientRect\(\)\.top - top - 12\);/);
  assert.match(src, /style=\{!standalone && !full && fitH \? \{ height: fitH \} : undefined\}/);
});

test("a gradient gives the strip the color right under it, at any angle and with its stops where they're set", async () => {
  const { gradientAt } = await import("../client/src/lib/clockStrip");
  const g = "linear-gradient(rgb(0, 0, 0) 0%, rgb(200, 200, 200) 100%)";
  assert.equal(toHex(gradientAt(g, 0.5, 0.5, 400, 800)!), "#646464", "halfway down");
  assert.equal(toHex(gradientAt("linear-gradient(180deg, rgb(0, 0, 0) 0%, rgb(0, 0, 0) 10%, rgb(255, 255, 255) 10%)", 0.5, 0.08, 400, 800)!), "#000000", "a hard stop");
  assert.equal(toHex(gradientAt("linear-gradient(90deg, rgb(0, 0, 0), rgb(250, 250, 250))", 0.2, 0.5, 400, 800)!), "#323232");
  // Lilac's page: a soft gradient, so the strip takes the shade just under the clock, not the top's.
  const lilac = "linear-gradient(rgb(233, 224, 251) 0%, rgb(223, 215, 247) 100%)";
  assert.notEqual(toHex(gradientAt(lilac, 0.5, 64 / 874, 402, 874)!), "#e9e0fb");
  // A picture under a gradient, or a picture alone: let it show.
  assert.equal(gradientAt("url(a.png)", 0.5, 0.5, 10, 10), null);
});

test("the podcast card's cover fits the card's own height, so its buttons show", () => {
  const src = read("client/src/components/family-hub/earshot/EarshotPlayer.tsx");
  assert.match(src, /className="relative h-full snap-start overflow-hidden \[container-type:size\] \[scroll-snap-stop:always\]"/);
  assert.match(src, /w-\[min\(calc\(100vw-1\.5rem\),60svh,680px,calc\(100cqh-19rem\)\)\]/);
});
