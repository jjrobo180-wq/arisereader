// The owner, Jan 2, 2027 (two screen recordings and a screenshot): "random color changes as if it's a kindle trying to
// load the color to match … I want a final extreme fix for any inconsistent discolors … in dark and light mode", the
// flicker at the top when Arise Intelligence opens, Recents from the Plugin Store going back to the store, and a black
// box in the top right of Today in history. Each was reproduced in the iPhone build (script/fullAudit.ts' setup with
// VITE_IPHONE_CHECK=1) before it was fixed; these keep the fixes in place.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(p, "utf8");

test("Launcher follows day and night: a light wallpaper by day, the dark one at night", () => {
  const css = read("client/src/launcher.css");
  // Day: the wallpaper, the date card and the words are light-on-dark no more.
  assert.match(css, /html:not\(\[data-night\]\) :is\(\.launch-wall, \.plm-lb-wall\) \{ background: color-mix\(in srgb, var\(--wall-base, #1b1f3b\) 8%, #f4f5fb\); \}/);
  assert.match(css, /html:not\(\[data-night\]\) \.launch-today \{ background: rgba\(255, 255, 255, \.78\)/);
  assert.match(css, /html:not\(\[data-night\]\) :is\(\.launch-name, \.plm-lb-name, \.plm-lb-fname, \.plm-lb-label, \.plm-lb-title, \.plm-lb-open-head h3\) \{ color: #1b1d3a !important; text-shadow: none; \}/);
  // The App Library and search follow too.
  assert.match(css, /html:not\(\[data-night\]\) \.plm-lb-box \{/);
  assert.match(css, /html:not\(\[data-night\]\) \.hub-search-os \{ background: color-mix/);
  // Night keeps the dark wallpaper and the glass store card.
  assert.match(css, /\.launch-wall, \.plm-lb-wall \{ position: absolute; inset: 0; overflow: hidden; background: var\(--wall-base, #1b1f3b\);/);
  assert.match(css, /\[data-phone-night\] \.launch-store \{ background: rgba\(30, 33, 64, \.88\)/);
  // The remove prompt is light by day, dark at night.
  assert.match(read("client/src/components/launcher/LauncherHome.tsx"), /<RemoveAsk item=\{asking\} dark=\{typeof document !== "undefined" && document\.documentElement\.hasAttribute\("data-night"\)\}/);
});

test("a card scrolling inside a page pinned to the screen doesn't paint the strip behind the clock", () => {
  const src = read("client/src/lib/clockStrip.ts");
  assert.match(src, /if \(own !== "fixed" && own !== "sticky" && isCard\(el, r, vw, win\)\) return false;\n    return r\.top <= y && \(r\.width >= vw \* 0\.6 \|\| r\.height >= vh \* 0\.5\);/);
});

test("the strip behind the clock turns with a page that slides in, frame by frame", () => {
  const src = read("client/src/lib/clockStrip.ts");
  assert.match(src, /const FOLLOW_MS = 700;/);
  assert.match(src, /if \(!followRaf && now - burstStart < FOLLOW_MS\) followRaf = requestAnimationFrame\(follow\);/);
  // On a screen whose decorations change the colour, another screen seen by the quick look takes the full look now.
  assert.match(src, /if \(!quick \|\| quick\.background === lastQuick\) \{\n\s+window\.setTimeout\(schedule, lastFull \+ wait \+ 20 - last\);\n\s+return;\n\s+\}\n\s+lastQuick = quick\.background;/);
});

test("Today in history's blurred photo reaches both edges (images are capped at 100% wide)", () => {
  assert.match(read("client/src/components/family-hub/TodayInHistory.tsx"), /\.hsw-contain \.hsw-blur\{inset:-10%;width:120%;height:120%;max-width:none;max-height:none;/);
});

test("a plugin picked in Recents opens in front of the Plugin Store, in every hub", () => {
  assert.match(read("client/src/pages/AriseTodo.tsx"), /items=\{withRemove\(phoneItems\)\.map\(\(it\) => it\.id === "app-store" \? it : \{ \.\.\.it, onClick: \(\) => \{ setStore\(false\); setCustomizing\(false\); setSearching\(false\); setYouOpen\(false\); setLookMenu\(false\); it\.onClick\(\); \} \}\)\}/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /items=\{phoneLookItems\.map\(\(it\) => it\.id === "app-store" \|\| it\.id === "store" \? it : \{ \.\.\.it, onClick: \(\) => \{ setStore\(false\); setStoreOpenApp\(null\); it\.onClick\(\); \} \}\)\}/);
});

test("a plugin page's light colour is never painted over a hub at night, and the hook doesn't read back its own paint", async () => {
  const { mayPaint, lightness } = await import("../shared/pluginPageColor");
  assert.equal(mayPaint("rgb(255, 255, 255)", true), false, "white at night: a piece the night colours missed");
  assert.equal(mayPaint("rgb(25, 25, 25)", true), true);
  assert.equal(mayPaint("rgb(255, 255, 255)", false), true, "white by day is fine");
  assert.equal(mayPaint("rgba(255, 255, 255, 0.5)", false), false, "see-through is never painted");
  assert.ok(lightness("#ffffff") > 0.99 && lightness("rgb(0, 0, 0)") === 0 && lightness("nope") === -1);
  const src = read("client/src/lib/pluginPageColor.ts");
  // Its own paint comes off before it looks for the page (Money Hub stayed white at night, Jan 2, 2027).
  assert.match(src, /for \(const s of saved\) \{ s\.el\.style\.setProperty\("background-color", s\.color, s\.colorPri\); s\.el\.style\.setProperty\("background-image", s\.image, s\.imagePri\); \}\n\s+const page = box && window\.innerWidth < maxWidth \? findPage\(box\) : null;/);
  assert.match(src, /if \(!page \|\| !mayPaint\(color, night\)\) return;/);
});

test("full-screen photo feeds keep the strip behind the clock see-through, even mid-swipe", () => {
  const src = read("client/src/lib/clockStrip.ts");
  assert.match(src, /export function clearFeed\(doc: Document = document\)/);
  assert.match(src, /const held = clearFeed\(\) \|\| heldMenu\(\);/);
  assert.match(read("client/src/components/family-hub/NewsSwipeFeed.tsx"), /data-clock-clear=\{fit\.screen \? "" : undefined\}/);
  assert.match(read("client/src/components/family-hub/TodayInHistory.tsx"), /<div className="hsw" data-clock-clear="" role="dialog"/);
  assert.match(read("client/src/components/swipe/SwipeFeed.tsx"), /data-clock-clear="" role="dialog"/);
});

test("Road trip games: the light look by day only, their dark look at night", () => {
  const css = read("client/src/components/road-trip/roadTrip.css");
  assert.doesNotMatch(css, /^\.rt-light/m, "every light rule is for day");
  assert.match(css, /^html:not\(\[data-night\]\) \.rt-light \{ background: #f6f4ef; color: #1c1c1e; \}/m);
});

test("Tips' Try it stays a white pill at night (not a bg-white class that night mode darkens)", () => {
  assert.match(read("client/src/components/AriseTips.tsx"), /className="min-h-11 rounded-full px-\[18px\] text-\[14\.5px\] font-bold" style=\{\{ background: "#ffffff", color: shade\(daily\.color, 0\.45\) \}\}>Try it</);
});

// The iPhone screen check on Launcher (Jan 2, 2027, after the fixes above): a plugin's page in the store ran its picture
// up under the strip behind the clock, which covers it in the poster's colour, so the picture was cut off flat under
// the clock (20 plugins, day and night); WorkHub's search had its blurred glow's haze under the strip at night.
test("a plugin's page in the store starts its picture below the clock", () => {
  const s = read("client/src/components/plugin-store/StorePosters.tsx");
  assert.match(s, /<header className="relative flex h-\[calc\(430px\+var\(--sat,env\(safe-area-inset-top,0px\)\)\)\] flex-col/);
  assert.match(s, /absolute -right-20 top-\[calc\(var\(--sat,env\(safe-area-inset-top,0px\)\)\+1\.25rem\)\] h-\[370px\] w-\[370px\]/);
});

test("the search page's blurred glows fade in below the clock, where the strip can't see a blur", () => {
  assert.match(read("client/src/components/HubSearch.tsx"), /<span className="hub-search-os-glows"><span className="launch-glow launch-glow-a" \/><span className="launch-glow launch-glow-b" \/><\/span><span className="hub-search-os-dim" \/>/);
  assert.match(read("client/src/launcher.css"), /\.hub-search-os-glows \{ position: absolute; inset: 0; -webkit-mask-image: linear-gradient\(to bottom, transparent calc\(var\(--sat, env\(safe-area-inset-top, 0px\)\) \+ 2px\)/);
});

test("the Plugin Store's top row keeps 8px from the clock (in WebKit the LifeHub button met the strip)", () => {
  assert.match(read("client/src/components/plugin-store/PluginStore.tsx"), /<header className="relative z-10 shrink-0 bg-\[var\(--st-page\)\] pt-\[calc\(var\(--sat,env\(safe-area-inset-top,0px\)\)\+8px\)\]"><div style=\{wide \? undefined : \{ zoom: PHONE_ZOOM \}\}>\{header\}<\/div><\/header>/);
});
