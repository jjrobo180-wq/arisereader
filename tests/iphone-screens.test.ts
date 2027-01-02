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
  assert.match(css, /html\.todo-edge body::after \{ content: ""; position: fixed; inset: 0 0 auto; height: calc\(var\(--sat\) \+ min\(1px, var\(--sat\)\)\); background-color: inherit; z-index: 2147483600; pointer-events: none; \}/);
  // No empty side menu left as a line right under the clock (Spotlight's Tasks draws its own lists, IMG_0961).
  assert.match(read("client/src/pages/AriseTodo.tsx"), /<aside data-hub-side="" className=\{`w-full border-b border-\[#e4e6f0\] bg-white lg:\[&>\*\]:shrink-0 \$\{shown === "tasks" && !spotTasks \? \(/);
  // The check looks at the phone's own pixels and for a hairline where the strip meets the page.
  assert.match(read("script/iphoneScreens.ts"), /const DSF = 3;/);
  assert.match(read("script/iphoneScreens.ts"), /if \(cols\.length > 40 && off \/ cols\.length > 0\.3\) line =/);
  assert.match(css, /html\.todo-edge\.clock-painted body::after \{ background: var\(--clock-strip\) !important; \}/);
  assert.doesNotMatch(css, /::after \{ display: none; \}/, "never hidden: a sheet's dimmed backdrop is copied instead");
  const main = read("client/src/main.tsx");
  assert.match(main, /html\.classList\.add\("todo-edge"\);[^\n]*\n[^\n]*\n\s+void import\("\.\/lib\/clockStrip"\)\.then\(\(m\) => m\.installClockStrip\(\)\)/);
  const strip = read("client/src/lib/clockStrip.ts");
  for (const part of ["elementsFromPoint", "pointer-events:auto!important", "linear-gradient(to right", "contentDocument", "StatusBar", "MutationObserver", '"scroll"'])
    assert.ok(strip.includes(part), part);
  // Headers, full-screen pages, sheets and side panels count; a card that scrolls inside a page pinned to the screen
  // (Launcher's Home) doesn't (Jan 2, 2027: the strip copied Launcher's white store card as it scrolled up).
  assert.match(strip, /if \(pinned\(el\)\) \{[\s\S]*?if \(own !== "fixed" && own !== "sticky" && isCard\(el, r, vw, win\)\) return false;\n\s+return r\.top <= y && \(r\.width >= vw \* 0\.6 \|\| r\.height >= vh \* 0\.5\);/, "headers, full-screen pages, sheets and side panels count");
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
  // Arise Standby and Sleep Studio draw their scene behind the clock (its vignette made the strip a shade off).
  assert.match(read("client/src/todo-app.css"), /:not\(:has\(\.ambient-root\)\) #root \{ padding-top: var\(--sat\); \}/);
  assert.match(read("client/src/pages/AmbientStandby.css"), /\.ambient-header \{ padding: max\(22px,calc\(var\(--sat,env\(safe-area-inset-top\)\) \+ 8px\)\)/);
  // Arise Memories too (the iPhone screen check found its cream box on Lilac's white page).
  assert.match(read("client/src/components/memories/memories.css"), /\.memories-app \{[^}]*background: none;[^}]*border-radius: 0;/);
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

test("every layer of a background is worked out right under the clock: radial, conic, sized and repeated", async () => {
  const { gradientAt, backgroundAt } = await import("../client/src/lib/clockStrip");
  // Aurora Racers' menu (Dec 26, 2026: the strip took the first glow's color, #65234a, over a page of #2e2956). A glow
  // fades out without going grey, the way the browser mixes see-through colors.
  const glow = "radial-gradient(1000px 520px at 10% -10%, rgba(236, 72, 153, 0.4), rgba(0, 0, 0, 0) 60%)";
  const c = gradientAt(glow, 0.1, 0, 402, 1404)!;
  assert.deepEqual(c.slice(0, 3).map(Math.round), [236, 72, 153]);
  assert.ok(Math.abs(c[3] - 0.4 * (1 - 140.4 / 520 / 0.6)) < 0.01, String(c[3]));
  assert.deepEqual(gradientAt(glow, 0.9, 0.5, 402, 1404), [0, 0, 0, 0], "outside the glow: nothing");
  // A circle to its farthest corner, and an ellipse's own size in %.
  assert.equal(toHex(gradientAt("radial-gradient(circle, rgb(0, 0, 0), rgb(200, 200, 200))", 1, 1, 100, 100)!), "#c8c8c8");
  assert.equal(toHex(gradientAt("radial-gradient(120% 80% at 50% 0%, rgb(91, 51, 214) 0%, rgb(27, 18, 64) 55%, rgb(11, 8, 24) 100%)", 0.5, 0, 402, 874)!), "#5b33d6");
  // Conic, from a quarter turn: right of the centre is where it starts.
  const pie = "conic-gradient(from 90deg, rgb(255, 0, 0) 0% 50%, rgb(0, 0, 255) 50% 100%)";
  assert.equal(toHex(gradientAt(pie, 0.5, 0.9, 100, 100)!), "#ff0000");
  assert.equal(toHex(gradientAt(pie, 0.9, 0.4, 100, 100)!), "#0000ff");
  // Stops in px, and repeating stripes.
  assert.equal(toHex(gradientAt("linear-gradient(rgb(0, 0, 0) 0px, rgb(0, 0, 0) 64px, rgb(255, 255, 255) 64px)", 0.5, 70 / 874, 402, 874)!), "#ffffff");
  assert.equal(toHex(gradientAt("repeating-linear-gradient(90deg, rgb(0, 0, 0) 0px, rgb(0, 0, 0) 10px, rgb(255, 255, 255) 10px, rgb(255, 255, 255) 20px)", 25 / 100, 0.5, 100, 100)!), "#000000");
  // Every layer, top first, as each is sized, placed and repeated; then the color.
  const box = { left: 0, top: 0, right: 402, bottom: 874, width: 402, height: 874 };
  const style = (o: Record<string, string>) => ({ backgroundImage: "none", backgroundSize: "auto", backgroundRepeat: "repeat", backgroundAttachment: "scroll", backgroundPosition: "0% 0%", backgroundPositionX: "0%", backgroundPositionY: "0%", backgroundColor: "rgba(0, 0, 0, 0)", backgroundClip: "border-box", ...o }) as unknown as CSSStyleDeclaration;
  const layers = (cs: CSSStyleDeclaration, x: number, y: number) => { const out: number[][] = []; const res = backgroundAt(cs, box, 1, x, y, (l) => { out.push(l.map((v) => Math.round(v * 100) / 100)); return false; }); return { res, out }; };
  assert.deepEqual(layers(style({ backgroundImage: "linear-gradient(rgba(255, 0, 0, 0.5), rgba(255, 0, 0, 0.5)), linear-gradient(rgb(0, 0, 255), rgb(0, 0, 255))" }), 100, 63).out, [[255, 0, 0, 0.5], [0, 0, 255, 1]]);
  const tile = style({ backgroundImage: "linear-gradient(rgb(255, 0, 0), rgb(0, 0, 255))", backgroundSize: "100% 200px", backgroundRepeat: "no-repeat", backgroundColor: "rgb(0, 255, 0)" });
  assert.deepEqual(layers(tile, 100, 300).out, [[0, 255, 0, 1]], "below a 200px band: the color");
  assert.equal(layers(tile, 100, 100).out.length, 2);
  assert.deepEqual(layers(style({ backgroundImage: "linear-gradient(rgb(255, 0, 0), rgb(0, 0, 255))", backgroundClip: "text" }), 100, 63).out, [], "a gradient in the letters only");
  assert.equal(layers(style({ backgroundImage: "linear-gradient(rgba(0, 0, 0, 0.5), rgba(0, 0, 0, 0.5)), url(\"photo.jpg\")" }), 100, 63).res, "picture");
  // A panel's shadow over the page beside it (Rail's menu over the dimmed page) darkens the strip there too.
  const { shadowsOf } = await import("../client/src/lib/clockStrip");
  assert.deepEqual(shadowsOf("rgba(0, 0, 0, 0.18) 8px 0px 30px 0px", 1), [{ x: 8, y: 0, blur: 30, spread: 0, c: [0, 0, 0, 0.18] }]);
  assert.deepEqual(shadowsOf("rgba(0, 0, 0, 0.42) 0px 0px 22px 7px inset", 1), [], "an inset shadow stays inside its box");
  assert.equal(shadowsOf("none", 1).length, 0);
  // What lies over a page counts too (::before and ::after), and a canvas or photo that fills the top shows itself.
  const strip = read("client/src/lib/clockStrip.ts");
  assert.match(strip, /for \(const which of \["::after", "::before"\]\)/);
  assert.match(strip, /if \(surface && r\.width >= vw \* 0\.5 && r\.height >= Math\.min\(120, vh \* 0\.15\)\)/);
  assert.match(strip, /"\*\{pointer-events:auto!important\}"/, "in a game's own page (a frame) too");
  // A bar parked above the screen until it slides in (Chime of Aoren's) isn't there; a scene that starts below the
  // hub's top (Atmosphere) gives its own color there instead of showing what's above it.
  assert.match(strip, /const m = \/\^matrix\(3d\)\?\\\(\(\[\^\)\]\*\)\\\)\$\/\.exec\(ps\.transform \|\| ""\);/);
  assert.match(strip, /if \(reachesTop\(el, r\.top, offTop\)\) return \{ clear: px \? settle\(px\) : null \};\n\s+if \(px\) \{ if \(add\(px\)\) break; \}/);
  assert.match(strip, /const res = backgroundAt\(cs, box, zoomAt\(el\), x, y, add, !\(surface && reachesTop\(el, box\.top, offTop\)\)\);/, "a photo that starts lower down is passed over");
  // Soon after a change the full look follows (a quarter second), so a plugin that opens gets its color right away.
  assert.match(strip, /const wait = changed && last - burstStart < 1500 \? 250 : 900;/);
  // A change is looked at right away, before a plugin that's starting up keeps the phone busy (Haven City), except
  // in the middle of a scroll, which it would stall (Dec 28, 2026): then it follows a moment later.
  assert.match(strip, /if \(now - last > 90 && !busy && !scrolling\(\)\) run\(\);\n\s+else schedule\(\);/);
});

test("everything that leaves room for the clock leaves the app's room (--sat), never the 0 the phone can report", async () => {
  // In the edge-to-edge iPhone app the web view can say there's no room at the top (env(safe-area-inset-top) reads 0,
  // lib/deviceInsets.ts), and the strip behind the clock now lies over everything: a Back button or a title placed
  // with env() alone sat under the clock, hidden (the iPhone screen check, Dec 26, 2026: the kits' Back, the CRM's and
  // the plugin maker's top bars, the games, Mindset's questions).
  const bare = /(?<!var\(--sat,\s?)env\(\s*safe-area-inset-top/;
  // Todo Super App's files: the other products' own apps (left out of To Do, or apps of their own) keep their rules.
  const { todoLeavesOut } = await import("../script/todoBundle.mjs");
  const other = [/^pages\/trainer\//, /^notes\/main\.tsx$/, /^reader-app\.css$/, /^scholar\//, /^components\/eye-gaze\//, /^pages\/EyeGaze/];
  for (const f of readdirSync(new URL("../client/src", import.meta.url), { recursive: true }) as string[]) {
    if (!/\.(tsx?|css)$/.test(f) || todoLeavesOut(`client/src/${f}`) || other.some((r) => r.test(f))) continue;
    read(`client/src/${f}`).replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).split("\n").forEach((line, i) => {
      if (/--sat\s*:/.test(line) || /^\s*\/\//.test(line)) return; // where --sat is set; notes
      if (f.endsWith("EarshotPlayer.tsx") && line.includes("probe.style.cssText")) return; // the home-screen web app's own reading
      if (f.endsWith("NativeBack.tsx") && line.includes("--sat-device")) return; // sits above --sat's own +50px bar offset
      assert.doesNotMatch(line, bare, `${f}:${i + 1}`);
    });
  }
  // Inside the phone looks' zoomed pages (.88) the room is counted in their own points, so it's the same on the screen.
  assert.match(read("client/src/quiet-menu.css"), /\[data-phone-look\] main > \.mx-auto,\n[^\n]*\{ --sat: calc\(max\(env\(safe-area-inset-top, 0px\), var\(--sat-device, 44px\)\) \/ \.88\); \}/);
  // The arcade's games leave it too: their menus, Skybound's title and map, and the games in a frame (told by the hub).
  assert.match(read("client/src/pages/AuroraRally.tsx"), /pt-\[calc\(1rem\+var\(--sat,0px\)\)\]/);
  assert.match(read("client/src/pages/PaintballArena.tsx"), /pt-\[calc\(1rem\+var\(--sat,0px\)\)\]/);
  assert.match(read("client/src/pages/SkyboundSprint.tsx"), /sk-btn absolute left-4 top-\[calc\(1rem\+var\(--sat,0px\)\)\]/);
  assert.match(read("client/src/pages/StandaloneGame.tsx"), /doc\.documentElement\.style\.setProperty\("--host-sat", `\$\{h\}px`\)/);
  for (const g of ["twinlight-run", "chime-of-aoren"]) assert.match(read(`client/standalone-games/${g}.html`), /--top:var\(--host-sat,env\(safe-area-inset-top,0px\)\);/, g);
});
